import { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import {
  detectFormationShapeFromLineup,
  FM_MASTER_GRID,
  FORMATIONS,
  getClubLineupMap,
  getRoleCompatibilityMultiplier,
} from '../game/formations';
import {
  AerialActionKind,
  calculateStandings,
  calculateTeamStrength,
  computeLeadPassTarget,
  computeLiveMatchStatsSnapshot,
  computeSetPiecePositions,
  computeStoppageTimeMinutes,
  evaluateFlankCrossOpportunity,
  evaluateMagnusBezierFlight,
  evaluateNpcManagerTactics,
  evaluatePassOffside,
  evaluatePenaltyKickOutcome,
  evaluateSmartSubstitution,
  getDisplayShortName,
  getOrderedPenaltyShootoutTakers,
  getPlayerHeightCmAndAerialBonus,
  getPlayerPenaltyTaking,
  getPlayerPreferredFoot,
  getStartersInOrder,
  NpcManagerTacticalPlan,
  pickCornerTaker,
  pickFreeKickTaker,
  pickPenaltyTaker,
  resolveAerialDuelOutcome,
  resolveAwayKitDisplayColors,
  resolveLive2DPossessionTeam,
  resolveMatchEligibleStarters,
  SetPieceKind,
} from '../game/rules';
import {
  Club,
  Fixture,
  GameSettings,
  LeagueId,
  LiveMatchOverridePayload,
  MatchEvent,
  Mentality,
  PassingStyle,
  Player,
  PressingStyle,
  TeamTactics,
  UclGroupId,
} from '../game/types';
import {
  ClubBadge,
  ClubFormBadges,
  CountryFlag,
  LeagueLogo,
  RF16PlayerCard,
  RF16RadarChart,
} from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';
import { MatchReplayModal } from './MatchReplayModal';
import { MatchPitch3DCanvas } from './MatchPitch3DCanvas';
import {
  ALL_GOAL_CELEBRATION_STYLES,
  Camera3DPreset,
  FMHighlightDirectorMode,
  FM_HIGHLIGHT_DIRECTOR_MODES,
  GoalCelebrationStyle,
  GoalReplayFrame,
  Live3DMatchSnapshot,
  Stadium3DArchitectureId,
  Stadium3DLightingId,
  Turf3DPatternId,
  computeEffectiveMatchTempo,
  evaluateFMHighlightDirector,
  evaluateSubstitutionAnimation,
  loadMatch3DPreferences,
  saveMatch3DPreferences,
} from '../game/match3dEngine';
import {
  AssistantAdviceItem,
  TimelineHighlightFilter,
  computeAssistantMatchAdvice,
  computeExcitingMatchMetrics,
  computeLiveWinProbability,
  filterMatchTimelineEvents,
} from '../game/matchAdvisor';

interface MatchPitch2DProps {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  clubs: Club[];
  allFixtures: Fixture[];
  userClubId: string;
  humanClubIds?: string[];
  settings: GameSettings;
  seasonLabel?: string;
  isTabActive?: boolean;
  onUpdateUserTactics: (patch: Partial<TeamTactics>) => void;
  onCompleteMatchday: (liveOverride?: LiveMatchOverridePayload) => void;
  onAdvanceToNextWeek: () => void;
  onOpenTacticsModal: () => void;
  completedActionLabel?: string;
}

interface PitchActor {
  id: string;
  player: Player;
  team: 'HOME' | 'AWAY';
  slotIndex: number;
  baseX: number; // 0..1
  baseY: number; // 0..1
  x: number;
  y: number;
  z: number; // Aerial jump height (0 = ground, >0 = airborne)
  vx: number;
  vy: number;
  vz: number; // Vertical jump velocity
  angle: number;
  runPhase: number;
  runTimer: number;
  runOffsetX: number;
  runOffsetY: number;
  scaleX: number;
  scaleY: number;
  flashTimer: number;
  aerialAction: AerialActionKind;
  aerialTimer: number;
  diveDirY: number;
  gkPunchTimer: number;
  slideTackleTimer: number;
  knockedDownTimer: number;
  goalsScored: number;
  yellowCards: number;
  sentOff: boolean;
  isCaptain: boolean;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface TrailPoint {
  x: number;
  y: number;
  z: number;
  alpha: number;
}

export interface ShotMapRecord {
  x: number;
  y: number;
  toX: number;
  toY: number;
  team: 'HOME' | 'AWAY';
  outcome: 'GOAL' | 'SAVE' | 'MISS' | 'WOODWORK' | 'BLOCKED';
  shooterName?: string;
  playerName?: string;
  minute: number;
  xg?: number;
}

type SidePanelTab =
  | 'MATCH_STATS'
  | 'ASSISTANT'
  | 'OTHER_MATCHES'
  | 'LINEUPS'
  | 'LIVE_TABLE';
type WeatherAtmosphere = 'DAY_SUNNY' | 'UCL_NIGHT' | 'RAINY_STORM' | 'SNOW_WINTER';
export type AttackFocusZone =
  | 'LEFT'
  | 'LEFT_WING'
  | 'BALANCED'
  | 'CENTRAL'
  | 'RIGHT'
  | 'RIGHT_WING';
export type CornerRoutineStyle =
  | 'NEAR_POST'
  | 'FAR_POST'
  | 'SHORT'
  | 'SHORT_CORNER';
export type GkDistributionStyle = 'SHORT_BUILD' | 'FAST_COUNTER' | 'LONG_TARGET';

interface PlayerLiveMatchTelemetry {
  goals: number;
  assists: number;
  shots: number;
  passesAtt: number;
  passesComp: number;
  tackles: number;
  saves: number;
}

function buildHydratedLiveStats(fixture: Fixture) {
  const evHomeYellows = fixture.played
    ? fixture.events.filter(
        (e) => e.type === 'YELLOW' && e.teamId === fixture.homeClubId
      ).length
    : 0;
  const evAwayYellows = fixture.played
    ? fixture.events.filter(
        (e) => e.type === 'YELLOW' && e.teamId === fixture.awayClubId
      ).length
    : 0;
  const evHomeReds = fixture.played
    ? fixture.events.filter(
        (e) => e.type === 'RED' && e.teamId === fixture.homeClubId
      ).length
    : 0;
  const evAwayReds = fixture.played
    ? fixture.events.filter(
        (e) => e.type === 'RED' && e.teamId === fixture.awayClubId
      ).length
    : 0;
  const homePoss = fixture.played ? fixture.homePossession : 50;
  const homeShots = fixture.played ? fixture.homeShots : 0;
  const awayShots = fixture.played ? fixture.awayShots : 0;
  const homeShotsOT = fixture.played ? fixture.homeShotsOnTarget : 0;
  const awayShotsOT = fixture.played ? fixture.awayShotsOnTarget : 0;
  return {
    homePoss,
    awayPoss: 100 - homePoss,
    homeXg: fixture.played
      ? fixture.homeXg
      : Number((homeShots * 0.11 + homeShotsOT * 0.16).toFixed(2)),
    awayXg: fixture.played
      ? fixture.awayXg
      : Number((awayShots * 0.11 + awayShotsOT * 0.16).toFixed(2)),
    homeShots,
    awayShots,
    homeShotsOT,
    awayShotsOT,
    homeDribbles: fixture.played ? fixture.homeDribbles : 0,
    awayDribbles: fixture.played ? fixture.awayDribbles : 0,
    homeTackles: fixture.played ? fixture.homeTackles : 0,
    awayTackles: fixture.played ? fixture.awayTackles : 0,
    homePassesAtt: fixture.played ? (fixture.homePassesAttempted ?? 0) : 0,
    homePassesComp: fixture.played ? (fixture.homePassesCompleted ?? 0) : 0,
    awayPassesAtt: fixture.played ? (fixture.awayPassesAttempted ?? 0) : 0,
    awayPassesComp: fixture.played ? (fixture.awayPassesCompleted ?? 0) : 0,
    homePassAcc: fixture.played ? fixture.homePassAccuracy : 82,
    awayPassAcc: fixture.played ? fixture.awayPassAccuracy : 82,
    homeSaves: fixture.played
      ? (fixture.homeSaves ??
          Math.max(0, fixture.awayShotsOnTarget - fixture.awayGoals))
      : 0,
    awaySaves: fixture.played
      ? (fixture.awaySaves ??
          Math.max(0, fixture.homeShotsOnTarget - fixture.homeGoals))
      : 0,
    homeOffsides: fixture.played ? (fixture.homeOffsides ?? 0) : 0,
    awayOffsides: fixture.played ? (fixture.awayOffsides ?? 0) : 0,
    homeBigChances: fixture.played
      ? (fixture.homeBigChances ?? Math.max(1, fixture.homeGoals))
      : 0,
    awayBigChances: fixture.played
      ? (fixture.awayBigChances ?? Math.max(1, fixture.awayGoals))
      : 0,
    homeFouls: fixture.played
      ? (fixture.homeFouls ?? Math.max(evHomeYellows + evHomeReds, Math.round(fixture.homeTackles * 0.45)))
      : 0,
    awayFouls: fixture.played
      ? (fixture.awayFouls ?? Math.max(evAwayYellows + evAwayReds, Math.round(fixture.awayTackles * 0.45)))
      : 0,
    homeCorners: fixture.played
      ? (fixture.homeCorners ?? Math.max(1, Math.round(fixture.homeShots * 0.35)))
      : 0,
    awayCorners: fixture.played
      ? (fixture.awayCorners ?? Math.max(1, Math.round(fixture.awayShots * 0.35)))
      : 0,
    homeYellowCards: fixture.played
      ? (fixture.homeYellowCards ?? evHomeYellows)
      : 0,
    awayYellowCards: fixture.played
      ? (fixture.awayYellowCards ?? evAwayYellows)
      : 0,
    homeRedCards: fixture.played
      ? (fixture.homeRedCards ?? evHomeReds)
      : 0,
    awayRedCards: fixture.played
      ? (fixture.awayRedCards ?? evAwayReds)
      : 0,
  };
}

function buildInitialMatchRatings(
  homeClub: Club,
  awayClub: Club,
  fixture: Fixture
): Record<string, number> {
  const map: Record<string, number> = {};
  const all = [...homeClub.players, ...awayClub.players];
  for (const p of all) {
    if (
      fixture.played &&
      fixture.playerRatings &&
      typeof fixture.playerRatings[p.id] === 'number'
    ) {
      map[p.id] = Number(fixture.playerRatings[p.id].toFixed(1));
      continue;
    }
    let base = 6.6 + (p.overall2015 - 78) * 0.03;
    if (fixture.played) {
      const goalsByPlayer = fixture.events.filter(
        (ev) => ev.type === 'GOAL' && ev.playerId === p.id
      ).length;
      const assistsByPlayer = fixture.events.filter(
        (ev) => ev.type === 'GOAL' && ev.secondaryPlayerId === p.id
      ).length;
      base += goalsByPlayer * 1.15 + assistsByPlayer * 0.65;
    }
    map[p.id] = Number(Math.max(6.0, Math.min(10.0, base)).toFixed(1));
  }
  return map;
}

function buildInitialPlayerStats(
  homeClub: Club,
  awayClub: Club,
  fixture: Fixture
): Record<string, PlayerLiveMatchTelemetry> {
  if (!fixture.played) return {};
  if (fixture.playerStats && Object.keys(fixture.playerStats).length > 0) {
    const exactMap: Record<string, PlayerLiveMatchTelemetry> = {};
    for (const p of [...homeClub.players, ...awayClub.players]) {
      const saved = fixture.playerStats[p.id];
      exactMap[p.id] = saved
        ? { ...saved }
        : {
            goals: 0,
            assists: 0,
            shots: 0,
            passesAtt: 0,
            passesComp: 0,
            tackles: 0,
            saves: 0,
          };
    }
    return exactMap;
  }
  const map: Record<string, PlayerLiveMatchTelemetry> = {};
  const hydrateSide = (
    club: Club,
    passAcc: number,
    poss: number
  ) => {
    const possScale = 0.8 + (poss / 100) * 0.42;
    for (const p of club.players) {
      const goals = fixture.events.filter(
        (ev) => ev.type === 'GOAL' && ev.playerId === p.id
      ).length;
      const assists = fixture.events.filter(
        (ev) => ev.type === 'GOAL' && ev.secondaryPlayerId === p.id
      ).length;
      const roleBonus =
        p.position === 'CM' || p.position === 'CDM' || p.position === 'CAM'
          ? 18
          : p.position === 'GK'
            ? 4
            : 8;
      const passesAtt = Math.max(
        6,
        Math.round((p.abilities.passing * 0.42 + roleBonus) * possScale)
      );
      const effAcc = Math.max(
        58,
        Math.min(96, passAcc + (p.abilities.passing - 80) * 0.35)
      );
      const passesComp = Math.min(
        passesAtt,
        Math.round((passesAtt * effAcc) / 100)
      );
      const shots =
        p.position === 'GK'
          ? 0
          : Math.max(
              goals,
              ['ST', 'LW', 'RW', 'CAM'].includes(p.position) ? 2 : 1
            );
      const tackles =
        p.position === 'GK'
          ? 0
          : ['CB', 'LB', 'RB', 'CDM', 'CM'].includes(p.position)
            ? 2
            : 1;
      map[p.id] = {
        goals,
        assists,
        shots,
        passesAtt,
        passesComp,
        tackles,
        saves: p.position === 'GK' ? 3 : 0,
      };
    }
  };
  hydrateSide(homeClub, fixture.homePassAccuracy, fixture.homePossession);
  hydrateSide(awayClub, fixture.awayPassAccuracy, fixture.awayPossession);
  return map;
}

export function MatchPitch2D({
  fixture,
  homeClub,
  awayClub,
  clubs,
  allFixtures,
  userClubId,
  humanClubIds,
  settings,
  seasonLabel = '2014/15',
  isTabActive = true,
  onUpdateUserTactics,
  onCompleteMatchday,
  onAdvanceToNextWeek,
  onOpenTacticsModal,
  completedActionLabel = 'Pekan Berikutnya →',
}: MatchPitch2DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(settings.defaultSimSpeed);
  const [sideTab, setSideTab] = useState<SidePanelTab>('MATCH_STATS');
  const [timelineFilter, setTimelineFilter] =
    useState<TimelineHighlightFilter>('ALL');
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [inspectedOtherFixtureId, setInspectedOtherFixtureId] = useState<
    string | null
  >(null);
  const [replayFixtureId, setReplayFixtureId] = useState<string | null>(null);
  const [miniLeagueFilter, setMiniLeagueFilter] = useState<LeagueId>(
    homeClub.leagueId
  );
  const [miniUclGroupFilter, setMiniUclGroupFilter] = useState<UclGroupId>(
    fixture.uclGroup || 'A'
  );
  useEffect(() => {
    if (fixture.uclGroup) {
      setMiniUclGroupFilter(fixture.uclGroup);
    }
  }, [fixture.uclGroup]);

  const [weatherMode, setWeatherMode] = useState<WeatherAtmosphere>(() =>
    fixture.competition.startsWith('UCL') ? 'UCL_NIGHT' : 'DAY_SUNNY'
  );
  const [voiceOn, setVoiceOn] = useState<boolean>(
    settings.voiceCommentary !== false
  );
  const [keyHighlightsMode, setKeyHighlightsMode] = useState<boolean>(() => {
    const mode =
      settings.enableOptional3D === false
        ? 'FULL_2D'
        : settings.fmDirectorMode || loadMatch3DPreferences().fmDirectorMode;
    return mode === 'AUTO_KEY_3D' || mode === 'AUTO_EXTENDED_3D';
  });
  const [showHeatmapOverlay, setShowHeatmapOverlay] = useState<boolean>(false);
  const [showPassingMapOverlay, setShowPassingMapOverlay] =
    useState<boolean>(false);
  const [showShotMapOverlay, setShowShotMapOverlay] = useState<boolean>(false);
  const activeUserClub = homeClub.id === userClubId ? homeClub : awayClub;
  const [attackFocus, setAttackFocus] = useState<AttackFocusZone>(
    () => activeUserClub.tactics.attackFocus || 'BALANCED'
  );
  const [cornerRoutine, setCornerRoutine] = useState<CornerRoutineStyle>(
    () => activeUserClub.tactics.cornerRoutine || 'FAR_POST'
  );
  const [gkDistribution, setGkDistribution] = useState<GkDistributionStyle>(
    () => activeUserClub.tactics.gkDistribution || 'SHORT_BUILD'
  );

  useEffect(() => {
    if (activeUserClub.tactics.attackFocus) {
      setAttackFocus(activeUserClub.tactics.attackFocus);
    }
    if (activeUserClub.tactics.cornerRoutine) {
      setCornerRoutine(activeUserClub.tactics.cornerRoutine);
    }
    if (activeUserClub.tactics.gkDistribution) {
      setGkDistribution(activeUserClub.tactics.gkDistribution);
    }
  }, [
    activeUserClub.tactics.attackFocus,
    activeUserClub.tactics.cornerRoutine,
    activeUserClub.tactics.gkDistribution,
  ]);
  const [stoppageDisplay, setStoppageDisplay] = useState<string>('');
  const [secondHalfFlipped, setSecondHalfFlipped] = useState<boolean>(false);
  const [varCheckBanner, setVarCheckBanner] = useState<string | null>(null);
  const varCheckBannerRef = useRef<string | null>(null);
  varCheckBannerRef.current = varCheckBanner;
  const [lastShoutMinute, setLastShoutMinute] = useState<number>(-10);
  const [activeShoutLabel, setActiveShoutLabel] = useState<string | null>(null);
  const [momentumBins, setMomentumBins] = useState<number[]>(() =>
    Array.from({ length: 18 }, (_, i) =>
      fixture.played ? Math.round(Math.sin(i * 0.9) * 35) : 0
    )
  );
  const [shotMapList, setShotMapList] = useState<ShotMapRecord[]>([]);

  // Unified 2D Classic <-> 3D Stadium Camera & FM Highlight Director State (Default 2D, 3D Optional)
  const initial3DPrefs = useMemo(
    () =>
      loadMatch3DPreferences({
        ...(typeof settings.enableOptional3D === 'boolean'
          ? { enableOptional3D: settings.enableOptional3D }
          : {}),
        ...(settings.enableOptional3D === false
          ? { fmDirectorMode: 'FULL_2D' }
          : settings.fmDirectorMode
          ? { fmDirectorMode: settings.fmDirectorMode }
          : {}),
        ...(settings.preferred3DCamera
          ? { preferred3DCamera: settings.preferred3DCamera }
          : {}),
        ...(settings.stadiumArch3D
          ? { stadiumArch: settings.stadiumArch3D }
          : {}),
        ...(settings.turfPattern3D
          ? { turfPattern: settings.turfPattern3D }
          : {}),
        ...(settings.lightingMode3D
          ? { lightingMode: settings.lightingMode3D }
          : {}),
      }),
    []
  );

  const optional3DEnabled = Boolean(settings.enableOptional3D);
  const [webgl3DFailed, setWebgl3DFailed] = useState<boolean>(false);
  const optional3DEnabledRef = useRef<boolean>(optional3DEnabled);
  optional3DEnabledRef.current = optional3DEnabled;
  const webgl3DFailedRef = useRef<boolean>(webgl3DFailed);
  webgl3DFailedRef.current = webgl3DFailed;

  const [fmDirectorMode, setFmDirectorMode] =
    useState<FMHighlightDirectorMode>(
      optional3DEnabled ? initial3DPrefs.fmDirectorMode : 'FULL_2D'
    );
  const [preferred3DCamera, setPreferred3DCamera] = useState<
    Exclude<Camera3DPreset, '2D_CLASSIC'>
  >(initial3DPrefs.preferred3DCamera);
  const [camera3DPreset, setCamera3DPreset] = useState<Camera3DPreset>(() =>
    optional3DEnabled && initial3DPrefs.fmDirectorMode === 'FULL_3D'
      ? initial3DPrefs.preferred3DCamera
      : '2D_CLASSIC'
  );
  const [fmHighlightReasonLabel, setFmHighlightReasonLabel] = useState<
    string | null
  >(() =>
    optional3DEnabled && initial3DPrefs.fmDirectorMode === 'FULL_3D'
      ? '🏟️ FULL MATCH 3D STADIUM'
      : null
  );
  const fmHangoverTimerRef = useRef<number>(0);
  const fmTempoMultRef = useRef<number>(1.0);
  const fmDirectorStateRef = useRef<{
    mode: FMHighlightDirectorMode;
    preferredCam: Exclude<Camera3DPreset, '2D_CLASSIC'>;
    lastActiveCam: Camera3DPreset;
    lastReason: string | null;
  }>({
    mode: optional3DEnabled ? initial3DPrefs.fmDirectorMode : 'FULL_2D',
    preferredCam: initial3DPrefs.preferred3DCamera,
    lastActiveCam:
      optional3DEnabled && initial3DPrefs.fmDirectorMode === 'FULL_3D'
        ? initial3DPrefs.preferred3DCamera
        : '2D_CLASSIC',
    lastReason:
      optional3DEnabled && initial3DPrefs.fmDirectorMode === 'FULL_3D'
        ? '🏟️ FULL MATCH 3D STADIUM'
        : null,
  });
  fmDirectorStateRef.current.mode =
    optional3DEnabled && !webgl3DFailed ? fmDirectorMode : 'FULL_2D';
  fmDirectorStateRef.current.preferredCam = preferred3DCamera;

  const handleSelectFmDirectorMode = (nextMode: FMHighlightDirectorMode) => {
    const resolvedMode: FMHighlightDirectorMode =
      !optional3DEnabled || webgl3DFailed ? 'FULL_2D' : nextMode;
    setFmDirectorMode(resolvedMode);
    fmDirectorStateRef.current.mode = resolvedMode;
    saveMatch3DPreferences({ fmDirectorMode: resolvedMode });
    setKeyHighlightsMode(
      resolvedMode === 'AUTO_KEY_3D' || resolvedMode === 'AUTO_EXTENDED_3D'
    );
    if (resolvedMode === 'FULL_3D') {
      const cam = fmDirectorStateRef.current.preferredCam;
      fmDirectorStateRef.current.lastActiveCam = cam;
      fmDirectorStateRef.current.lastReason = '🏟️ FULL MATCH 3D STADIUM';
      setCamera3DPreset(cam);
      setFmHighlightReasonLabel('🏟️ FULL MATCH 3D STADIUM');
    } else if (resolvedMode === 'FULL_2D') {
      fmHangoverTimerRef.current = 0;
      fmDirectorStateRef.current.lastActiveCam = '2D_CLASSIC';
      fmDirectorStateRef.current.lastReason = null;
      setCamera3DPreset('2D_CLASSIC');
      setFmHighlightReasonLabel(null);
    } else {
      // Returning to AUTO_KEY_3D or AUTO_EXTENDED_3D: clear stale hangover so midfield play immediately drops into fast 2D!
      fmHangoverTimerRef.current = 0;
    }
  };

  const [stadiumArch3D, setStadiumArch3D] = useState<Stadium3DArchitectureId>(
    initial3DPrefs.stadiumArch
  );
  const [turfPattern3D, setTurfPattern3D] = useState<Turf3DPatternId>(
    initial3DPrefs.turfPattern
  );
  const [lightingMode3D, setLightingMode3D] = useState<Stadium3DLightingId>(
    () =>
      initial3DPrefs.lightingMode ||
      (fixture.competition.startsWith('UCL')
        ? 'NIGHT_FLOODLIGHTS'
        : 'SUNNY_DAY')
  );
  const [show3DMiniRadar, setShow3DMiniRadar] = useState<boolean>(
    initial3DPrefs.showMiniRadar
  );

  // Sync if user edits 3D preferences inside SettingsView
  useEffect(() => {
    if (settings.stadiumArch3D) setStadiumArch3D(settings.stadiumArch3D);
    if (settings.turfPattern3D) setTurfPattern3D(settings.turfPattern3D);
    if (settings.lightingMode3D) setLightingMode3D(settings.lightingMode3D);
    if (settings.preferred3DCamera) {
      setPreferred3DCamera(settings.preferred3DCamera);
      fmDirectorStateRef.current.preferredCam = settings.preferred3DCamera;
    }
    if (!settings.enableOptional3D) {
      setWebgl3DFailed(false);
      handleSelectFmDirectorMode('FULL_2D');
    } else if (settings.fmDirectorMode) {
      handleSelectFmDirectorMode(settings.fmDirectorMode);
    }
  }, [
    settings.enableOptional3D,
    settings.stadiumArch3D,
    settings.turfPattern3D,
    settings.lightingMode3D,
    settings.preferred3DCamera,
    settings.fmDirectorMode,
  ]);
  const manual3DTriggersRef = useRef({
    walkoutTimer: 0,
    varTimer: 0,
    trophyActive: false,
  });

  const live3DSnapshotRef = useRef<Live3DMatchSnapshot>({
    minute: 0,
    homeScore: fixture.played ? fixture.homeGoals : 0,
    awayScore: fixture.played ? fixture.awayGoals : 0,
    homeName: homeClub.name,
    awayName: awayClub.name,
    homeColorPrimary: homeClub.primaryColor,
    homeColorSecondary: homeClub.secondaryColor,
    awayColorPrimary: awayClub.primaryColor,
    awayColorSecondary: awayClub.secondaryColor,
    competitionName: fixture.competition,
    stageLabel: fixture.stageLabel,
    weather: weatherMode,
    actors: [],
    ball: {
      x: 52.5,
      y: 34,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinAngle: 0,
      carrierId: null,
    },
    officials: {
      refX: 50,
      refY: 30,
      whistleTimer: 0,
      cardColor: 'NONE',
      linesmanTopX: 70,
      linesmanTopFlagTimer: 0,
      linesmanBotX: 35,
      linesmanBotFlagTimer: 0,
      fourthOfficialBoardTimer: 0,
    },
    setPieceType: 'NONE',
    setPieceTimer: 0,
    goalNetRipple: { side: null, timer: 0, impactY: 1.2, impactZ: 0 },
    goalCelebrationTimer: 0,
    celebratingTeam: null,
    lastScorerId: null,
    varActive: false,
    walkoutTimer: 0,
    trophyCeremonyActive: false,
    trophyWinnerTeam: 'HOME',
  });

  const [isLandscapeMode, setIsLandscapeMode] = useState<boolean>(false);
  const [rotateInLandscape, setRotateInLandscape] = useState<boolean>(true);
  const [showAdvancedMatchControls, setShowAdvancedMatchControls] =
    useState<boolean>(false);
  const [viewportDims, setViewportDims] = useState<{ w: number; h: number }>(() =>
    typeof window !== 'undefined'
      ? { w: window.innerWidth, h: window.innerHeight }
      : { w: 1280, h: 720 }
  );
  const isPortraitViewport = viewportDims.w < viewportDims.h;
  const isRotatedPortrait =
    isLandscapeMode && rotateInLandscape && isPortraitViewport;
  const isRotatedPortraitRef = useRef<boolean>(isRotatedPortrait);
  isRotatedPortraitRef.current = isRotatedPortrait;

  useEffect(() => {
    setVoiceOn(settings.voiceCommentary !== false);
  }, [settings.voiceCommentary]);

  useEffect(() => {
    const onResize = () => {
      setViewportDims({ w: window.innerWidth, h: window.innerHeight });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsLandscapeMode(false);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const [liveRatings, setLiveRatings] = useState<Record<string, number>>(() =>
    buildInitialMatchRatings(homeClub, awayClub, fixture)
  );
  const [livePlayerStats, setLivePlayerStats] = useState<
    Record<string, PlayerLiveMatchTelemetry>
  >(() => buildInitialPlayerStats(homeClub, awayClub, fixture));

  const [matchMinute, setMatchMinute] = useState<number>(
    fixture.played ? 90 : 0
  );
  const [score, setScore] = useState<{ home: number; away: number }>({
    home: fixture.played ? fixture.homeGoals : 0,
    away: fixture.played ? fixture.awayGoals : 0,
  });
  const [scoreFlashSide, setScoreFlashSide] = useState<
    'HOME' | 'AWAY' | 'BOTH' | null
  >(null);
  const prevScoreTrackerRef = useRef<{
    fixtureId: string;
    home: number;
    away: number;
  }>({
    fixtureId: fixture.id,
    home: fixture.played ? fixture.homeGoals : 0,
    away: fixture.played ? fixture.awayGoals : 0,
  });

  useEffect(() => {
    const prev = prevScoreTrackerRef.current;
    if (prev.fixtureId !== fixture.id) {
      prevScoreTrackerRef.current = {
        fixtureId: fixture.id,
        home: score.home,
        away: score.away,
      };
      setScoreFlashSide(null);
      return;
    }
    const homeChanged = score.home !== prev.home;
    const awayChanged = score.away !== prev.away;
    if (!homeChanged && !awayChanged) return;

    prevScoreTrackerRef.current = {
      fixtureId: fixture.id,
      home: score.home,
      away: score.away,
    };

    if (score.home === 0 && score.away === 0) {
      setScoreFlashSide(null);
      return;
    }

    const nextSide: 'HOME' | 'AWAY' | 'BOTH' =
      homeChanged && awayChanged
        ? 'BOTH'
        : homeChanged
          ? 'HOME'
          : 'AWAY';
    setScoreFlashSide(nextSide);
    const timer = window.setTimeout(() => {
      setScoreFlashSide(null);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [fixture.id, score.home, score.away]);

  const [liveStats, setLiveStats] = useState(() => buildHydratedLiveStats(fixture));
  const [bannerText, setBannerText] = useState<string>(
    fixture.played
      ? `FULL TIME · ${homeClub.shortName} ${fixture.homeGoals} - ${fixture.awayGoals} ${awayClub.shortName}`
      : `SIAP KICK-OFF · ${fixture.stageLabel} (${homeClub.stadium})`
  );
  const [liveEvents, setLiveEvents] = useState<MatchEvent[]>(
    fixture.played ? fixture.events : []
  );
  const [liveLineups, setLiveLineups] = useState<{
    home: Player[];
    away: Player[];
  }>(() => ({
    home: resolveMatchEligibleStarters(homeClub),
    away: resolveMatchEligibleStarters(awayClub),
  }));
  const [subCounts, setSubCounts] = useState<{ home: number; away: number }>({
    home: 0,
    away: 0,
  });
  const [penaltyHud, setPenaltyHud] = useState<{
    active: boolean;
    home: number;
    away: number;
    round: number;
    homeDots?: ('GOAL' | 'MISS')[];
    awayDots?: ('GOAL' | 'MISS')[];
  }>({ active: false, home: 0, away: 0, round: 0, homeDots: [], awayDots: [] });

  const [subModalOpen, setSubModalOpen] = useState(false);
  const [selectedSubOutId, setSelectedSubOutId] = useState<string | null>(null);
  const [subBroadcastOverlay, setSubBroadcastOverlay] = useState<{
    clubShort: string;
    primaryColor: string;
    outNum: number;
    outName: string;
    inNum: number;
    inName: string;
    phaseLabel: string;
  } | null>(null);
  const pendingManualSubRef = useRef<{
    side: 'HOME' | 'AWAY';
    outPlayerId: string;
    inPlayerId: string;
  } | null>(null);

  const tacticalSignalRef = useRef<{
    text: string;
    color: string;
  } | null>(null);

  useEffect(() => {
    setSimSpeed(settings.defaultSimSpeed);
  }, [settings.defaultSimSpeed]);

  // Crowd Ambience & Pre-Match Competition Anthem Audio Sync
  useEffect(() => {
    if (!isTabActive) {
      soundEngine.setCrowdAmbience(false);
      return;
    }
    const closenessBonus = Math.abs(score.home - score.away) <= 1 ? 0.16 : 0;
    const lateBonus = matchMinute >= 75 ? 0.24 : matchMinute >= 45 ? 0.1 : 0;
    const excitement = Math.min(1, 0.28 + closenessBonus + lateBonus);
    soundEngine.setCrowdAmbience(isPlaying && !fixture.played, excitement);
    return () => {
      soundEngine.setCrowdAmbience(false);
    };
  }, [isTabActive, isPlaying, fixture.played, matchMinute, score.home, score.away]);

  // Auto-pause clock when user navigates to Taktik or another tab mid-match (NEVER resets match!)
  useEffect(() => {
    if (!isTabActive && isPlaying) {
      setIsPlaying(false);
    }
  }, [isTabActive, isPlaying]);

  const propsRef = useRef({
    fixture,
    homeClub,
    awayClub,
    allFixtures,
    userClubId,
    humanClubIds,
    settings,
    isPlaying,
    simSpeed,
    weatherMode,
    keyHighlightsMode,
    showHeatmapOverlay,
    showPassingMapOverlay,
    showShotMapOverlay,
    attackFocus,
    cornerRoutine,
    gkDistribution,
    onCompleteMatchday,
  });
  propsRef.current = {
    fixture,
    homeClub,
    awayClub,
    allFixtures,
    userClubId,
    humanClubIds,
    settings,
    isPlaying,
    simSpeed,
    weatherMode,
    keyHighlightsMode,
    showHeatmapOverlay,
    showPassingMapOverlay,
    showShotMapOverlay,
    attackFocus,
    cornerRoutine,
    gkDistribution,
    onCompleteMatchday,
  };

  // Reset live match state ONLY when fixture.id or fixture.played changes (NEVER when homeClub/awayClub tactics change!)
  const prevFixtureKeyRef = useRef<string>(`${fixture.id}:${fixture.played}`);
  useEffect(() => {
    const nextKey = `${fixture.id}:${fixture.played}`;
    if (prevFixtureKeyRef.current === nextKey) {
      return;
    }
    const prevId = prevFixtureKeyRef.current.split(':')[0];
    const sameFixtureJustFinished = prevId === fixture.id && fixture.played;
    prevFixtureKeyRef.current = nextKey;

    const hc = propsRef.current.homeClub;
    const ac = propsRef.current.awayClub;
    setIsPlaying(false);

    // CRITICAL: When the current match JUST transitioned from unplayed -> played after Full-Time / Penalties,
    // preserve ALL live telemetry, passing counts, player ratings, momentum, shot map, and ET minute!
    if (sameFixtureJustFinished) {
      setScore({
        home: fixture.homeGoals,
        away: fixture.awayGoals,
      });
      setLiveStats(buildHydratedLiveStats(fixture));
      if (
        fixture.playerRatings &&
        Object.keys(fixture.playerRatings).length > 0
      ) {
        setLiveRatings((prev) => ({ ...prev, ...fixture.playerRatings }));
      }
      if (fixture.playerStats && Object.keys(fixture.playerStats).length > 0) {
        setLivePlayerStats((prev) => ({ ...prev, ...fixture.playerStats }));
      }
      if (fixture.events.length > 0) {
        setLiveEvents(fixture.events);
      }
      setBannerText(
        `FULL TIME · ${hc.shortName} ${fixture.homeGoals} - ${fixture.awayGoals} ${ac.shortName}`
      );
      return;
    }

    setWeatherMode(
      fixture.competition.startsWith('UCL') ? 'UCL_NIGHT' : 'DAY_SUNNY'
    );
    setLiveRatings(buildInitialMatchRatings(hc, ac, fixture));
    setLivePlayerStats((prev) =>
      sameFixtureJustFinished ||
      (fixture.played && Object.keys(prev).length > 0 && prevFixtureKeyRef.current.startsWith(`${fixture.id}:`))
        ? prev
        : buildInitialPlayerStats(hc, ac, fixture)
    );
    setMatchMinute(fixture.played ? 90 : 0);
    setStoppageDisplay('');
    setVarCheckBanner(null);
    setScore({
      home: fixture.played ? fixture.homeGoals : 0,
      away: fixture.played ? fixture.awayGoals : 0,
    });
    setLiveStats(buildHydratedLiveStats(fixture));
    setLiveEvents(fixture.played ? fixture.events : []);
    setShotMapList([]);
    setMomentumBins(
      Array.from({ length: 18 }, (_, i) =>
        fixture.played ? Math.round(Math.sin(i * 0.9) * 35) : 0
      )
    );

    const hSubEvs = fixture.played
      ? fixture.events.filter((e) => e.type === 'SUB' && e.teamId === hc.id)
      : [];
    const aSubEvs = fixture.played
      ? fixture.events.filter((e) => e.type === 'SUB' && e.teamId === ac.id)
      : [];

    const applyPlayedSubs = (club: Club, subEvs: MatchEvent[]): Player[] => {
      const line = [...resolveMatchEligibleStarters(club)];
      for (const ev of subEvs) {
        const outIdx = line.findIndex((p) => p.id === ev.secondaryPlayerId);
        const inP = club.players.find((p) => p.id === ev.playerId);
        if (outIdx >= 0 && inP) {
          line[outIdx] = { ...inP, assignedSlot: line[outIdx].assignedSlot };
        }
      }
      return line;
    };
    setLiveLineups({
      home: fixture.played
        ? applyPlayedSubs(hc, hSubEvs)
        : resolveMatchEligibleStarters(hc),
      away: fixture.played
        ? applyPlayedSubs(ac, aSubEvs)
        : resolveMatchEligibleStarters(ac),
    });
    setPenaltyHud({
      active: false,
      home: 0,
      away: 0,
      round: 0,
      homeDots: [],
      awayDots: [],
    });

    setSubCounts({
      home: Math.min(5, hSubEvs.length),
      away: Math.min(5, aSubEvs.length),
    });
    setBannerText(
      fixture.played
        ? `FULL TIME · ${hc.shortName} ${fixture.homeGoals} - ${fixture.awayGoals} ${ac.shortName}`
        : `SIAP KICK-OFF · ${fixture.stageLabel} (${hc.stadium})`
    );
  }, [
    fixture.id,
    fixture.played,
    fixture.competition,
    fixture.homeGoals,
    fixture.awayGoals,
    fixture.homePossession,
    fixture.homeShots,
    fixture.awayShots,
    fixture.homeShotsOnTarget,
    fixture.awayShotsOnTarget,
    fixture.homeDribbles,
    fixture.awayDribbles,
    fixture.homeTackles,
    fixture.awayTackles,
    fixture.homePassesAttempted,
    fixture.homePassesCompleted,
    fixture.awayPassesAttempted,
    fixture.awayPassesCompleted,
    fixture.homePassAccuracy,
    fixture.awayPassAccuracy,
    fixture.homeSaves,
    fixture.awaySaves,
    fixture.homeOffsides,
    fixture.awayOffsides,
    fixture.homeBigChances,
    fixture.awayBigChances,
    fixture.events,
    fixture.stageLabel,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Pre-allocated 140-particle ring buffer (Zero GC in rAF)
    const PARTICLE_CAP = 140;
    const particles: PooledParticle[] = Array.from(
      { length: PARTICLE_CAP },
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        color: '#10B981',
        size: 3,
      })
    );
    let particleCursor = 0;

    // Pre-allocated 16-point ball trail ring buffer (Zero GC in rAF)
    const TRAIL_CAP = 16;
    const ballTrail: TrailPoint[] = Array.from({ length: TRAIL_CAP }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
      alpha: 0,
    }));
    let trailTimer = 0;

    const spawnParticles = (
      x: number,
      y: number,
      count: number,
      color: string,
      speed = 90
    ) => {
      for (let i = 0; i < count; i++) {
        const p = particles[particleCursor];
        particleCursor = (particleCursor + 1) % PARTICLE_CAP;
        const angle = Math.random() * Math.PI * 2;
        const mag = (0.3 + Math.random() * 0.7) * speed;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(angle) * mag;
        p.vy = Math.sin(angle) * mag;
        p.life = 0;
        p.maxLife = 0.35 + Math.random() * 0.35;
        p.color = color;
        p.size = 2.4 + Math.random() * 2.8;
      }
    };

    const lerpAngle = (from: number, to: number, t: number): number => {
      let diff = ((to - from + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return from + diff * t;
    };

    const cloneActorPlayer = (p: Player): Player => ({
      ...p,
      abilities: { ...p.abilities },
      stats: { ...p.stats },
    });

    const buildActors = (): PitchActor[] => {
      const { homeClub: hc, awayClub: ac } = propsRef.current;
      const homeSlots = FORMATIONS[hc.tactics.formation] || FORMATIONS['4-3-3'];
      const awaySlots = FORMATIONS[ac.tactics.formation] || FORMATIONS['4-3-3'];
      const homeStarters = resolveMatchEligibleStarters(hc);
      const awayStarters = resolveMatchEligibleStarters(ac);

      const list: PitchActor[] = [];
      homeStarters.forEach((p, idx) => {
        const masterSlot = p.assignedSlot
          ? FM_MASTER_GRID[p.assignedSlot]
          : undefined;
        const s = homeSlots[idx] || homeSlots[0];
        const slotX = masterSlot ? masterSlot.pitchX : s.x;
        const slotY = masterSlot ? masterSlot.pitchY : s.y;
        const bx = idx === 0 ? 0.045 : 0.1 + slotX * 0.44;
        const by = 0.08 + slotY * 0.84;
        list.push({
          id: p.id,
          player: cloneActorPlayer(p),
          team: 'HOME',
          slotIndex: idx,
          baseX: bx,
          baseY: by,
          x: bx,
          y: by,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          angle: 0,
          runPhase: idx * 0.7,
          runTimer: 0.4 + (idx % 4) * 0.3,
          runOffsetX: 0,
          runOffsetY: 0,
          scaleX: 1,
          scaleY: 1,
          flashTimer: 0,
          aerialAction: 'NONE',
          aerialTimer: 0,
          diveDirY: 0,
          gkPunchTimer: 0,
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          goalsScored: 0,
          yellowCards: 0,
          sentOff: false,
          isCaptain: hc.tactics.captainId ? p.id === hc.tactics.captainId : idx === 2,
        });
      });

      awayStarters.forEach((p, idx) => {
        const masterSlot = p.assignedSlot
          ? FM_MASTER_GRID[p.assignedSlot]
          : undefined;
        const s = awaySlots[idx] || awaySlots[0];
        const slotX = masterSlot ? masterSlot.pitchX : s.x;
        const slotY = masterSlot ? masterSlot.pitchY : s.y;
        const mirroredX = idx === 0 ? 0.955 : 1 - (0.1 + slotX * 0.44);
        const mirroredY = 1 - (0.08 + slotY * 0.84);
        list.push({
          id: p.id,
          player: cloneActorPlayer(p),
          team: 'AWAY',
          slotIndex: idx,
          baseX: mirroredX,
          baseY: mirroredY,
          x: mirroredX,
          y: mirroredY,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          angle: Math.PI,
          runPhase: idx * 0.7,
          runTimer: 0.5 + (idx % 4) * 0.3,
          runOffsetX: 0,
          runOffsetY: 0,
          scaleX: 1,
          scaleY: 1,
          flashTimer: 0,
          aerialAction: 'NONE',
          aerialTimer: 0,
          diveDirY: 0,
          gkPunchTimer: 0,
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          goalsScored: 0,
          yellowCards: 0,
          sentOff: false,
          isCaptain: ac.tactics.captainId ? p.id === ac.tactics.captainId : idx === 2,
        });
      });
      return list;
    };

    let actors = buildActors();
    let currentFixtureKey = `${propsRef.current.fixture.id}:${propsRef.current.fixture.played}`;

    // Match Officials: Main Referee + 2 Touchline Assistant Referees (Linesmen) + 4th Official Board
    const officials = {
      referee: {
        x: 0.46,
        y: 0.38,
        vx: 0,
        vy: 0,
        angle: 0.4,
        runPhase: 0,
        whistleTimer: 0,
      },
      linesmanTop: {
        x: 0.72,
        y: -0.015,
        vx: 0,
        angle: Math.PI * 0.5,
        runPhase: 1.2,
        flagTimer: 0,
      },
      linesmanBottom: {
        x: 0.28,
        y: 1.015,
        vx: 0,
        angle: -Math.PI * 0.5,
        runPhase: 2.5,
        flagTimer: 0,
      },
      fourthBoard: {
        timer: 0,
        outNum: 0,
        inNum: 0,
        stoppageMin: 0,
        clubShort: '',
      },
    };

    // Animated Player Substitution State (syncs 2D tactical pitch animation + 3D touchline handoff + broadcast strip)
    const activeSubAnim = {
      active: false,
      team: 'HOME' as 'HOME' | 'AWAY',
      clubShort: '',
      primaryColor: '#1d4ed8',
      secondaryColor: '#ffffff',
      outId: '',
      inId: '',
      outPlayer: null as Player | null,
      inPlayer: null as Player | null,
      outNum: 0,
      inNum: 0,
      outName: '',
      inName: '',
      outStartX: 0.5,
      outStartY: 0.5,
      inTargetX: 0.5,
      inTargetY: 0.5,
      elapsed: 0,
      duration: 3.6,
      lastPhaseLabel: '',
    };

    const startSubstitutionAnimation = (params: {
      team: 'HOME' | 'AWAY';
      club: Club;
      primaryColor: string;
      secondaryColor: string;
      outPlayer: Player;
      inPlayer: Player;
      outStartX: number;
      outStartY: number;
      inTargetX: number;
      inTargetY: number;
    }) => {
      activeSubAnim.active = true;
      activeSubAnim.team = params.team;
      activeSubAnim.clubShort = params.club.shortName;
      activeSubAnim.primaryColor = params.primaryColor;
      activeSubAnim.secondaryColor = params.secondaryColor;
      activeSubAnim.outId = params.outPlayer.id;
      activeSubAnim.inId = params.inPlayer.id;
      activeSubAnim.outPlayer = params.outPlayer;
      activeSubAnim.inPlayer = params.inPlayer;
      activeSubAnim.outNum = params.outPlayer.number || 9;
      activeSubAnim.inNum = params.inPlayer.number || 14;
      activeSubAnim.outName = params.outPlayer.name;
      activeSubAnim.inName = params.inPlayer.name;
      activeSubAnim.outStartX = Math.max(0.06, Math.min(0.94, params.outStartX));
      activeSubAnim.outStartY = Math.max(0.08, Math.min(0.92, params.outStartY));
      activeSubAnim.inTargetX = Math.max(0.06, Math.min(0.94, params.inTargetX));
      activeSubAnim.inTargetY = Math.max(0.08, Math.min(0.92, params.inTargetY));
      activeSubAnim.elapsed = 0;
      activeSubAnim.duration = 3.6;
      activeSubAnim.lastPhaseLabel = 'KELUAR LAPANGAN';

      officials.fourthBoard = {
        timer: 3.6,
        outNum: activeSubAnim.outNum,
        inNum: activeSubAnim.inNum,
        stoppageMin: 0,
        clubShort: params.club.shortName,
      };
      setSubBroadcastOverlay({
        clubShort: params.club.shortName,
        primaryColor: params.primaryColor,
        outNum: activeSubAnim.outNum,
        outName: params.outPlayer.name,
        inNum: activeSubAnim.inNum,
        inName: params.inPlayer.name,
        phaseLabel: 'KELUAR LAPANGAN',
      });
    };

    // Simulation-Clock Rolling 3D Goal Replay Buffer (captures ~2.25s of true simulated buildup + shot + 0.28s net impact, even across 2D->3D transitions!)
    let simPlayClockSec = 0;
    let lastReplayRecClock = -1;
    let goalReplayRecElapsed = 0;
    let goalReplayFrozen = false;
    let goalReplayEnabledForGoal = true;
    const liveGoalReplayBuffer: GoalReplayFrame[] = [];
    let frozenGoalReplayBuffer: GoalReplayFrame[] = [];
    const pushGoalReplayFrame = (stampSec: number) => {
      liveGoalReplayBuffer.push({
        timestampSec: stampSec,
        ball: {
          x: ball.x * 105,
          y: ball.y * 68,
          z: ball.z * 2.4,
          vx: ball.vx * 105,
          vy: ball.vy * 68,
          vz: ball.vz,
          spinAngle: ball.spinAngle,
          carrierId: ball.carrierId,
          inFlight: ball.inFlight,
        },
        goalNetRipple: {
          side:
            netRippleLeft > 0.02
              ? 'LEFT'
              : netRippleRight > 0.02
                ? 'RIGHT'
                : null,
          timer: Math.max(netRippleLeft, netRippleRight),
          impactY: 1.25,
          impactZ:
            ((netRippleLeft > 0.02 ? netImpactYLeft : netImpactYRight) - 0.5) *
            6.5,
        },
        actors: actors
          .filter((a) => !a.sentOff)
          .map((a) => ({
            id: a.id,
            x: a.x * 105,
            y: a.y * 68,
            z: a.z * 2.2,
            vx: a.vx * 18,
            vy: a.vy * 18,
            facingX: Math.cos(a.angle),
            facingY: Math.sin(a.angle),
            stridePhase: a.runPhase,
            kickSwing:
              ball.shotShooterId === a.id && ball.shotActive
                ? 0.85
                : ball.lastPasserId === a.id && ball.passLineTimer > 0.15
                  ? 0.52
                  : a.flashTimer > 0
                    ? 0.45
                    : 0,
            gkDiveTimer:
              a.slotIndex === 0 && a.aerialAction === 'GK_DIVE' && a.aerialTimer > 0
                ? a.aerialTimer
                : 0,
            diveDirY: a.diveDirY,
            diveBallZ: ball.z * 2.4,
            gkPunchTimer: a.gkPunchTimer,
            slideTackleTimer: a.slideTackleTimer,
            knockedDownTimer: a.knockedDownTimer,
            aerialAction: a.aerialAction,
          })),
      });
      while (
        liveGoalReplayBuffer.length > 72 ||
        (liveGoalReplayBuffer.length > 16 &&
          stampSec - liveGoalReplayBuffer[0].timestampSec > 2.35)
      ) {
        liveGoalReplayBuffer.shift();
      }
    };

    // Set Piece State Machine (Sepak Pojok, Tendangan Bebas + Wall, & Penalti)
    const setPiece = {
      active: false,
      kind: 'CORNER' as SetPieceKind,
      attTeam: 'HOME' as 'HOME' | 'AWAY',
      phase: 'SETUP' as 'SETUP' | 'EXECUTE',
      timer: 0,
      ballX: 0.5,
      ballY: 0.5,
      kickerId: '',
    };

    // Smooth 2.5D Ball state with Magnus Curve, Multi-Bounce, Flank Crosses, Heading/Volley & Goal Celebration
    const ball = {
      x: 0.5,
      y: 0.5,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinAngle: 0,
      carrierId: actors[8]?.id || null,
      carryTouchesLeft: 3,
      firstTouchTimer: 0,
      lastTouchPhaseSign: 1,
      fromX: 0.5,
      fromY: 0.5,
      targetX: 0.5,
      targetY: 0.5,
      curveMag: 0,
      peakZ: 0.24,
      multiBounce: false,
      isLeadPass: false,
      isAerialCross: false,
      aerialMarkerId: '',
      inFlight: false,
      flightProgress: 0,
      flightDuration: 0.35,
      shotActive: false,
      isSetPieceShot: false,
      shotKind: 'NORMAL' as 'NORMAL' | 'HEADER' | 'VOLLEY' | 'CHIP' | 'SCREAMER',
      shotOutcome: 'NONE' as 'NONE' | 'GOAL' | 'SAVE' | 'MISS' | 'WOODWORK' | 'OWN_GOAL',
      shotShooterId: '',
      shotAttTeam: 'HOME' as 'HOME' | 'AWAY',
      shotMinute: 1,
      lastPasserId: '',
      lastPasserName: '',
      lastPassTeam: 'HOME' as 'HOME' | 'AWAY',
      lastTouchTeam: 'HOME' as 'HOME' | 'AWAY',
      goalResetTimer: 0,
      celebrationX: 0.88,
      celebrationY: 0.14,
      celebrationStyle: 'KNEE_SLIDE' as GoalCelebrationStyle,
      lastGoalScorerId: '',
      lastGoalScorerName: '',
      lastGoalScorerNumber: 9,
      lastGoalMinute: 1,
      lastGoalBadge: '⚽ GOOOL!',
      nextKickOffId: null as string | null,
      passLineTimer: 0,
      passFromX: 0.5,
      passFromY: 0.5,
      passToX: 0.5,
      passToY: 0.5,
      passCurveMag: 0,
      passColor: '#FACC15',
      offsidePending: null as null | {
        triggerAt: number;
        defTeam: 'HOME' | 'AWAY';
        x: number;
        y: number;
        offsideLineX: number;
        attackerName: string;
        attShort: string;
        defShort: string;
      },
      throwInPending: null as null | {
        team: 'HOME' | 'AWAY';
        x: number;
        y: number;
      },
    };

    let offsideFlash = { active: false, lineX: 0.5, timer: 0 };
    let varBannerTimer = 0;
    let netRippleLeft = 0;
    let netRippleRight = 0;
    let netImpactYLeft = 0.5;
    let netImpactYRight = 0.5;
    let woodworkImpact = {
      side: null as 'LEFT' | 'RIGHT' | null,
      timer: 0,
      impactZ: 0,
    };
    let simMinuteFloat = propsRef.current.fixture.played ? 90 : 0;
    let lastDisplayedMinute = Math.floor(simMinuteFloat);
    let actionCooldown = 0.45;
    let hitstopTimer = 0;
    let trauma = 0;
    let walkoutTimer = propsRef.current.fixture.played ? 0 : 1.15;
    let callout = { text: '', x: 0.5, y: 0.4, timer: 0, color: '#10B981' };

    const RAIN_CAP = 46;
    const rainDrops = Array.from({ length: RAIN_CAP }, (_, idx) => ({
      x: (idx * 0.023) % 1,
      y: (idx * 0.17) % 1,
      len: 12 + (idx % 4) * 3,
      speed: 0.85 + (idx % 3) * 0.2,
    }));

    const SNOW_CAP = 52;
    const snowFlakes = Array.from({ length: SNOW_CAP }, (_, idx) => ({
      x: (idx * 0.0193) % 1,
      y: (idx * 0.137) % 1,
      r: 1.5 + (idx % 3) * 0.75,
      speedY: 0.22 + (idx % 4) * 0.06,
      swayPhase: idx * 0.65,
    }));

    const TURF_MARK_CAP = 32;
    const turfMarks = Array.from({ length: TURF_MARK_CAP }, () => ({
      x: 0.5,
      y: 0.5,
      angle: 0,
      alpha: 0,
      isKneeSlide: false,
    }));
    let turfMarkIdx = 0;
    const spawnTurfMark = (x: number, y: number, angle: number, isKneeSlide = false) => {
      const tm = turfMarks[turfMarkIdx];
      turfMarkIdx = (turfMarkIdx + 1) % TURF_MARK_CAP;
      tm.x = x;
      tm.y = y;
      tm.angle = angle;
      tm.alpha = isKneeSlide ? 0.75 : 0.55;
      tm.isKneeSlide = isKneeSlide;
    };

    // Live Tactical Overlays: 12x8 Heatmap Grid, 11x11 Passing Matrix, & Shot Map Records
    const heatmapGrid = new Float32Array(12 * 8);
    const homePassPairs = new Float32Array(11 * 11);
    const awayPassPairs = new Float32Array(11 * 11);
    const shotRecords: ShotMapRecord[] = [];

    const matchState = {
      homeGoals: propsRef.current.fixture.played
        ? propsRef.current.fixture.homeGoals
        : 0,
      awayGoals: propsRef.current.fixture.played
        ? propsRef.current.fixture.awayGoals
        : 0,
      homePossTicks: 4,
      awayPossTicks: 4,
      homeShots: propsRef.current.fixture.played
        ? propsRef.current.fixture.homeShots
        : 0,
      awayShots: propsRef.current.fixture.played
        ? propsRef.current.fixture.awayShots
        : 0,
      homeShotsOT: propsRef.current.fixture.played
        ? propsRef.current.fixture.homeShotsOnTarget
        : 0,
      awayShotsOT: propsRef.current.fixture.played
        ? propsRef.current.fixture.awayShotsOnTarget
        : 0,
      homeDribbles: propsRef.current.fixture.played
        ? propsRef.current.fixture.homeDribbles
        : 0,
      awayDribbles: propsRef.current.fixture.played
        ? propsRef.current.fixture.awayDribbles
        : 0,
      homeTackles: propsRef.current.fixture.played
        ? propsRef.current.fixture.homeTackles
        : 0,
      awayTackles: propsRef.current.fixture.played
        ? propsRef.current.fixture.awayTackles
        : 0,
      homePassesAtt: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homePassesAttempted ?? 0)
        : 0,
      homePassesComp: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homePassesCompleted ?? 0)
        : 0,
      awayPassesAtt: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayPassesAttempted ?? 0)
        : 0,
      awayPassesComp: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayPassesCompleted ?? 0)
        : 0,
      homeSaves: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeSaves ??
            Math.max(
              0,
              propsRef.current.fixture.awayShotsOnTarget -
                propsRef.current.fixture.awayGoals
            ))
        : 0,
      awaySaves: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awaySaves ??
            Math.max(
              0,
              propsRef.current.fixture.homeShotsOnTarget -
                propsRef.current.fixture.homeGoals
            ))
        : 0,
      homeOffsides: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeOffsides ?? 0)
        : 0,
      awayOffsides: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayOffsides ?? 0)
        : 0,
      homeBigChances: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeBigChances ??
            Math.max(1, propsRef.current.fixture.homeGoals + 1))
        : 0,
      awayBigChances: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayBigChances ??
            Math.max(1, propsRef.current.fixture.awayGoals + 1))
        : 0,
      homeFouls: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeFouls ?? 0)
        : 0,
      awayFouls: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayFouls ?? 0)
        : 0,
      homeCorners: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeCorners ?? 0)
        : 0,
      awayCorners: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayCorners ?? 0)
        : 0,
      homeYellowCards: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeYellowCards ?? 0)
        : 0,
      awayYellowCards: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayYellowCards ?? 0)
        : 0,
      homeRedCards: propsRef.current.fixture.played
        ? (propsRef.current.fixture.homeRedCards ?? 0)
        : 0,
      awayRedCards: propsRef.current.fixture.played
        ? (propsRef.current.fixture.awayRedCards ?? 0)
        : 0,
      firstHalfStoppage: 2,
      secondHalfStoppage: 3,
      momentumBins: new Array(18).fill(0) as number[],
      events: propsRef.current.fixture.played
        ? [...propsRef.current.fixture.events]
        : ([] as MatchEvent[]),
      ratings: buildInitialMatchRatings(
        propsRef.current.homeClub,
        propsRef.current.awayClub,
        propsRef.current.fixture
      ),
      playerStats: {} as Record<string, PlayerLiveMatchTelemetry>,
      halfTimeTriggered: propsRef.current.fixture.played,
      extraTimeTriggered: false,
      finishedTriggered: propsRef.current.fixture.played,
      homeSubsUsed: 0,
      awaySubsUsed: 0,
      homeSubOutIds: new Set<string>(),
      awaySubOutIds: new Set<string>(),
      homeSubInIds: new Set<string>(),
      awaySubInIds: new Set<string>(),
      lastSubWindowIdx: -1,
      yellowCountBlock: 0,
      penaltyShootout: {
        active: false,
        done: false,
        turn: 0,
        homeScore: 0,
        awayScore: 0,
        timer: 0,
        phase: 'READY' as 'READY' | 'KICKING',
        curTakerTeam: 'HOME' as 'HOME' | 'AWAY',
        curTakerId: '',
        homeDots: [] as ('GOAL' | 'MISS')[],
        awayDots: [] as ('GOAL' | 'MISS')[],
      },
    };

    // NPC coaching evaluation cache (prevents 60-FPS flip-flopping; re-evaluates every 2.5 mins or on key events)
    let cachedNpcHomePlan: NpcManagerTacticalPlan | null = null;
    let cachedNpcAwayPlan: NpcManagerTacticalPlan | null = null;
    let nextNpcEvalMinute = -1;
    let lastNpcEvalScoreSig = '';
    let lastNpcEvalRedSig = '';
    let lastUserTacticSig = '';
    let lastEmergencySubMinute = -10;
    let handledEmergencyRedsHome = 0;
    let handledEmergencyRedsAway = 0;

    const bumpPlayerRating = (playerId: string, delta: number) => {
      const cur = matchState.ratings[playerId] ?? 6.8;
      matchState.ratings[playerId] = Number(
        Math.max(5.5, Math.min(10.0, cur + delta)).toFixed(1)
      );
    };

    const recordPlayerStat = (
      playerId: string,
      field: keyof PlayerLiveMatchTelemetry,
      delta = 1
    ) => {
      if (!playerId) return;
      const cur = matchState.playerStats[playerId] || {
        goals: 0,
        assists: 0,
        shots: 0,
        passesAtt: 0,
        passesComp: 0,
        tackles: 0,
        saves: 0,
      };
      cur[field] += delta;
      if (cur.passesComp > cur.passesAtt) {
        cur.passesAtt = cur.passesComp;
      }
      matchState.playerStats[playerId] = cur;
    };

    let lastLiveStatsSyncTime = 0;
    const syncLiveStatsToUi = () => {
      lastLiveStatsSyncTime = performance.now();
      const snap = computeLiveMatchStatsSnapshot(matchState);
      matchState.homePassesAtt = snap.homePassesAtt;
      matchState.awayPassesAtt = snap.awayPassesAtt;
      setLiveStats(snap);
    };

    const resetActorsForKickoff = (kickoffTeam: 'HOME' | 'AWAY') => {
      for (const a of actors) {
        if (a.slotIndex === 0) {
          a.x = a.team === 'HOME' ? 0.042 : 0.958;
          a.y = 0.5;
        } else {
          a.x =
            a.team === 'HOME'
              ? Math.min(0.47, Math.max(0.11, a.baseX * 0.72 + 0.04))
              : Math.max(0.53, Math.min(0.89, 1 - ((1 - a.baseX) * 0.72 + 0.04)));
          a.y = a.baseY;
        }
        a.vx = 0;
        a.vy = 0;
        a.z = 0;
        a.vz = 0;
        a.runOffsetX = 0;
        a.runOffsetY = 0;
      }
      const koSt =
        actors.find((a) => a.team === kickoffTeam && a.slotIndex === 9 && !a.sentOff) ||
        actors.find((a) => a.team === kickoffTeam && a.slotIndex > 0 && !a.sentOff) ||
        actors[0];
      if (koSt) {
        koSt.x = kickoffTeam === 'HOME' ? 0.485 : 0.515;
        koSt.y = 0.5;
        ball.carrierId = koSt.id;
      }
      ball.lastTouchTeam = kickoffTeam;
      ball.lastPassTeam = kickoffTeam;
      ball.x = 0.5;
      ball.y = 0.5;
      ball.z = 0;
      ball.vz = 0;
      ball.inFlight = false;
      ball.shotActive = false;
      ball.isSetPieceShot = false;
      ball.lastPasserId = '';
      ball.lastPasserName = '';
      ball.carryTouchesLeft = 2;
      setPiece.active = false;
    };

    // Initiate Set Piece Formation (Corner, Free Kick with Wall, or Penalty)
    const initiateSetPiece = (
      kind: SetPieceKind,
      attTeam: 'HOME' | 'AWAY',
      bx: number,
      by: number
    ) => {
      const { homeClub: hc, awayClub: ac } = propsRef.current;
      const attClub = attTeam === 'HOME' ? hc : ac;
      const layout = computeSetPiecePositions(kind, attTeam, bx, by);
      const attOutfieldActors = actors.filter(
        (a) => a.team === attTeam && a.slotIndex > 0 && !a.sentOff
      );
      const attOutfieldPlayers = attOutfieldActors.map((a) => a.player);
      const chosenSpecialistPlayer =
        attOutfieldPlayers.length > 0
          ? kind === 'PENALTY'
            ? pickPenaltyTaker(
                attOutfieldPlayers,
                attClub.tactics.penaltyTakerId || attClub.tactics.freeKickTakerId
              )
            : kind === 'FREE_KICK'
              ? pickFreeKickTaker(
                  attOutfieldPlayers,
                  attClub.tactics.freeKickTakerId
                )
              : kind === 'CORNER'
                ? pickCornerTaker(
                    attOutfieldPlayers,
                    attClub.tactics.cornerTakerId,
                    attClub.tactics.playmakerId
                  )
                : null
          : null;
      const kickerActor =
        (chosenSpecialistPlayer
          ? attOutfieldActors.find(
              (a) => a.player.id === chosenSpecialistPlayer.id
            )
          : null) ||
        actors.find(
          (a) => a.team === attTeam && a.slotIndex === layout.kickerSlotIndex && !a.sentOff
        ) ||
        actors.find((a) => a.team === attTeam && a.slotIndex === 9 && !a.sentOff) ||
        actors.find((a) => a.team === attTeam && !a.sentOff)!;

      setPiece.active = true;
      setPiece.kind = kind;
      setPiece.attTeam = attTeam;
      setPiece.phase = 'SETUP';
      setPiece.timer = kind === 'PENALTY' ? 0.18 : 0.45;
      setPiece.ballX = bx;
      setPiece.ballY = by;
      setPiece.kickerId = kickerActor.id;

      if (kind === 'PENALTY') {
        for (const a of actors) {
          if (a.sentOff) continue;
          const slotList = a.team === 'HOME' ? layout.homeSlots : layout.awaySlots;
          const slot = slotList[a.slotIndex];
          if (slot) {
            a.x = slot.x;
            a.y = slot.y;
          }
          a.vx = 0;
          a.vy = 0;
          a.z = 0;
          a.vz = 0;
          a.runOffsetX = 0;
          a.runOffsetY = 0;
          a.angle = a.team === 'HOME' ? 0 : Math.PI;
        }
        kickerActor.x = bx + (attTeam === 'HOME' ? -0.015 : 0.015);
        kickerActor.y = by;
        kickerActor.angle = attTeam === 'HOME' ? 0 : Math.PI;
        const penDefGk = actors.find(
          (a) => a.team !== attTeam && a.slotIndex === 0 && !a.sentOff
        );
        if (penDefGk) {
          penDefGk.x = attTeam === 'HOME' ? 0.985 : 0.015;
          penDefGk.y = 0.5;
          penDefGk.vx = 0;
          penDefGk.vy = 0;
          penDefGk.angle = attTeam === 'HOME' ? Math.PI : 0;
        }
      }

      // Clear any lingering aerial jump or GK dive timers so no player freezes mid-air at a dead ball
      for (const a of actors) {
        a.aerialAction = 'NONE';
        a.aerialTimer = 0;
        a.diveDirY = 0;
        a.z = 0;
        a.vz = 0;
      }

      ball.inFlight = false;
      ball.shotActive = false;
      ball.carrierId = kickerActor.id;
      ball.lastTouchTeam = attTeam;
      ball.x = bx;
      ball.y = by;
      ball.z = 0;

      officials.referee.whistleTimer = 0.9;
      if (by < 0.5) officials.linesmanTop.flagTimer = kind === 'OFFSIDE' || kind === 'THROW_IN' ? 1.5 : 1.1;
      else officials.linesmanBottom.flagTimer = kind === 'OFFSIDE' || kind === 'THROW_IN' ? 1.5 : 1.1;
      soundEngine.playWhistle(false);

      const minNow = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
      const label =
        kind === 'CORNER'
          ? '🚩 SEPAK POJOK'
          : kind === 'FREE_KICK'
            ? '🧱 TENDANGAN BEBAS'
            : kind === 'PENALTY'
              ? '🎯 PENALTI'
              : kind === 'GOAL_KICK'
                ? '🧤 TENDANGAN GAWANG'
                : kind === 'THROW_IN'
                  ? '✋ LEMPARAN KE DALAM'
                  : '🚩 OFFSIDE';
      if (kind !== 'OFFSIDE') {
        setBannerText(
          `${minNow}' ${label} (${attClub.shortName}) — ${kickerActor.player.name} bersiap mengambil ${kind === 'THROW_IN' ? 'lemparan ke dalam' : kind === 'GOAL_KICK' ? 'tendangan gawang' : 'bola mati'}!`
        );
      }
      if (kind === 'PENALTY') {
        soundEngine.speakCommentary(
          `Penalti untuk ${attClub.name}! ${kickerActor.player.name} maju menghadapi kiper!`,
          true
        );
      }
      if (kind === 'FREE_KICK' || kind === 'PENALTY') {
        if (attTeam === 'HOME') matchState.awayFouls++;
        else matchState.homeFouls++;
      } else if (kind === 'CORNER') {
        if (attTeam === 'HOME') matchState.homeCorners++;
        else matchState.awayCorners++;
      }
      syncLiveStatsToUi();

      callout = {
        text: `${label} · ${attClub.shortName}`,
        x: Math.max(0.18, Math.min(0.82, bx)),
        y: Math.max(0.18, Math.min(0.82, by)),
        timer: 1.35,
        color:
          kind === 'PENALTY' || kind === 'OFFSIDE'
            ? '#EF4444'
            : kind === 'FREE_KICK' || kind === 'THROW_IN'
              ? '#38BDF8'
              : kind === 'GOAL_KICK'
                ? '#10B981'
                : '#FACC15',
      };
    };

    const syncCanvasSize = () => {
      const cw = canvas.clientWidth || canvas.getBoundingClientRect().width;
      const ch = canvas.clientHeight || canvas.getBoundingClientRect().height;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (
        canvas.width !== Math.floor(cw * dpr) ||
        canvas.height !== Math.floor(ch * dpr)
      ) {
        canvas.width = Math.max(340, Math.floor(cw * dpr));
        canvas.height = Math.max(210, Math.floor(ch * dpr));
      }
    };
    syncCanvasSize();
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(canvas);

    const handleCanvasClick = (ev: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const rawU = (ev.clientX - rect.left) / Math.max(1, rect.width);
      const rawV = (ev.clientY - rect.top) / Math.max(1, rect.height);
      const normX = isRotatedPortraitRef.current ? rawV : rawU;
      const normY = isRotatedPortraitRef.current ? 1 - rawU : rawV;

      const padX = 0.032;
      const topPad = 0.058;
      const bottomPad = 0.082;
      const px = (normX - padX) / (1 - padX * 2);
      const py = (normY - topPad) / (1 - topPad - bottomPad);

      let closest: PitchActor | null = null;
      let minDist = 0.065;
      for (const a of actors) {
        if (a.sentOff) continue;
        const d = Math.hypot(a.x - px, a.y - py);
        if (d < minDist) {
          minDist = d;
          closest = a;
        }
      }
      if (closest) {
        soundEngine.playUiClick(1.15);
        setSelectedPlayer(closest.player);
      }
    };
    canvas.addEventListener('click', handleCanvasClick);

    let frameId = 0;
    let lastTime = performance.now();

    const tick = () => {
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      const wallDt = Math.min(Math.max(rawDt, 0), 0.08);
      lastTime = now;

      const {
        fixture: curFix,
        homeClub: rawHc,
        awayClub: rawAc,
        allFixtures: curAllFixtures,
        userClubId: uId,
        isPlaying: activePlay,
        simSpeed: speedMult,
      } = propsRef.current;

      const curMinuteInt = Math.floor(simMinuteFloat);
      const syncActorConditions = (club: Club, side: 'HOME' | 'AWAY'): Club => {
        const condMap = new Map<string, number>();
        for (const a of actors) {
          if (a.team === side && !a.sentOff) condMap.set(a.id, a.player.condition);
        }
        if (condMap.size === 0) return club;
        return {
          ...club,
          players: club.players.map((p) =>
            condMap.has(p.id) ? { ...p, condition: condMap.get(p.id)! } : p
          ),
        };
      };
      const humanIds = propsRef.current.humanClubIds;
      const isHomeHuman =
        humanIds && humanIds.length > 0
          ? humanIds.includes(rawHc.id)
          : uId === rawHc.id;
      const isAwayHuman =
        humanIds && humanIds.length > 0
          ? humanIds.includes(rawAc.id)
          : uId === rawAc.id;
      const hcWithCond = isHomeHuman ? rawHc : syncActorConditions(rawHc, 'HOME');
      const acWithCond = isAwayHuman ? rawAc : syncActorConditions(rawAc, 'AWAY');

      const scoreSigNow = `${matchState.homeGoals}:${matchState.awayGoals}`;
      const redSigNow = `${matchState.homeRedCards}:${matchState.awayRedCards}`;
      const userSideClub = uId === rawHc.id ? rawHc : rawAc;
      const userTacticSigNow = `${userSideClub.tactics.formation}:${userSideClub.tactics.mentality}:${userSideClub.tactics.pressing}:${userSideClub.tactics.passingStyle}:${userSideClub.tactics.defensiveLine}:${userSideClub.tactics.width}:${userSideClub.tactics.tempo}`;
      const needsNpcReeval =
        (!isHomeHuman && !cachedNpcHomePlan) ||
        (!isAwayHuman && !cachedNpcAwayPlan) ||
        simMinuteFloat >= nextNpcEvalMinute ||
        scoreSigNow !== lastNpcEvalScoreSig ||
        redSigNow !== lastNpcEvalRedSig ||
        userTacticSigNow !== lastUserTacticSig;

      if (needsNpcReeval) {
        nextNpcEvalMinute = simMinuteFloat + 2.5;
        lastNpcEvalScoreSig = scoreSigNow;
        lastNpcEvalRedSig = redSigNow;
        lastUserTacticSig = userTacticSigNow;

        if (!isHomeHuman) {
          cachedNpcHomePlan = evaluateNpcManagerTactics({
            npcClub: hcWithCond,
            opponentClub: rawAc,
            fixture: curFix,
            matchMinute: curMinuteInt,
            npcGoals: matchState.homeGoals,
            opponentGoals: matchState.awayGoals,
            npcRedCards: matchState.homeRedCards,
            opponentRedCards: matchState.awayRedCards,
            previousFixtures: curAllFixtures,
          });
        }
        if (!isAwayHuman) {
          cachedNpcAwayPlan = evaluateNpcManagerTactics({
            npcClub: acWithCond,
            opponentClub: rawHc,
            fixture: curFix,
            matchMinute: curMinuteInt,
            npcGoals: matchState.awayGoals,
            opponentGoals: matchState.homeGoals,
            npcRedCards: matchState.awayRedCards,
            opponentRedCards: matchState.homeRedCards,
            previousFixtures: curAllFixtures,
          });
        }
      }

      const hc: Club =
        isHomeHuman || !cachedNpcHomePlan
          ? rawHc
          : {
              ...hcWithCond,
              tactics: cachedNpcHomePlan.tactics,
            };
      const ac: Club =
        isAwayHuman || !cachedNpcAwayPlan
          ? rawAc
          : {
              ...acWithCond,
              tactics: cachedNpcAwayPlan.tactics,
            };

      const nextFixtureKey = `${curFix.id}:${curFix.played}`;
      if (nextFixtureKey !== currentFixtureKey) {
        const prevFixId = currentFixtureKey.split(':')[0];
        const rAFSameFixtureFinished =
          prevFixId === curFix.id && curFix.played && simMinuteFloat > 0;
        currentFixtureKey = nextFixtureKey;
        if (rAFSameFixtureFinished) {
          matchState.finishedTriggered = true;
          matchState.halfTimeTriggered = true;
        } else {
          actors = buildActors();
          cachedNpcHomePlan = null;
          cachedNpcAwayPlan = null;
          nextNpcEvalMinute = -1;
          lastNpcEvalScoreSig = '';
          lastNpcEvalRedSig = '';
          lastUserTacticSig = '';
          lastEmergencySubMinute = -10;
          handledEmergencyRedsHome = 0;
          handledEmergencyRedsAway = 0;
          simMinuteFloat = curFix.played ? 90 : 0;
          lastDisplayedMinute = Math.floor(simMinuteFloat);
          walkoutTimer = curFix.played ? 0 : 1.15;
          heatmapGrid.fill(0);
          homePassPairs.fill(0);
          awayPassPairs.fill(0);
          shotRecords.length = 0;
          setShotMapList([]);
          setSecondHalfFlipped(false);
          setStoppageDisplay('');
          setVarCheckBanner(null);
          matchState.homeGoals = curFix.played ? curFix.homeGoals : 0;
          matchState.awayGoals = curFix.played ? curFix.awayGoals : 0;
          matchState.homePossTicks = 4;
          matchState.awayPossTicks = 4;
          matchState.homeShots = curFix.played ? curFix.homeShots : 0;
          matchState.awayShots = curFix.played ? curFix.awayShots : 0;
          matchState.homeShotsOT = curFix.played ? curFix.homeShotsOnTarget : 0;
          matchState.awayShotsOT = curFix.played ? curFix.awayShotsOnTarget : 0;
          matchState.homeDribbles = curFix.played ? curFix.homeDribbles : 0;
          matchState.awayDribbles = curFix.played ? curFix.awayDribbles : 0;
          matchState.homeTackles = curFix.played ? curFix.homeTackles : 0;
          matchState.awayTackles = curFix.played ? curFix.awayTackles : 0;
          matchState.homePassesAtt = curFix.played
            ? (curFix.homePassesAttempted ?? 0)
            : 0;
          matchState.homePassesComp = curFix.played
            ? (curFix.homePassesCompleted ?? 0)
            : 0;
          matchState.awayPassesAtt = curFix.played
            ? (curFix.awayPassesAttempted ?? 0)
            : 0;
          matchState.awayPassesComp = curFix.played
            ? (curFix.awayPassesCompleted ?? 0)
            : 0;
          matchState.homeSaves = curFix.played
            ? (curFix.homeSaves ??
                Math.max(0, curFix.awayShotsOnTarget - curFix.awayGoals))
            : 0;
          matchState.awaySaves = curFix.played
            ? (curFix.awaySaves ??
                Math.max(0, curFix.homeShotsOnTarget - curFix.homeGoals))
            : 0;
          matchState.homeOffsides = curFix.played
            ? (curFix.homeOffsides ?? 0)
            : 0;
          matchState.awayOffsides = curFix.played
            ? (curFix.awayOffsides ?? 0)
            : 0;
          matchState.homeBigChances = curFix.played
            ? (curFix.homeBigChances ?? Math.max(1, curFix.homeGoals + 1))
            : 0;
          matchState.awayBigChances = curFix.played
            ? (curFix.awayBigChances ?? Math.max(1, curFix.awayGoals + 1))
            : 0;
          matchState.homeFouls = curFix.played ? (curFix.homeFouls ?? 0) : 0;
          matchState.awayFouls = curFix.played ? (curFix.awayFouls ?? 0) : 0;
          matchState.homeCorners = curFix.played ? (curFix.homeCorners ?? 0) : 0;
          matchState.awayCorners = curFix.played ? (curFix.awayCorners ?? 0) : 0;
          matchState.homeYellowCards = curFix.played
            ? (curFix.homeYellowCards ?? 0)
            : 0;
          matchState.awayYellowCards = curFix.played
            ? (curFix.awayYellowCards ?? 0)
            : 0;
          matchState.homeRedCards = curFix.played
            ? (curFix.homeRedCards ?? 0)
            : 0;
          matchState.awayRedCards = curFix.played
            ? (curFix.awayRedCards ?? 0)
            : 0;
          matchState.momentumBins = new Array(18).fill(0);
          setMomentumBins(new Array(18).fill(0));
          matchState.events = curFix.played ? [...curFix.events] : [];
          matchState.ratings = buildInitialMatchRatings(hc, ac, curFix);
          matchState.playerStats = {};
          matchState.halfTimeTriggered = curFix.played;
          matchState.extraTimeTriggered = false;
          matchState.finishedTriggered = curFix.played;
          matchState.homeSubsUsed = 0;
          matchState.awaySubsUsed = 0;
          matchState.homeSubOutIds = new Set<string>();
          matchState.awaySubOutIds = new Set<string>();
          matchState.homeSubInIds = new Set<string>();
          matchState.awaySubInIds = new Set<string>();
          matchState.lastSubWindowIdx = -1;
          matchState.penaltyShootout = {
            active: false,
            done: false,
            turn: 0,
            homeScore: 0,
            awayScore: 0,
            timer: 0,
            phase: 'READY',
            curTakerTeam: 'HOME',
            curTakerId: '',
            homeDots: [],
            awayDots: [],
          };
          setPiece.active = false;
          ball.x = 0.5;
          ball.y = 0.5;
          ball.z = 0;
          ball.vz = 0;
          ball.inFlight = false;
          ball.shotActive = false;
          ball.isSetPieceShot = false;
          ball.lastPasserId = '';
          ball.lastPasserName = '';
          ball.goalResetTimer = 0;
          ball.offsidePending = null;
          ball.throwInPending = null;
          offsideFlash.active = false;
          offsideFlash.timer = 0;
          activeSubAnim.active = false;
          activeSubAnim.elapsed = 0;
          setSubBroadcastOverlay(null);
          ball.carrierId = actors[8]?.id || null;
          ball.carryTouchesLeft = 3;
          for (let i = 0; i < TRAIL_CAP; i++) ballTrail[i].alpha = 0;
          for (let i = 0; i < TURF_MARK_CAP; i++) turfMarks[i].alpha = 0;
        }
      }

      // Update dynamic formation & 20-Position Master Grid slots or Set Piece positions
      const homeSlots = FORMATIONS[hc.tactics.formation] || FORMATIONS['4-3-3'];
      const awaySlots = FORMATIONS[ac.tactics.formation] || FORMATIONS['4-3-3'];
      const homeStarters = resolveMatchEligibleStarters(hc);
      const awayStarters = resolveMatchEligibleStarters(ac);

      if (tacticalSignalRef.current) {
        const sig = tacticalSignalRef.current;
        tacticalSignalRef.current = null;
        callout = {
          text: sig.text,
          x: 0.5,
          y: 0.2,
          timer: 1.5,
          color: sig.color,
        };
      }

      const spLayout = setPiece.active
        ? computeSetPiecePositions(
            setPiece.kind,
            setPiece.attTeam,
            setPiece.ballX,
            setPiece.ballY
          )
        : null;

      if (spLayout && setPiece.active) {
        const attSlots =
          setPiece.attTeam === 'HOME' ? spLayout.homeSlots : spLayout.awaySlots;
        const attClubNow = setPiece.attTeam === 'HOME' ? hc : ac;
        const kickerAct = actors.find(
          (a) => a.team === setPiece.attTeam && a.id === setPiece.kickerId
        );
        if (
          kickerAct &&
          kickerAct.slotIndex !== spLayout.kickerSlotIndex &&
          attSlots[kickerAct.slotIndex] &&
          attSlots[spLayout.kickerSlotIndex]
        ) {
          const tmp = attSlots[kickerAct.slotIndex];
          attSlots[kickerAct.slotIndex] = attSlots[spLayout.kickerSlotIndex];
          attSlots[spLayout.kickerSlotIndex] = tmp;
        }
        if (
          (setPiece.kind === 'CORNER' || setPiece.kind === 'FREE_KICK') &&
          attClubNow.tactics.targetManId
        ) {
          const tmAct = actors.find(
            (a) =>
              a.team === setPiece.attTeam &&
              !a.sentOff &&
              a.id !== setPiece.kickerId &&
              a.player.id === attClubNow.tactics.targetManId
          );
          if (
            tmAct &&
            tmAct.slotIndex !== 9 &&
            (!kickerAct || kickerAct.slotIndex !== 9) &&
            attSlots[tmAct.slotIndex] &&
            attSlots[9]
          ) {
            const tmp = attSlots[tmAct.slotIndex];
            attSlots[tmAct.slotIndex] = attSlots[9];
            attSlots[9] = tmp;
          }
        }
      }

      const homeFormationShifted = hc.tactics.formation !== rawHc.tactics.formation;
      const awayFormationShifted = ac.tactics.formation !== rawAc.tactics.formation;

      // Process User Quick-Sub Modal Request Immediately (works even when paused so manager sees smooth live animation!)
      if (pendingManualSubRef.current && !curFix.played && !matchState.finishedTriggered) {
        const req = pendingManualSubRef.current;
        pendingManualSubRef.current = null;
        const side = req.side;
        const club = side === 'HOME' ? hc : ac;
        const subsUsed = side === 'HOME' ? matchState.homeSubsUsed : matchState.awaySubsUsed;
        const subOutSet = side === 'HOME' ? matchState.homeSubOutIds : matchState.awaySubOutIds;
        const subInSet = side === 'HOME' ? matchState.homeSubInIds : matchState.awaySubInIds;
        const targetActor = actors.find((a) => a.team === side && !a.sentOff && a.id === req.outPlayerId);
        const rawInPlayer = club.players.find((p) => p.id === req.inPlayerId);
        if (subsUsed < 5 && targetActor && rawInPlayer && !subOutSet.has(req.inPlayerId)) {
          const outPlayerSnap = cloneActorPlayer(targetActor.player);
          const outStartX = targetActor.x;
          const outStartY = targetActor.y;
          const inTargetX = targetActor.baseX;
          const inTargetY = targetActor.baseY;
          const incomingActorPlayer = cloneActorPlayer(rawInPlayer);
          incomingActorPlayer.assignedSlot = targetActor.player.assignedSlot;
          incomingActorPlayer.condition = Math.max(88, incomingActorPlayer.condition);

          if (ball.carrierId === targetActor.id) {
            ball.carrierId = incomingActorPlayer.id;
          }
          subOutSet.add(outPlayerSnap.id);
          subInSet.add(incomingActorPlayer.id);
          targetActor.id = incomingActorPlayer.id;
          targetActor.player = incomingActorPlayer;
          targetActor.flashTimer = 0.7;
          targetActor.x = inTargetX;
          targetActor.y = inTargetY;
          matchState.ratings[incomingActorPlayer.id] = 6.7;

          if (side === 'HOME') matchState.homeSubsUsed++;
          else matchState.awaySubsUsed++;
          const usedNow = side === 'HOME' ? matchState.homeSubsUsed : matchState.awaySubsUsed;
          const subMinuteInt = Math.max(1, Math.min(120, Math.round(simMinuteFloat || 1)));
          const awayKitColorsNow = resolveAwayKitDisplayColors(hc, ac);

          startSubstitutionAnimation({
            team: side,
            club,
            primaryColor: side === 'HOME' ? hc.primaryColor : awayKitColorsNow.primary,
            secondaryColor: side === 'HOME' ? hc.secondaryColor : awayKitColorsNow.secondary,
            outPlayer: outPlayerSnap,
            inPlayer: incomingActorPlayer,
            outStartX,
            outStartY,
            inTargetX,
            inTargetY,
          });

          matchState.events.push({
            minute: subMinuteInt,
            type: 'SUB',
            teamId: club.id,
            playerId: incomingActorPlayer.id,
            playerName: incomingActorPlayer.name,
            secondaryPlayerId: outPlayerSnap.id,
            secondaryPlayerName: outPlayerSnap.name,
            description: `🔄 Ganti Pemain ${club.shortName} (${usedNow}/5): ${incomingActorPlayer.name} (#${incomingActorPlayer.number}) masuk menggantikan ${outPlayerSnap.name} (#${outPlayerSnap.number})`,
          });
          setLiveEvents([...matchState.events]);
          setSubCounts({
            home: matchState.homeSubsUsed,
            away: matchState.awaySubsUsed,
          });
          setLiveLineups({
            home: actors.filter((a) => a.team === 'HOME').map((a) => cloneActorPlayer(a.player)),
            away: actors.filter((a) => a.team === 'AWAY').map((a) => cloneActorPlayer(a.player)),
          });
          callout = {
            text: `🔄 SUB ${club.shortName}: #${outPlayerSnap.number} OUT → #${incomingActorPlayer.number} ${getDisplayShortName(incomingActorPlayer.name)} IN`,
            x: 0.5,
            y: 0.24,
            timer: 2.0,
            color: '#38BDF8',
          };
          setBannerText(
            `${subMinuteInt}' 🔄 PERGANTIAN PEMAIN ${club.shortName} (${usedNow}/5): #${incomingActorPlayer.number} ${incomingActorPlayer.name} masuk menggantikan #${outPlayerSnap.number} ${outPlayerSnap.name}`
          );
          soundEngine.playWhistle(false);
        }
      }

      const prevHomeOnPitchIds = new Set(
        actors.filter((a) => a.team === 'HOME' && !a.sentOff).map((a) => a.id)
      );
      const prevAwayOnPitchIds = new Set(
        actors.filter((a) => a.team === 'AWAY' && !a.sentOff).map((a) => a.id)
      );
      const awayKitColorsForSub = resolveAwayKitDisplayColors(hc, ac);

      actors.forEach((a) => {
        if (a.team === 'HOME') {
          const isSubActor = matchState.homeSubInIds.has(a.id);
          if (!isSubActor) {
            const nextP = homeStarters[a.slotIndex] || a.player;
            if (nextP.id !== a.id) {
              const outPlayerSnap = cloneActorPlayer(a.player);
              const outStartX = a.x;
              const outStartY = a.y;
              const isFreshBenchSub =
                simMinuteFloat > 0.2 &&
                !curFix.played &&
                !prevHomeOnPitchIds.has(nextP.id);
              if (ball.carrierId === a.id) ball.carrierId = nextP.id;
              a.id = nextP.id;
              a.player = cloneActorPlayer(nextP);
              if (isFreshBenchSub) {
                matchState.homeSubOutIds.add(outPlayerSnap.id);
                matchState.homeSubInIds.add(nextP.id);
                matchState.homeSubsUsed = Math.min(5, matchState.homeSubsUsed + 1);
                startSubstitutionAnimation({
                  team: 'HOME',
                  club: hc,
                  primaryColor: hc.primaryColor,
                  secondaryColor: hc.secondaryColor,
                  outPlayer: outPlayerSnap,
                  inPlayer: a.player,
                  outStartX,
                  outStartY,
                  inTargetX: a.baseX,
                  inTargetY: a.baseY,
                });
                setSubCounts({
                  home: matchState.homeSubsUsed,
                  away: matchState.awaySubsUsed,
                });
              }
            } else {
              a.player.assignedSlot = nextP.assignedSlot;
            }
          }
          a.isCaptain = hc.tactics.captainId
            ? a.player.id === hc.tactics.captainId
            : a.slotIndex === 2;
          if (spLayout) {
            const spSlot = spLayout.homeSlots[a.slotIndex] || {
              x: 0.5,
              y: 0.5,
            };
            a.baseX = spSlot.x;
            a.baseY = spSlot.y;
          } else {
            const masterSlot =
              !homeFormationShifted && a.player.assignedSlot
                ? FM_MASTER_GRID[a.player.assignedSlot]
                : undefined;
            const s = homeSlots[a.slotIndex] || homeSlots[0];
            const slotX = masterSlot ? masterSlot.pitchX : s.x;
            const slotY = masterSlot ? masterSlot.pitchY : s.y;
            const mentalityShift =
              hc.tactics.mentality === 'ALL_OUT_ATTACK'
                ? 0.14
                : hc.tactics.mentality === 'ATTACKING'
                  ? 0.08
                  : hc.tactics.mentality === 'DEFENSIVE'
                    ? -0.07
                    : 0.015;
            const lineShift =
              hc.tactics.defensiveLine === 'HIGH_LINE'
                ? 0.055
                : hc.tactics.defensiveLine === 'DEEP'
                  ? -0.045
                  : 0;
            const widthMult =
              hc.tactics.width === 'WIDE_WINGS'
                ? 1.12
                : hc.tactics.width === 'NARROW_CENTRAL'
                  ? 0.74
                  : 0.94;

            a.baseX =
              a.slotIndex === 0
                ? 0.042
                : Math.min(
                    0.88,
                    Math.max(
                      0.11,
                      0.08 + slotX * 0.66 + mentalityShift + lineShift
                    )
                  );
            a.baseY = Math.min(
              0.92,
              Math.max(0.08, 0.5 + (slotY - 0.5) * widthMult)
            );
          }
        } else {
          const isSubActor = matchState.awaySubInIds.has(a.id);
          if (!isSubActor) {
            const nextP = awayStarters[a.slotIndex] || a.player;
            if (nextP.id !== a.id) {
              const outPlayerSnap = cloneActorPlayer(a.player);
              const outStartX = a.x;
              const outStartY = a.y;
              const isFreshBenchSub =
                simMinuteFloat > 0.2 &&
                !curFix.played &&
                !prevAwayOnPitchIds.has(nextP.id);
              if (ball.carrierId === a.id) ball.carrierId = nextP.id;
              a.id = nextP.id;
              a.player = cloneActorPlayer(nextP);
              if (isFreshBenchSub) {
                matchState.awaySubOutIds.add(outPlayerSnap.id);
                matchState.awaySubInIds.add(nextP.id);
                matchState.awaySubsUsed = Math.min(5, matchState.awaySubsUsed + 1);
                startSubstitutionAnimation({
                  team: 'AWAY',
                  club: ac,
                  primaryColor: awayKitColorsForSub.primary,
                  secondaryColor: awayKitColorsForSub.secondary,
                  outPlayer: outPlayerSnap,
                  inPlayer: a.player,
                  outStartX,
                  outStartY,
                  inTargetX: a.baseX,
                  inTargetY: a.baseY,
                });
                setSubCounts({
                  home: matchState.homeSubsUsed,
                  away: matchState.awaySubsUsed,
                });
              }
            } else {
              a.player.assignedSlot = nextP.assignedSlot;
            }
          }
          a.isCaptain = ac.tactics.captainId
            ? a.player.id === ac.tactics.captainId
            : a.slotIndex === 2;
          if (spLayout) {
            const spSlot = spLayout.awaySlots[a.slotIndex] || {
              x: 0.5,
              y: 0.5,
            };
            a.baseX = spSlot.x;
            a.baseY = spSlot.y;
          } else {
            const masterSlot =
              !awayFormationShifted && a.player.assignedSlot
                ? FM_MASTER_GRID[a.player.assignedSlot]
                : undefined;
            const s = awaySlots[a.slotIndex] || awaySlots[0];
            const slotX = masterSlot ? masterSlot.pitchX : s.x;
            const slotY = masterSlot ? masterSlot.pitchY : s.y;
            const mentalityShift =
              ac.tactics.mentality === 'ALL_OUT_ATTACK'
                ? 0.14
                : ac.tactics.mentality === 'ATTACKING'
                  ? 0.08
                  : ac.tactics.mentality === 'DEFENSIVE'
                    ? -0.07
                    : 0.015;
            const lineShift =
              ac.tactics.defensiveLine === 'HIGH_LINE'
                ? 0.055
                : ac.tactics.defensiveLine === 'DEEP'
                  ? -0.045
                  : 0;
            const widthMult =
              ac.tactics.width === 'WIDE_WINGS'
                ? 1.12
                : ac.tactics.width === 'NARROW_CENTRAL'
                  ? 0.74
                  : 0.94;
            a.baseX =
              a.slotIndex === 0
                ? 0.958
                : Math.max(
                    0.12,
                    Math.min(
                      0.89,
                      1 - (0.08 + slotX * 0.66 + mentalityShift + lineShift)
                    )
                  );
            a.baseY = Math.min(
              0.92,
              Math.max(0.08, 0.5 + (1 - slotY - 0.5) * widthMult)
            );
          }
        }
      });

      // Decay trauma, flash, net ripple, whistle/flags, trail, turf marks, and callout
      trauma = Math.max(0, trauma - dt * 2.2);
      netRippleLeft = Math.max(0, netRippleLeft - wallDt * 0.65);
      netRippleRight = Math.max(0, netRippleRight - wallDt * 0.65);
      if (woodworkImpact.timer > 0) {
        woodworkImpact.timer = Math.max(0, woodworkImpact.timer - wallDt * 1.45);
        if (woodworkImpact.timer <= 0) woodworkImpact.side = null;
      }
      officials.referee.whistleTimer = Math.max(
        0,
        officials.referee.whistleTimer - dt
      );
      officials.linesmanTop.flagTimer = Math.max(
        0,
        officials.linesmanTop.flagTimer - dt
      );
      officials.linesmanBottom.flagTimer = Math.max(
        0,
        officials.linesmanBottom.flagTimer - dt
      );
      if (activeSubAnim.active) {
        activeSubAnim.elapsed += Math.min(wallDt, 0.08);
        const subProg = Math.min(1, activeSubAnim.elapsed / Math.max(0.5, activeSubAnim.duration));
        officials.fourthBoard.timer = Math.max(0.05, activeSubAnim.duration - activeSubAnim.elapsed);
        const nextPhaseLabel =
          subProg < 0.44
            ? 'KELUAR LAPANGAN'
            : subProg < 0.58
              ? 'SERAH TERIMA DI GARIS TENGAH'
              : 'MASUK KE POSISI';
        if (nextPhaseLabel !== activeSubAnim.lastPhaseLabel) {
          activeSubAnim.lastPhaseLabel = nextPhaseLabel;
          setSubBroadcastOverlay((prev) =>
            prev ? { ...prev, phaseLabel: nextPhaseLabel } : prev
          );
        }
        if (activeSubAnim.elapsed >= activeSubAnim.duration) {
          activeSubAnim.active = false;
          officials.fourthBoard.timer = 0;
          setSubBroadcastOverlay(null);
        }
      } else if (officials.fourthBoard.timer > 0) {
        officials.fourthBoard.timer = Math.max(0, officials.fourthBoard.timer - dt);
      }
      if (walkoutTimer > 0 && activePlay) {
        walkoutTimer = Math.max(0, walkoutTimer - wallDt);
      }
      if (varBannerTimer > 0) {
        varBannerTimer = Math.max(0, varBannerTimer - wallDt);
        if (varBannerTimer <= 0) setVarCheckBanner(null);
      }
      if (callout.timer > 0) callout.timer = Math.max(0, callout.timer - dt);
      if (ball.passLineTimer > 0)
        ball.passLineTimer = Math.max(0, ball.passLineTimer - dt);
      if (ball.firstTouchTimer > 0)
        ball.firstTouchTimer = Math.max(0, ball.firstTouchTimer - dt);

      for (let i = 0; i < TRAIL_CAP; i++) {
        if (ballTrail[i].alpha > 0) {
          ballTrail[i].alpha = Math.max(0, ballTrail[i].alpha - dt * 3.1);
        }
      }
      for (let i = 0; i < TURF_MARK_CAP; i++) {
        if (turfMarks[i].alpha > 0) {
          turfMarks[i].alpha = Math.max(0, turfMarks[i].alpha - dt * 0.08);
        }
      }

      for (const a of actors) {
        if (a.flashTimer > 0) a.flashTimer = Math.max(0, a.flashTimer - dt);
        if (a.gkPunchTimer > 0) a.gkPunchTimer = Math.max(0, a.gkPunchTimer - dt);
        if (a.slideTackleTimer > 0) a.slideTackleTimer = Math.max(0, a.slideTackleTimer - dt);
        if (a.knockedDownTimer > 0) a.knockedDownTimer = Math.max(0, a.knockedDownTimer - dt);
        a.scaleX += (1 - a.scaleX) * Math.min(1, dt * 12);
        a.scaleY += (1 - a.scaleY) * Math.min(1, dt * 12);
        // 2.5D Vertical Aerial Jump & Gravity Physics
        if (a.z > 0 || a.vz > 0) {
          a.z = Math.max(0, a.z + a.vz * dt);
          a.vz -= 2.85 * dt;
          if (a.z <= 0) {
            a.z = 0;
            a.vz = 0;
          }
        }
        if (a.aerialTimer > 0) {
          a.aerialTimer = Math.max(0, a.aerialTimer - dt);
          if (a.aerialTimer <= 0) {
            a.aerialAction = 'NONE';
            a.diveDirY = 0;
          }
        }
      }

      // Update pooled particles in real dt
      for (let i = 0; i < PARTICLE_CAP; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      }

      const qmLeg = (curFix as { leg?: 1 | 2 }).leg;
      const qmTieId = (curFix as { tieId?: string }).tieId;
      const leg1Fixture =
        qmLeg === 2 && qmTieId
          ? curAllFixtures.find(
              (f) =>
                f.id !== curFix.id &&
                (f as { tieId?: string }).tieId === qmTieId &&
                (f as { leg?: 1 | 2 }).leg === 1
            )
          : undefined;
      const leg1HomeGoalsForCurHome = leg1Fixture
        ? leg1Fixture.homeClubId === curFix.homeClubId
          ? leg1Fixture.homeGoals ?? 0
          : leg1Fixture.awayGoals ?? 0
        : 0;
      const leg1AwayGoalsForCurAway = leg1Fixture
        ? leg1Fixture.homeClubId === curFix.awayClubId
          ? leg1Fixture.homeGoals ?? 0
          : leg1Fixture.awayGoals ?? 0
        : 0;
      const isKnockoutMatch =
        qmLeg === 1
          ? false
          : (curFix.competition.startsWith('UCL_') &&
              curFix.competition !== 'UCL_GROUP') ||
            curFix.competition === 'INTL_KNOCKOUT' ||
            curFix.competition === 'DOMESTIC_CUP';
      const isKnockoutTiedNow = () => {
        if (qmLeg === 2 && leg1Fixture) {
          return (
            leg1HomeGoalsForCurHome + matchState.homeGoals ===
            leg1AwayGoalsForCurAway + matchState.awayGoals
          );
        }
        return matchState.homeGoals === matchState.awayGoals;
      };

      // Advance simulation if playing and not in hitstop
      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - dt);
      } else if (
        activePlay &&
        matchState.penaltyShootout.active &&
        !matchState.finishedTriggered
      ) {
        // Visual Penalty Shootout loop on tied knockout games after 120'
        const ps = matchState.penaltyShootout;
        const penIs3D = fmDirectorStateRef.current.lastActiveCam !== '2D_CLASSIC';
        const penTempo = computeEffectiveMatchTempo({
          is3DActive: penIs3D,
          userSpeedMult: speedMult,
          fmTempoMultiplier: 1.0,
          isGoalCelebration: false,
          isShotActive: ps.phase === 'KICKING',
          isSetPiece: true,
        });
        const penSimDt = dt * penTempo.penaltySimDtScale;
        const curTakerClub = ps.curTakerTeam === 'HOME' ? hc : ac;
        const teamOutfieldActors = actors.filter(
          (a) => a.team === ps.curTakerTeam && a.slotIndex > 0 && !a.sentOff
        );
        const orderedPlayers = getOrderedPenaltyShootoutTakers(
          teamOutfieldActors.map((a) => a.player),
          curTakerClub.tactics.freeKickTakerId
        );
        const chosenOrderPlayer =
          orderedPlayers[
            Math.floor(ps.turn / 2) % Math.max(1, orderedPlayers.length)
          ];
        const takerActor =
          (chosenOrderPlayer
            ? teamOutfieldActors.find(
                (a) => a.player.id === chosenOrderPlayer.id
              )
            : undefined) ||
          teamOutfieldActors[0] ||
          actors[9];
        const gkTeam: 'HOME' | 'AWAY' =
          ps.curTakerTeam === 'HOME' ? 'AWAY' : 'HOME';
        const penGk =
          actors.find((a) => a.team === gkTeam && a.slotIndex === 0) ||
          actors[0];

        // Immediately snap penalty taker, goalkeeper, and waiting players into position
        for (const a of actors) {
          if (a.sentOff) continue;
          a.vx = 0;
          a.vy = 0;
          if (a.id === takerActor.id) {
            a.x = 0.87;
            a.y = 0.5;
            a.angle = 0;
          } else if (a.id === penGk.id) {
            a.x = 0.985;
            if (ps.phase === 'READY') {
              a.y = 0.5;
              a.aerialAction = 'NONE';
              a.aerialTimer = 0;
              a.diveDirY = 0;
            } else {
              const diveY =
                ball.shotOutcome === 'SAVE'
                  ? Math.max(0.452, Math.min(0.548, ball.targetY))
                  : 0.5 + (ball.targetY > 0.5 ? -0.048 : 0.048);
              a.y += (diveY - a.y) * Math.min(1, penSimDt * 12);
            }
            a.angle = Math.PI;
          } else {
            const ringAngle = (a.slotIndex / 11) * Math.PI * 2;
            const ringX = 0.48 + Math.cos(ringAngle) * 0.07;
            const ringY = 0.5 + Math.sin(ringAngle) * 0.16;
            a.x = ringX;
            a.y = ringY;
            a.angle = 0;
          }
        }

        if (ps.phase === 'READY') {
          ball.x = 0.885;
          ball.y = 0.5;
          ball.z = 0;
          ball.inFlight = false;
          ps.timer -= penSimDt;
          if (ps.timer <= 0) {
            ps.phase = 'KICKING';
            ps.curTakerId = takerActor.id;
            const penRes = evaluatePenaltyKickOutcome(
              takerActor.player,
              penGk.player,
              Math.random,
              true
            );

            ball.fromX = 0.885;
            ball.fromY = 0.5;
            ball.targetX =
              penRes.shotOutcome2D === 'GOAL'
                ? 1.006
                : penRes.shotOutcome2D === 'SAVE'
                ? 0.98
                : penRes.shotOutcome2D === 'WOODWORK'
                ? 0.998
                : 1.016;
            ball.targetY = penRes.targetY;
            ball.curveMag = penRes.curveMag;
            ball.peakZ = penRes.peakZ;
            ball.multiBounce = false;
            ball.inFlight = true;
            ball.flightProgress = 0;
            ball.flightDuration = penRes.flightDuration;
            ball.shotOutcome = penRes.shotOutcome2D;
            ball.passFromX = 0.885;
            ball.passFromY = 0.5;
            ball.passToX = ball.targetX;
            ball.passToY = ball.targetY;
            ball.passCurveMag = ball.curveMag;
            ball.passColor =
              penRes.shotOutcome2D === 'GOAL'
                ? '#10B981'
                : penRes.shotOutcome2D === 'WOODWORK'
                ? '#FACC15'
                : penRes.shotOutcome2D === 'SAVE'
                ? '#F59E0B'
                : '#EF4444';
            ball.passLineTimer = 0.45;
            const penDiveDelta =
              penRes.shotOutcome2D === 'SAVE'
                ? penRes.targetY - 0.5
                : penRes.targetY > 0.5
                ? -1
                : 1;
            penGk.diveDirY = penDiveDelta >= 0 ? 1 : -1;
            penGk.aerialAction = 'GK_DIVE';
            penGk.aerialTimer = 0.55;
            penGk.vz = 0.72;
            soundEngine.playKick(true);
            takerActor.scaleX = 1.28;
            takerActor.scaleY = 0.78;
          }
        } else {
          // KICKING phase
          ball.flightProgress = Math.min(
            1,
            ball.flightProgress + penSimDt / Math.max(0.14, ball.flightDuration)
          );
          const penSample = evaluateMagnusBezierFlight(
            ball.fromX,
            ball.fromY,
            ball.targetX,
            ball.targetY,
            ball.flightProgress,
            ball.curveMag,
            ball.peakZ,
            false
          );
          ball.x = penSample.x;
          ball.y = penSample.y;
          ball.z = penSample.z;

          if (ball.flightProgress >= 1) {
            ball.inFlight = false;
            const kickerClub = ps.curTakerTeam === 'HOME' ? hc : ac;
            const penRating = getPlayerPenaltyTaking(takerActor.player);
            if (ball.shotOutcome === 'GOAL') {
              if (ps.curTakerTeam === 'HOME') {
                ps.homeScore++;
                ps.homeDots.push('GOAL');
              } else {
                ps.awayScore++;
                ps.awayDots.push('GOAL');
              }
              netRippleRight = 0.95;
              netImpactYRight = ball.y;
              trauma = 0.42;
              soundEngine.playGoalFanfare();
              const isPanenka = ball.peakZ >= 0.35;
              soundEngine.speakCommentary(
                isPanenka
                  ? `Gol penalti Panenka dingin dari ${takerActor.player.name}!`
                  : `Gol penalti akurat dari ${takerActor.player.name}!`,
                false
              );
              callout = {
                text: isPanenka
                  ? `🎯 PANENKA MASUK! ${getDisplayShortName(takerActor.player.name)} (PEN ${penRating})`
                  : `⚽ PENALTI MASUK! ${getDisplayShortName(takerActor.player.name)} (PEN ${penRating})`,
                x: 0.5,
                y: 0.3,
                timer: 0.85,
                color: '#10B981',
              };
            } else if (ball.shotOutcome === 'WOODWORK') {
              if (ps.curTakerTeam === 'HOME') ps.homeDots.push('MISS');
              else ps.awayDots.push('MISS');
              trauma = 0.48;
              woodworkImpact = {
                side: 'RIGHT',
                timer: 1.0,
                impactZ: (ball.y - 0.5) * 6.8,
              };
              soundEngine.playPostClang();
              spawnParticles(
                ball.x * canvas.width,
                ball.y * canvas.height,
                16,
                '#FACC15',
                130
              );
              soundEngine.speakCommentary(
                `Penalti ${takerActor.player.name} membentur tiang gawang!`,
                false
              );
              callout = {
                text: `🔔 TIANG GAWANG! ${getDisplayShortName(takerActor.player.name)}`,
                x: 0.5,
                y: 0.3,
                timer: 0.85,
                color: '#FACC15',
              };
            } else if (ball.shotOutcome === 'MISS') {
              if (ps.curTakerTeam === 'HOME') ps.homeDots.push('MISS');
              else ps.awayDots.push('MISS');
              trauma = 0.25;
              soundEngine.playCrowdReaction('NEAR_MISS', ps.curTakerTeam === 'HOME');
              soundEngine.speakCommentary(
                `Penalti ${takerActor.player.name} melambung di luar sasaran!`,
                false
              );
              callout = {
                text: `💨 MELAMBUNG! ${getDisplayShortName(takerActor.player.name)}`,
                x: 0.5,
                y: 0.3,
                timer: 0.85,
                color: '#EF4444',
              };
            } else {
              if (ps.curTakerTeam === 'HOME') ps.homeDots.push('MISS');
              else ps.awayDots.push('MISS');
              penGk.flashTimer = 0.25;
              penGk.z = 0.35;
              penGk.vz = 0.3;
              soundEngine.playKick(true);
              soundEngine.speakCommentary(
                `Ditepis dengan gemilang oleh ${penGk.player.name}!`,
                false
              );
              callout = {
                text: `🧤 DITEPIS! ${getDisplayShortName(penGk.player.name)}`,
                x: 0.5,
                y: 0.3,
                timer: 0.85,
                color: '#F59E0B',
              };
            }

            ps.turn++;
            const roundNum = Math.ceil(ps.turn / 2);
            setPenaltyHud({
              active: true,
              home: ps.homeScore,
              away: ps.awayScore,
              round: roundNum,
              homeDots: [...ps.homeDots],
              awayDots: [...ps.awayDots],
            });
            setBannerText(
              `🎯 ADU PENALTI (${roundNum}): ${hc.shortName} ${ps.homeScore} - ${ps.awayScore} ${ac.shortName} · Penendang: ${takerActor.player.name} (${kickerClub.shortName})`
            );

            // Evaluate shootout completion (after equal rounds >= 5, or mathematically clinched in best-of-5)
            const homeTaken = Math.ceil(ps.turn / 2);
            const awayTaken = Math.floor(ps.turn / 2);
            const homeRem = Math.max(0, 5 - homeTaken);
            const awayRem = Math.max(0, 5 - awayTaken);
            const clinchedEarly =
              ps.turn < 10 &&
              (ps.homeScore > ps.awayScore + awayRem ||
                ps.awayScore > ps.homeScore + homeRem);
            const suddenDeathWon =
              ps.turn >= 10 &&
              homeTaken === awayTaken &&
              ps.homeScore !== ps.awayScore;

            if (clinchedEarly || suddenDeathWon) {
              const homeWon = ps.homeScore > ps.awayScore;
              const winClub = homeWon ? hc : ac;
              const winTeam: 'HOME' | 'AWAY' = homeWon ? 'HOME' : 'AWAY';
              const winHero =
                actors.find((a) => a.team === winTeam && a.slotIndex === 9) ||
                actors.find((a) => a.team === winTeam && a.slotIndex > 0) ||
                takerActor;

              if (qmLeg !== 2) {
                if (homeWon) matchState.homeGoals++;
                else matchState.awayGoals++;
              }
              matchState.events.push({
                minute: 120,
                type: 'GOAL',
                teamId: winClub.id,
                playerId: winHero.player.id,
                playerName: winHero.player.name,
                description: `🏆 ADU PENALTI! ${winClub.shortName} menang (${ps.homeScore}-${ps.awayScore} PEN) lewat eksekusi penentu ${winHero.player.name}!`,
              });
              setLiveEvents([...matchState.events]);
              setScore({
                home: matchState.homeGoals,
                away: matchState.awayGoals,
              });
              setBannerText(
                `🏆 PENALTI SELESAI! ${winClub.shortName} menang adu penalti ${ps.homeScore}-${ps.awayScore}!`
              );
              soundEngine.speakCommentary(
                `Adu penalti berakhir! ${winClub.name} menang ${ps.homeScore} ${ps.awayScore}!`,
                true
              );
              ps.active = false;
              ps.done = true;
              matchState.finishedTriggered = true;
              officials.referee.whistleTimer = 1.4;
              soundEngine.playWhistle(true);
              setIsPlaying(false);
              const finalSnap = computeLiveMatchStatsSnapshot(matchState);
              setLiveStats(finalSnap);
              setLiveRatings({ ...matchState.ratings });
              setLivePlayerStats({ ...matchState.playerStats });
              setMatchMinute(120);
              propsRef.current.onCompleteMatchday({
                homeGoals: matchState.homeGoals,
                awayGoals: matchState.awayGoals,
                events: matchState.events,
                homePossession: finalSnap.homePoss,
                homeShots: finalSnap.homeShots,
                awayShots: finalSnap.awayShots,
                homeShotsOnTarget: finalSnap.homeShotsOT,
                awayShotsOnTarget: finalSnap.awayShotsOT,
                homeDribbles: finalSnap.homeDribbles,
                awayDribbles: finalSnap.awayDribbles,
                homeTackles: finalSnap.homeTackles,
                awayTackles: finalSnap.awayTackles,
                homeXg: finalSnap.homeXg,
                awayXg: finalSnap.awayXg,
                homePassAccuracy: finalSnap.homePassAcc,
                awayPassAccuracy: finalSnap.awayPassAcc,
                homePassesAttempted: finalSnap.homePassesAtt,
                homePassesCompleted: finalSnap.homePassesComp,
                awayPassesAttempted: finalSnap.awayPassesAtt,
                awayPassesCompleted: finalSnap.awayPassesComp,
                homeSaves: finalSnap.homeSaves,
                awaySaves: finalSnap.awaySaves,
                homeOffsides: finalSnap.homeOffsides,
                awayOffsides: finalSnap.awayOffsides,
                homeBigChances: finalSnap.homeBigChances,
                awayBigChances: finalSnap.awayBigChances,
                homeFouls: finalSnap.homeFouls,
                awayFouls: finalSnap.awayFouls,
                homeCorners: finalSnap.homeCorners,
                awayCorners: finalSnap.awayCorners,
                homeYellowCards: finalSnap.homeYellowCards,
                awayYellowCards: finalSnap.awayYellowCards,
                homeRedCards: finalSnap.homeRedCards,
                awayRedCards: finalSnap.awayRedCards,
                finalMinute: 120,
                playerStats: { ...matchState.playerStats },
                playerRatings: { ...matchState.ratings },
              });
            } else {
              ps.curTakerTeam = ps.curTakerTeam === 'HOME' ? 'AWAY' : 'HOME';
              ps.phase = 'READY';
              ps.timer = 0.22;
            }
          }
        }
      } else if (
        activePlay &&
        simMinuteFloat < (matchState.extraTimeTriggered ? 120 : 90) &&
        !matchState.finishedTriggered
      ) {
        const maxMinute = matchState.extraTimeTriggered ? 120 : 90;
        const is3DNow = fmDirectorStateRef.current.lastActiveCam !== '2D_CLASSIC';
        const isGoalReplayNow =
          is3DNow &&
          ball.goalResetTimer > 0 &&
          ball.goalResetTimer <= 0.92 &&
          goalReplayEnabledForGoal &&
          frozenGoalReplayBuffer.length >= 4;
        const effectiveTempo = computeEffectiveMatchTempo({
          is3DActive: is3DNow,
          userSpeedMult: speedMult,
          fmTempoMultiplier: fmTempoMultRef.current,
          isGoalCelebration: ball.goalResetTimer > 0,
          isGoalReplayPhase: isGoalReplayNow,
          isShotActive: ball.shotActive,
          isSetPiece: setPiece.active,
        });
        const simDt = dt * effectiveTempo.simDtScale;
        const minuteStep =
          setPiece.active && setPiece.kind === 'PENALTY'
            ? 0
            : dt * effectiveTempo.minuteStepScale;
        simMinuteFloat = Math.min(maxMinute, simMinuteFloat + minuteStep);
        simPlayClockSec += simDt;
        if (ball.goalResetTimer <= 0) {
          goalReplayFrozen = false;
          goalReplayRecElapsed = 0;
          if (simPlayClockSec - lastReplayRecClock >= 0.032) {
            lastReplayRecClock = simPlayClockSec;
            pushGoalReplayFrame(simPlayClockSec);
          }
        } else if (!goalReplayFrozen) {
          goalReplayRecElapsed += wallDt * 0.48;
          if (simPlayClockSec - lastReplayRecClock >= 0.024) {
            lastReplayRecClock = simPlayClockSec;
            pushGoalReplayFrame(simPlayClockSec);
          }
          if (goalReplayRecElapsed >= 0.26) {
            frozenGoalReplayBuffer = liveGoalReplayBuffer.slice();
            goalReplayFrozen = true;
          }
        }

        // Real-time player stamina drain & fatigue accumulation (+ heavy turf drain in Rain/Snow)
        const weatherDrainMult =
          propsRef.current.weatherMode === 'RAINY_STORM' ||
          propsRef.current.weatherMode === 'SNOW_WINTER'
            ? 1.12
            : 1.0;
        for (const a of actors) {
          if (a.sentOff) continue;
          const teamTactics = (a.team === 'HOME' ? hc : ac).tactics;
          const pressDrain =
            teamTactics.pressing === 'GEGENPRESS'
              ? 1.28
              : teamTactics.pressing === 'LOW_BLOCK'
                ? 0.8
                : 1.0;
          const tempoDrain =
            teamTactics.tempo === 'FAST_INTENSE'
              ? 1.15
              : teamTactics.tempo === 'SLOW_CONTROL'
                ? 0.88
                : 1.0;
          const gkScale = a.slotIndex === 0 ? 0.25 : 1.0;
          const staminaResistance = Math.max(
            0.55,
            1.42 - a.player.abilities.stamina / 120
          );
          const drain =
            minuteStep *
            0.42 *
            pressDrain *
            tempoDrain *
            staminaResistance *
            gkScale *
            weatherDrainMult;
          a.player.condition = Math.max(36, a.player.condition - drain);
        }

        // Automatic Smart Substitutions (Windows + Red-Card / Severe-Fatigue Emergency Sub)
        const SUB_WINDOWS = [54, 62, 70, 78, 84, 98, 108];
        const nextWinIdx = matchState.lastSubWindowIdx + 1;
        const scheduledWindowDue =
          nextWinIdx < SUB_WINDOWS.length &&
          simMinuteFloat >= SUB_WINDOWS[nextWinIdx];
        const emergencyRedDue =
          simMinuteFloat >= 15 &&
          (matchState.homeRedCards > handledEmergencyRedsHome ||
            matchState.awayRedCards > handledEmergencyRedsAway);
        const emergencyFatigueDue =
          simMinuteFloat >= 48 &&
          simMinuteFloat >= lastEmergencySubMinute + 4 &&
          actors.some(
            (a) =>
              !a.sentOff &&
              a.slotIndex > 0 &&
              a.player.condition < 55 &&
              (a.team === 'HOME'
                ? matchState.homeSubsUsed < 5
                : matchState.awaySubsUsed < 5)
          );

        if (scheduledWindowDue || emergencyRedDue || emergencyFatigueDue) {
          if (scheduledWindowDue) {
            matchState.lastSubWindowIdx = nextWinIdx;
          }
          if (emergencyRedDue) {
            handledEmergencyRedsHome = matchState.homeRedCards;
            handledEmergencyRedsAway = matchState.awayRedCards;
          }
          if (emergencyFatigueDue) {
            lastEmergencySubMinute = simMinuteFloat;
          }
          const minGate = emergencyRedDue ? 15 : 48;
          const subMinuteInt = Math.max(
            minGate,
            Math.min(120, Math.round(simMinuteFloat))
          );
          let didSubAny = false;

          const runAutoSubForSide = (side: 'HOME' | 'AWAY') => {
            const club = side === 'HOME' ? hc : ac;
            const subsUsed =
              side === 'HOME' ? matchState.homeSubsUsed : matchState.awaySubsUsed;
            if (subsUsed >= 5) return;
            const sideReds =
              side === 'HOME' ? matchState.homeRedCards : matchState.awayRedCards;
            if (simMinuteFloat < 48 && sideReds === 0) return;

            const subOutSet =
              side === 'HOME' ? matchState.homeSubOutIds : matchState.awaySubOutIds;
            const subInSet =
              side === 'HOME' ? matchState.homeSubInIds : matchState.awaySubInIds;
            const sideActors = actors.filter((a) => a.team === side && !a.sentOff);
            const activeIds = new Set(sideActors.map((a) => a.id));
            const benchPool = club.players.filter(
              (p) =>
                !activeIds.has(p.id) &&
                !subOutSet.has(p.id) &&
                (p.suspendedMatches ?? 0) <= 0
            );
            const decision = evaluateSmartSubstitution({
              club,
              activePitchPlayers: sideActors.map((a) => a.player),
              liveRatings: matchState.ratings,
              benchPool,
              subsUsed,
              matchMinute: subMinuteInt,
              goalsFor:
                side === 'HOME' ? matchState.homeGoals : matchState.awayGoals,
              goalsAgainst:
                side === 'HOME' ? matchState.awayGoals : matchState.homeGoals,
              usedSubOutIds: subOutSet,
              hasRedCard: sideReds > 0,
            });
            if (!decision) return;

            const targetActor = sideActors.find(
              (a) => a.player.id === decision.outPlayer.id
            );
            if (!targetActor) return;

            const oldSlot = targetActor.player.assignedSlot || decision.targetSlot;
            const incomingActorPlayer = cloneActorPlayer(decision.inPlayer);
            incomingActorPlayer.assignedSlot = decision.isStructuralShift
              ? decision.targetSlot
              : oldSlot;
            incomingActorPlayer.condition = Math.max(
              88,
              incomingActorPlayer.condition
            );

            if (ball.carrierId === targetActor.id) {
              ball.carrierId = incomingActorPlayer.id;
            }
            subOutSet.add(decision.outPlayer.id);
            subInSet.add(incomingActorPlayer.id);
            const outPlayerSnap = cloneActorPlayer(targetActor.player);
            const outStartX = targetActor.x;
            const outStartY = targetActor.y;
            const inTargetX = targetActor.baseX;
            const inTargetY = targetActor.baseY;
            const outNumber = targetActor.player.number;
            targetActor.id = incomingActorPlayer.id;
            targetActor.player = incomingActorPlayer;
            targetActor.flashTimer = 0.65;
            // Incoming substitute runs onto the pitch from the 4th official touchline area!
            targetActor.x = inTargetX;
            targetActor.y = inTargetY;
            matchState.ratings[incomingActorPlayer.id] = 6.7;

            const awayKitForAutoSub = resolveAwayKitDisplayColors(hc, ac);
            startSubstitutionAnimation({
              team: side,
              club,
              primaryColor:
                side === 'HOME' ? hc.primaryColor : awayKitForAutoSub.primary,
              secondaryColor:
                side === 'HOME' ? hc.secondaryColor : awayKitForAutoSub.secondary,
              outPlayer: outPlayerSnap,
              inPlayer: incomingActorPlayer,
              outStartX,
              outStartY,
              inTargetX,
              inTargetY,
            });

            if (side === 'HOME') matchState.homeSubsUsed++;
            else matchState.awaySubsUsed++;

            const usedNow =
              side === 'HOME' ? matchState.homeSubsUsed : matchState.awaySubsUsed;

            matchState.events.push({
              minute: subMinuteInt,
              type: 'SUB',
              teamId: club.id,
              playerId: incomingActorPlayer.id,
              playerName: incomingActorPlayer.name,
              secondaryPlayerId: decision.outPlayer.id,
              secondaryPlayerName: decision.outPlayer.name,
              description: `🔄 Ganti Pemain ${club.shortName} (${usedNow}/5): ${incomingActorPlayer.name} (#${incomingActorPlayer.number}) masuk menggantikan ${decision.outPlayer.name} (#${outNumber}) — ${decision.reason}`,
            });
            callout = {
              text: `🔄 SUB ${club.shortName}: #${incomingActorPlayer.number} ${getDisplayShortName(incomingActorPlayer.name)} IN`,
              x: 0.5,
              y: 0.24,
              timer: 1.45,
              color: '#38BDF8',
            };
            setBannerText(
              `${subMinuteInt}' 🔄 PERGANTIAN CERDAS ${club.shortName} (${usedNow}/5): ${incomingActorPlayer.name} masuk gantikan ${decision.outPlayer.name} (${decision.reason})`
            );
            didSubAny = true;
          };

          runAutoSubForSide('HOME');
          runAutoSubForSide('AWAY');

          if (didSubAny) {
            setLiveEvents([...matchState.events]);
            setLiveRatings({ ...matchState.ratings });
            setSubCounts({
              home: matchState.homeSubsUsed,
              away: matchState.awaySubsUsed,
            });
            setLiveLineups({
              home: actors
                .filter((a) => a.team === 'HOME')
                .sort((a, b) => a.slotIndex - b.slotIndex)
                .map((a) => ({ ...a.player })),
              away: actors
                .filter((a) => a.team === 'AWAY')
                .sort((a, b) => a.slotIndex - b.slotIndex)
                .map((a) => ({ ...a.player })),
            });
          }
        }

        const carrier = actors.find((a) => a.id === ball.carrierId && !a.sentOff);
        const possessionTeam = resolveLive2DPossessionTeam({
          setPieceActive: setPiece.active,
          setPieceAttTeam: setPiece.attTeam,
          carrierTeam: carrier ? carrier.team : null,
          shotActive: ball.shotActive,
          shotAttTeam: ball.shotAttTeam,
          lastTouchTeam: ball.lastTouchTeam,
          lastPassTeam: ball.lastPassTeam,
        });
        if (ball.goalResetTimer <= 0 && !setPiece.active) {
          ball.lastTouchTeam = possessionTeam;
          if (possessionTeam === 'HOME') matchState.homePossTicks += simDt * 10;
          else matchState.awayPossTicks += simDt * 10;
        }

        // Accumulate live 12x8 Heatmap Grid & 5-minute Momentum Bins
        const hCol = Math.max(0, Math.min(11, Math.floor(ball.x * 12)));
        const hRow = Math.max(0, Math.min(7, Math.floor(ball.y * 8)));
        heatmapGrid[hRow * 12 + hCol] = Math.min(
          100,
          heatmapGrid[hRow * 12 + hCol] + simDt * 14
        );
        const momBinIdx = Math.max(0, Math.min(17, Math.floor(simMinuteFloat / 5)));
        const territoryWeight =
          possessionTeam === 'HOME'
            ? 0.4 + Math.max(0, ball.x - 0.4) * 1.4
            : -(0.4 + Math.max(0, 0.6 - ball.x) * 1.4);
        matchState.momentumBins[momBinIdx] = Math.max(
          -100,
          Math.min(100, matchState.momentumBins[momBinIdx] + territoryWeight * simDt * 18)
        );

        // Update Main Referee & 2 Touchline Linesmen smoothly
        const refDiagOffsetX = ball.x > 0.5 ? -0.115 : 0.115;
        const refDiagOffsetY = ball.y > 0.5 ? -0.135 : 0.135;
        const refTx = Math.max(
          0.12,
          Math.min(0.88, ball.x + refDiagOffsetX)
        );
        const refTy = Math.max(
          0.14,
          Math.min(0.86, ball.y + refDiagOffsetY)
        );
        officials.referee.vx +=
          ((refTx - officials.referee.x) * 3.8 - officials.referee.vx) *
          Math.min(1, simDt * 8);
        officials.referee.vy +=
          ((refTy - officials.referee.y) * 3.8 - officials.referee.vy) *
          Math.min(1, simDt * 8);
        officials.referee.x += officials.referee.vx * simDt;
        officials.referee.y += officials.referee.vy * simDt;
        const refSpd = Math.hypot(officials.referee.vx, officials.referee.vy);
        const refLookAngle = Math.atan2(
          ball.y - officials.referee.y,
          ball.x - officials.referee.x
        );
        officials.referee.angle = lerpAngle(
          officials.referee.angle,
          refSpd > 0.03
            ? Math.atan2(officials.referee.vy, officials.referee.vx)
            : refLookAngle,
          Math.min(1, simDt * 10)
        );
        officials.referee.runPhase += simDt * (3 + refSpd * 85);

        // Top Linesman tracks Away defensive offside line (x in 0.50..0.95)
        const awayOutfieldX = actors
          .filter((a) => a.team === 'AWAY' && a.slotIndex > 0)
          .map((a) => a.x)
          .sort((a, b) => b - a);
        const topTargetX = Math.max(
          0.5,
          Math.min(0.95, awayOutfieldX[0] ?? 0.75)
        );
        officials.linesmanTop.vx = (topTargetX - officials.linesmanTop.x) * 5;
        officials.linesmanTop.x += officials.linesmanTop.vx * simDt;
        officials.linesmanTop.runPhase +=
          simDt * (2 + Math.abs(officials.linesmanTop.vx) * 75);

        // Bottom Linesman tracks Home defensive offside line (x in 0.05..0.50)
        const homeOutfieldX = actors
          .filter((a) => a.team === 'HOME' && a.slotIndex > 0)
          .map((a) => a.x)
          .sort((a, b) => a - b);
        const botTargetX = Math.max(
          0.05,
          Math.min(0.5, homeOutfieldX[0] ?? 0.25)
        );
        officials.linesmanBottom.vx =
          (botTargetX - officials.linesmanBottom.x) * 5;
        officials.linesmanBottom.x += officials.linesmanBottom.vx * simDt;
        officials.linesmanBottom.runPhase +=
          simDt * (2 + Math.abs(officials.linesmanBottom.vx) * 75);

        // Sample ball trail points smoothly
        trailTimer -= dt;
        if (trailTimer <= 0 && (ball.inFlight || carrier)) {
          trailTimer = 0.016;
          for (let i = TRAIL_CAP - 1; i > 0; i--) {
            ballTrail[i].x = ballTrail[i - 1].x;
            ballTrail[i].y = ballTrail[i - 1].y;
            ballTrail[i].z = ballTrail[i - 1].z;
            ballTrail[i].alpha = ballTrail[i - 1].alpha;
          }
          ballTrail[0].x = ball.x;
          ballTrail[0].y = ball.y;
          ballTrail[0].z = ball.z;
          ballTrail[0].alpha = ball.shotActive
            ? 0.95
            : ball.inFlight
              ? 0.76
              : 0.32;
        }

        // 1. Handle Post-Goal Celebration Run & Net Ripple before Kick-Off Reset
        if (ball.goalResetTimer > 0) {
          ball.goalResetTimer = Math.max(
            0,
            ball.goalResetTimer - wallDt * effectiveTempo.goalTimerDecayScale
          );
          ball.z = Math.max(0, ball.z - wallDt * 1.5);

          if (ball.goalResetTimer <= 0) {
            ball.x = 0.5;
            ball.y = 0.5;
            ball.z = 0;
            ball.vz = 0;
            ball.inFlight = false;
            ball.shotActive = false;
            ball.carrierId = ball.nextKickOffId || actors[8]?.id || null;
            const koActor = actors.find((a) => a.id === ball.carrierId);
            if (koActor) {
              ball.lastTouchTeam = koActor.team;
              ball.lastPassTeam = koActor.team;
            }
            ball.carryTouchesLeft = 3;
            officials.referee.x = 0.5;
            officials.referee.y = 0.41;
            officials.referee.whistleTimer = 0.6;
            // Cleanly reset all 22 players to their own-half kick-off formation (zero stranded players!)
            for (const a of actors) {
              if (a.sentOff) continue;
              const isHomeSide = a.team === 'HOME';
              if (a.id === ball.carrierId) {
                a.x = 0.5;
                a.y = 0.5;
              } else {
                const clampedBaseX = isHomeSide
                  ? Math.min(0.47, Math.max(0.04, a.baseX))
                  : Math.max(0.53, Math.min(0.96, a.baseX));
                a.x = clampedBaseX;
                a.y = Math.max(0.08, Math.min(0.92, a.baseY));
              }
              a.vx = 0;
              a.vy = 0;
              a.z = 0;
              a.vz = 0;
              a.aerialAction = 'NONE';
              a.aerialTimer = 0;
              a.slideTackleTimer = 0;
              a.knockedDownTimer = 0;
              a.diveDirY = 0;
              a.angle = isHomeSide ? 0 : Math.PI;
            }
          }
        } else if (setPiece.active) {
          // 2. Handle Set Piece Setup & Execution (Corner, Free Kick, Penalty)
          ball.x = setPiece.ballX;
          ball.y = setPiece.ballY;
          ball.z = 0;
          setPiece.timer -= simDt;

          if (setPiece.timer <= 0) {
            setPiece.active = false;
            const isHome = setPiece.attTeam === 'HOME';
            const attClub = isHome ? hc : ac;
            const defClub = isHome ? ac : hc;
            const kicker =
              actors.find((a) => a.id === setPiece.kickerId && !a.sentOff) ||
              actors.find((a) => a.team === setPiece.attTeam && a.slotIndex === 9 && !a.sentOff) ||
              actors.find((a) => a.team === setPiece.attTeam && !a.sentOff)!;
            const oppGk = actors.find(
              (a) => a.team !== setPiece.attTeam && a.slotIndex === 0
            )!;
            const minuteInt = Math.max(
              1,
              Math.min(120, Math.round(simMinuteFloat))
            );

            soundEngine.playKick(true);
            kicker.scaleX = 1.3;
            kicker.scaleY = 0.76;

            if (setPiece.kind === 'GOAL_KICK') {
              const gkDistMode =
                attClub.id === propsRef.current.userClubId
                  ? propsRef.current.gkDistribution
                  : attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                    ? 'SHORT_BUILD'
                    : attClub.tactics.passingStyle === 'DIRECT_COUNTER'
                      ? 'FAST_COUNTER'
                      : 'BALANCED';
              const targetSlot =
                gkDistMode === 'SHORT_BUILD'
                  ? 2
                  : gkDistMode === 'FAST_COUNTER'
                    ? 7
                    : 9;
              const rawMate =
                actors.find(
                  (a) => a.team === setPiece.attTeam && a.slotIndex === targetSlot && !a.sentOff
                ) ||
                actors.find(
                  (a) => a.team === setPiece.attTeam && a.slotIndex === 8 && !a.sentOff
                ) ||
                kicker;
              const defHighPressingGk =
                defClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                defClub.tactics.pressing === 'GEGENPRESS';
              const pressInterceptor =
                gkDistMode !== 'SHORT_BUILD' && defHighPressingGk && Math.random() < 0.48
                  ? actors
                      .filter(
                        (a) =>
                          a.team !== setPiece.attTeam &&
                          a.slotIndex >= 2 &&
                          a.slotIndex <= 6 &&
                          !a.sentOff
                      )
                      .sort(
                        (a, b) =>
                          Math.hypot(a.x - rawMate.x, a.y - rawMate.y) -
                          Math.hypot(b.x - rawMate.x, b.y - rawMate.y)
                      )[0] || null
                  : null;
              const targetMate = pressInterceptor || rawMate;
              if (isHome) {
                matchState.homePassesAtt++;
                if (!pressInterceptor) matchState.homePassesComp++;
              } else {
                matchState.awayPassesAtt++;
                if (!pressInterceptor) matchState.awayPassesComp++;
              }
              recordPlayerStat(kicker.player.id, 'passesAtt', 1);
              if (!pressInterceptor) {
                recordPlayerStat(kicker.player.id, 'passesComp', 1);
              }
              ball.lastPasserId = kicker.player.id;
              ball.lastPasserName = kicker.player.name;
              ball.lastPassTeam = targetMate.team;
              ball.lastTouchTeam = targetMate.team;
              ball.isSetPieceShot = false;
              ball.fromX = setPiece.ballX;
              ball.fromY = setPiece.ballY;
              ball.targetX = targetMate.x;
              ball.targetY = targetMate.y;
              ball.curveMag = (Math.random() - 0.5) * 0.03;
              ball.peakZ = gkDistMode === 'SHORT_BUILD' ? 0.1 : 0.44;
              ball.multiBounce = gkDistMode !== 'SHORT_BUILD';
              ball.isLeadPass = gkDistMode === 'FAST_COUNTER' && !pressInterceptor;
              ball.isAerialCross = false;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = gkDistMode === 'SHORT_BUILD' ? 0.28 : 0.42;
              ball.carrierId = targetMate.id;
              ball.carryTouchesLeft =
                attClub.tactics.mentality === 'DEFENSIVE' && defHighPressingGk ? 1 : 2;
              actionCooldown = 0.08;
              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = ball.curveMag;
              ball.passColor = '#10B981';
              ball.passLineTimer = 0.5;
            } else if (setPiece.kind === 'THROW_IN') {
              const throwOptions = actors
                .filter(
                  (a) =>
                    a.team === setPiece.attTeam &&
                    a.id !== kicker.id &&
                    a.slotIndex > 0 &&
                    !a.sentOff
                )
                .sort(
                  (a, b) =>
                    Math.hypot(a.x - setPiece.ballX, a.y - setPiece.ballY) -
                    Math.hypot(b.x - setPiece.ballX, b.y - setPiece.ballY)
                );
              const receiver = throwOptions[0] || kicker;
              if (isHome) {
                matchState.homePassesAtt++;
                matchState.homePassesComp++;
              } else {
                matchState.awayPassesAtt++;
                matchState.awayPassesComp++;
              }
              recordPlayerStat(kicker.player.id, 'passesAtt', 1);
              recordPlayerStat(kicker.player.id, 'passesComp', 1);
              ball.lastPasserId = kicker.player.id;
              ball.lastPasserName = kicker.player.name;
              ball.lastPassTeam = setPiece.attTeam;
              ball.isSetPieceShot = false;
              ball.fromX = setPiece.ballX;
              ball.fromY = setPiece.ballY;
              ball.targetX = receiver.x;
              ball.targetY = receiver.y;
              ball.curveMag = 0;
              ball.peakZ = 0.22;
              ball.multiBounce = false;
              ball.isLeadPass = false;
              ball.isAerialCross = false;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = 0.34;
              ball.carrierId = receiver.id;
              ball.carryTouchesLeft = 2;
              actionCooldown = 0.08;
              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = 0;
              ball.passColor = '#38BDF8';
              ball.passLineTimer = 0.45;
            } else if (setPiece.kind === 'OFFSIDE') {
              const midTarget =
                actors.find(
                  (a) => a.team === setPiece.attTeam && a.slotIndex === 8 && !a.sentOff
                ) ||
                actors.find(
                  (a) => a.team === setPiece.attTeam && a.slotIndex === 6 && !a.sentOff
                ) ||
                kicker;
              if (isHome) {
                matchState.homePassesAtt++;
                matchState.homePassesComp++;
              } else {
                matchState.awayPassesAtt++;
                matchState.awayPassesComp++;
              }
              recordPlayerStat(kicker.player.id, 'passesAtt', 1);
              recordPlayerStat(kicker.player.id, 'passesComp', 1);
              ball.lastPasserId = kicker.player.id;
              ball.lastPasserName = kicker.player.name;
              ball.lastPassTeam = setPiece.attTeam;
              ball.isSetPieceShot = false;
              ball.fromX = setPiece.ballX;
              ball.fromY = setPiece.ballY;
              ball.targetX = midTarget.x;
              ball.targetY = midTarget.y;
              ball.curveMag = (Math.random() - 0.5) * 0.03;
              ball.peakZ = 0.32;
              ball.multiBounce = true;
              ball.isLeadPass = true;
              ball.isAerialCross = false;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = 0.42;
              ball.carrierId = midTarget.id;
              ball.carryTouchesLeft = 2;
              actionCooldown = 0.08;
              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = ball.curveMag;
              ball.passColor = '#FACC15';
              ball.passLineTimer = 0.45;
            } else if (setPiece.kind === 'CORNER') {
              const routine =
                attClub.id === propsRef.current.userClubId
                  ? propsRef.current.cornerRoutine
                  : attClub.tactics.cornerRoutine || 'FAR_POST';
              if ((routine as string) === 'SHORT' || routine === 'SHORT_CORNER') {
                const shortMate =
                  actors
                    .filter(
                      (a) =>
                        a.team === setPiece.attTeam &&
                        a.id !== kicker.id &&
                        a.slotIndex > 0 &&
                        !a.sentOff
                    )
                    .sort(
                      (a, b) =>
                        Math.hypot(a.x - setPiece.ballX, a.y - setPiece.ballY) -
                        Math.hypot(b.x - setPiece.ballX, b.y - setPiece.ballY)
                    )[0] || kicker;
                if (isHome) {
                  matchState.homePassesAtt++;
                  matchState.homePassesComp++;
                } else {
                  matchState.awayPassesAtt++;
                  matchState.awayPassesComp++;
                }
                recordPlayerStat(kicker.player.id, 'passesAtt', 1);
                recordPlayerStat(kicker.player.id, 'passesComp', 1);
                ball.lastPasserId = kicker.player.id;
                ball.lastPasserName = kicker.player.name;
                ball.lastPassTeam = setPiece.attTeam;
                ball.isSetPieceShot = false;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.targetX = shortMate.x;
                ball.targetY = shortMate.y;
                ball.curveMag = 0;
                ball.peakZ = 0.06;
                ball.multiBounce = false;
                ball.isLeadPass = false;
                ball.isAerialCross = false;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.25;
                ball.carrierId = shortMate.id;
                ball.carryTouchesLeft = 2;
                actionCooldown = 0.05;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = 0;
                ball.passColor = '#38BDF8';
                ball.passLineTimer = 0.45;
              } else {
                // Whip a high Magnus-curved cross to Near Post or Far Post!
                const targetSlotIdx = routine === 'FAR_POST' ? 2 : 9;
                const aerialTarget =
                  actors.find(
                    (a) =>
                      a.team === setPiece.attTeam &&
                      a.slotIndex === targetSlotIdx &&
                      !a.sentOff
                  ) ||
                  actors.find(
                    (a) => a.team === setPiece.attTeam && a.slotIndex === 9 && !a.sentOff
                  ) ||
                  kicker;
                const defCandidates = actors.filter(
                  (a) => a.team !== setPiece.attTeam && a.slotIndex > 0 && !a.sentOff
                );
                const markerDef =
                  defCandidates.reduce((best, d) =>
                    Math.hypot(d.x - aerialTarget.x, d.y - aerialTarget.y) <
                    Math.hypot(best.x - aerialTarget.x, best.y - aerialTarget.y)
                      ? d
                      : best
                  , defCandidates[0]) || oppGk;

                const isTopCorner = setPiece.ballY < 0.5;
                const routineY =
                  routine === 'NEAR_POST'
                    ? isTopCorner
                      ? 0.41
                      : 0.59
                    : isTopCorner
                      ? 0.58
                      : 0.42;

                if (isHome) matchState.homePassesAtt++;
                else matchState.awayPassesAtt++;
                recordPlayerStat(kicker.player.id, 'passesAtt', 1);

                ball.lastPasserId = kicker.player.id;
                ball.lastPasserName = kicker.player.name;
                ball.lastPassTeam = setPiece.attTeam;
                ball.isSetPieceShot = false;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.targetX = isHome ? 0.905 : 0.095;
                ball.targetY = routineY + (Math.random() - 0.5) * 0.04;
                ball.curveMag = (isTopCorner ? 1 : -1) * (isHome ? 0.075 : -0.075);
                ball.peakZ = 0.52;
                ball.multiBounce = false;
                ball.isLeadPass = true;
                ball.isAerialCross = true;
                ball.aerialMarkerId = markerDef.id;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.44;
                ball.carrierId = aerialTarget.id;
                ball.carryTouchesLeft = 1;
                actionCooldown = 0.05;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor = '#F43F5E';
                ball.passLineTimer = 0.55;
              }
            } else {
              // FREE_KICK (direct shot, wide/medium aerial box cross, or deep tactical build-up pass) or PENALTY
              const isPen = setPiece.kind === 'PENALTY';
              const fkGoalX = isHome ? 0.96 : 0.04;
              const fkDistToGoal = Math.hypot(
                fkGoalX - setPiece.ballX,
                (0.5 - setPiece.ballY) * 0.72
              );
              const isWideFk = Math.abs(setPiece.ballY - 0.5) >= 0.25;

              if (!isPen && fkDistToGoal > 0.42) {
                // Deep-half Free Kick -> crisp tactical distribution to midfield / wing outlet
                const buildOptions = actors
                  .filter(
                    (a) =>
                      a.team === setPiece.attTeam &&
                      a.id !== kicker.id &&
                      a.slotIndex > 0 &&
                      !a.sentOff
                  )
                  .sort(
                    (a, b) =>
                      Math.hypot(a.x - setPiece.ballX, a.y - setPiece.ballY) -
                      Math.hypot(b.x - setPiece.ballX, b.y - setPiece.ballY)
                  );
                const passTarget = buildOptions[1] || buildOptions[0] || kicker;
                if (isHome) {
                  matchState.homePassesAtt++;
                  matchState.homePassesComp++;
                } else {
                  matchState.awayPassesAtt++;
                  matchState.awayPassesComp++;
                }
                recordPlayerStat(kicker.player.id, 'passesAtt', 1);
                recordPlayerStat(kicker.player.id, 'passesComp', 1);
                ball.lastPasserId = kicker.player.id;
                ball.lastPasserName = kicker.player.name;
                ball.lastPassTeam = setPiece.attTeam;
                ball.lastTouchTeam = setPiece.attTeam;
                ball.isSetPieceShot = false;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.targetX = passTarget.x;
                ball.targetY = passTarget.y;
                ball.curveMag = (Math.random() - 0.5) * 0.025;
                ball.peakZ = 0.16;
                ball.multiBounce = false;
                ball.isLeadPass = false;
                ball.isAerialCross = false;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.34;
                ball.carrierId = passTarget.id;
                ball.carryTouchesLeft = 2;
                actionCooldown = 0.08;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor = '#38BDF8';
                ball.passLineTimer = 0.45;
              } else if (!isPen && (fkDistToGoal > 0.27 || isWideFk)) {
                // Wide or intermediate Free Kick -> curled aerial cross into penalty box!
                const aerialTarget =
                  actors.find(
                    (a) =>
                      a.team === setPiece.attTeam &&
                      (a.slotIndex === 9 || a.slotIndex === 2) &&
                      !a.sentOff
                  ) ||
                  actors.find(
                    (a) =>
                      a.team === setPiece.attTeam &&
                      a.id !== kicker.id &&
                      a.slotIndex > 0 &&
                      !a.sentOff
                  ) ||
                  kicker;
                const defCands = actors.filter(
                  (a) => a.team !== setPiece.attTeam && a.slotIndex > 0 && !a.sentOff
                );
                const markerDef =
                  defCands.reduce((best, d) =>
                    Math.hypot(d.x - aerialTarget.x, d.y - aerialTarget.y) <
                    Math.hypot(best.x - aerialTarget.x, best.y - aerialTarget.y)
                      ? d
                      : best
                  , defCands[0]) || oppGk;

                if (isHome) matchState.homePassesAtt++;
                else matchState.awayPassesAtt++;
                recordPlayerStat(kicker.player.id, 'passesAtt', 1);

                ball.lastPasserId = kicker.player.id;
                ball.lastPasserName = kicker.player.name;
                ball.lastPassTeam = setPiece.attTeam;
                ball.lastTouchTeam = setPiece.attTeam;
                ball.isSetPieceShot = false;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.targetX = isHome ? 0.895 : 0.105;
                ball.targetY = 0.5 + (Math.random() - 0.5) * 0.14;
                ball.curveMag =
                  (setPiece.ballY < 0.5 ? 1 : -1) * (isHome ? 0.065 : -0.065);
                ball.peakZ = 0.48;
                ball.multiBounce = false;
                ball.isLeadPass = true;
                ball.isAerialCross = true;
                ball.aerialMarkerId = markerDef.id;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.42;
                ball.carrierId = aerialTarget.id;
                ball.carryTouchesLeft = 1;
                actionCooldown = 0.06;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor = '#F43F5E';
                ball.passLineTimer = 0.52;
                setBannerText(
                  `${minuteInt}' 🎯 UMPAN TENDANGAN BEBAS! ${kicker.player.name} (${attClub.shortName}) melambungkan bola melengkung ke kotak penalti ${defClub.shortName}!`
                );
              } else if (!isPen && Math.random() < 0.16) {
                // Free-Kick Wall Deflection (16% of direct shooting-zone free kicks strike the 4-man wall!)
                if (isHome) matchState.homeShots++;
                else matchState.awayShots++;
                const cornerY = setPiece.ballY < 0.5 ? 0.02 : 0.98;
                const cornerX = isHome ? 0.99 : 0.01;
                trauma = 0.28;
                soundEngine.playKick(true);
                spawnParticles(
                  (isHome ? setPiece.ballX + 0.08 : setPiece.ballX - 0.08) * canvas.width,
                  setPiece.ballY * canvas.height,
                  12,
                  '#38BDF8',
                  95
                );
                setBannerText(
                  `${minuteInt}' 🧱 MEMBENTUR PAGAR BETIS! Tendangan bebas ${kicker.player.name} (${attClub.shortName}) membentur pagar betis ${defClub.shortName} dan berbelok menghasilkan Sepak Pojok!`
                );
                callout = {
                  text: `🧱 DEFLECTED WALL! CORNER`,
                  x: isHome ? 0.86 : 0.14,
                  y: setPiece.ballY,
                  timer: 1.2,
                  color: '#38BDF8',
                };
                initiateSetPiece('CORNER', setPiece.attTeam, cornerX, cornerY);
              } else {
                const penRes = isPen
                  ? evaluatePenaltyKickOutcome(
                      kicker.player,
                      oppGk.player,
                      Math.random,
                      false
                    )
                  : null;

                if (isHome) {
                  matchState.homeShots++;
                  if (!penRes || penRes.isOnTarget) matchState.homeShotsOT++;
                  if (isPen) matchState.homeBigChances++;
                } else {
                  matchState.awayShots++;
                  if (!penRes || penRes.isOnTarget) matchState.awayShotsOT++;
                  if (isPen) matchState.awayBigChances++;
                }
                syncLiveStatsToUi();

                const isGoal = penRes
                  ? penRes.isGoal
                  : Math.random() < 0.42;
                const cornerY = penRes
                  ? penRes.targetY
                  : 0.5 + (Math.random() > 0.5 ? 1 : -1) * (0.014 + Math.random() * 0.028);
                const resolvedOutcome = penRes
                  ? penRes.shotOutcome2D
                  : isGoal
                  ? 'GOAL'
                  : 'SAVE';

                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = true;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = penRes ? penRes.flightDuration : 0.38;
                ball.curveMag = penRes
                  ? penRes.curveMag
                  : (setPiece.ballY < 0.5 ? 1 : -1) * 0.058;
                ball.peakZ = penRes ? penRes.peakZ : 0.44;
                ball.multiBounce = false;
                ball.shotActive = true;
                ball.shotShooterId = kicker.id;
                ball.shotAttTeam = setPiece.attTeam;
                ball.shotMinute = minuteInt;
                ball.carrierId = null;
                ball.shotOutcome = resolvedOutcome;
                ball.targetX =
                  resolvedOutcome === 'GOAL'
                    ? isHome
                      ? 1.006
                      : -0.006
                    : resolvedOutcome === 'WOODWORK'
                    ? isHome
                      ? 0.998
                      : 0.002
                    : resolvedOutcome === 'MISS'
                    ? isHome
                      ? 1.016
                      : -0.016
                    : oppGk.x + (isHome ? -0.005 : 0.005);
                ball.targetY =
                  resolvedOutcome === 'SAVE'
                    ? Math.max(0.452, Math.min(0.548, cornerY))
                    : cornerY;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor =
                  resolvedOutcome === 'GOAL'
                    ? '#10B981'
                    : resolvedOutcome === 'WOODWORK'
                    ? '#FACC15'
                    : resolvedOutcome === 'SAVE'
                    ? '#F59E0B'
                    : '#EF4444';
                ball.passLineTimer = 0.52;
              }
            }
          }
        } else if (ball.inFlight) {
          // 3. Evaluate 2.5D Quadratic Bézier Flight with Magnus Swerve & Multi-Bounce
          ball.flightProgress = Math.min(
            1,
            ball.flightProgress + simDt / Math.max(0.12, ball.flightDuration)
          );

          // Offside Trap Whistle mid-pass as ball heads toward offside receiver!
          if (ball.offsidePending && ball.flightProgress >= ball.offsidePending.triggerAt) {
            const pending = ball.offsidePending;
            ball.offsidePending = null;
            ball.inFlight = false;
            ball.shotActive = false;
            ball.isLeadPass = false;
            ball.lastPasserId = '';
            ball.lastPasserName = '';
            if (pending.defTeam === 'AWAY') matchState.homeOffsides++;
            else matchState.awayOffsides++;
            offsideFlash = { active: true, lineX: pending.offsideLineX, timer: 1.55 };
            soundEngine.playCrowdReaction('OFFSIDE', pending.defTeam === 'HOME');
            const minOff = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
            setBannerText(
              `${minOff}' 🚩 OFFSIDE! ${pending.attackerName} (${pending.attShort}) berdiri lebih depan dari bek terakhir ${pending.defShort} saat umpan terobosan dilepaskan.`
            );
            soundEngine.speakCommentary(
              `Bendera terangkat! Offside untuk ${pending.attackerName}.`,
              false
            );
            initiateSetPiece(
              'OFFSIDE',
              pending.defTeam,
              Math.max(0.1, Math.min(0.9, pending.x)),
              Math.max(0.14, Math.min(0.86, pending.y))
            );
          }

          // Gently track moving receiver's open-space run during passes
          if (!ball.shotActive && !ball.throwInPending && carrier && ball.flightProgress < 0.75) {
            ball.targetX += (carrier.x - ball.targetX) * Math.min(1, simDt * 4.5);
            ball.targetY += (carrier.y - ball.targetY) * Math.min(1, simDt * 4.5);
          }

          // Aerial Jump Anticipation for Crosses & Corner Kicks (Attacker + Marking Defender leap into the air!)
          if (!ball.shotActive && ball.isAerialCross && carrier && ball.flightProgress > 0.42) {
            carrier.x += (ball.targetX - carrier.x) * Math.min(1, simDt * 6.5);
            carrier.y += (ball.targetY - carrier.y) * Math.min(1, simDt * 6.5);
            if (carrier.z === 0 && carrier.vz === 0) {
              carrier.vz = 0.92;
            }
            const marker = actors.find((a) => a.id === ball.aerialMarkerId);
            if (marker) {
              marker.x += (ball.targetX - marker.x) * Math.min(1, simDt * 6.2);
              marker.y += (ball.targetY - marker.y) * Math.min(1, simDt * 6.2);
              if (marker.z === 0 && marker.vz === 0) {
                marker.vz = 0.88;
              }
            }
          }

          // Goalkeeper Airborne Diving Anticipation during Incoming Shots ("Kiper Terbang Menepis")
          if (ball.shotActive && ball.flightProgress > 0.26) {
            const oppGk = actors.find(
              (a) => a.team !== ball.shotAttTeam && a.slotIndex === 0
            );
            if (oppGk) {
              const dyDive = ball.targetY - oppGk.y;
              oppGk.diveDirY = dyDive >= 0 ? 1 : -1;
              oppGk.aerialAction = 'GK_DIVE';
              oppGk.aerialTimer = 0.42;
              if (oppGk.z === 0 && oppGk.vz === 0) {
                oppGk.vz = 0.78;
              }
              oppGk.y = Math.max(
                0.448,
                Math.min(0.552, oppGk.y + dyDive * Math.min(1, simDt * 8.5))
              );
            }
          }

          const sample = evaluateMagnusBezierFlight(
            ball.fromX,
            ball.fromY,
            ball.targetX,
            ball.targetY,
            ball.flightProgress,
            ball.curveMag,
            ball.peakZ,
            ball.multiBounce
          );

          ball.vx = (sample.x - ball.x) / Math.max(0.008, simDt);
          ball.vy = (sample.y - ball.y) / Math.max(0.008, simDt);
          ball.x = sample.x;
          ball.y = sample.y;
          ball.z = sample.z;
          ball.spinAngle +=
            simDt *
            (ball.shotActive ? 24 : 15) *
            (ball.curveMag >= 0 ? 1 : -1);

          // Spawn turf/water/snow spray particles on multi-bounce grass contact
          if (sample.bounced && Math.random() < 0.45) {
            spawnParticles(
              ball.x * canvas.width,
              ball.y * canvas.height,
              3,
              propsRef.current.weatherMode === 'RAINY_STORM'
                ? '#7DD3FC'
                : propsRef.current.weatherMode === 'SNOW_WINTER'
                  ? '#F8FAFC'
                  : '#4ADE80',
              45
            );
          }

          // Real-time trajectory pass interception when a low pass crosses an alert defender
          let trajectoryStopped = false;
          if (
            !ball.shotActive &&
            !ball.isSetPieceShot &&
            !ball.isAerialCross &&
            ball.z < 0.24 &&
            ball.flightProgress > 0.16 &&
            ball.flightProgress < 0.86 &&
            ball.lastPassTeam
          ) {
            const defClub = ball.lastPassTeam === 'HOME' ? ac : hc;
            const attPassClub = ball.lastPassTeam === 'HOME' ? hc : ac;
            const isCompact =
              defClub.tactics.pressing === 'LOW_BLOCK' ||
              defClub.tactics.mentality === 'DEFENSIVE';
            const passInDefBoxZone =
              defClub === ac ? ball.x > 0.72 : ball.x < 0.28;
            const highPressTrapZone =
              (defClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                defClub.tactics.pressing === 'GEGENPRESS') &&
              (attPassClub.tactics.mentality === 'DEFENSIVE' ||
                attPassClub.tactics.pressing === 'LOW_BLOCK') &&
              (defClub === hc ? ball.x > 0.5 : ball.x < 0.5);
            const interceptRadius = highPressTrapZone
              ? 0.036
              : isCompact && passInDefBoxZone
                ? 0.029
                : 0.02;
            const interceptor = actors.find(
              (d) =>
                d.team !== ball.lastPassTeam &&
                d.slotIndex > 0 &&
                !d.sentOff &&
                Math.hypot(d.x - ball.x, d.y - ball.y) < interceptRadius
            );
            const interceptChance = highPressTrapZone
              ? 0.54
              : isCompact && passInDefBoxZone
                ? 0.34
                : 0.24;
            if (interceptor && Math.random() < interceptChance) {
              trajectoryStopped = true;
              ball.inFlight = false;
              ball.z = 0;
              ball.carrierId = interceptor.id;
              ball.lastTouchTeam = interceptor.team;
              ball.lastPassTeam = interceptor.team;
              ball.carryTouchesLeft = 2;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
              if (interceptor.team === 'HOME') matchState.homeTackles++;
              else matchState.awayTackles++;
              recordPlayerStat(interceptor.player.id, 'tackles', 1);
              bumpPlayerRating(interceptor.player.id, 0.22);
              syncLiveStatsToUi();
              interceptor.flashTimer = 0.18;
              soundEngine.playKick(false);
              callout = {
                text: `🛡️ INTERSEP! ${getDisplayShortName(interceptor.player.name)}`,
                x: interceptor.x,
                y: Math.max(0.14, interceptor.y - 0.07),
                timer: 0.9,
                color: '#38BDF8',
              };
            }
          }

          // Sweeper Keeper rushes out to clear deep through-balls when HIGH_LINE is active!
          if (
            !trajectoryStopped &&
            !ball.shotActive &&
            ball.isLeadPass &&
            ball.flightProgress > 0.65 &&
            ball.lastPassTeam
          ) {
            const defTeamSide: 'HOME' | 'AWAY' =
              ball.lastPassTeam === 'HOME' ? 'AWAY' : 'HOME';
            const defClub = defTeamSide === 'HOME' ? hc : ac;
            const sweepGk = actors.find(
              (a) => a.team === defTeamSide && a.slotIndex === 0
            );
            if (
              sweepGk &&
              defClub.tactics.defensiveLine === 'HIGH_LINE' &&
              Math.hypot(sweepGk.x - ball.x, sweepGk.y - ball.y) < 0.095 &&
              Math.random() < 0.42
            ) {
              trajectoryStopped = true;
              ball.inFlight = false;
              ball.isLeadPass = false;
              ball.z = 0;
              ball.carrierId = sweepGk.id;
              ball.lastTouchTeam = sweepGk.team;
              ball.lastPassTeam = sweepGk.team;
              ball.carryTouchesLeft = 1;
              sweepGk.x = ball.x;
              sweepGk.y = ball.y;
              sweepGk.flashTimer = 0.28;
              soundEngine.playKick(true);
              const swpMin = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
              setBannerText(
                `${swpMin}' 🧤 SWEEPER KEEPER! ${sweepGk.player.name} (${defClub.shortName}) keluar sarang memotong umpan terobosan lawan!`
              );
              callout = {
                text: `🧤 SWEEPER KEEPER! ${getDisplayShortName(sweepGk.player.name)}`,
                x: sweepGk.x,
                y: Math.max(0.14, sweepGk.y - 0.08),
                timer: 1.15,
                color: '#10B981',
              };
            }
          }

          // Real-time shot block when an open-play low shot strikes a closing defender
          if (
            !trajectoryStopped &&
            ball.shotActive &&
            !ball.isSetPieceShot &&
            ball.z < 0.22 &&
            ball.flightProgress > 0.12 &&
            ball.flightProgress < 0.56
          ) {
            const blocker = actors.find(
              (d) =>
                d.team !== ball.shotAttTeam &&
                d.slotIndex > 0 &&
                !d.sentOff &&
                Math.hypot(d.x - ball.x, d.y - ball.y) < 0.02
            );
            if (blocker && Math.random() < 0.28) {
              trajectoryStopped = true;
              ball.inFlight = false;
              ball.shotActive = false;
              ball.z = 0;
              ball.carrierId = blocker.id;
              ball.lastTouchTeam = blocker.team;
              ball.lastPassTeam = blocker.team;
              ball.carryTouchesLeft = 2;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
              if (blocker.team === 'HOME') matchState.homeTackles++;
              else matchState.awayTackles++;
              recordPlayerStat(blocker.player.id, 'tackles', 1);
              bumpPlayerRating(blocker.player.id, 0.26);
              syncLiveStatsToUi();
              blocker.flashTimer = 0.2;
              trauma = 0.22;
              soundEngine.playKick(true);
              shotRecords.push({
                x: ball.fromX,
                y: ball.fromY,
                toX: blocker.x,
                toY: blocker.y,
                team: ball.shotAttTeam,
                outcome: 'BLOCKED',
                minute: ball.shotMinute,
                playerName: blocker.player.name,
              });
              setShotMapList([...shotRecords]);
              spawnParticles(
                ball.x * canvas.width,
                ball.y * canvas.height,
                10,
                '#F59E0B',
                95
              );
              const blkMin = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
              setBannerText(
                `${blkMin}' 🛡️ DIBLOK! ${blocker.player.name} (${blocker.team === 'HOME' ? hc.shortName : ac.shortName}) memasang badan memblok tembakan keras!`
              );
              callout = {
                text: `🛡️ BLOK! ${getDisplayShortName(blocker.player.name)}`,
                x: blocker.x,
                y: Math.max(0.14, blocker.y - 0.07),
                timer: 1.0,
                color: '#F59E0B',
              };
            }
          }

          // Resolve flight arrival
          if (!trajectoryStopped && ball.flightProgress >= 1) {
            ball.inFlight = false;
            ball.z = 0;
            ball.x = ball.targetX;
            ball.y = ball.targetY;
            ball.isLeadPass = false;

            if (ball.shotActive) {
              ball.shotActive = false;
              const finishKind = ball.shotKind;
              ball.shotKind = 'NORMAL';
              const isHome = ball.shotAttTeam === 'HOME';
              const attClub = isHome ? hc : ac;
              const defClub = isHome ? ac : hc;
              const shooter =
                actors.find((a) => a.id === ball.shotShooterId) || actors[9];
              const oppGk = actors.find(
                (a) => a.team !== ball.shotAttTeam && a.slotIndex === 0
              )!;
              const minuteInt = ball.shotMinute;

              shotRecords.push({
                x: ball.fromX,
                y: ball.fromY,
                toX: ball.targetX,
                toY: ball.targetY,
                team: ball.shotAttTeam,
                outcome:
                  ball.shotOutcome === 'GOAL' || ball.shotOutcome === 'OWN_GOAL'
                    ? 'GOAL'
                    : ball.shotOutcome === 'SAVE'
                      ? 'SAVE'
                      : ball.shotOutcome === 'WOODWORK'
                        ? 'WOODWORK'
                        : 'MISS',
                minute: minuteInt,
                playerName: shooter.player.name,
              });
              setShotMapList([...shotRecords]);

              if (ball.shotOutcome === 'GOAL' || ball.shotOutcome === 'OWN_GOAL') {
                const isOwnGoal = ball.shotOutcome === 'OWN_GOAL';
                if (isHome) {
                  matchState.homeGoals++;
                  netRippleRight = 1.0;
                  netImpactYRight = ball.y;
                } else {
                  matchState.awayGoals++;
                  netRippleLeft = 1.0;
                  netImpactYLeft = ball.y;
                }
                if (!isOwnGoal) {
                  shooter.goalsScored++;
                  bumpPlayerRating(shooter.player.id, 1.15);
                  recordPlayerStat(shooter.player.id, 'goals', 1);
                }
                bumpPlayerRating(oppGk.player.id, -0.2);

                // Knee-slide celebration turf mark!
                spawnTurfMark(
                  isHome ? 0.89 : 0.11,
                  shooter.y < 0.5 ? 0.16 : 0.84,
                  shooter.angle,
                  true
                );

                // Occasional VAR Check drama on tight goals!
                if (!isOwnGoal && Math.random() < 0.22) {
                  setVarCheckBanner(
                    `📺 VAR CHECK (${minuteInt}'): MENINJAU POSISI OFFSIDE — ✓ KEPUTUSAN: GOL SAH UNTUK ${attClub.shortName}!`
                  );
                  varBannerTimer = 2.4;
                }

                const validAssist =
                  !isOwnGoal &&
                  !ball.isSetPieceShot &&
                  Boolean(ball.lastPasserId) &&
                  ball.lastPassTeam === ball.shotAttTeam &&
                  ball.lastPasserId !== shooter.player.id;
                if (validAssist) {
                  bumpPlayerRating(ball.lastPasserId, 0.65);
                  recordPlayerStat(ball.lastPasserId, 'assists', 1);
                }

                const finishLabel =
                  isOwnGoal
                    ? 'lewat pantulan Gol Bunuh Diri (Own Goal)'
                    : finishKind === 'HEADER'
                      ? 'lewat sundulan tajam'
                      : finishKind === 'VOLLEY'
                        ? 'lewat tendangan voli keras'
                        : finishKind === 'CHIP'
                          ? 'lewat tendangan cungkil (Chip Shot) indah'
                          : finishKind === 'SCREAMER'
                            ? 'lewat roket jarak jauh (Long-Shot Screamer)'
                            : `(SHO ${shooter.player.abilities.shooting})`;

                const assistText = validAssist
                  ? ` (Assist: ${ball.lastPasserName})`
                  : '';

                const newEv: MatchEvent = {
                  minute: minuteInt,
                  type: isOwnGoal ? 'OWN_GOAL' : 'GOAL',
                  teamId: attClub.id,
                  playerId: shooter.player.id,
                  playerName: shooter.player.name,
                  secondaryPlayerId: validAssist ? ball.lastPasserId : undefined,
                  secondaryPlayerName: validAssist
                    ? ball.lastPasserName
                    : undefined,
                  description: isOwnGoal
                    ? `⚽ GOL BUNUH DIRI! Sapuan bola mengenai bek ${defClub.shortName} dan berbelok masuk ke gawang sendiri (${minuteInt}')!`
                    : `GOL! ${shooter.player.name}${assistText} ${finishLabel} menjebol gawang ${defClub.shortName} pada menit ${minuteInt}'!`,
                };
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                matchState.events.push(newEv);
                setLiveEvents([...matchState.events]);
                setLiveRatings({ ...matchState.ratings });
                setLivePlayerStats({ ...matchState.playerStats });
                syncLiveStatsToUi();
                setScore({
                  home: matchState.homeGoals,
                  away: matchState.awayGoals,
                });
                setBannerText(
                  `${minuteInt}' ⚽ GOOOL ${attClub.shortName}! ${shooter.player.name}${assistText} mencetak gol ${finishLabel}! Skor ${hc.shortName} ${matchState.homeGoals} - ${matchState.awayGoals} ${ac.shortName}`
                );
                soundEngine.speakCommentary(
                  `Gol untuk ${attClub.name}! Dicetak oleh ${shooter.player.name} pada menit ke ${minuteInt}. Skor menjadi ${matchState.homeGoals} ${matchState.awayGoals}!`,
                  true
                );

                callout = {
                  text:
                    isOwnGoal
                      ? `⚽ OWN GOAL! ${attClub.shortName}`
                      : finishKind === 'HEADER'
                        ? `💥 GOL SUNDULAN! ${getDisplayShortName(shooter.player.name).toUpperCase()}!`
                        : finishKind === 'VOLLEY'
                          ? `🚀 GOL VOLI! ${getDisplayShortName(shooter.player.name).toUpperCase()}!`
                          : finishKind === 'CHIP'
                            ? `🎯 CHIP GOAL! ${getDisplayShortName(shooter.player.name).toUpperCase()}!`
                            : finishKind === 'SCREAMER'
                              ? `☄️ SCREAMER! ${getDisplayShortName(shooter.player.name).toUpperCase()}!`
                              : `⚽ GOL! ${getDisplayShortName(shooter.player.name).toUpperCase()}!`,
                  x: 0.5,
                  y: 0.32,
                  timer: 2.3,
                  color: '#10B981',
                };
                hitstopTimer = 0.06;
                trauma = 0.88;
                officials.referee.whistleTimer = 1.2;
                spawnParticles(
                  ball.x * canvas.width,
                  ball.y * canvas.height,
                  36,
                  attClub.primaryColor,
                  195
                );
                soundEngine.playGoalFanfare();
                soundEngine.playCrowdReaction('GOAL', isHome);

                // Push ball deep into the back of the goal net & pick varied iconic celebration style!
                ball.x = isHome ? 1.008 : -0.008;
                ball.y = Math.max(0.455, Math.min(0.545, ball.y));
                ball.celebrationX = isHome ? 0.905 : 0.095;
                ball.celebrationY = shooter.y < 0.5 ? 0.14 : 0.86;
                const customCeleb = shooter.player.customAppearance
                  ?.goalCelebration as GoalCelebrationStyle | undefined;
                ball.celebrationStyle =
                  customCeleb &&
                  ALL_GOAL_CELEBRATION_STYLES.includes(customCeleb)
                    ? customCeleb
                    : ALL_GOAL_CELEBRATION_STYLES[
                        (matchState.homeGoals +
                          matchState.awayGoals +
                          minuteInt +
                          (shooter.player.number || 0)) %
                          ALL_GOAL_CELEBRATION_STYLES.length
                      ];
                ball.lastGoalScorerId = shooter.id;
                ball.lastGoalScorerName = isOwnGoal
                  ? `${shooter.player.name} (OG)`
                  : shooter.player.name;
                ball.lastGoalScorerNumber =
                  shooter.player.number || shooter.slotIndex + 1;
                ball.lastGoalMinute = minuteInt;
                ball.lastGoalBadge = isOwnGoal
                  ? '⚽ OWN GOAL!'
                  : finishKind === 'HEADER'
                    ? '💥 GOL SUNDULAN!'
                    : finishKind === 'VOLLEY'
                      ? '🚀 GOL VOLI!'
                      : finishKind === 'CHIP'
                        ? '🎯 CHIP GOAL!'
                        : finishKind === 'SCREAMER'
                          ? '☄️ SCREAMER!'
                          : '⚽ GOOOL!';
                const kickOffTeam = isHome ? 'AWAY' : 'HOME';
                const kickOffSt = actors.find(
                  (a) => a.team === kickOffTeam && a.slotIndex === 9 && !a.sentOff
                );
                ball.nextKickOffId = kickOffSt?.id || oppGk.id;
                ball.carrierId = null;
                ball.goalResetTimer = 2.8;
                goalReplayEnabledForGoal = loadMatch3DPreferences().autoGoalReplay ?? true;
                goalReplayRecElapsed = 0;
                goalReplayFrozen = false;
                lastReplayRecClock = simPlayClockSec;
                pushGoalReplayFrame(simPlayClockSec);
                frozenGoalReplayBuffer = liveGoalReplayBuffer.slice();
              } else if (ball.shotOutcome === 'SAVE') {
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                if (isHome) matchState.awaySaves++;
                else matchState.homeSaves++;
                recordPlayerStat(oppGk.player.id, 'saves', 1);
                bumpPlayerRating(oppGk.player.id, 0.45);
                syncLiveStatsToUi();
                oppGk.flashTimer = 0.25;
                oppGk.scaleX = 1.36;
                oppGk.scaleY = 0.74;
                oppGk.aerialAction = 'GK_DIVE';
                oppGk.aerialTimer = 0.55;
                oppGk.z = Math.max(oppGk.z, 0.42);
                oppGk.vz = 0.38;
                hitstopTimer = 0.04;
                trauma = 0.38;
                spawnParticles(
                  oppGk.x * canvas.width,
                  oppGk.y * canvas.height,
                  16,
                  '#FACC15',
                  115
                );
                soundEngine.playKick(true);
                soundEngine.playCrowdReaction('SAVE', !isHome);

                const saveRoll = Math.random();
                if (saveRoll < 0.38) {
                  // Goalkeeper parries the ball out for a Corner Kick!
                  const cornerY = ball.y < 0.5 ? 0.02 : 0.98;
                  const cornerX = isHome ? 0.99 : 0.01;
                  initiateSetPiece('CORNER', ball.shotAttTeam, cornerX, cornerY);
                } else if (saveRoll < 0.58) {
                  // GK Spill & Goalmouth Scramble (Kemelut Depan Gawang / Bola Liar)!
                  const spillX = isHome ? 0.9 : 0.1;
                  const spillY = 0.5 + (Math.random() - 0.5) * 0.16;
                  const scrambleWinner =
                    actors
                      .filter((a) => a.slotIndex > 0 && !a.sentOff)
                      .sort(
                        (a, b) =>
                          Math.hypot(a.x - spillX, a.y - spillY) -
                          Math.hypot(b.x - spillX, b.y - spillY)
                      )[0] || oppGk;
                  ball.fromX = oppGk.x;
                  ball.fromY = oppGk.y;
                  ball.targetX = spillX;
                  ball.targetY = spillY;
                  ball.peakZ = 0.18;
                  ball.curveMag = 0;
                  ball.multiBounce = true;
                  ball.inFlight = true;
                  ball.flightProgress = 0;
                  ball.flightDuration = 0.22;
                  ball.carrierId = scrambleWinner.id;
                  ball.lastTouchTeam = scrambleWinner.team;
                  ball.lastPassTeam = scrambleWinner.team;
                  ball.carryTouchesLeft = 1;
                  setBannerText(
                    `${minuteInt}' 🔥 KEMELUT DEPAN GAWANG! Tepisan ${oppGk.player.name} menghasilkan bola liar (loose ball) di kotak 6 yard!`
                  );
                  callout = {
                    text: `🔥 BOLA LIAR! SCRAMBLE`,
                    x: spillX,
                    y: Math.max(0.16, spillY - 0.07),
                    timer: 1.15,
                    color: '#F97316',
                  };
                } else {
                  oppGk.aerialAction = 'NONE';
                  oppGk.aerialTimer = 0;
                  oppGk.diveDirY = 0;
                  ball.carrierId = oppGk.id;
                  ball.lastTouchTeam = oppGk.team;
                  ball.lastPassTeam = oppGk.team;
                  ball.carryTouchesLeft = 2;
                  ball.x = oppGk.x;
                  ball.y = oppGk.y;
                  ball.z = 0.34;
                  setBannerText(
                    `${minuteInt}' 🧤 TERBANG MENEPIS! ${oppGk.player.name} melayang di udara menggagalkan ${finishKind === 'HEADER' ? 'sundulan tajam' : finishKind === 'VOLLEY' ? 'tendangan voli' : 'tembakan keras'} ${shooter.player.name}!`
                  );
                  soundEngine.speakCommentary(
                    `Penyelamatan gemilang dari ${oppGk.player.name}!`,
                    false
                  );
                  callout = {
                    text: `🧤 DIVING SAVE! ${getDisplayShortName(oppGk.player.name)}`,
                    x: oppGk.x,
                    y: Math.max(0.15, oppGk.y - 0.08),
                    timer: 1.3,
                    color: '#F59E0B',
                  };
                }
              } else if (ball.shotOutcome === 'WOODWORK') {
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                hitstopTimer = 0.05;
                trauma = 0.68;
                woodworkImpact = {
                  side: isHome ? 'RIGHT' : 'LEFT',
                  timer: 1.0,
                  impactZ: (ball.y - 0.5) * 6.8,
                };
                soundEngine.playPostClang();
                soundEngine.playCrowdReaction('NEAR_MISS', isHome);
                soundEngine.speakCommentary(
                  `Membentur tiang gawang! Peluang emas ${shooter.player.name} hampir berbuah gol!`,
                  false
                );
                spawnParticles(
                  ball.x * canvas.width,
                  ball.y * canvas.height,
                  22,
                  '#FACC15',
                  155
                );
                const rebX = isHome ? 0.88 : 0.12;
                const rebY = 0.5 + (Math.random() - 0.5) * 0.22;
                const reboundCollector =
                  actors
                    .filter((a) => a.slotIndex > 0 && !a.sentOff)
                    .sort(
                      (a, b) =>
                        Math.hypot(a.x - rebX, a.y - rebY) -
                        Math.hypot(b.x - rebX, b.y - rebY)
                    )[0] || oppGk;
                ball.fromX = ball.x;
                ball.fromY = ball.y;
                ball.targetX = rebX;
                ball.targetY = rebY;
                ball.peakZ = 0.26;
                ball.curveMag = 0;
                ball.multiBounce = true;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.28;
                ball.carrierId = reboundCollector.id;
                ball.carryTouchesLeft = 1;
                setBannerText(
                  `${minuteInt}' ⚠️ CLANG! TIANG GAWANG! Tembakan ${shooter.player.name} (${attClub.shortName}) menghantam mistar gawang — bola pantul (rebound) kembali ke permainan!`
                );
                callout = {
                  text: `🔔 CLANG! TIANG GAWANG!`,
                  x: isHome ? 0.92 : 0.08,
                  y: 0.3,
                  timer: 1.35,
                  color: '#FACC15',
                };
              } else {
                // Shot missed past the goal line -> Goal Kick for defending team!
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                trauma = 0.18;
                soundEngine.playCrowdReaction('NEAR_MISS', isHome);
                const defTeam = isHome ? 'AWAY' : 'HOME';
                const gkKickX = isHome ? 0.945 : 0.055;
                setBannerText(
                  `${minuteInt}' 💨 MELEBAR! ${finishKind === 'HEADER' ? 'Sundulan' : finishKind === 'VOLLEY' ? 'Tendangan voli' : 'Tembakan'} ${shooter.player.name} (${attClub.shortName}) keluar garis gawang — Tendangan Gawang untuk ${defClub.shortName}.`
                );
                initiateSetPiece('GOAL_KICK', defTeam, gkKickX, 0.5);
              }
            } else if (ball.throwInPending) {
              const tp = ball.throwInPending;
              ball.throwInPending = null;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
              ball.isSetPieceShot = false;
              initiateSetPiece('THROW_IN', tp.team, tp.x, tp.y);
            } else if (ball.isAerialCross && carrier) {
              // Resolve Aerial Cross Duel: GK High Claim/Punch, Power Header, First-Time Volley, or Defender Heading Clearance!
              ball.isAerialCross = false;
              const isHome = carrier.team === 'HOME';
              const attClub = isHome ? hc : ac;
              const defClub = isHome ? ac : hc;
              const oppGk = actors.find(
                (a) => a.team !== carrier.team && a.slotIndex === 0
              )!;
              const marker =
                actors.find((a) => a.id === ball.aerialMarkerId && !a.sentOff) ||
                actors.find((a) => a.team !== carrier.team && a.slotIndex === 2 && !a.sentOff)!;
              const minuteInt = Math.max(
                1,
                Math.min(120, Math.round(simMinuteFloat))
              );

              // Check if cross enters 6-yard box where GK can jump and claim/punch!
              const distCrossToGk = Math.hypot(ball.x - oppGk.x, ball.y - oppGk.y);
              if (distCrossToGk < 0.085 && Math.random() < 0.32) {
                oppGk.z = 0.52;
                oppGk.vz = 0.35;
                oppGk.flashTimer = 0.25;
                oppGk.gkPunchTimer = 0.58;
                oppGk.aerialAction = 'NONE';
                oppGk.aerialTimer = 0;
                oppGk.diveDirY = 0;
                ball.carrierId = oppGk.id;
                ball.carryTouchesLeft = 2;
                ball.x = oppGk.x;
                ball.y = oppGk.y;
                ball.z = 0.34;
                soundEngine.playKick(false);
                setBannerText(
                  `${minuteInt}' 🧤 TANGKAPAN UDARA KIPER! ${oppGk.player.name} (${defClub.shortName}) melompat tinggi memetik bola umpan silang di kotak 6 yard!`
                );
                callout = {
                  text: `🧤 GK HIGH CLAIM! ${getDisplayShortName(oppGk.player.name)}`,
                  x: oppGk.x,
                  y: Math.max(0.14, oppGk.y - 0.08),
                  timer: 1.15,
                  color: '#10B981',
                };
              } else {
                const attAerial = getPlayerHeightCmAndAerialBonus(carrier.player);
                const defAerial = marker
                  ? getPlayerHeightCmAndAerialBonus(marker.player)
                  : { heightCm: 184, aerialBonus: 4 };
                const duel = resolveAerialDuelOutcome(
                  carrier.player.abilities.shooting + attAerial.aerialBonus,
                  carrier.player.abilities.stamina,
                  carrier.player.abilities.dribbling,
                  (marker ? marker.player.abilities.defending : 74) + defAerial.aerialBonus,
                  marker ? marker.player.abilities.stamina : 74,
                  0.5,
                  Math.random()
                );

                carrier.z = duel.attackerJumpZ;
                carrier.vz = 0.42;
                if (marker) {
                  marker.z = duel.defenderJumpZ;
                  marker.vz = 0.4;
                }

                if (duel.winner === 'DEFENDER' && marker) {
                  // Defender wins aerial duel and heads the ball clear toward midfield!
                  marker.aerialAction = 'CLEARANCE';
                  marker.aerialTimer = 0.65;
                  marker.flashTimer = 0.22;
                  marker.scaleX = 1.26;
                  marker.scaleY = 0.8;
                  bumpPlayerRating(marker.player.id, 0.3);
                  soundEngine.playKick(true);
                  spawnParticles(
                    marker.x * canvas.width,
                    marker.y * canvas.height,
                    10,
                    '#38BDF8',
                    80
                  );

                  const midMates = actors.filter(
                    (a) =>
                      a.team === marker.team &&
                      a.slotIndex >= 5 &&
                      a.slotIndex <= 8 &&
                      !a.sentOff
                  );
                  const clearTarget =
                    midMates[Math.floor(Math.random() * midMates.length)] || marker;

                  ball.fromX = ball.x;
                  ball.fromY = ball.y;
                  ball.lastPasserId = '';
                  ball.lastPasserName = '';
                  ball.isSetPieceShot = false;
                  ball.targetX = isHome
                    ? Math.max(0.45, clearTarget.x)
                    : Math.min(0.55, clearTarget.x);
                  ball.targetY = clearTarget.y;
                  ball.peakZ = 0.46;
                  ball.curveMag = (Math.random() - 0.5) * 0.04;
                  ball.multiBounce = true;
                  ball.inFlight = true;
                  ball.flightProgress = 0;
                  ball.flightDuration = 0.42;
                  ball.carrierId = clearTarget.id;
                  ball.lastTouchTeam = clearTarget.team;
                  ball.lastPassTeam = clearTarget.team;
                  ball.carryTouchesLeft = 2;

                  setBannerText(
                    `${minuteInt}' 🛡️ SAPUAN SUNDULAN! ${marker.player.name} (${attAerial.heightCm > 0 ? `${defAerial.heightCm}cm, ` : ''}${defClub.shortName}) melompat tinggi menyundul keluar umpan silang berbahaya!`
                  );
                  callout = {
                    text: `🛡️ HEADING CLEAR! ${getDisplayShortName(marker.player.name)}`,
                    x: marker.x,
                    y: Math.max(0.14, marker.y - 0.08),
                    timer: 1.15,
                    color: '#38BDF8',
                  };
                } else {
                  // Attacker wins the aerial cross -> count completed cross pass!
                  if (ball.lastPasserId) {
                    if (ball.lastPassTeam === 'HOME') matchState.homePassesComp++;
                    else matchState.awayPassesComp++;
                    recordPlayerStat(ball.lastPasserId, 'passesComp', 1);
                  }
                  const isVolley = duel.finishType === 'VOLLEY';
                  carrier.aerialAction = isVolley ? 'VOLLEY' : 'HEADER';
                  carrier.aerialTimer = 0.7;
                  carrier.flashTimer = 0.25;
                  carrier.scaleX = 1.34;
                  carrier.scaleY = 0.74;
                  soundEngine.playKick(true);
                  spawnParticles(
                    carrier.x * canvas.width,
                    carrier.y * canvas.height,
                    14,
                    isVolley ? '#F97316' : '#FACC15',
                    105
                  );

                  if (isHome) {
                    matchState.homeShots++;
                    matchState.homeBigChances++;
                  } else {
                    matchState.awayShots++;
                    matchState.awayBigChances++;
                  }

                  const shootSkill =
                    carrier.player.abilities.shooting * 0.75 +
                    carrier.player.abilities.stamina * 0.25 +
                    attAerial.aerialBonus * 0.5;
                  const gkSkill =
                    oppGk.player.abilities.defending * 0.75 +
                    oppGk.player.overall2015 * 0.25;
                  const onTargetChance = 0.56 + (shootSkill - 75) * 0.012;
                  const isOnTarget = Math.random() < onTargetChance;
                  const cornerY =
                    0.5 +
                    (Math.random() > 0.5 ? 1 : -1) *
                      (0.012 + Math.random() * 0.032);
                  const missY =
                    0.5 +
                    (Math.random() > 0.5 ? 1 : -1) *
                      (0.068 + Math.random() * 0.048);

                  ball.fromX = ball.x;
                  ball.fromY = ball.y;
                  ball.inFlight = true;
                  ball.flightProgress = 0;
                  ball.flightDuration = isVolley ? 0.21 : 0.27;
                  ball.curveMag = isVolley
                    ? (Math.random() - 0.5) * 0.05
                    : (Math.random() - 0.5) * 0.025;
                  ball.peakZ = isVolley ? 0.24 : 0.34;
                  ball.multiBounce = !isVolley && Math.random() < 0.45;
                  ball.shotActive = true;
                  ball.isSetPieceShot = false;
                  ball.shotKind = isVolley ? 'VOLLEY' : 'HEADER';
                  ball.shotShooterId = carrier.id;
                  ball.shotAttTeam = carrier.team;
                  ball.shotMinute = minuteInt;
                  ball.carrierId = null;

                  if (isOnTarget) {
                    if (isHome) matchState.homeShotsOT++;
                    else matchState.awayShotsOT++;
                    const goalProb =
                      0.32 + (shootSkill - gkSkill) * 0.009;
                    if (Math.random() < Math.max(0.14, Math.min(0.58, goalProb))) {
                      ball.shotOutcome = Math.random() < 0.04 ? 'OWN_GOAL' : 'GOAL';
                      ball.targetX = isHome ? 1.006 : -0.006;
                      ball.targetY = cornerY;
                      ball.passColor = '#10B981';
                    } else {
                      ball.shotOutcome = 'SAVE';
                      ball.targetX = oppGk.x + (isHome ? -0.005 : 0.005);
                      ball.targetY = Math.max(
                        0.452,
                        Math.min(0.548, cornerY * 0.85 + 0.5 * 0.15)
                      );
                      ball.passColor = '#F59E0B';
                    }
                  } else {
                    ball.shotOutcome = 'MISS';
                    ball.targetX = isHome ? 1.016 : -0.016;
                    ball.targetY = missY;
                    ball.passColor = '#94A3B8';
                  }
                  syncLiveStatsToUi();

                  ball.passFromX = ball.fromX;
                  ball.passFromY = ball.fromY;
                  ball.passToX = ball.targetX;
                  ball.passToY = ball.targetY;
                  ball.passCurveMag = ball.curveMag;
                  ball.passLineTimer = 0.45;

                  setBannerText(
                    isVolley
                      ? `${minuteInt}' 🚀 TENDANGAN VOLI! ${carrier.player.name} (${attClub.shortName}) menyambar bola di udara dengan sepakan voli keras!`
                      : `${minuteInt}' 💥 SUNDULAN TAJAM! ${carrier.player.name} (${attAerial.heightCm}cm, ${attClub.shortName}) melompat tinggi menyambut umpan silang!`
                  );
                  callout = {
                    text: isVolley
                      ? `🚀 VOLI KERAS! ${getDisplayShortName(carrier.player.name)}`
                      : `💥 HEADING! ${getDisplayShortName(carrier.player.name)}`,
                    x: carrier.x,
                    y: Math.max(0.14, carrier.y - 0.09),
                    timer: 1.15,
                    color: isVolley ? '#F97316' : '#FACC15',
                  };
                }
              }
            } else if (carrier) {
              // Receiver First-Touch Cushion & Natural Heavy Touch under Fatigue/Pressure!
              carrier.scaleX = 1.2;
              carrier.scaleY = 0.84;
              ball.firstTouchTimer = 0.18;
              const oppPressingClose = actors.find(
                (d) =>
                  d.team !== carrier.team &&
                  d.slotIndex > 0 &&
                  !d.sentOff &&
                  Math.hypot(d.x - carrier.x, d.y - carrier.y) < 0.065
              );
              if (
                oppPressingClose &&
                carrier.player.condition < 62 &&
                carrier.player.abilities.dribbling < 82 &&
                Math.random() < 0.16
              ) {
                // Bad First Touch (Salah Kontrol)!
                ball.carrierId = oppPressingClose.id;
                ball.lastTouchTeam = oppPressingClose.team;
                ball.lastPassTeam = oppPressingClose.team;
                ball.carryTouchesLeft = 2;
                callout = {
                  text: `⚠️ SALAH KONTROL! ${getDisplayShortName(carrier.player.name)}`,
                  x: carrier.x,
                  y: Math.max(0.14, carrier.y - 0.07),
                  timer: 0.9,
                  color: '#F59E0B',
                };
              } else if (ball.carryTouchesLeft <= 0) {
                ball.carryTouchesLeft =
                  carrier.player.abilities.dribbling >= 85 ? 3 : 2;
              }
            }
          }
        } else if (carrier && carrier.slotIndex === 0) {
          // 4a. Goalkeeper Holding Ball Inside Penalty Box (walks composedly to edge of 6-yard box facing upfield before distributing!)
          const isHome = carrier.team === 'HOME';
          const attackDir = isHome ? 1 : -1;
          const holdTargetX = isHome ? 0.072 : 0.928;
          const holdTargetY = Math.max(0.42, Math.min(0.58, carrier.y * 0.7 + 0.5 * 0.3));
          const dxHold = holdTargetX - carrier.x;
          const dyHold = holdTargetY - carrier.y;
          const distHold = Math.hypot(dxHold, dyHold);
          const gkWalkSpeed = distHold > 0.008 ? 0.038 : 0;
          const targetVx = distHold > 0.004 ? (dxHold / distHold) * gkWalkSpeed : 0;
          const targetVy = distHold > 0.004 ? (dyHold / distHold) * gkWalkSpeed : 0;
          carrier.vx += (targetVx - carrier.vx) * Math.min(1, simDt * 10);
          carrier.vy += (targetVy - carrier.vy) * Math.min(1, simDt * 10);
          carrier.x = isHome
            ? Math.max(0.018, Math.min(0.115, carrier.x + carrier.vx * simDt))
            : Math.max(0.885, Math.min(0.982, carrier.x + carrier.vx * simDt));
          carrier.y = Math.max(0.38, Math.min(0.62, carrier.y + carrier.vy * simDt));
          carrier.angle = lerpAngle(
            carrier.angle,
            isHome ? 0 : Math.PI,
            Math.min(1, simDt * 12)
          );
          const gkSpeedMag = Math.hypot(carrier.vx, carrier.vy);
          carrier.runPhase += simDt * (5.5 + gkSpeedMag * 70);
          const sinStride = Math.sin(carrier.runPhase);
          const curSign = sinStride >= 0 ? 1 : -1;
          if (curSign !== ball.lastTouchPhaseSign) {
            ball.lastTouchPhaseSign = curSign;
            if (ball.carryTouchesLeft > 0) {
              ball.carryTouchesLeft--;
            }
          }
          ball.x = carrier.x + attackDir * 0.004;
          ball.y = carrier.y;
          ball.z = 0.34;
        } else if (carrier) {
          // 4. Authentic Ball Carrying & First Touch Dribble Stride
          const isHome = carrier.team === 'HOME';
          const attackDir = isHome ? 1 : -1;
          const goalX = isHome ? 0.96 : 0.04;
          const goalY = 0.5;

          let desiredVx = goalX - carrier.x;
          let desiredVy = (goalY - carrier.y) * 0.52;
          const distToGoal = Math.hypot(desiredVx, desiredVy) || 1;
          desiredVx /= distToGoal;
          desiredVy /= distToGoal;

          // Weave around nearby defenders & pivot toward open half-space if central corridor is crowded
          let blockersAhead = 0;
          let blockerBiasY = 0;
          for (const d of actors) {
            if (d.team === carrier.team || d.slotIndex === 0 || d.sentOff) continue;
            const dx = carrier.x - d.x;
            const dy = carrier.y - d.y;
            const dist = Math.hypot(dx, dy);
            const fwdAhead = (d.x - carrier.x) * attackDir;
            if (fwdAhead > 0.01 && fwdAhead < 0.16 && Math.abs(d.y - carrier.y) < 0.095) {
              blockersAhead++;
              blockerBiasY += d.y - carrier.y;
            }
            if (dist > 0.001 && dist < 0.145) {
              if ((d.x - carrier.x) * attackDir > -0.03) {
                const repelStrength = ((0.145 - dist) / 0.145) * 1.2;
                desiredVx += (dx / dist) * repelStrength * 0.45;
                desiredVy += (dy / dist) * repelStrength * 1.15;
              }
            }
          }
          if (blockersAhead >= 2) {
            // Slide laterally toward less crowded flank / half-space instead of dribbling straight into a wall
            desiredVy += (blockerBiasY >= 0 ? -0.68 : 0.68);
          }

          if (carrier.y < 0.14) desiredVy += 0.55;
          if (carrier.y > 0.86) desiredVy -= 0.55;

          const normMag = Math.hypot(desiredVx, desiredVy) || 1;
          desiredVx /= normMag;
          desiredVy /= normMag;

          const carrierFatigueFactor =
            0.74 + 0.26 * (carrier.player.condition / 100);
          const maxDribbleSpeed =
            (0.072 + (carrier.player.abilities.pace / 100) * 0.062) *
            1.42 *
            carrierFatigueFactor;
          const targetVx = desiredVx * maxDribbleSpeed;
          const targetVy = desiredVy * maxDribbleSpeed;

          carrier.vx += (targetVx - carrier.vx) * Math.min(1, simDt * 9);
          carrier.vy += (targetVy - carrier.vy) * Math.min(1, simDt * 9);
          carrier.x = Math.max(
            0.055,
            Math.min(0.945, carrier.x + carrier.vx * simDt)
          );
          carrier.y = Math.max(
            0.08,
            Math.min(0.92, carrier.y + carrier.vy * simDt)
          );

          const speedMag = Math.hypot(carrier.vx, carrier.vy);
          if (speedMag > 0.005) {
            const targetAngle = Math.atan2(carrier.vy, carrier.vx);
            carrier.angle = lerpAngle(
              carrier.angle,
              targetAngle,
              Math.min(1, simDt * 14)
            );
          }
          carrier.runPhase += simDt * (8.5 + speedMag * 92);

          // Detect each stride foot-tap on the ball during Ball Carrying!
          const sinStride = Math.sin(carrier.runPhase);
          const curSign = sinStride >= 0 ? 1 : -1;
          if (curSign !== ball.lastTouchPhaseSign) {
            ball.lastTouchPhaseSign = curSign;
            if (ball.carryTouchesLeft > 0) {
              ball.carryTouchesLeft--;
            }
          }

          // First Touch pushes the ball slightly further into stride; subsequent dribble touches tap it rhythmically ahead of the alternating boot
          const firstTouchBoost = ball.firstTouchTimer > 0 ? 0.009 : 0;
          const strideKickDist =
            0.014 + Math.abs(sinStride) * 0.011 + firstTouchBoost;
          const lateralFootOffset = sinStride * 0.0032;
          const perpAngle = carrier.angle + Math.PI * 0.5;

          const targetBallX =
            carrier.x +
            Math.cos(carrier.angle) * strideKickDist +
            Math.cos(perpAngle) * lateralFootOffset;
          const targetBallY =
            carrier.y +
            Math.sin(carrier.angle) * strideKickDist +
            Math.sin(perpAngle) * lateralFootOffset;

          ball.x += (targetBallX - ball.x) * Math.min(1, simDt * 24);
          ball.y += (targetBallY - ball.y) * Math.min(1, simDt * 24);
          ball.z = Math.abs(sinStride) * 0.032;
          ball.spinAngle += simDt * 13;
        }

        // 5. Move all 22 players (including Goal Celebration Runs, Onside-Aware Runs & Coordinated Press + Cover Shadow)
        const activePressorsByTeam = new Set<string>();
        if (carrier) {
          const defTeam = carrier.team === 'HOME' ? 'AWAY' : 'HOME';
          const defPressClub = defTeam === 'HOME' ? hc : ac;
          const maxDirectPressors =
            defPressClub.tactics.pressing === 'GEGENPRESS' ||
            defPressClub.tactics.mentality === 'ALL_OUT_ATTACK'
              ? 2
              : 1;
          const sortedPressors = actors
            .filter((o) => o.team === defTeam && o.slotIndex > 0 && !o.sentOff)
            .sort(
              (o1, o2) =>
                Math.hypot(o1.x - carrier.x, o1.y - carrier.y) -
                Math.hypot(o2.x - carrier.x, o2.y - carrier.y)
            )
            .slice(0, maxDirectPressors);
          for (const pr of sortedPressors) {
            activePressorsByTeam.add(pr.id);
          }
        }
        const awayDefXs = actors
          .filter((o) => o.team === 'AWAY' && !o.sentOff)
          .map((o) => o.x)
          .sort((x1, x2) => x2 - x1);
        const homeDefXs = actors
          .filter((o) => o.team === 'HOME' && !o.sentOff)
          .map((o) => o.x)
          .sort((x1, x2) => x1 - x2);
        const awayOffsideLineX = awayDefXs[1] ?? awayDefXs[0] ?? 0.85;
        const homeOffsideLineX = homeDefXs[1] ?? homeDefXs[0] ?? 0.15;

        for (const a of actors) {
          if (a.sentOff) {
            a.x = 0.5;
            a.y = 1.08;
            continue;
          }
          if (a.knockedDownTimer > 0) {
            a.vx *= 0.5;
            a.vy *= 0.5;
            continue;
          }
          if (
            a.id === ball.carrierId &&
            !ball.inFlight &&
            !setPiece.active &&
            ball.goalResetTimer <= 0
          ) {
            continue;
          }

          let tx = a.baseX;
          let ty = a.baseY;

          if (ball.goalResetTimer > 0) {
            // Multi-Phase FIFA Celebration Run! Scorer sprints to corner flag then holds hero pose while 4 nearest teammates form a tight celebration huddle!
            const activeScorerId = ball.lastGoalScorerId || ball.shotShooterId;
            const scorerActor = actors.find((p) => p.id === activeScorerId);
            if (a.team === ball.shotAttTeam && a.slotIndex > 0) {
              if (a.id === activeScorerId) {
                if (ball.goalResetTimer > 1.95) {
                  tx = ball.celebrationX;
                  ty = ball.celebrationY;
                } else {
                  // Glide gently into signature celebration pose near the corner flag
                  tx = a.x + (ball.celebrationX - a.x) * 0.2;
                  ty = a.y + (ball.celebrationY - a.y) * 0.2;
                }
              } else if (scorerActor) {
                // Pick the 4 nearest outfield teammates to gather in a cohesive celebration huddle circle around the scorer!
                const nearestMates = actors
                  .filter(
                    (p) =>
                      !p.sentOff &&
                      p.team === ball.shotAttTeam &&
                      p.slotIndex > 0 &&
                      p.id !== activeScorerId
                  )
                  .sort(
                    (p1, p2) =>
                      Math.hypot(p1.x - scorerActor.x, p1.y - scorerActor.y) -
                      Math.hypot(p2.x - scorerActor.x, p2.y - scorerActor.y)
                  )
                  .slice(0, 4);
                const huddleIdx = nearestMates.findIndex((p) => p.id === a.id);
                if (huddleIdx >= 0) {
                  const ringAngle =
                    ((huddleIdx / Math.max(1, nearestMates.length - 1)) - 0.5) *
                    Math.PI *
                    1.35;
                  const mobRadius = 0.024;
                  const inwardSign = ball.shotAttTeam === 'HOME' ? 1 : -1;
                  tx = Math.max(
                    0.04,
                    Math.min(
                      0.96,
                      scorerActor.x - Math.cos(ringAngle) * mobRadius * inwardSign
                    )
                  );
                  ty = Math.max(
                    0.06,
                    Math.min(
                      0.94,
                      scorerActor.y + Math.sin(ringAngle) * mobRadius * 1.45
                    )
                  );
                } else {
                  tx = a.baseX;
                  ty = a.baseY;
                }
              } else {
                tx = a.baseX;
                ty = a.baseY;
              }
            } else {
              // Conceding team walks slowly back toward their half
              tx = a.baseX;
              ty = a.baseY;
            }
          } else if (setPiece.active) {
            // Sprint directly to Set Piece tactical coordinates (+ Late-Minute GK Up for Corner when trailing at 85'+!)
            const isAttGkLateCorner =
              a.slotIndex === 0 &&
              setPiece.kind === 'CORNER' &&
              a.team === setPiece.attTeam &&
              simMinuteFloat >= 85 &&
              ((a.team === 'HOME' && matchState.awayGoals - matchState.homeGoals === 1) ||
                (a.team === 'AWAY' && matchState.homeGoals - matchState.awayGoals === 1));
            if (isAttGkLateCorner) {
              tx = a.team === 'HOME' ? 0.89 : 0.11;
              ty = 0.52;
            } else {
              tx = a.baseX;
              ty = a.baseY;
            }
          } else {
            // Normal dynamic off-the-ball runs driven by Slot Role & Team Tactics!
            const actorClub = a.team === 'HOME' ? hc : ac;
            const slotRole =
              (a.player.assignedSlot
                ? FM_MASTER_GRID[a.player.assignedSlot]?.role
                : undefined) || a.player.position;
            const mentalityRunMult =
              actorClub.tactics.mentality === 'ALL_OUT_ATTACK'
                ? 1.75
                : actorClub.tactics.mentality === 'ATTACKING'
                  ? 1.38
                  : actorClub.tactics.mentality === 'DEFENSIVE'
                    ? 0.62
                    : 1.0;
            const counterRunMult =
              actorClub.tactics.passingStyle === 'DIRECT_COUNTER' ? 1.35 : 1.0;

            a.runTimer -= simDt;
            if (a.runTimer <= 0) {
              a.runTimer =
                actorClub.tactics.tempo === 'FAST_INTENSE'
                  ? 0.55 + Math.random() * 0.65
                  : actorClub.tactics.tempo === 'SLOW_CONTROL'
                    ? 1.05 + Math.random() * 1.15
                    : 0.8 + Math.random() * 0.95;
              const isAtt = a.team === possessionTeam;
              const attDir = a.team === 'HOME' ? 1 : -1;

              if (a.slotIndex === 0) {
                a.runOffsetX = 0;
                a.runOffsetY = 0;
              } else if (isAtt) {
                if (
                  slotRole === 'ST' ||
                  slotRole === 'LW' ||
                  slotRole === 'RW'
                ) {
                  a.runOffsetX =
                    attDir *
                    (0.05 + Math.random() * 0.085) *
                    mentalityRunMult *
                    counterRunMult;
                  a.runOffsetY =
                    slotRole === 'LW'
                      ? 0.032
                      : slotRole === 'RW'
                        ? -0.032
                        : (Math.random() - 0.5) * 0.09;
                } else if (slotRole === 'CAM' || slotRole === 'CM') {
                  a.runOffsetX =
                    attDir * (0.03 + Math.random() * 0.06) * mentalityRunMult;
                  a.runOffsetY = (Math.random() - 0.5) * 0.08;
                } else if (slotRole === 'LB' || slotRole === 'RB') {
                  const fullbackOverlapMult =
                    actorClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                    actorClub.tactics.mentality === 'ATTACKING' ||
                    actorClub.tactics.width === 'WIDE_WINGS'
                      ? 1.55
                      : 1.0;
                  a.runOffsetX =
                    attDir *
                    (0.045 + Math.random() * 0.075) *
                    mentalityRunMult *
                    fullbackOverlapMult;
                  a.runOffsetY = slotRole === 'LB' ? -0.042 : 0.042;
                } else {
                  a.runOffsetX = attDir * 0.018 * mentalityRunMult;
                  a.runOffsetY = (Math.random() - 0.5) * 0.035;
                }
              } else {
                const isLowBlockTeam =
                  actorClub.tactics.pressing === 'LOW_BLOCK' ||
                  actorClub.tactics.mentality === 'DEFENSIVE';
                const retreatDepth =
                  isLowBlockTeam
                    ? slotRole === 'ST'
                      ? 0.115
                      : ['LW', 'RW', 'CAM'].includes(slotRole)
                        ? 0.145
                        : ['CM', 'CDM'].includes(slotRole)
                          ? 0.11
                          : 0.085
                    : actorClub.tactics.mentality === 'ALL_OUT_ATTACK'
                      ? ['ST', 'LW', 'RW', 'CAM'].includes(slotRole)
                        ? -0.025
                        : 0.005
                      : actorClub.tactics.pressing === 'GEGENPRESS'
                        ? 0.01
                        : 0.032;
                a.runOffsetX = -attDir * retreatDepth;
                // Track nearest dangerous attacker horizontally/vertically instead of drifting randomly
                const nearestOpp = actors
                  .filter((o) => o.team !== a.team && o.slotIndex > 0 && !o.sentOff)
                  .sort(
                    (o1, o2) =>
                      Math.hypot(o1.x - a.x, o1.y - a.y) -
                      Math.hypot(o2.x - a.x, o2.y - a.y)
                  )[0];
                const trackPullY =
                  nearestOpp && Math.hypot(nearestOpp.x - a.x, nearestOpp.y - a.y) < 0.24
                    ? (nearestOpp.y - a.baseY) * 0.32
                    : 0;
                const compactPullY = isLowBlockTeam ? (ball.y - a.baseY) * 0.28 : 0;
                a.runOffsetY =
                  compactPullY + trackPullY + (Math.random() - 0.5) * 0.018;
              }
            }

            // Tiki-Taka & All-Out High-Press pull teammates closer to the ball & push up into the opponent half
            const isHighPressingOutOfPossession =
              a.team !== possessionTeam &&
              (actorClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                actorClub.tactics.defensiveLine === 'HIGH_LINE');
            const shiftFactorX = isHighPressingOutOfPossession
              ? 0.62
              : actorClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                ? 0.44
                : actorClub.tactics.passingStyle === 'DIRECT_COUNTER'
                  ? 0.28
                  : 0.36;
            const shiftFactorY =
              actorClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                ? 0.36
                : 0.3;
            const ballShiftX = (ball.x - 0.5) * shiftFactorX;
            const ballShiftY = (ball.y - 0.5) * shiftFactorY;
            tx = a.baseX + ballShiftX + a.runOffsetX;
            ty = a.baseY + ballShiftY + a.runOffsetY;

            // Keep forwards smartly curving/timing runs along the last defender's shoulder (minimizing silly offsides)
            if (
              a.slotIndex > 0 &&
              a.team === possessionTeam &&
              (slotRole === 'ST' || slotRole === 'LW' || slotRole === 'RW')
            ) {
              const disciplineMargin = a.player.abilities.vision >= 78 ? 0.008 : -0.006;
              if (a.team === 'HOME') {
                const safeLimitX = Math.max(ball.x, awayOffsideLineX - disciplineMargin);
                tx = Math.min(tx, safeLimitX);
              } else {
                const safeLimitX = Math.min(ball.x, homeOffsideLineX + disciplineMargin);
                tx = Math.max(tx, safeLimitX);
              }
            }

            // Keep DEFENSIVE / LOW_BLOCK out-of-possession shape strictly compressed inside defensive half (2 banks of 4/5)
            if (
              a.slotIndex > 0 &&
              a.team !== possessionTeam &&
              (actorClub.tactics.pressing === 'LOW_BLOCK' ||
                actorClub.tactics.mentality === 'DEFENSIVE')
            ) {
              const slotRoleDef =
                (a.player.assignedSlot
                  ? FM_MASTER_GRID[a.player.assignedSlot]?.role
                  : undefined) || a.player.position;
              const isOutletStriker =
                slotRoleDef === 'ST' &&
                actorClub.tactics.passingStyle === 'DIRECT_COUNTER';
              if (a.team === 'HOME') {
                const maxLineX = isOutletStriker ? 0.54 : 0.43;
                tx = Math.min(maxLineX, Math.max(0.11, tx));
              } else {
                const minLineX = isOutletStriker ? 0.46 : 0.57;
                tx = Math.max(minLineX, Math.min(0.89, tx));
              }
            }

            if (a.slotIndex === 0) {
              const gkHome = a.team === 'HOME';
              tx = gkHome
                ? 0.022 + Math.max(0, (ball.x - 0.5) * 0.032)
                : 0.978 - Math.max(0, (0.5 - ball.x) * 0.032);
              ty = 0.5 + (ball.y - 0.5) * 0.12;

              if (ball.shotActive && ball.shotAttTeam !== a.team) {
                ty = Math.max(0.452, Math.min(0.548, ball.targetY));
              }
            } else if (carrier && carrier.team !== a.team) {
              const dToCarrier = Math.hypot(a.x - carrier.x, a.y - carrier.y);
              const pressClub = a.team === 'HOME' ? hc : ac;
              const isInDefHalf =
                a.team === 'HOME' ? carrier.x < 0.52 : carrier.x > 0.48;
              const pressRadius =
                pressClub.tactics.mentality === 'ALL_OUT_ATTACK'
                  ? 0.36
                  : pressClub.tactics.pressing === 'GEGENPRESS'
                    ? 0.31
                    : pressClub.tactics.pressing === 'MID_BLOCK'
                      ? isInDefHalf
                        ? 0.24
                        : 0.18
                      : isInDefHalf
                        ? 0.21
                        : 0.095;
              if (dToCarrier < pressRadius) {
                const goalProtectX = a.team === 'HOME' ? 0.04 : 0.96;
                if (activePressorsByTeam.has(a.id)) {
                  // Primary/Secondary pressor closes down the ball carrier directly
                  const tightness =
                    pressClub.tactics.pressing === 'GEGENPRESS'
                      ? 0.035
                      : pressClub.tactics.pressing === 'LOW_BLOCK'
                        ? 0.055
                        : 0.075;
                  tx = carrier.x + (goalProtectX - carrier.x) * tightness;
                  ty = carrier.y + (0.5 - carrier.y) * 0.06;
                } else {
                  // Remaining nearby defenders drop into cover shadow (protect goal + passing lane) instead of swarming!
                  const shadowX = carrier.x + (goalProtectX - carrier.x) * 0.16;
                  const shadowY = carrier.y * 0.42 + 0.5 * 0.28 + a.baseY * 0.3;
                  tx = tx * 0.45 + shadowX * 0.55;
                  ty = ty * 0.45 + shadowY * 0.55;
                }
              }
            } else if (
              ball.inFlight &&
              !ball.shotActive &&
              a.id === ball.carrierId
            ) {
              // Receiver sprints onto the open-space Lead Pass target!
              tx = ball.targetX;
              ty = ball.targetY;
            }

            // Boids separation (disabled for Goalkeeper so defenders never shove GK off their line!)
            let sepX = 0;
            let sepY = 0;
            if (a.slotIndex !== 0) {
              for (const other of actors) {
                if (other.id === a.id || other.slotIndex === 0 || other.sentOff) continue;
                const dx = a.x - other.x;
                const dy = a.y - other.y;
                const dist = Math.hypot(dx, dy);
                const minSep = other.team === a.team ? 0.062 : 0.044;
                if (dist > 0.0001 && dist < minSep) {
                  const push = ((minSep - dist) / minSep) * 0.088;
                  sepX += (dx / dist) * push;
                  sepY += (dy / dist) * push;
                }
              }
            }
            tx = a.slotIndex === 0
              ? Math.max(0.015, Math.min(0.985, tx))
              : Math.max(0.035, Math.min(0.965, tx + sepX));
            ty = Math.max(0.06, Math.min(0.94, ty + sepY));
          }

          const actorTactics = (a.team === 'HOME' ? hc : ac).tactics;
          const pressSpeedBoost =
            carrier &&
            carrier.team !== a.team &&
            actorTactics.pressing === 'GEGENPRESS'
              ? 1.18
              : 1.0;
          const actorFatigueFactor =
            a.slotIndex === 0 ? 1.0 : 0.74 + 0.26 * (a.player.condition / 100);
          const maxSpeed =
            (0.088 + (a.player.abilities.pace / 100) * 0.078) *
            pressSpeedBoost *
            actorFatigueFactor *
            (a.slotIndex === 0 && ball.shotActive
              ? 2.4
              : setPiece.active || ball.goalResetTimer > 0
                ? 2.1
                : 1.55);
          const dx = tx - a.x;
          const dy = ty - a.y;
          const distToTarget = Math.hypot(dx, dy);

          const desiredSpeed =
            distToTarget < 0.042
              ? maxSpeed * (distToTarget / 0.042)
              : maxSpeed;
          const desiredVx =
            distToTarget > 0.001 ? (dx / distToTarget) * desiredSpeed : 0;
          const desiredVy =
            distToTarget > 0.001 ? (dy / distToTarget) * desiredSpeed : 0;

          const steerRate = a.slotIndex === 0 || setPiece.active ? 14 : 9.8;
          a.vx += (desiredVx - a.vx) * Math.min(1, simDt * steerRate);
          a.vy += (desiredVy - a.vy) * Math.min(1, simDt * steerRate);

          a.x = Math.max(0.01, Math.min(0.99, a.x + a.vx * simDt));
          a.y = Math.max(0.015, Math.min(0.985, a.y + a.vy * simDt));

          const vMag = Math.hypot(a.vx, a.vy);
          if (a.slotIndex === 0 && ball.goalResetTimer <= 0) {
            // Goalkeeper always sidesteps facing the ball (never turns 90° sideways to stare at the goalpost!)
            const ballAngle = Math.atan2(ball.y - a.y, ball.x - a.x);
            a.angle = lerpAngle(a.angle, ballAngle, Math.min(1, simDt * 12));
          } else if (vMag > 0.012) {
            const moveAngle = Math.atan2(a.vy, a.vx);
            a.angle = lerpAngle(a.angle, moveAngle, Math.min(1, simDt * 12));
          } else {
            const ballAngle = Math.atan2(ball.y - a.y, ball.x - a.x);
            a.angle = lerpAngle(a.angle, ballAngle, Math.min(1, simDt * 7.5));
          }
          a.runPhase += simDt * (4 + vMag * 92);
        }

        // 6. Tactical Decision Engine (waits until carrier completes their Ball Carrying strides!)
        actionCooldown -= simDt;
        if (
          actionCooldown <= 0 &&
          carrier &&
          !ball.inFlight &&
          !setPiece.active &&
          ball.goalResetTimer <= 0 &&
          ball.carryTouchesLeft <= 0
        ) {
          const isHome = carrier.team === 'HOME';
          const attClub = isHome ? hc : ac;
          const defClub = isHome ? ac : hc;
          const defPressingHarshly =
            defClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
            defClub.tactics.pressing === 'GEGENPRESS';
          const attIsSittingDeep =
            attClub.tactics.mentality === 'DEFENSIVE' ||
            attClub.tactics.pressing === 'LOW_BLOCK';
          const tempoMult =
            attIsSittingDeep && defPressingHarshly
              ? 0.52
              : attClub.tactics.tempo === 'FAST_INTENSE'
                ? 0.84
                : attClub.tactics.tempo === 'SLOW_CONTROL'
                  ? 1.28
                  : 1.0;
          const styleCooldownMult =
            attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT' ? 1.05 : 1.0;
          actionCooldown =
            (0.26 + Math.random() * 0.18) * tempoMult * styleCooldownMult;

          const carrierSlotRole =
            (carrier.player.assignedSlot
              ? FM_MASTER_GRID[carrier.player.assignedSlot]?.role
              : undefined) || carrier.player.position;
          const carrierCompat = getRoleCompatibilityMultiplier(
            carrier.player.position,
            carrierSlotRole
          );

          const teammates = actors.filter(
            (a) =>
              a.team === carrier.team &&
              a.id !== carrier.id &&
              a.slotIndex > 0 &&
              !a.sentOff
          );
          const defenders = actors.filter(
            (a) => a.team !== carrier.team && a.slotIndex > 0 && !a.sentOff
          );
          const oppGk = actors.find(
            (a) => a.team !== carrier.team && a.slotIndex === 0
          )!;

          const goalX = isHome ? 0.96 : 0.04;
          const distToGoal = Math.hypot(
            goalX - carrier.x,
            (0.5 - carrier.y) * 0.65
          );

          const nearestDef = defenders.reduce((best, d) =>
            Math.hypot(d.x - carrier.x, d.y - carrier.y) <
            Math.hypot(best.x - carrier.x, best.y - carrier.y)
              ? d
              : best
          , defenders[0]);
          const defDist = Math.hypot(
            nearestDef.x - carrier.x,
            nearestDef.y - carrier.y
          );
          const nearestDefRole =
            (nearestDef.player.assignedSlot
              ? FM_MASTER_GRID[nearestDef.player.assignedSlot]?.role
              : undefined) || nearestDef.player.position;
          const defCompat = getRoleCompatibilityMultiplier(
            nearestDef.player.position,
            nearestDefRole
          );

          const defLowBlockActiveForShot =
            defClub.tactics.pressing === 'LOW_BLOCK' ||
            defClub.tactics.mentality === 'DEFENSIVE';
          const eliteLongShooter = carrier.player.abilities.shooting >= 84;
          const shotMaxDist =
            attClub.tactics.mentality === 'ALL_OUT_ATTACK'
              ? defLowBlockActiveForShot && !eliteLongShooter
                ? 0.275
                : 0.31
              : attClub.tactics.mentality === 'ATTACKING'
                ? 0.29
                : attClub.tactics.mentality === 'DEFENSIVE'
                  ? 0.23
                  : 0.27;
          const insideDangerBox = distToGoal < 0.19;
          const shotEagerness =
            attClub.tactics.mentality === 'ALL_OUT_ATTACK'
              ? insideDangerBox
                ? 0.82
                : defLowBlockActiveForShot
                  ? 0.42
                  : 0.56
              : attClub.tactics.mentality === 'ATTACKING'
                ? insideDangerBox
                  ? 0.72
                  : 0.5
                : attClub.tactics.mentality === 'DEFENSIVE'
                  ? 0.46
                  : 0.56;

          const carrierInDangerBlock =
            (isHome && carrier.x > 0.75) || (!isHome && carrier.x < 0.25);
          const supportDefenders = defenders.filter(
            (d) =>
              d.id !== nearestDef.id &&
              Math.hypot(d.x - carrier.x, d.y - carrier.y) < 0.115
          ).length;
          const isDefHighPressingTrap =
            (defClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
              defClub.tactics.pressing === 'GEGENPRESS') &&
            ((isHome && carrier.x < 0.52) || (!isHome && carrier.x > 0.48));
          const compactLowBlockBonus =
            (defClub.tactics.pressing === 'LOW_BLOCK' ||
              defClub.tactics.mentality === 'DEFENSIVE') &&
            carrierInDangerBlock
              ? (attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT' ? 3.8 : 4.8) +
                Math.min(2, supportDefenders) * 2.0
              : isDefHighPressingTrap
                ? 7.2 + Math.min(2, supportDefenders) * 1.8
                : defClub.tactics.pressing === 'GEGENPRESS'
                  ? 6.0
                  : defClub.tactics.pressing === 'MID_BLOCK'
                    ? 2.8 + Math.min(1, supportDefenders) * 1.6
                    : 0;
          const tackleTriggerChance = isDefHighPressingTrap
            ? 0.68
            : defClub.tactics.pressing === 'LOW_BLOCK' && carrierInDangerBlock
              ? 0.58
              : 0.46;

          if (defDist < 0.088 && Math.random() < tackleTriggerChance) {
            const carrierFatigue = 0.76 + 0.24 * (carrier.player.condition / 100);
            const defFatigue = 0.76 + 0.24 * (nearestDef.player.condition / 100);
            const dribScore =
              (carrier.player.abilities.dribbling * 0.65 +
                carrier.player.abilities.pace * 0.35) *
                carrierCompat *
                carrierFatigue +
              (Math.random() - 0.5) * 22;
            const tackleScore =
              (nearestDef.player.abilities.defending * 0.65 +
                nearestDef.player.abilities.physical * 0.35) *
                defCompat *
                defFatigue +
              compactLowBlockBonus +
              (Math.random() - 0.5) * 22;

            // Check if defender commits a foul near or inside the penalty box!
            const inPenaltyBox =
              (isHome && carrier.x > 0.84 && carrier.y > 0.22 && carrier.y < 0.78) ||
              (!isHome && carrier.x < 0.16 && carrier.y > 0.22 && carrier.y < 0.78);
            const inFreeKickZone = distToGoal < 0.34 && !inPenaltyBox;

            // Check if carrier is 1-on-1 Last Man in front of the box!
            const isLastManFoul =
              inFreeKickZone &&
              Math.abs(carrier.y - 0.5) < 0.22 &&
              defenders.filter((d) =>
                isHome ? d.x > carrier.x + 0.02 : d.x < carrier.x - 0.02
              ).length === 0;

            const emitCard = (foulMin: number, forceRed = false) => {
              if (matchState.yellowCountBlock >= 7) return;
              matchState.yellowCountBlock++;
              nearestDef.slideTackleTimer = 0.45;
              carrier.knockedDownTimer = 0.75;
              spawnTurfMark(nearestDef.x, nearestDef.y, nearestDef.angle, false);
              const isSecondYellowOrRed =
                forceRed ||
                (nearestDef.yellowCards >= 1 &&
                  (nearestDef.team === 'HOME'
                    ? matchState.homeRedCards
                    : matchState.awayRedCards) === 0);

              if (isSecondYellowOrRed && nearestDef.slotIndex > 0) {
                nearestDef.yellowCards = 2;
                nearestDef.sentOff = true;
                if (nearestDef.team === 'HOME') matchState.homeRedCards++;
                else matchState.awayRedCards++;
                bumpPlayerRating(nearestDef.player.id, -0.8);
                soundEngine.playCrowdReaction('FOUL', !isHome);
                soundEngine.speakCommentary(
                  `Kartu merah! ${nearestDef.player.name} diusir keluar lapangan oleh wasit!`,
                  true
                );
                matchState.events.push({
                  minute: foulMin,
                  type: 'RED',
                  teamId: defClub.id,
                  playerId: nearestDef.player.id,
                  playerName: nearestDef.player.name,
                  description: `🟥 KARTU MERAH! ${nearestDef.player.name} (${defClub.shortName}) diusir wasit (${forceRed ? 'Pelanggaran Orang Terakhir / Last Man' : 'Kartu Kuning Kedua'}) terhadap ${carrier.player.name}!`,
                });
                setLiveEvents([...matchState.events]);
                setLiveRatings({ ...matchState.ratings });
                callout = {
                  text: `🟥 KARTU MERAH! ${getDisplayShortName(nearestDef.player.name)}`,
                  x: nearestDef.x,
                  y: Math.max(0.12, nearestDef.y - 0.08),
                  timer: 1.6,
                  color: '#EF4444',
                };
              } else {
                nearestDef.yellowCards++;
                if (nearestDef.team === 'HOME') matchState.homeYellowCards++;
                else matchState.awayYellowCards++;
                bumpPlayerRating(nearestDef.player.id, -0.25);
                soundEngine.playCrowdReaction('FOUL', !isHome);
                matchState.events.push({
                  minute: foulMin,
                  type: 'YELLOW',
                  teamId: defClub.id,
                  playerId: nearestDef.player.id,
                  playerName: nearestDef.player.name,
                  description: `🟨 Kartu Kuning! ${nearestDef.player.name} (${defClub.shortName}) melanggar keras ${carrier.player.name}.`,
                });
                setLiveEvents([...matchState.events]);
                setLiveRatings({ ...matchState.ratings });
                callout = {
                  text: `🟨 KARTU KUNING! ${getDisplayShortName(nearestDef.player.name)}`,
                  x: nearestDef.x,
                  y: Math.max(0.12, nearestDef.y - 0.08),
                  timer: 1.2,
                  color: '#FACC15',
                };
              }
              syncLiveStatsToUi();
            };

            const nearSideline = carrier.y < 0.15 || carrier.y > 0.85;

            if (inPenaltyBox && Math.random() < 0.13) {
              const penMin = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
              const isHandball = Math.random() < 0.28;
              if (isHandball) {
                setVarCheckBanner(
                  `📺 PENALTI (${penMin}'): HANDBALL DI KOTAK PENALTI ${defClub.shortName}!`
                );
                varBannerTimer = 0.9;
              } else if (Math.random() < 0.28) {
                emitCard(penMin, false);
              }
              initiateSetPiece(
                'PENALTY',
                carrier.team,
                isHome ? 0.885 : 0.115,
                0.5
              );
            } else if (inFreeKickZone && Math.random() < 0.22) {
              const fkMin = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
              if (isLastManFoul && Math.random() < 0.35) {
                emitCard(fkMin, true);
              } else if (Math.random() < 0.24) {
                emitCard(fkMin, false);
              }
              initiateSetPiece(
                'FREE_KICK',
                carrier.team,
                carrier.x,
                carrier.y
              );
            } else if (!nearSideline && Math.random() < 0.14) {
              // Tactical / Midfield Foul committed during challenge
              const fkMin = Math.max(1, Math.min(120, Math.round(simMinuteFloat)));
              nearestDef.slideTackleTimer = 0.36;
              carrier.knockedDownTimer = 0.55;
              if (Math.random() < 0.15) {
                emitCard(fkMin, false);
              }
              initiateSetPiece(
                'FREE_KICK',
                carrier.team,
                carrier.x,
                carrier.y
              );
              setBannerText(
                `${fkMin}' ⚠️ PELANGGARAN! ${nearestDef.player.name} (${defClub.shortName}) melanggar ${carrier.player.name} — Tendangan Bebas untuk ${attClub.shortName}!`
              );
            } else if (nearSideline && Math.random() < 0.26) {
              // Tackled/blocked out over the touchline -> Throw-In for attacking team!
              if (isHome) matchState.awayTackles++;
              else matchState.homeTackles++;
              soundEngine.playKick(true);
              const outY = carrier.y < 0.5 ? 0.015 : 0.985;
              const outX = Math.max(0.12, Math.min(0.88, carrier.x));
              initiateSetPiece('THROW_IN', carrier.team, outX, outY);
            } else if (dribScore >= tackleScore) {
              if (isHome) matchState.homeDribbles++;
              else matchState.awayDribbles++;
              bumpPlayerRating(carrier.player.id, 0.22);
              syncLiveStatsToUi();
              carrier.scaleX = 1.24;
              carrier.scaleY = 0.82;
              const burstDir = isHome ? 1 : -1;
              const evadeY = carrier.y >= nearestDef.y ? 0.095 : -0.095;
              carrier.vx = burstDir * 0.23;
              carrier.vy += evadeY;
              nearestDef.vx *= -0.2;
              ball.carryTouchesLeft =
                attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                  ? 2
                  : attIsSittingDeep && defPressingHarshly
                    ? 1
                    : 2;
              const minuteInt = Math.max(
                1,
                Math.min(120, Math.round(simMinuteFloat))
              );
              setBannerText(
                `${minuteInt}' ⚡ DRIBBLE! ${carrier.player.name} (${attClub.shortName}) melewati kawalan ${nearestDef.player.name}!`
              );
              callout = {
                text: `DRIBBLE! ${getDisplayShortName(carrier.player.name)}`,
                x: carrier.x,
                y: Math.max(0.12, carrier.y - 0.07),
                timer: 0.95,
                color: '#38BDF8',
              };
              soundEngine.playKick(false);
            } else {
              if (isHome) matchState.awayTackles++;
              else matchState.homeTackles++;
              recordPlayerStat(nearestDef.player.id, 'tackles', 1);
              bumpPlayerRating(nearestDef.player.id, 0.24);
              syncLiveStatsToUi();
              ball.carrierId = nearestDef.id;
              ball.lastTouchTeam = nearestDef.team;
              ball.lastPassTeam = nearestDef.team;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
              ball.carryTouchesLeft =
                defClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                  ? 2
                  : defClub.tactics.mentality === 'DEFENSIVE' &&
                      (attClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                        attClub.tactics.pressing === 'GEGENPRESS')
                    ? 1
                    : 2;
              nearestDef.flashTimer = 0.14;
              nearestDef.slideTackleTimer = 0.38;
              carrier.knockedDownTimer = 0.35;
              spawnTurfMark(nearestDef.x, nearestDef.y, nearestDef.angle, false);
              nearestDef.scaleX = 1.2;
              nearestDef.scaleY = 0.84;
              hitstopTimer = 0.025;
              const minuteInt = Math.max(
                1,
                Math.min(120, Math.round(simMinuteFloat))
              );
              setBannerText(
                `${minuteInt}' 🛡️ SLIDING TACKLE! ${nearestDef.player.name} (${defClub.shortName}) menyapu bersih bola dari kaki ${carrier.player.name}.`
              );
              callout = {
                text: `SLIDE TACKLE! ${getDisplayShortName(nearestDef.player.name)}`,
                x: nearestDef.x,
                y: Math.max(0.12, nearestDef.y - 0.07),
                timer: 0.95,
                color: '#F59E0B',
              };
              soundEngine.playKick(true);
            }
          } else if (distToGoal < shotMaxDist && Math.random() < shotEagerness) {
            // Launch a Magnus-curved flying shot toward the goal (Normal, Chip Shot, or Long-Shot Screamer)!
            if (isHome) {
              matchState.homeShots++;
              if (distToGoal < 0.19) matchState.homeBigChances++;
            } else {
              matchState.awayShots++;
              if (distToGoal < 0.19) matchState.awayBigChances++;
            }
            recordPlayerStat(carrier.player.id, 'shots', 1);

            soundEngine.playKick(true);
            carrier.scaleX = 1.28;
            carrier.scaleY = 0.78;

            const footInfo = getPlayerPreferredFoot(carrier.player);
            const footBonus = footInfo.weakFootStars >= 4 ? 2.2 : 0.8;
            const mentalityShotBonus =
              attClub.tactics.mentality === 'ALL_OUT_ATTACK'
                ? 4.0
                : attClub.tactics.mentality === 'ATTACKING'
                  ? 2.2
                  : attClub.tactics.mentality === 'DEFENSIVE'
                    ? -1.5
                    : 0;
            const shootSkill =
              (carrier.player.abilities.shooting * 0.7 +
                carrier.player.abilities.vision * 0.3) *
                carrierCompat +
              mentalityShotBonus +
              footBonus;
            const gkSkill =
              oppGk.player.abilities.defending * 0.75 +
              oppGk.player.overall2015 * 0.25;

            const isChipShot =
              distToGoal < 0.19 &&
              carrier.player.abilities.vision >= 82 &&
              Math.random() < 0.22;
            const isScreamer =
              distToGoal >= 0.24 &&
              carrier.player.abilities.shooting >= 82 &&
              Math.random() < 0.35;

            const onTargetChance = 0.48 + (shootSkill - 75) * 0.012;
            const isOnTarget = Math.random() < onTargetChance;
            const minuteInt = Math.max(
              1,
              Math.min(120, Math.round(simMinuteFloat))
            );

            const cornerY =
              0.5 +
              (Math.random() > 0.5 ? 1 : -1) * (0.012 + Math.random() * 0.032);
            const missY =
              0.5 +
              (Math.random() > 0.5 ? 1 : -1) * (0.068 + Math.random() * 0.048);

            ball.fromX = ball.x;
            ball.fromY = ball.y;
            ball.inFlight = true;
            ball.flightProgress = 0;
            ball.flightDuration = isChipShot
              ? 0.42
              : isScreamer
                ? Math.max(0.28, distToGoal * 0.92)
                : Math.max(0.32, distToGoal * 1.05);
            ball.curveMag =
              (Math.random() - 0.5) * (isScreamer ? 0.075 : 0.055);
            ball.peakZ = isChipShot ? 0.56 : isScreamer ? 0.32 : 0.38;
            ball.multiBounce = false;
            ball.shotActive = true;
            ball.isSetPieceShot = false;
            ball.shotKind = isChipShot
              ? 'CHIP'
              : isScreamer
                ? 'SCREAMER'
                : 'NORMAL';
            ball.shotShooterId = carrier.id;
            ball.shotAttTeam = carrier.team;
            ball.shotMinute = minuteInt;
            ball.carrierId = null;

            if (isOnTarget) {
              if (isHome) matchState.homeShotsOT++;
              else matchState.awayShotsOT++;

              const goalProb =
                0.24 +
                (shootSkill - gkSkill) * 0.0085 +
                (distToGoal < 0.17 ? 0.12 : 0);
              if (Math.random() < Math.max(0.08, Math.min(0.55, goalProb))) {
                ball.shotOutcome = Math.random() < 0.03 ? 'OWN_GOAL' : 'GOAL';
                ball.targetX = isHome ? 1.006 : -0.006;
                ball.targetY = cornerY;
                ball.passColor = '#10B981';
              } else {
                ball.shotOutcome = 'SAVE';
                ball.targetX = oppGk.x + (isHome ? -0.005 : 0.005);
                ball.targetY = Math.max(
                  0.452,
                  Math.min(0.548, cornerY * 0.85 + 0.5 * 0.15)
                );
                ball.passColor = '#F59E0B';
              }
            } else if (Math.abs(missY - 0.5) < 0.095 && Math.random() < 0.24) {
              ball.shotOutcome = 'WOODWORK';
              ball.targetX = isHome ? 0.998 : 0.002;
              ball.targetY = missY >= 0.5 ? 0.5538 : 0.4462;
              ball.passColor = '#FACC15';
            } else {
              ball.shotOutcome = 'MISS';
              ball.targetX = isHome ? 1.016 : -0.016;
              ball.targetY = missY;
              ball.passColor = '#94A3B8';
            }

            ball.passFromX = ball.fromX;
            ball.passFromY = ball.fromY;
            ball.passToX = ball.targetX;
            ball.passToY = ball.targetY;
            ball.passCurveMag = ball.curveMag;
            ball.passLineTimer = 0.48;
            syncLiveStatsToUi();
          } else {
            // Check for Wide Flank Crossing Opportunity ("Umpan Silang Sayap") into the Penalty Box!
            const boxTarget =
              teammates.find(
                (t) =>
                  t.player.assignedSlot === 'ST' ||
                  t.player.assignedSlot === 'LST' ||
                  t.player.assignedSlot === 'RST' ||
                  t.slotIndex === 9
              ) ||
              teammates.find((t) =>
                ['ST', 'CAM', 'LW', 'RW'].includes(t.player.position)
              ) ||
              teammates[0];
            const crossEval = evaluateFlankCrossOpportunity(
              carrier.x,
              carrier.y,
              isHome,
              carrier.player.abilities.passing,
              carrier.player.abilities.vision,
              boxTarget.x,
              boxTarget.y
            );
            const crossChance =
              attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT'
                ? attClub.tactics.width === 'WIDE_WINGS'
                  ? 0.34
                  : 0.18
                : attClub.tactics.width === 'WIDE_WINGS'
                  ? 0.82
                  : 0.68;

            if (crossEval.shouldCross && Math.random() < crossChance) {
              const markerDef =
                defenders.reduce((best, d) =>
                  Math.hypot(d.x - crossEval.targetX, d.y - crossEval.targetY) <
                  Math.hypot(best.x - crossEval.targetX, best.y - crossEval.targetY)
                    ? d
                    : best
                , defenders[0]) || oppGk;

              soundEngine.playKick(true);
              carrier.scaleX = 1.26;
              carrier.scaleY = 0.8;

              if (isHome) matchState.homePassesAtt++;
              else matchState.awayPassesAtt++;
              recordPlayerStat(carrier.player.id, 'passesAtt', 1);

              ball.lastPasserId = carrier.player.id;
              ball.lastPasserName = carrier.player.name;
              ball.lastPassTeam = carrier.team;
              ball.isSetPieceShot = false;
              ball.fromX = ball.x;
              ball.fromY = ball.y;
              ball.targetX = crossEval.targetX;
              ball.targetY = crossEval.targetY;
              ball.curveMag = crossEval.curveMag;
              ball.peakZ = crossEval.peakZ;
              ball.multiBounce = false;
              ball.isLeadPass = true;
              ball.isAerialCross = true;
              ball.aerialMarkerId = markerDef.id;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = 0.42;
              ball.carrierId = boxTarget.id;
              ball.carryTouchesLeft = 1;

              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = ball.curveMag;
              ball.passColor = '#F43F5E';
              ball.passLineTimer = 0.52;

              const minuteInt = Math.max(
                1,
                Math.min(120, Math.round(simMinuteFloat))
              );
              setBannerText(
                `${minuteInt}' 🎯 UMPAN SILANG! ${carrier.player.name} (${attClub.shortName}) mengirim umpan lambung melengkung dari sayap ke jantung kotak penalti!`
              );
              callout = {
                text: `🎯 CROSSING! ${getDisplayShortName(carrier.player.name)}`,
                x: carrier.x,
                y: Math.max(0.12, Math.min(0.88, carrier.y)),
                timer: 1.05,
                color: '#F43F5E',
              };
            } else {
              // Smart Pass Selection driven by Passing Style + Attack Focus Zone + Switch of Play!
              const isTikiTaka =
                attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT';
              const isDirectCounter =
                attClub.tactics.passingStyle === 'DIRECT_COUNTER';
              const idealPassDist = isTikiTaka
                ? 0.14
                : isDirectCounter
                  ? 0.3
                  : 0.21;
              const isDeepClearance =
                ((isHome && carrier.x < 0.32) || (!isHome && carrier.x > 0.68)) &&
                defDist < 0.14 &&
                (attClub.tactics.mentality === 'DEFENSIVE' ||
                  attClub.tactics.pressing === 'LOW_BLOCK' ||
                  attClub.tactics.passingStyle === 'DIRECT_COUNTER');
              const attInOppHalfProbingLowBlock =
                ((isHome && carrier.x > 0.56) || (!isHome && carrier.x < 0.44)) &&
                defLowBlockActiveForShot &&
                (isTikiTaka || attClub.tactics.mentality === 'ALL_OUT_ATTACK');
              const progWeight = isDeepClearance
                ? 5.2
                : isDirectCounter
                  ? 3.65
                  : attInOppHalfProbingLowBlock
                    ? 1.18
                    : isTikiTaka
                      ? 1.5
                      : 2.25;

              const userFocus =
                attClub.id === propsRef.current.userClubId
                  ? propsRef.current.attackFocus
                  : (isHome
                      ? cachedNpcHomePlan?.recommendedAttackFocus
                      : cachedNpcAwayPlan?.recommendedAttackFocus) || 'BALANCED';

              let bestMate = teammates[0];
              let bestScore = -999;
              for (const t of teammates) {
                const prog = isHome ? t.x - carrier.x : carrier.x - t.x;
                const dist = Math.hypot(t.x - carrier.x, t.y - carrier.y);
                if (dist < 0.045) continue;
                let nearestEnemyDist = 1;
                for (const d of defenders) {
                  const ed = Math.hypot(d.x - t.x, d.y - t.y);
                  if (ed < nearestEnemyDist) nearestEnemyDist = ed;
                }
                const shortTriangleBonus =
                  isTikiTaka && dist <= 0.2 && !isDeepClearance ? 0.65 : 0;
                const patientRecycleBonus =
                  attInOppHalfProbingLowBlock && nearestEnemyDist > 0.12 && dist <= 0.22
                    ? 0.34
                    : 0;
                const focusBonus =
                  (userFocus === 'LEFT' || userFocus === 'LEFT_WING') && t.y < 0.36
                    ? 0.44
                    : (userFocus === 'RIGHT' || userFocus === 'RIGHT_WING') && t.y > 0.64
                      ? 0.44
                      : userFocus === 'CENTRAL' && Math.abs(t.y - 0.5) < 0.22
                        ? 0.44
                        : 0;
                const switchOfPlayBonus =
                  !isTikiTaka &&
                  Math.abs(t.y - carrier.y) > 0.44 &&
                  nearestEnemyDist > 0.16 &&
                  carrier.player.abilities.vision >= 80
                    ? 0.38
                    : 0;
                const scoreVal =
                  prog * progWeight +
                  nearestEnemyDist * (attInOppHalfProbingLowBlock ? 1.72 : 1.55) -
                  Math.abs(dist - idealPassDist) * (isDeepClearance ? 0.2 : 0.9) +
                  shortTriangleBonus +
                  patientRecycleBonus +
                  focusBonus +
                  switchOfPlayBonus +
                  (Math.random() - 0.5) * 0.32;
                if (scoreVal > bestScore) {
                  bestScore = scoreVal;
                  bestMate = t;
                }
              }

              const targetMate = bestMate || teammates[0];
              const targetRole =
                (targetMate.player.assignedSlot
                  ? FM_MASTER_GRID[targetMate.player.assignedSlot]?.role
                  : undefined) || targetMate.player.position;
              const passSkill =
                (carrier.player.abilities.passing * 0.6 +
                  carrier.player.abilities.vision * 0.4) *
                carrierCompat;

              const passDist = Math.hypot(
                targetMate.x - carrier.x,
                targetMate.y - carrier.y
              );
              const isForwardThroughBall =
                (isHome
                  ? targetMate.x > carrier.x + (isDirectCounter ? 0.05 : 0.08)
                  : targetMate.x < carrier.x - (isDirectCounter ? 0.05 : 0.08)) &&
                ['ST', 'LW', 'RW', 'CAM'].includes(targetRole);
              const isSwitchOfPlay = Math.abs(targetMate.y - carrier.y) > 0.44;

              // Check passing-lane density: compact LOW_BLOCK intercepts vertical box balls; HIGH_LINE / ALL_OUT_ATTACK traps defensive exits!
              const midLaneX = (carrier.x + targetMate.x) * 0.5;
              const midLaneY = (carrier.y + targetMate.y) * 0.5;
              const closestLaneDefDist = defenders.reduce(
                (best, d) =>
                  Math.min(best, Math.hypot(d.x - midLaneX, d.y - midLaneY)),
                1
              );
              const defLowBlockActive =
                defClub.tactics.pressing === 'LOW_BLOCK' ||
                defClub.tactics.mentality === 'DEFENSIVE';
              const laneInterceptPenalty =
                closestLaneDefDist < (defLowBlockActive ? 0.08 : 0.055)
                  ? defLowBlockActive
                    ? isForwardThroughBall
                      ? 0.16
                      : 0.05
                    : 0.1
                  : 0;
              const carrierInOwnHalf =
                (isHome && carrier.x < 0.5) || (!isHome && carrier.x > 0.5);
              const attIsSittingDeepPass =
                attClub.tactics.mentality === 'DEFENSIVE' ||
                attClub.tactics.pressing === 'LOW_BLOCK';
              const defHighPressTrap =
                carrierInOwnHalf &&
                attIsSittingDeepPass &&
                (defClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
                  defClub.tactics.pressing === 'GEGENPRESS') &&
                (defDist < 0.22 || passDist > 0.2 || isDeepClearance)
                  ? (defClub.tactics.mentality === 'ALL_OUT_ATTACK' ? 0.16 : 0.08) +
                    (defClub.tactics.pressing === 'GEGENPRESS' ? 0.1 : 0) +
                    (passDist > 0.2 ? 0.08 : 0) +
                    (isDeepClearance ? 0.09 : 0)
                  : 0;

              const passSuccessProb = Math.max(
                0.28,
                Math.min(
                  0.95,
                  0.76 +
                    (passSkill - 75) * 0.0085 +
                    (isTikiTaka ? 0.15 : isDirectCounter ? -0.02 : 0.02) -
                    laneInterceptPenalty -
                    defHighPressTrap
                )
              );

              ball.fromX = ball.x;
              ball.fromY = ball.y;
              ball.passFromX = ball.x;
              ball.passFromY = ball.y;
              ball.passLineTimer = 0.42;
              ball.curveMag =
                (Math.random() - 0.5) * Math.min(0.065, passDist * 0.19);
              ball.passCurveMag = ball.curveMag;
              ball.peakZ =
                isSwitchOfPlay
                  ? 0.42
                  : isTikiTaka && passDist < 0.22
                    ? 0.04
                    : passDist > 0.26
                      ? 0.34
                      : isForwardThroughBall
                        ? 0.16
                        : 0.08;
              ball.multiBounce = passDist > 0.24 && !isTikiTaka;

              soundEngine.playKick(false);
              carrier.scaleX = 1.18;
              carrier.scaleY = 0.86;

              const offsideCheck = isForwardThroughBall
                ? evaluatePassOffside({
                    targetX: targetMate.x,
                    attackingTeam: carrier.team,
                    defenderPositionsX: [...defenders.map((d) => d.x), oppGk.x],
                    ballX: ball.x,
                  })
                : { isOffside: false, offsideLineX: 0.5 };

              if (offsideCheck.isOffside && Math.random() < 0.82) {
                if (isHome) matchState.homePassesAtt++;
                else matchState.awayPassesAtt++;
                recordPlayerStat(carrier.player.id, 'passesAtt', 1);
                // Launch the through ball, then Linesman raises flag & blows whistle for Offside!
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                ball.targetX = targetMate.x;
                ball.targetY = targetMate.y;
                ball.passToX = targetMate.x;
                ball.passToY = targetMate.y;
                ball.isLeadPass = true;
                ball.passColor = '#EF4444';
                ball.carrierId = targetMate.id;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = Math.max(0.22, Math.min(0.45, passDist * 0.92));
                ball.offsidePending = {
                  triggerAt: 0.52,
                  defTeam: isHome ? 'AWAY' : 'HOME',
                  x: targetMate.x,
                  y: targetMate.y,
                  offsideLineX: offsideCheck.offsideLineX,
                  attackerName: targetMate.player.name,
                  attShort: attClub.shortName,
                  defShort: defClub.shortName,
                };
              } else if (Math.random() < passSuccessProb) {
                if (isHome) {
                  matchState.homePassesAtt++;
                  matchState.homePassesComp++;
                } else {
                  matchState.awayPassesAtt++;
                  matchState.awayPassesComp++;
                }
                recordPlayerStat(carrier.player.id, 'passesAtt', 1);
                recordPlayerStat(carrier.player.id, 'passesComp', 1);
                // Record completed pass in Passing Network matrix!
                const pairIdx =
                  Math.min(10, carrier.slotIndex) * 11 +
                  Math.min(10, targetMate.slotIndex);
                if (isHome) homePassPairs[pairIdx] += 1;
                else awayPassPairs[pairIdx] += 1;

                const attackDir: 1 | -1 = isHome ? 1 : -1;
                const leadTarget = computeLeadPassTarget(
                  targetMate.x,
                  targetMate.y,
                  targetMate.vx,
                  targetMate.vy,
                  attackDir,
                  carrier.player.abilities.vision,
                  isForwardThroughBall
                );

                ball.lastPasserId = carrier.player.id;
                ball.lastPasserName = carrier.player.name;
                ball.lastPassTeam = carrier.team;
                ball.isSetPieceShot = false;
                ball.targetX = leadTarget.x;
                ball.targetY = leadTarget.y;
                ball.passToX = leadTarget.x;
                ball.passToY = leadTarget.y;
                ball.isLeadPass = leadTarget.isLeadSpace;
                ball.passColor = isSwitchOfPlay
                  ? '#A78BFA'
                  : isForwardThroughBall
                    ? '#38BDF8'
                    : '#FACC15';
                ball.carrierId = targetMate.id;
                ball.carryTouchesLeft = isTikiTaka
                  ? 2
                  : attIsSittingDeepPass && defHighPressTrap > 0
                    ? 1
                    : targetMate.player.abilities.dribbling >= 84
                      ? 3
                      : 2;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = Math.max(
                  0.15,
                  Math.min(
                    isDirectCounter && defHighPressTrap > 0 ? 0.34 : 0.44,
                    passDist * (isTikiTaka ? 0.85 : 0.92)
                  )
                );

                if (isSwitchOfPlay && Math.random() < 0.35) {
                  callout = {
                    text: `↗️ SWITCH OF PLAY! ${getDisplayShortName(carrier.player.name)}`,
                    x: carrier.x,
                    y: Math.max(0.14, carrier.y - 0.06),
                    timer: 0.85,
                    color: '#A78BFA',
                  };
                }

                // Pull receiver immediately toward the open-space lead point
                targetMate.vx =
                  (leadTarget.x - targetMate.x) /
                  Math.max(0.18, ball.flightDuration);
                targetMate.vy =
                  (leadTarget.y - targetMate.y) /
                  Math.max(0.18, ball.flightDuration);
              } else if (
                (Math.abs(targetMate.y - 0.5) > 0.28 || Math.abs(carrier.y - 0.5) > 0.3) &&
                Math.random() < (defHighPressTrap > 0 ? 0.15 : 0.38)
              ) {
                if (isHome) matchState.homePassesAtt++;
                else matchState.awayPassesAtt++;
                recordPlayerStat(carrier.player.id, 'passesAtt', 1);
                // Errant flank pass sails over the touchline -> Throw-In!
                const outY = (targetMate.y + carrier.y) * 0.5 < 0.5 ? 0.015 : 0.985;
                const outX = Math.max(
                  0.12,
                  Math.min(0.88, (carrier.x + targetMate.x) * 0.5)
                );
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                ball.targetX = outX;
                ball.targetY = outY;
                ball.passToX = outX;
                ball.passToY = outY;
                ball.isLeadPass = false;
                ball.passColor = '#94A3B8';
                ball.carrierId = null;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.28;
                ball.throwInPending = {
                  team: isHome ? 'AWAY' : 'HOME',
                  x: outX,
                  y: outY,
                };
              } else {
                if (isHome) matchState.homePassesAtt++;
                else matchState.awayPassesAtt++;
                recordPlayerStat(carrier.player.id, 'passesAtt', 1);
                const midX = (carrier.x + targetMate.x) * 0.5;
                const midY = (carrier.y + targetMate.y) * 0.5;
                const interceptor =
                  defenders.reduce((best, d) =>
                    Math.hypot(d.x - midX, d.y - midY) <
                    Math.hypot(best.x - midX, best.y - midY)
                      ? d
                      : best
                  , defenders[0]) || oppGk;
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                ball.targetX = interceptor.x;
                ball.targetY = interceptor.y;
                ball.passToX = interceptor.x;
                ball.passToY = interceptor.y;
                ball.isLeadPass = false;
                ball.passColor = '#F59E0B';
                ball.carrierId = interceptor.id;
                ball.lastTouchTeam = interceptor.team;
                ball.lastPassTeam = interceptor.team;
                ball.carryTouchesLeft = 2;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.25;
              }
            }
          }
        }

        const curMinInt = Math.floor(simMinuteFloat);
        if (now - lastLiveStatsSyncTime >= 250) {
          syncLiveStatsToUi();
        }
        if (curMinInt !== lastDisplayedMinute) {
          lastDisplayedMinute = curMinInt;
          setMatchMinute(curMinInt);
          setMomentumBins([...matchState.momentumBins]);
          setLiveRatings({ ...matchState.ratings });
          setLivePlayerStats({ ...matchState.playerStats });
          setLiveLineups({
            home: actors
              .filter((a) => a.team === 'HOME')
              .sort((a, b) => a.slotIndex - b.slotIndex)
              .map((a) => ({ ...a.player })),
            away: actors
              .filter((a) => a.team === 'AWAY')
              .sort((a, b) => a.slotIndex - b.slotIndex)
              .map((a) => ({ ...a.player })),
          });
          syncLiveStatsToUi();

          // Compute dynamic Injury Time / Stoppage Time at 44' and 88'
          if (curMinInt === 44) {
            const st1 = computeStoppageTimeMinutes(matchState.events, 1);
            matchState.firstHalfStoppage = st1;
            setStoppageDisplay(`45+${st1}'`);
            officials.fourthBoard = {
              timer: 2.2,
              outNum: 0,
              inNum: 0,
              stoppageMin: st1,
              clubShort: 'HT',
            };
          } else if (curMinInt === 46) {
            setStoppageDisplay('');
          } else if (curMinInt === 88) {
            const st2 = computeStoppageTimeMinutes(matchState.events, 2);
            matchState.secondHalfStoppage = st2;
            setStoppageDisplay(`90+${st2}'`);
            officials.fourthBoard = {
              timer: 2.5,
              outNum: 0,
              inNum: 0,
              stoppageMin: st2,
              clubShort: 'FT',
            };
          }
        }

        // Trigger Half-Time Kick-Off Reset & Switch Ends at 45'
        if (simMinuteFloat >= 45 && !matchState.halfTimeTriggered) {
          matchState.halfTimeTriggered = true;
          setSecondHalfFlipped(true);
          resetActorsForKickoff('AWAY');
          officials.referee.whistleTimer = 0.9;
          soundEngine.playWhistle(false);
          soundEngine.speakCommentary(
            `Babak kedua dimulai! Kedua tim bertukar sisi lapangan. Skor sementara ${hc.name} ${matchState.homeGoals}, ${ac.name} ${matchState.awayGoals}.`,
            false
          );
          callout = {
            text: `🔔 BABAK KEDUA · TUKAR SISI LAPANGAN!`,
            x: 0.5,
            y: 0.3,
            timer: 1.5,
            color: '#FACC15',
          };
          setBannerText(
            `45' 🔔 BABAK KEDUA DIMULAI (Tukar Sisi Lapangan)! Kick-off ${ac.shortName} (${hc.shortName} ${matchState.homeGoals} - ${matchState.awayGoals} ${ac.shortName})`
          );
        }

        // Handle 90' -> Extra Time on Knockout ties, and 90'/120' -> Penalty Shootout or Full-Time
        if (
          simMinuteFloat >= 90 &&
          isKnockoutMatch &&
          isKnockoutTiedNow() &&
          !matchState.extraTimeTriggered
        ) {
          matchState.extraTimeTriggered = true;
          resetActorsForKickoff('HOME');
          officials.referee.whistleTimer = 1.0;
          soundEngine.playWhistle(false);
          soundEngine.speakCommentary(
            `Waktu normal berakhir imbang ${matchState.homeGoals} ${matchState.awayGoals}. Pertandingan dilanjutkan ke babak perpanjangan waktu!`,
            true
          );
          callout = {
            text: `⏱️ PERPANJANGAN WAKTU (ET)!`,
            x: 0.5,
            y: 0.28,
            timer: 1.7,
            color: '#F59E0B',
          };
          setBannerText(
            `90' ⏱️ BABAK PERPANJANGAN WAKTU! Skor imbang ${matchState.homeGoals}-${matchState.awayGoals} memaksa Extra Time 2x15 menit!`
          );
        } else if (
          simMinuteFloat >= (matchState.extraTimeTriggered ? 120 : 90) &&
          !matchState.finishedTriggered
        ) {
          if (isKnockoutMatch && isKnockoutTiedNow()) {
            matchState.penaltyShootout.active = true;
            matchState.penaltyShootout.phase = 'READY';
            matchState.penaltyShootout.turn = 0;
            matchState.penaltyShootout.homeScore = 0;
            matchState.penaltyShootout.awayScore = 0;
            matchState.penaltyShootout.timer = 0.22;
            matchState.penaltyShootout.curTakerTeam = 'HOME';
            matchState.penaltyShootout.homeDots = [];
            matchState.penaltyShootout.awayDots = [];
            setPiece.active = false;
            ball.inFlight = false;
            ball.shotActive = false;
            ball.carrierId = null;
            officials.referee.whistleTimer = 1.1;
            soundEngine.playWhistle(false);
            setPenaltyHud({
              active: true,
              home: 0,
              away: 0,
              round: 1,
              homeDots: [],
              awayDots: [],
            });
            callout = {
              text: `🎯 ADU PENALTI!`,
              x: 0.5,
              y: 0.28,
              timer: 1.8,
              color: '#EF4444',
            };
            setBannerText(
              `120' 🎯 ADU PENALTI! Skor tetap ${matchState.homeGoals}-${matchState.awayGoals} hingga babak tambahan berakhir!`
            );
          } else {
            matchState.finishedTriggered = true;
            officials.referee.whistleTimer = 1.2;
            soundEngine.playWhistle(true);
            soundEngine.speakCommentary(
              `Peluit panjang berbunyi! Pertandingan berakhir dengan skor ${hc.name} ${matchState.homeGoals}, ${ac.name} ${matchState.awayGoals}.`,
              true
            );
            setIsPlaying(false);
            const endMinute = Math.max(90, Math.round(simMinuteFloat));
            const finalSnap = computeLiveMatchStatsSnapshot(matchState);
            setLiveStats(finalSnap);
            setLiveRatings({ ...matchState.ratings });
            setLivePlayerStats({ ...matchState.playerStats });
            setMatchMinute(endMinute);
            propsRef.current.onCompleteMatchday({
              homeGoals: matchState.homeGoals,
              awayGoals: matchState.awayGoals,
              events: matchState.events,
              homePossession: finalSnap.homePoss,
              homeShots: finalSnap.homeShots,
              awayShots: finalSnap.awayShots,
              homeShotsOnTarget: finalSnap.homeShotsOT,
              awayShotsOnTarget: finalSnap.awayShotsOT,
              homeDribbles: finalSnap.homeDribbles,
              awayDribbles: finalSnap.awayDribbles,
              homeTackles: finalSnap.homeTackles,
              awayTackles: finalSnap.awayTackles,
              homeXg: finalSnap.homeXg,
              awayXg: finalSnap.awayXg,
              homePassAccuracy: finalSnap.homePassAcc,
              awayPassAccuracy: finalSnap.awayPassAcc,
              homePassesAttempted: finalSnap.homePassesAtt,
              homePassesCompleted: finalSnap.homePassesComp,
              awayPassesAttempted: finalSnap.awayPassesAtt,
              awayPassesCompleted: finalSnap.awayPassesComp,
              homeSaves: finalSnap.homeSaves,
              awaySaves: finalSnap.awaySaves,
              homeOffsides: finalSnap.homeOffsides,
              awayOffsides: finalSnap.awayOffsides,
              homeBigChances: finalSnap.homeBigChances,
              awayBigChances: finalSnap.awayBigChances,
              homeFouls: finalSnap.homeFouls,
              awayFouls: finalSnap.awayFouls,
              homeCorners: finalSnap.homeCorners,
              awayCorners: finalSnap.awayCorners,
              homeYellowCards: finalSnap.homeYellowCards,
              awayYellowCards: finalSnap.awayYellowCards,
              homeRedCards: finalSnap.homeRedCards,
              awayRedCards: finalSnap.awayRedCards,
              finalMinute: endMinute,
              playerStats: { ...matchState.playerStats },
              playerRatings: { ...matchState.ratings },
            });
          }
        }
      }

      // ==================== RENDER 2.5D FM MOBILE PITCH, DUGOUTS, OFFICIALS & SILHOUETTES ====================
      const W = canvas.width;
      const H = canvas.height;
      const curWeather = propsRef.current.weatherMode;
      ctx.save();

      if (trauma > 0.01) {
        const shake = trauma * trauma * 8;
        ctx.translate(
          (Math.random() - 0.5) * shake,
          (Math.random() - 0.5) * shake
        );
      }

      ctx.fillStyle =
        curWeather === 'UCL_NIGHT'
          ? '#040915'
          : curWeather === 'RAINY_STORM'
            ? '#060F1C'
            : curWeather === 'SNOW_WINTER'
              ? '#091526'
              : '#06101E';
      ctx.fillRect(0, 0, W, H);

      const padX = W * 0.032;
      const padY = H * 0.058;
      const bottomPad = H * 0.082; // Extra room for Technical Area & Substitute Dugouts
      const pW = W - padX * 2;
      const pH = H - padY - bottomPad;

      // Rich FM Mobile 2D Classic turf stripes
      const stripeCount = 16;
      const stripeW = pW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        if (curWeather === 'UCL_NIGHT') {
          ctx.fillStyle = i % 2 === 0 ? '#0D4F31' : '#11633D';
        } else if (curWeather === 'RAINY_STORM') {
          ctx.fillStyle = i % 2 === 0 ? '#0E4836' : '#125641';
        } else if (curWeather === 'SNOW_WINTER') {
          ctx.fillStyle = i % 2 === 0 ? '#185B49' : '#1E6B56';
        } else {
          ctx.fillStyle = i % 2 === 0 ? '#115E38' : '#146C40';
        }
        ctx.fillRect(padX + i * stripeW, padY, stripeW + 1, pH);
      }

      // Winter Frost Sheen on Pitch Edges in SNOW_WINTER
      if (curWeather === 'SNOW_WINTER') {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.09)';
        ctx.fillRect(padX, padY, pW, pH);
        ctx.restore();
      }

      // Bayangan Atap Stadion di Mode Siang (☀️ Siang): Angled Stadium Roof Overhang Shadow
      if (curWeather === 'DAY_SUNNY') {
        ctx.save();
        ctx.fillStyle = 'rgba(4, 12, 24, 0.22)';
        // Top-stand angled roof shadow polygon
        ctx.beginPath();
        ctx.moveTo(padX, padY);
        ctx.lineTo(padX + pW, padY);
        ctx.lineTo(padX + pW * 0.92, padY + pH * 0.14);
        ctx.lineTo(padX + pW * 0.06, padY + pH * 0.19);
        ctx.closePath();
        ctx.fill();
        // Bottom-stand subtle overhang shadow
        ctx.beginPath();
        ctx.moveTo(padX, padY + pH);
        ctx.lineTo(padX + pW, padY + pH);
        ctx.lineTo(padX + pW * 0.95, padY + pH * 0.91);
        ctx.lineTo(padX + pW * 0.04, padY + pH * 0.93);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Jejak Rumput (Turf Marks from Slide Tackles & Knee-Slide Celebrations)
      for (let tmIdx = 0; tmIdx < TURF_MARK_CAP; tmIdx++) {
        const tm = turfMarks[tmIdx];
        if (tm.alpha <= 0.02) continue;
        const tmx = padX + tm.x * pW;
        const tmy = padY + tm.y * pH;
        const tmLen = tm.isKneeSlide ? 13 : 9;
        ctx.save();
        ctx.translate(tmx, tmy);
        ctx.rotate(tm.angle);
        ctx.strokeStyle = `rgba(6, 24, 14, ${Math.min(0.6, tm.alpha)})`;
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-tmLen * 0.5, -1.6);
        ctx.lineTo(tmLen * 0.5, -1.6);
        ctx.moveTo(-tmLen * 0.45, 1.6);
        ctx.lineTo(tmLen * 0.45, 1.6);
        ctx.stroke();
        ctx.restore();
      }

      // Live Heatmap Overlay (12x8 Grid) when toggled on!
      const HEAT_COLS = 12;
      const HEAT_ROWS = 8;
      if (propsRef.current.showHeatmapOverlay) {
        const cellW = pW / HEAT_COLS;
        const cellH = pH / HEAT_ROWS;
        let maxHeat = 1;
        for (let hi = 0; hi < heatmapGrid.length; hi++) {
          if (heatmapGrid[hi] > maxHeat) maxHeat = heatmapGrid[hi];
        }
        ctx.save();
        for (let r = 0; r < HEAT_ROWS; r++) {
          for (let c = 0; c < HEAT_COLS; c++) {
            const val = heatmapGrid[r * HEAT_COLS + c];
            if (val <= 0.02) continue;
            const norm = Math.min(1, val / maxHeat);
            const cxCell = padX + (c + 0.5) * cellW;
            const cyCell = padY + (r + 0.5) * cellH;
            const rad = Math.max(cellW, cellH) * 0.78;
            const hGrad = ctx.createRadialGradient(
              cxCell,
              cyCell,
              2,
              cxCell,
              cyCell,
              rad
            );
            const colorStop =
              norm > 0.65
                ? `rgba(239, 68, 68, ${0.42 * norm})`
                : norm > 0.32
                  ? `rgba(250, 204, 21, ${0.36 * norm})`
                  : `rgba(16, 185, 129, ${0.28 * norm})`;
            hGrad.addColorStop(0, colorStop);
            hGrad.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = hGrad;
            ctx.fillRect(
              padX + c * cellW - rad * 0.4,
              padY + r * cellH - rad * 0.4,
              cellW + rad * 0.8,
              cellH + rad * 0.8
            );
          }
        }
        ctx.restore();
      }

      // Stadium Crowd Stand Backdrop & Animated Spectator Atmosphere
      const crowdRowsTop = 2;
      const dotSpacing = Math.max(7, pW / 95);
      const isGoalWave = ball.goalResetTimer > 0;
      for (let cCol = 0; cCol < Math.floor(pW / dotSpacing); cCol++) {
        const sx = padX + 4 + cCol * dotSpacing;
        const hashColor =
          cCol % 5 === 0
            ? hc.primaryColor
            : cCol % 7 === 0
              ? ac.primaryColor
              : cCol % 3 === 0
                ? '#E2E8F0'
                : '#475569';
        for (let r = 0; r < crowdRowsTop; r++) {
          const waveOffset = isGoalWave
            ? Math.sin(now * 0.018 + cCol * 0.45) * 2.2
            : Math.sin(now * 0.004 + cCol * 0.7 + r) * 0.5;
          const sy = Math.max(3, padY * 0.14 + r * (padY * 0.16) + waveOffset);
          ctx.fillStyle = hashColor;
          ctx.globalAlpha = isGoalWave ? 0.78 : 0.42;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.45, 0, Math.PI * 2);
          ctx.fill();
        }
        // Bottom stand behind dugouts
        const botY = H - Math.max(3, bottomPad * 0.12) +
          (isGoalWave ? Math.cos(now * 0.018 + cCol * 0.45) * 1.6 : 0);
        ctx.fillStyle = hashColor;
        ctx.globalAlpha = isGoalWave ? 0.72 : 0.35;
        ctx.beginPath();
        ctx.arc(sx, botY, 1.45, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Top Stadium Perimeter LED Board
      const adH = Math.max(8, padY * 0.48);
      ctx.fillStyle = curFix.competition.startsWith('UCL')
        ? '#091230'
        : curFix.competition.startsWith('INTL_')
          ? '#0A1E24'
          : curFix.competition === 'DOMESTIC_CUP'
            ? '#1E0D1B'
            : '#071020';
      ctx.fillRect(padX, padY - adH - 3, pW, adH);
      ctx.strokeStyle = curFix.competition.startsWith('UCL')
        ? 'rgba(99, 102, 241, 0.5)'
        : curFix.competition.startsWith('INTL_')
          ? 'rgba(250, 204, 21, 0.45)'
          : curFix.competition === 'DOMESTIC_CUP'
            ? 'rgba(244, 63, 94, 0.45)'
            : 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, padY - adH - 3, pW, adH);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = `600 ${Math.max(7, Math.round(adH * 0.62))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const perimeterLabel = curFix.competition.startsWith('UCL')
        ? `★ UEFA CHAMPIONS LEAGUE · ${hc.stadium.toUpperCase()} ★`
        : curFix.competition.startsWith('INTL_')
          ? `🌍 PIALA DUNIA & TURNAMEN INTERNASIONAL · ${hc.stadium.toUpperCase()}`
          : curFix.competition === 'DOMESTIC_CUP'
            ? `🏆 ${curFix.stageLabel.toUpperCase()} · ${hc.stadium.toUpperCase()}`
            : `${hc.stadium.toUpperCase()} · SEASON ${seasonLabel || '2014/15'}`;
      ctx.fillText(perimeterLabel, padX + pW * 0.5, padY - adH * 0.5 - 2.5);

      // ==================== TECHNICAL AREA & SUBSTITUTE DUGOUTS (BANGKU CADANGAN) ====================
      const dugoutW = pW * 0.17;
      const dugoutH = Math.max(10, bottomPad * 0.54);
      const techY = padY + pH + 2;
      const homeDugoutX = padX + pW * 0.24;
      const awayDugoutX = padX + pW * 0.59;

      const drawDugoutBench = (
        dx: number,
        club: Club,
        isHomeBench: boolean
      ) => {
        // Dashed White Technical Area Box on Turf Perimeter
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(dx - 6, techY, dugoutW + 12, dugoutH + 3);
        ctx.restore();

        // 2.5D Covered Substitute Bench Roof & Backrest
        ctx.fillStyle = '#0B1526';
        ctx.fillRect(dx, techY + 3, dugoutW, dugoutH - 2);
        ctx.fillStyle = club.primaryColor;
        ctx.fillRect(dx, techY + 3, dugoutW, 3);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx, techY + 3, dugoutW, dugoutH - 2);

        // 4 Seated Substitute Silhouettes inside Dugout
        for (let s = 0; s < 4; s++) {
          const sx = dx + dugoutW * (0.16 + s * 0.18);
          const sy = techY + 3 + (dugoutH - 2) * 0.58;
          ctx.fillStyle = club.primaryColor;
          ctx.beginPath();
          ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FDE047';
          ctx.beginPath();
          ctx.arc(sx, sy - 1.2, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Manager pacing on the touchline edge of the Technical Area
        const mgrPace = Math.sin(now * 0.0022 + (isHomeBench ? 0 : 2)) * 6;
        const mx =
          (isHomeBench ? dx + dugoutW * 0.85 : dx + dugoutW * 0.15) + mgrPace;
        const my = techY + 2.5;
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.ellipse(mx, my, 4.5, 2.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Warm-up Substitutes jogging near the corner touchline after minute 52'
        if (curMinuteInt >= 52 && !matchState.finishedTriggered) {
          for (let wIdx = 0; wIdx < 2; wIdx++) {
            const jogOffset =
              Math.sin(now * 0.0038 + wIdx * 1.9 + (isHomeBench ? 0 : 1)) * 12;
            const wx =
              (isHomeBench ? padX + pW * 0.14 : padX + pW * 0.86) + jogOffset;
            const wy = techY + 4;
            ctx.fillStyle = '#A3E635'; // Neon training bib
            ctx.beginPath();
            ctx.arc(wx, wy, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      drawDugoutBench(homeDugoutX, hc, true);
      drawDugoutBench(awayDugoutX, ac, false);

      // Papan Pergantian Wasit Keempat (4th Official Electronic Board between Dugouts)
      const fourthX = padX + pW * 0.5;
      const fourthY = techY + 4;
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(fourthX, fourthY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (officials.fourthBoard.timer > 0) {
        const fb = officials.fourthBoard;
        const boardW = 46;
        const boardH = 14;
        const bx = fourthX - boardW * 0.5;
        const by = fourthY - boardH - 3;
        ctx.save();
        ctx.fillStyle = '#050B14';
        ctx.fillRect(bx, by, boardW, boardH);
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx, by, boardW, boardH);
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (fb.stoppageMin > 0) {
          ctx.fillStyle = '#4ADE80';
          ctx.fillText(`+${fb.stoppageMin} MIN`, fourthX, by + boardH * 0.5);
        } else {
          ctx.fillStyle = '#EF4444';
          ctx.fillText(`▼${fb.outNum}`, fourthX - 11, by + boardH * 0.5);
          ctx.fillStyle = '#4ADE80';
          ctx.fillText(`▲${fb.inNum}`, fourthX + 11, by + boardH * 0.5);
        }
        ctx.restore();
      }

      // Pitch White Markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
      ctx.lineWidth = Math.max(1.5, W * 0.002);
      ctx.strokeRect(padX, padY, pW, pH);

      // Quarter-Circle Corner Arcs
      const cornerArcR = Math.max(5, pW * 0.012);
      ctx.beginPath();
      ctx.arc(padX, padY, cornerArcR, 0, Math.PI * 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + pW, padY, cornerArcR, Math.PI * 0.5, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX, padY + pH, cornerArcR, -Math.PI * 0.5, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + pW, padY + pH, cornerArcR, Math.PI, Math.PI * 1.5);
      ctx.stroke();

      // Halfway line & Center circle & Spot
      ctx.beginPath();
      ctx.moveTo(padX + pW * 0.5, padY);
      ctx.lineTo(padX + pW * 0.5, padY + pH);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(padX + pW * 0.5, padY + pH * 0.5, pH * 0.15, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.beginPath();
      ctx.arc(padX + pW * 0.5, padY + pH * 0.5, 3, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes & Penalty Spots
      const boxW = pW * 0.15;
      const boxH = pH * 0.56;
      const boxTop = padY + (pH - boxH) * 0.5;
      ctx.strokeRect(padX, boxTop, boxW, boxH);
      ctx.strokeRect(padX + pW - boxW, boxTop, boxW, boxH);

      // Penalty Spots
      ctx.beginPath();
      ctx.arc(padX + pW * 0.115, padY + pH * 0.5, 2.6, 0, Math.PI * 2);
      ctx.arc(padX + pW * 0.885, padY + pH * 0.5, 2.6, 0, Math.PI * 2);
      ctx.fill();

      // 6-yard goal boxes
      const sixW = pW * 0.055;
      const sixH = pH * 0.27;
      const sixTop = padY + (pH - sixH) * 0.5;
      ctx.strokeRect(padX, sixTop, sixW, sixH);
      ctx.strokeRect(padX + pW - sixW, sixTop, sixW, sixH);

      // Penalty arcs
      ctx.beginPath();
      ctx.arc(
        padX + boxW * 0.72,
        padY + pH * 0.5,
        pH * 0.11,
        -0.65,
        0.65
      );
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        padX + pW - boxW * 0.72,
        padY + pH * 0.5,
        pH * 0.11,
        Math.PI - 0.65,
        Math.PI + 0.65
      );
      ctx.stroke();

      // ==================== 2.5D ISOMETRIC GOALPOSTS & SPRING DEFORMABLE NET MESH ====================
      const goalDepth = pW * 0.026;
      const goalH = pH * 0.16;
      const goalTop = padY + (pH - goalH) * 0.5;
      const goalBot = goalTop + goalH;

      const drawGoal25D = (
        isLeftGoal: boolean,
        rippleVal: number,
        impactNormY: number
      ) => {
        const lineX = isLeftGoal ? padX : padX + pW;
        const dir = isLeftGoal ? -1 : 1;
        const impactPy = padY + impactNormY * pH;
        const wave =
          rippleVal > 0
            ? Math.sin(rippleVal * Math.PI * 5) * goalDepth * 0.65 * rippleVal
            : 0;

        // Ground shadow inside goal
        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.fillRect(
          isLeftGoal ? lineX - goalDepth : lineX,
          goalTop + 2,
          goalDepth,
          goalH
        );

        // Draw woven horizontal & vertical 2.5D net mesh lines with localized impact bulge
        ctx.save();
        ctx.strokeStyle =
          rippleVal > 0
            ? 'rgba(52, 211, 153, 0.78)'
            : 'rgba(226, 232, 240, 0.36)';
        ctx.lineWidth = rippleVal > 0 ? 1.3 : 0.9;

        const rows = 7;
        const cols = 5;
        for (let r = 0; r <= rows; r++) {
          const ry = goalTop + (goalH * r) / rows;
          const distFromImpact = Math.abs(ry - impactPy) / (goalH * 0.7);
          const localBulge =
            wave * Math.max(0.15, 1 - distFromImpact * distFromImpact);
          const backX = lineX + dir * (goalDepth + localBulge);

          // Side depth strand from goalpost to back net
          ctx.beginPath();
          ctx.moveTo(lineX, ry);
          ctx.lineTo(backX, ry);
          ctx.stroke();
        }

        // Back net curve connecting top to bottom across depth columns
        for (let c = 1; c <= cols; c++) {
          const depthRatio = c / cols;
          ctx.beginPath();
          for (let r = 0; r <= rows; r++) {
            const ry = goalTop + (goalH * r) / rows;
            const distFromImpact = Math.abs(ry - impactPy) / (goalH * 0.7);
            const localBulge =
              wave *
              depthRatio *
              Math.max(0.15, 1 - distFromImpact * distFromImpact);
            const nx = lineX + dir * (goalDepth * depthRatio + localBulge);
            if (r === 0) ctx.moveTo(nx, ry);
            else ctx.lineTo(nx, ry);
          }
          ctx.stroke();
        }

        // White 2.5D Goalposts & Crossbar
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(lineX + dir * goalDepth, goalTop);
        ctx.lineTo(lineX, goalTop);
        ctx.lineTo(lineX, goalBot);
        ctx.lineTo(lineX + dir * goalDepth, goalBot);
        ctx.stroke();

        // Goalpost base cylinders
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(lineX, goalTop, 2.8, 0, Math.PI * 2);
        ctx.arc(lineX, goalBot, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      drawGoal25D(true, netRippleLeft, netImpactYLeft);
      drawGoal25D(false, netRippleRight, netImpactYRight);

      // ==================== 4 ANIMATED CORNER FLAGS (BENDERA SUDUT) ====================
      const cornerCoords = [
        { x: padX, y: padY, dirX: -1, dirY: -1 },
        { x: padX + pW, y: padY, dirX: 1, dirY: -1 },
        { x: padX, y: padY + pH, dirX: -1, dirY: 1 },
        { x: padX + pW, y: padY + pH, dirX: 1, dirY: 1 },
      ];
      cornerCoords.forEach((cc, idx) => {
        const distBall = Math.hypot(
          padX + ball.x * pW - cc.x,
          padY + ball.y * pH - cc.y
        );
        const whipBoost = distBall < 32 ? 2.6 : 1;
        const flutter =
          Math.sin(now * 0.008 * whipBoost + idx * 1.7) * (2.5 * whipBoost);

        ctx.save();
        // Pole shadow
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cc.x, cc.y);
        ctx.lineTo(cc.x + 6, cc.y + 3);
        ctx.stroke();

        // Flexible White Corner Pole
        const poleTopX = cc.x + cc.dirX * 2 + flutter * 0.25;
        const poleTopY = cc.y - 11;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cc.x, cc.y);
        ctx.lineTo(poleTopX, poleTopY);
        ctx.stroke();

        // Fluttering Red-Gold Triangular Corner Pennant
        ctx.fillStyle = idx % 2 === 0 ? '#EF4444' : '#FACC15';
        ctx.beginPath();
        ctx.moveTo(poleTopX, poleTopY);
        ctx.lineTo(poleTopX + 8.5, poleTopY + 2.5 + flutter * 0.45);
        ctx.lineTo(poleTopX, poleTopY + 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Garis Busa Wasit (Vanishing Spray) around the ball AND 9.15m wall line during Free Kick Setup!
      if (setPiece.active && setPiece.kind === 'FREE_KICK') {
        const spBx = padX + setPiece.ballX * pW;
        const spBy = padY + setPiece.ballY * pH;
        const goalNormX = setPiece.attTeam === 'HOME' ? 0.99 : 0.01;
        const wallNormX = setPiece.ballX + (goalNormX - setPiece.ballX) * 0.34;
        const wallNormY = setPiece.ballY + (0.5 - setPiece.ballY) * 0.28;
        const wallPx = padX + wallNormX * pW;
        const wallPy = padY + wallNormY * pH;
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(spBx, spBy, 9.5, 0, Math.PI * 2);
        ctx.stroke();

        // White foam line in front of the 4-man defensive wall
        ctx.setLineDash([]);
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(wallPx, wallPy - pH * 0.068);
        ctx.lineTo(wallPx, wallPy + pH * 0.068);
        ctx.stroke();
        ctx.restore();
      }

      // Live Passing Network Overlay (Peta Umpan) when toggled on!
      if (propsRef.current.showPassingMapOverlay) {
        ctx.save();
        const userSide =
          propsRef.current.userClubId === hc.id ? 'HOME' : 'AWAY';
        const passMatrix = userSide === 'HOME' ? homePassPairs : awayPassPairs;
        const teamActors = actors.filter((a) => a.team === userSide);
        for (let s1 = 0; s1 < 11; s1++) {
          for (let s2 = s1 + 1; s2 < 11; s2++) {
            const count = passMatrix[s1 * 11 + s2] + passMatrix[s2 * 11 + s1];
            if (count <= 0) continue;
            const a1 = teamActors.find((a) => a.slotIndex === s1);
            const a2 = teamActors.find((a) => a.slotIndex === s2);
            if (!a1 || !a2) continue;
            ctx.strokeStyle =
              userSide === 'HOME'
                ? `rgba(16, 185, 129, ${Math.min(0.85, 0.2 + count * 0.12)})`
                : `rgba(56, 189, 248, ${Math.min(0.85, 0.2 + count * 0.12)})`;
            ctx.lineWidth = Math.min(5.5, 1.2 + count * 0.65);
            ctx.beginPath();
            ctx.moveTo(padX + a1.x * pW, padY + a1.y * pH);
            ctx.lineTo(padX + a2.x * pW, padY + a2.y * pH);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Live Shot Map Overlay (Titik & Garis Tembakan xG) when toggled on!
      if (propsRef.current.showShotMapOverlay) {
        ctx.save();
        for (const sr of shotRecords) {
          const sx = padX + sr.x * pW;
          const sy = padY + sr.y * pH;
          const tx = padX + sr.toX * pW;
          const ty = padY + sr.toY * pH;
          const col =
            sr.outcome === 'GOAL'
              ? '#10B981'
              : sr.outcome === 'SAVE'
                ? '#38BDF8'
                : sr.outcome === 'WOODWORK'
                  ? '#FACC15'
                  : '#94A3B8';
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.62;
          ctx.lineWidth = sr.outcome === 'GOAL' ? 2.2 : 1.3;
          ctx.setLineDash(sr.outcome === 'GOAL' ? [] : [3, 3]);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          ctx.globalAlpha = 0.92;
          ctx.setLineDash([]);
          ctx.fillStyle = col;
          const r = Math.max(3.5, Math.min(8, 3.2 + (sr.xg ?? 0.14) * 10));
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // VAR Offside Trap Flash Line across the pitch!
      if (offsideFlash.active && offsideFlash.timer > 0) {
        offsideFlash.timer = Math.max(0, offsideFlash.timer - dt);
        if (offsideFlash.timer <= 0) offsideFlash.active = false;
        const linePx = padX + offsideFlash.lineX * pW;
        ctx.save();
        ctx.strokeStyle = `rgba(244, 63, 94, ${Math.min(0.95, offsideFlash.timer)})`;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(linePx, padY);
        ctx.lineTo(linePx, padY + pH);
        ctx.stroke();
        ctx.restore();
      }

      // Tactical Mesh Lines
      const curSettings = propsRef.current.settings;
      if (curSettings.showTacticalMeshLines) {
        const userSide =
          propsRef.current.userClubId === hc.id ? 'HOME' : 'AWAY';
        const userActors = actors.filter(
          (a) => a.team === userSide && a.slotIndex > 0
        );
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < userActors.length; i++) {
          for (let j = i + 1; j < userActors.length; j++) {
            const a1 = userActors[i];
            const a2 = userActors[j];
            if (Math.hypot(a1.x - a2.x, a1.y - a2.y) < 0.28) {
              ctx.beginPath();
              ctx.moveTo(padX + a1.x * pW, padY + a1.y * pH);
              ctx.lineTo(padX + a2.x * pW, padY + a2.y * pH);
              ctx.stroke();
            }
          }
        }
      }

      // Active Curved Pass / Shot Quadratic Bézier Vector & Lead-Pass Target Ring
      if (ball.passLineTimer > 0 && curSettings.showPassVectorLines) {
        const x0 = padX + ball.passFromX * pW;
        const y0 = padY + ball.passFromY * pH;
        const x1 = padX + ball.passToX * pW;
        const y1 = padY + ball.passToY * pH;
        const dx = x1 - x0;
        const dy = y1 - y0;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const cpx = (x0 + x1) * 0.5 + nx * (ball.passCurveMag * pW);
        const cpy = (y0 + y1) * 0.5 + ny * (ball.passCurveMag * pH);

        ctx.save();
        ctx.strokeStyle = ball.passColor;
        ctx.globalAlpha = Math.min(0.86, ball.passLineTimer * 1.9);
        ctx.lineWidth = 2.1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(cpx, cpy, x1, y1);
        ctx.stroke();

        // Open-Space Lead Pass Target Ring ("Umpan ke Ruang Kosong")
        if (ball.isLeadPass) {
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(x1, y1, 7.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.fill();
        }
        ctx.restore();
      }

      // ==================== DRAW 22 PLAYERS WITH 2.5D SHOULDER SILHOUETTES & STRIDE BOOTS ====================
      const tokenRadius = Math.max(
        8.5,
        Math.min(14.5, Math.min(W * 0.0155, H * 0.028))
      );
      const awayKitResolved = resolveAwayKitDisplayColors(hc, ac);
      const homeCaptainId = hc.tactics.captainId;
      const awayCaptainId = ac.tactics.captainId;
      const tokenObstacles: { x1: number; y1: number; x2: number; y2: number }[] = [];
      const activeSubProgress = activeSubAnim.active
        ? Math.min(1, activeSubAnim.elapsed / Math.max(0.5, activeSubAnim.duration))
        : 1;
      for (const a of actors) {
        if (a.sentOff) continue;
        // Hide the live incoming actor while their animated entrance from the halfway touchline is playing
        if (activeSubAnim.active && activeSubProgress < 0.96 && a.id === activeSubAnim.inId) {
          continue;
        }
        const cx = padX + a.x * pW;
        const cy = padY + a.y * pH;
        const isHome = a.team === 'HOME';
        const club = isHome ? hc : ac;
        const effectivePrimaryColor = isHome
          ? hc.primaryColor
          : awayKitResolved.primary;
        const effectiveSecondaryColor = isHome
          ? hc.secondaryColor
          : awayKitResolved.secondary;
        const isBallCarrier = a.id === ball.carrierId && !ball.inFlight;
        const isPassTarget =
          ball.inFlight && !ball.shotActive && a.id === ball.carrierId;
        const isCelebratingScorer =
          ball.goalResetTimer > 0 && a.id === ball.shotShooterId;

        const speedMag = Math.hypot(a.vx, a.vy);
        const speedNorm = Math.min(1, speedMag / 0.14);
        const strideSin = Math.sin(a.runPhase);
        const strideCos = Math.cos(a.runPhase);
        const strideBob = 1 + Math.sin(a.runPhase * 2) * 0.045 * speedNorm;

        ctx.save();
        ctx.translate(cx, cy);

        // Slide Tackle White Turf Streak Behind Lunging Defender!
        if (a.slideTackleTimer > 0) {
          ctx.save();
          ctx.rotate(a.angle);
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(-tokenRadius * 1.9, -2.5);
          ctx.lineTo(-tokenRadius * 0.3, -2.5);
          ctx.moveTo(-tokenRadius * 1.9, 2.5);
          ctx.lineTo(-tokenRadius * 0.3, 2.5);
          ctx.stroke();
          ctx.restore();
        }

        // 2.5D Aerial Jump & Shadow Decoupling:
        // 1. Ground shadow stays anchored on the turf and shrinks slightly as the player leaps upward!
        const jumpLoftPx = a.z * 26;
        const jumpScale = 1 + a.z * 0.26;
        const shadowScale = Math.max(0.54, 1 - a.z * 0.28);

        const shadowOffsets = [
          { ox: -2.2 + jumpLoftPx * 0.35, oy: 2.8 + jumpLoftPx * 0.15 },
          { ox: 2.2 + jumpLoftPx * 0.35, oy: 2.8 + jumpLoftPx * 0.15 },
          { ox: jumpLoftPx * 0.35, oy: tokenRadius * 0.78 + jumpLoftPx * 0.15 },
        ];
        ctx.fillStyle = a.z > 0.05 ? 'rgba(0, 0, 0, 0.19)' : 'rgba(0, 0, 0, 0.24)';
        for (const so of shadowOffsets) {
          ctx.beginPath();
          ctx.ellipse(
            so.ox,
            so.oy,
            tokenRadius * 0.95 * shadowScale,
            tokenRadius * 0.42 * shadowScale,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // 2. Lift the player body vertically by -jumpLoftPx and scale up in mid-air!
        ctx.translate(0, -jumpLoftPx);
        ctx.scale(
          a.scaleX * strideBob * jumpScale,
          (a.scaleY / strideBob) * jumpScale
        );

        // Aerial Action Halo Ring (Header / Volley / Clearance / GK Dive)
        if (a.aerialTimer > 0 && a.aerialAction !== 'NONE') {
          ctx.strokeStyle =
            a.aerialAction === 'HEADER'
              ? '#FACC15'
              : a.aerialAction === 'VOLLEY'
                ? '#F97316'
                : a.aerialAction === 'CLEARANCE'
                  ? '#38BDF8'
                  : '#10B981';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, tokenRadius + 6.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Active pass receiver target ring
        if (isPassTarget) {
          ctx.strokeStyle = ball.isAerialCross
            ? 'rgba(244, 63, 94, 0.95)'
            : 'rgba(56, 189, 248, 0.9)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, tokenRadius + 5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Ball carrier or Celebrating Scorer pulsing ring
        if (isBallCarrier || isCelebratingScorer) {
          ctx.strokeStyle = isCelebratingScorer ? '#10B981' : '#FACC15';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(
            0,
            0,
            tokenRadius + (isCelebratingScorer ? 6.5 : 4.2),
            0,
            Math.PI * 2
          );
          ctx.stroke();
        }

        // Rotate into player's movement / facing direction for 2.5D anatomical silhouette
        ctx.save();
        const isGkDiving =
          a.slotIndex === 0 && a.aerialAction === 'GK_DIVE' && a.aerialTimer > 0;
        const torsoTwist = strideSin * 0.14 * speedNorm;
        if (isGkDiving) {
          // Rotate GK laterally toward the dive direction and stretch body horizontally!
          const diveAngle =
            (isHome ? 0 : Math.PI) + (a.diveDirY >= 0 ? 1 : -1) * 1.15;
          ctx.rotate(diveAngle);
          ctx.scale(1.36, 0.78);
        } else {
          ctx.rotate(a.angle + torsoTwist);
        }

        // Goalkeeper Outstretched Diving Arms & Gloves ("Kiper Terbang Menepis")
        if (isGkDiving) {
          ctx.strokeStyle = isHome ? '#F59E0B' : '#10B981';
          ctx.lineWidth = 3.6;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(2, -tokenRadius * 0.45);
          ctx.lineTo(tokenRadius * 1.55, -tokenRadius * 0.32);
          ctx.moveTo(2, tokenRadius * 0.45);
          ctx.lineTo(tokenRadius * 1.55, tokenRadius * 0.32);
          ctx.stroke();

          // Bright Goalkeeper Gloves at fingertips
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(tokenRadius * 1.62, -tokenRadius * 0.32, 3.3, 0, Math.PI * 2);
          ctx.arc(tokenRadius * 1.62, tokenRadius * 0.32, 3.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // 1. Alternating Stride Boots (Kaki Mengayun Saat Berlari / Melompat Voli)
        const strideReach =
          a.aerialAction === 'VOLLEY'
            ? tokenRadius * 0.75
            : (2.5 + speedNorm * 5.2) * strideSin;
        const bootOffsetLat = tokenRadius * 0.44;
        ctx.fillStyle = a.aerialAction === 'VOLLEY' ? '#F97316' : '#090D16';
        // Left Boot
        ctx.beginPath();
        ctx.ellipse(
          strideReach,
          -bootOffsetLat,
          3.6,
          2.1,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();
        // Right Boot (opposite phase)
        ctx.beginPath();
        ctx.ellipse(
          -strideReach,
          bootOffsetLat,
          3.6,
          2.1,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // 2. 2.5D Anatomical Shoulder Capsule (Siluet Bahu & Lengan Jersey)
        const kitFill =
          a.flashTimer > 0
            ? '#FFFFFF'
            : a.slotIndex === 0
              ? isHome
                ? '#F59E0B'
                : '#10B981'
              : effectivePrimaryColor;
        const sleeveFill =
          a.slotIndex === 0 ? '#0F172A' : effectiveSecondaryColor;

        // Outer Sleeves / Shoulders
        ctx.fillStyle = sleeveFill;
        ctx.beginPath();
        ctx.ellipse(
          strideCos * 0.8 * speedNorm,
          0,
          tokenRadius * 0.68,
          tokenRadius * 1.24,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Torso / Chest Jersey
        ctx.fillStyle = kitFill;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          tokenRadius * 0.88,
          tokenRadius * 1.02,
          0,
          0,
          Math.PI * 2
        );
        ctx.fill();

        ctx.strokeStyle =
          a.team === 'HOME'
            ? '#FFFFFF'
            : effectiveSecondaryColor === '#111827'
              ? '#FDE047'
              : '#E2E8F0';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Directional Facing Chevron on front of torso
        ctx.fillStyle = isBallCarrier
          ? '#FACC15'
          : isHome
            ? '#FFFFFF'
            : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(tokenRadius + 4.4, 0);
        ctx.lineTo(tokenRadius - 0.5, -3.5);
        ctx.lineTo(tokenRadius - 0.5, 3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        // 3. Central 2.5D Head / Collar Rim & Crisp Upright Jersey Number
        ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
        ctx.beginPath();
        ctx.arc(0, 0, tokenRadius * 0.68, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle =
          effectivePrimaryColor === '#FFFFFF' ||
          effectivePrimaryColor === '#F8FAFC' ||
          effectivePrimaryColor === '#FDE100' ||
          effectivePrimaryColor === '#FACC15'
            ? '#0F172A'
            : '#FFFFFF';
        ctx.font = `700 ${Math.max(8, Math.round(tokenRadius * 0.84))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(a.player.number), 0, 0.5);

        // 4. Micro Status Badges on Player Token:
        //    - Captain Armband ('C')
        //    - Scored Goals Badge ('⚽' or '⚽2')
        //    - Yellow Card Badge ('🟨')
        //    - Knocked Down / Treatment Indicator ('🩹')
        const isCaptain = isHome
          ? homeCaptainId
            ? a.player.id === homeCaptainId
            : a.slotIndex === 2
          : awayCaptainId
            ? a.player.id === awayCaptainId
            : a.slotIndex === 2;
        if (isCaptain) {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(-tokenRadius * 0.72, -tokenRadius * 0.72, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0F172A';
          ctx.font = '800 6.5px "JetBrains Mono", monospace';
          ctx.fillText('C', -tokenRadius * 0.72, -tokenRadius * 0.72 + 0.5);
        }

        if (a.goalsScored > 0) {
          const gx = tokenRadius * 0.78;
          const gy = -tokenRadius * 0.72;
          ctx.fillStyle = '#10B981';
          ctx.beginPath();
          ctx.arc(gx, gy, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#052E16';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 6.8px "JetBrains Mono", monospace';
          ctx.fillText(
            a.goalsScored > 1 ? `${a.goalsScored}` : '⚽',
            gx,
            gy + 0.5
          );
        }

        if (a.yellowCards > 0) {
          const kx = tokenRadius * 0.76;
          const ky = tokenRadius * 0.45;
          ctx.fillStyle = '#FACC15';
          ctx.fillRect(kx - 2.6, ky - 3.6, 5.2, 7.2);
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 0.9;
          ctx.strokeRect(kx - 2.6, ky - 3.6, 5.2, 7.2);
        }

        if (a.knockedDownTimer > 0) {
          ctx.fillStyle = '#FB7185';
          ctx.font = '700 8px "JetBrains Mono", monospace';
          ctx.fillText('✚', 0, -tokenRadius - 5);
        }

        ctx.restore();

        // Compact Stamina Bar underneath token
        const condW = tokenRadius * 1.4;
        const condX = cx - condW / 2;
        const condY = cy + tokenRadius + 2.5;
        ctx.fillStyle = 'rgba(0,0,0,0.65)';
        ctx.fillRect(condX, condY, condW, 2.2);
        ctx.fillStyle =
          a.player.condition > 75
            ? '#10B981'
            : a.player.condition > 55
              ? '#FACC15'
              : '#EF4444';
        ctx.fillRect(
          condX,
          condY,
          condW * Math.max(0.2, a.player.condition / 100),
          2.2
        );

        tokenObstacles.push({
          x1: cx - tokenRadius - 2,
          y1: cy - tokenRadius - 2,
          x2: cx + tokenRadius + 2,
          y2: condY + 3,
        });
      }

      // ==================== 2D ANIMATED PLAYER SUBSTITUTION CHOREOGRAPHY (WALK-OFF -> TOUCHLINE HANDSHAKE -> SPRINT-ON) ====================
      if (activeSubAnim.active) {
        const subPose = evaluateSubstitutionAnimation(
          activeSubProgress,
          { x: activeSubAnim.outStartX, y: activeSubAnim.outStartY },
          { x: activeSubAnim.inTargetX, y: activeSubAnim.inTargetY },
          { x: 0.5, y: 0.955 }
        );
        const touchPxX = padX + 0.5 * pW;
        const touchPxY = padY + 0.955 * pH;
        const outStartPxX = padX + activeSubAnim.outStartX * pW;
        const outStartPxY = padY + activeSubAnim.outStartY * pH;
        const inTargetPxX = padX + activeSubAnim.inTargetX * pW;
        const inTargetPxY = padY + activeSubAnim.inTargetY * pH;

        // 1. Tactical dashed substitution trails on the grass
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2.0;
        if (subPose.outVisible) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.72)';
          ctx.beginPath();
          ctx.moveTo(outStartPxX, outStartPxY);
          ctx.lineTo(touchPxX - pW * 0.016, touchPxY);
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.78)';
        ctx.beginPath();
        ctx.moveTo(touchPxX + pW * 0.016, touchPxY);
        ctx.lineTo(inTargetPxX, inTargetPxY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Target tactical slot landing beacon for incoming substitute
        if (subPose.phase !== 'WALK_OFF') {
          const beaconR = tokenRadius * (1.25 + Math.sin(now * 0.012) * 0.22);
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(inTargetPxX, inTargetPxY, beaconR, 0, Math.PI * 2);
          ctx.stroke();
        }

        const drawSubToken = (
          px: number,
          py: number,
          shirtNum: number,
          playerName: string,
          kind: 'OUT' | 'IN',
          opacity: number,
          headingRad: number,
          moving: boolean
        ) => {
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.translate(px, py);

          // Ground shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
          ctx.beginPath();
          ctx.ellipse(0, tokenRadius * 0.72, tokenRadius * 0.9, tokenRadius * 0.4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Pulsing OUT (red) or IN (emerald) outer ring
          const ringColor = kind === 'OUT' ? '#EF4444' : '#10B981';
          const pulse = 3.2 + Math.sin(now * 0.014) * 1.4;
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.arc(0, 0, tokenRadius + pulse, 0, Math.PI * 2);
          ctx.stroke();

          // Animated running shoulders + boots
          ctx.save();
          ctx.rotate(headingRad);
          const stride = moving ? Math.sin(now * 0.022) * 4.5 : 0;
          ctx.fillStyle = '#090D16';
          ctx.beginPath();
          ctx.ellipse(stride, -tokenRadius * 0.42, 3.5, 2.0, 0, 0, Math.PI * 2);
          ctx.ellipse(-stride, tokenRadius * 0.42, 3.5, 2.0, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = activeSubAnim.secondaryColor;
          ctx.beginPath();
          ctx.ellipse(0, 0, tokenRadius * 0.68, tokenRadius * 1.24, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = activeSubAnim.primaryColor;
          ctx.beginPath();
          ctx.ellipse(0, 0, tokenRadius * 0.88, tokenRadius * 1.02, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.restore();

          // Upright Shirt Number
          ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, tokenRadius * 0.68, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle =
            activeSubAnim.primaryColor === '#FFFFFF' ||
            activeSubAnim.primaryColor === '#F8FAFC' ||
            activeSubAnim.primaryColor === '#FDE100' ||
            activeSubAnim.primaryColor === '#FACC15'
              ? '#0F172A'
              : '#FFFFFF';
          ctx.font = `700 ${Math.max(8, Math.round(tokenRadius * 0.84))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(shirtNum), 0, 0.5);

          // Crisp Floating OUT / IN Tag Pill above token
          const tagText = `${kind === 'OUT' ? '▼ OUT' : '▲ IN'} #${shirtNum} ${getDisplayShortName(playerName)}`;
          ctx.font = '700 9px "JetBrains Mono", monospace';
          const tw = ctx.measureText(tagText).width;
          const pw = tw + 10;
          const ph = 15;
          const tagY = -tokenRadius - 14;
          ctx.fillStyle = kind === 'OUT' ? 'rgba(127, 29, 29, 0.94)' : 'rgba(6, 78, 59, 0.95)';
          ctx.fillRect(-pw / 2, tagY - ph / 2, pw, ph);
          ctx.strokeStyle = ringColor;
          ctx.lineWidth = 1.3;
          ctx.strokeRect(-pw / 2, tagY - ph / 2, pw, ph);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillText(tagText, 0, tagY + 0.5);
          ctx.restore();
        };

        if (subPose.outVisible) {
          const ox = padX + subPose.outPos.x * pW;
          const oy = padY + subPose.outPos.y * pH;
          const outHeading = Math.atan2(touchPxY - outStartPxY, touchPxX - outStartPxX);
          drawSubToken(
            ox,
            oy,
            activeSubAnim.outNum,
            activeSubAnim.outName,
            'OUT',
            subPose.outOpacity,
            outHeading,
            subPose.outSpeed > 0.3
          );
        }

        if (subPose.inVisible) {
          const ix = padX + subPose.inPos.x * pW;
          const iy = padY + subPose.inPos.y * pH;
          const inHeading =
            subPose.phase === 'RUN_ON'
              ? Math.atan2(inTargetPxY - touchPxY, inTargetPxX - touchPxX)
              : -Math.PI / 2;
          drawSubToken(
            ix,
            iy,
            activeSubAnim.inNum,
            activeSubAnim.inName,
            'IN',
            subPose.inOpacity,
            inHeading,
            subPose.inSpeed > 0.3
          );
        }

        // High-five / Handshake energy burst right at the halfway touchline!
        if (subPose.handshakeActive) {
          const pulseR = 10 + subPose.handshakePulse * 16;
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.92 - subPose.handshakePulse * 0.4})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(touchPxX, touchPxY, pulseR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.beginPath();
          ctx.arc(touchPxX, touchPxY, pulseR * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Second Pass: Priority-Sorted Non-Overlapping Player Name Labels
      if (curSettings.showPlayerNamesOnPitch) {
        const placedLabelBoxes: {
          x1: number;
          y1: number;
          x2: number;
          y2: number;
        }[] = [];
        const labelFontPx = Math.max(
          8.5,
          Math.min(10.5, Math.round(tokenRadius * 0.72))
        );
        ctx.font = `600 ${labelFontPx}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const sortedForLabels = actors
          .filter(
            (a) =>
              !a.sentOff &&
              !(activeSubAnim.active && activeSubProgress < 0.96 && a.id === activeSubAnim.inId)
          )
          .sort((a, b) => {
            const aKey =
              (a.id === ball.carrierId ? 100 : 0) +
              (ball.goalResetTimer > 0 && a.id === ball.shotShooterId ? 90 : 0) +
              (a.aerialTimer > 0 && a.aerialAction !== 'NONE' ? 50 : 0);
            const bKey =
              (b.id === ball.carrierId ? 100 : 0) +
              (ball.goalResetTimer > 0 && b.id === ball.shotShooterId ? 90 : 0) +
              (b.aerialTimer > 0 && b.aerialAction !== 'NONE' ? 50 : 0);
            if (aKey !== bKey) return bKey - aKey;
            const da = Math.hypot(a.x - ball.x, a.y - ball.y);
            const db = Math.hypot(b.x - ball.x, b.y - ball.y);
            return da - db;
          });

        const boxesOverlap = (
          b1: { x1: number; y1: number; x2: number; y2: number },
          b2: { x1: number; y1: number; x2: number; y2: number }
        ) =>
          b1.x1 < b2.x2 && b1.x2 > b2.x1 && b1.y1 < b2.y2 && b1.y2 > b2.y1;

        for (let idx = 0; idx < sortedForLabels.length; idx++) {
          const a = sortedForLabels[idx];
          const cx = padX + a.x * pW;
          const cy = padY + a.y * pH;
          const isBallCarrier = a.id === ball.carrierId && !ball.inFlight;
          const isPassTarget =
            ball.inFlight && !ball.shotActive && a.id === ball.carrierId;
          const isCelebratingScorer =
            ball.goalResetTimer > 0 && a.id === ball.shotShooterId;
          const isPriorityActor =
            isBallCarrier ||
            isPassTarget ||
            isCelebratingScorer ||
            (a.aerialTimer > 0 && a.aerialAction !== 'NONE');

          const shortName = getDisplayShortName(a.player.name);
          const textW = ctx.measureText(shortName).width;
          const pillW = textW + 7;
          const pillH = labelFontPx + 3;

          // Candidate 1: Directly below stamina bar
          const belowY = cy + tokenRadius + 10.5;
          const candBelow = {
            x1: cx - pillW / 2,
            y1: belowY - pillH / 2,
            x2: cx + pillW / 2,
            y2: belowY + pillH / 2,
          };

          // Candidate 2: Directly above player token
          const aboveY = cy - tokenRadius - 8.5;
          const candAbove = {
            x1: cx - pillW / 2,
            y1: aboveY - pillH / 2,
            x2: cx + pillW / 2,
            y2: aboveY + pillH / 2,
          };

          const selfTokenIdx = actors.indexOf(a);
          const hitsOtherToken = (cand: {
            x1: number;
            y1: number;
            x2: number;
            y2: number;
          }) =>
            tokenObstacles.some(
              (to, tIdx) => tIdx !== selfTokenIdx && boxesOverlap(cand, to)
            );
          const hitsPlacedLabel = (cand: {
            x1: number;
            y1: number;
            x2: number;
            y2: number;
          }) => placedLabelBoxes.some((pb) => boxesOverlap(cand, pb));

          let chosenBox: {
            x1: number;
            y1: number;
            x2: number;
            y2: number;
            cy: number;
          } | null = null;

          if (!hitsPlacedLabel(candBelow) && !hitsOtherToken(candBelow)) {
            chosenBox = { ...candBelow, cy: belowY };
          } else if (
            aboveY > padY + 6 &&
            !hitsPlacedLabel(candAbove) &&
            !hitsOtherToken(candAbove)
          ) {
            chosenBox = { ...candAbove, cy: aboveY };
          } else if (isPriorityActor && !hitsPlacedLabel(candBelow)) {
            chosenBox = { ...candBelow, cy: belowY };
          }

          if (!chosenBox) continue;

          // Clamp horizontally inside canvas bounds
          const clampedCx = Math.max(
            padX + pillW / 2 + 2,
            Math.min(padX + pW - pillW / 2 - 2, cx)
          );
          placedLabelBoxes.push({
            x1: clampedCx - pillW / 2,
            y1: chosenBox.y1,
            x2: clampedCx + pillW / 2,
            y2: chosenBox.y2,
          });

          // Draw subtle dark pill backdrop for legibility
          ctx.fillStyle = isPriorityActor
            ? 'rgba(6, 12, 23, 0.9)'
            : 'rgba(6, 12, 23, 0.72)';
          ctx.fillRect(
            clampedCx - pillW / 2,
            chosenBox.cy - pillH / 2,
            pillW,
            pillH
          );

          ctx.fillStyle = isCelebratingScorer
            ? '#34D399'
            : isBallCarrier
              ? '#FDE047'
              : isPassTarget
                ? '#38BDF8'
                : '#F8FAFC';
          ctx.fillText(shortName, clampedCx, chosenBox.cy + 0.5);
        }
      }

      // ==================== DRAW MAIN REFEREE & 2 TOUCHLINE LINESMEN ====================
      const refR = tokenRadius * 0.84;
      const refCx = padX + officials.referee.x * pW;
      const refCy = padY + officials.referee.y * pH;
      ctx.save();
      ctx.translate(refCx, refCy);
      // Referee Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(0, refR * 0.8, refR * 0.9, refR * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Referee 2.5D Shoulders & Stride Boots
      ctx.save();
      ctx.rotate(officials.referee.angle);
      const refStride = Math.sin(officials.referee.runPhase) * 3.2;
      ctx.fillStyle = '#090D16';
      ctx.beginPath();
      ctx.ellipse(refStride, -refR * 0.4, 2.8, 1.7, 0, 0, Math.PI * 2);
      ctx.ellipse(-refStride, refR * 0.4, 2.8, 1.7, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(0, 0, refR * 0.68, refR * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#EAB308'; // FIFA Referee Neon-Gold Jersey
      ctx.beginPath();
      ctx.arc(0, 0, refR * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${Math.max(6.5, Math.round(refR * 0.68))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('REF', 0, 0.5);

      if (officials.referee.whistleTimer > 0) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(0, 0, refR + 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Draw 2 Assistant Referees (Linesmen) on Top & Bottom Touchlines with Checkered Flags
      const drawLinesman = (
        lxNorm: number,
        lyNorm: number,
        isTop: boolean,
        rPhase: number,
        flagTimer: number
      ) => {
        const lx = padX + lxNorm * pW;
        const ly = padY + lyNorm * pH;
        const lr = tokenRadius * 0.74;
        ctx.save();
        ctx.translate(lx, ly);

        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(0, lr * 0.75, lr * 0.85, lr * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();

        // Shoulders parallel to touchline
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.ellipse(0, 0, lr * 1.15, lr * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Head
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, 0, lr * 0.52, 0, Math.PI * 2);
        ctx.fill();

        // Assistant Referee Checkered Flag (Raises high when flagTimer > 0!)
        const flagRaise = flagTimer > 0 ? 1 : 0.35;
        const wave = Math.sin(now * 0.012 + rPhase) * (flagTimer > 0 ? 3.5 : 1);
        const fDirY = isTop ? -1 : 1;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lr * 0.8, 0);
        ctx.lineTo(lr * 0.8 + 7 * flagRaise, fDirY * 7 * flagRaise + wave * 0.3);
        ctx.stroke();

        // Orange/Yellow Flag Cloth
        ctx.fillStyle = flagTimer > 0 ? '#EF4444' : '#F59E0B';
        ctx.fillRect(
          lr * 0.8 + 4 * flagRaise,
          fDirY * 6 * flagRaise,
          5.5,
          4
        );
        ctx.restore();
      };

      drawLinesman(
        officials.linesmanTop.x,
        officials.linesmanTop.y,
        true,
        officials.linesmanTop.runPhase,
        officials.linesmanTop.flagTimer
      );
      drawLinesman(
        officials.linesmanBottom.x,
        officials.linesmanBottom.y,
        false,
        officials.linesmanBottom.runPhase,
        officials.linesmanBottom.flagTimer
      );

      // Draw Smooth Ball Motion Trail Ribbon
      const bRad = Math.max(4.5, tokenRadius * 0.42);
      const isHiVisBall =
        curWeather === 'RAINY_STORM' || curWeather === 'SNOW_WINTER';
      for (let i = TRAIL_CAP - 1; i >= 0; i--) {
        const tp = ballTrail[i];
        if (tp.alpha <= 0.02) continue;
        const tx = padX + tp.x * pW;
        const ty = padY + tp.y * pH - tp.z * 20;
        const tRad = bRad * (1 - i / (TRAIL_CAP + 2)) * 0.88;
        ctx.save();
        ctx.globalAlpha = tp.alpha * (1 - i / TRAIL_CAP) * 0.56;
        ctx.fillStyle =
          ball.shotActive || isHiVisBall ? '#FACC15' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(tx, ty, tRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw the Ball with 3D Loft Height (z) & Rotating Panels (Hi-Vis Yellow/Orange in Rain/Snow!)
      const bx = padX + ball.x * pW;
      const by = padY + ball.y * pH;
      const loftPx = ball.z * 22;
      const loftScale = 1 + ball.z * 0.38;

      // Ground shadow separated by ball loft height
      ctx.fillStyle = `rgba(0,0,0,${Math.max(0.2, 0.55 - ball.z * 0.5)})`;
      ctx.beginPath();
      ctx.ellipse(
        bx + 1.8 + loftPx * 0.38,
        by + 2.2,
        bRad * (1 - ball.z * 0.25),
        bRad * 0.75 * (1 - ball.z * 0.25),
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Ball body raised by loftPx
      ctx.save();
      ctx.translate(bx, by - loftPx);
      ctx.scale(loftScale, loftScale);
      ctx.fillStyle = isHiVisBall ? '#FACC15' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, bRad, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isHiVisBall ? '#EA580C' : '#0F172A';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Rotating classic match-ball panel accents
      ctx.rotate(ball.spinAngle);
      ctx.fillStyle = isHiVisBall ? '#C2410C' : '#0F172A';
      for (let k = 0; k < 3; k++) {
        const a = (k * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * bRad * 0.45,
          Math.sin(a) * bRad * 0.45,
          bRad * 0.24,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();

      // Pooled Particles
      for (let i = 0; i < PARTICLE_CAP; i++) {
        const p = particles[i];
        if (!p.active) continue;
        const alpha = 1 - p.life / p.maxLife;
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Pesta Konfeti & Trofi di Lapangan Final saat Peluit Akhir Berbunyi!
      const isFinalMatch =
        curFix.competition === 'UCL_FINAL' ||
        (curFix.competition === 'DOMESTIC_CUP' &&
          curFix.stageLabel.toLowerCase().includes('final')) ||
        (curFix.competition === 'INTL_KNOCKOUT' &&
          curFix.stageLabel.toLowerCase().includes('final'));
      if (
        isFinalMatch &&
        (matchState.finishedTriggered || curFix.played)
      ) {
        const midPx = padX + pW * 0.5;
        const midPy = padY + pH * 0.5;
        ctx.save();
        // Golden podium & trophy silhouette in center circle
        ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
        ctx.beginPath();
        ctx.arc(midPx, midPy, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🏆', midPx, midPy);
        // Falling celebratory confetti around center circle
        for (let cf = 0; cf < 28; cf++) {
          const cfAngle = cf * 0.48 + now * 0.002;
          const cfDist = 12 + ((cf * 7 + now * 0.03) % 52);
          const cfx = midPx + Math.cos(cfAngle) * cfDist * 1.4;
          const cfy = midPy + Math.sin(cfAngle) * cfDist;
          ctx.fillStyle =
            cf % 3 === 0 ? '#FACC15' : cf % 3 === 1 ? '#10B981' : '#38BDF8';
          ctx.fillRect(cfx, cfy, 3.5, 2.2);
        }
        ctx.restore();
      }

      // Stadium Corner Floodlight Beams (UCL Night, Rainy Storm & Snow Winter)
      if (
        curWeather === 'UCL_NIGHT' ||
        curWeather === 'RAINY_STORM' ||
        curWeather === 'SNOW_WINTER'
      ) {
        const corners = [
          { x: padX, y: padY },
          { x: padX + pW, y: padY },
          { x: padX, y: padY + pH },
          { x: padX + pW, y: padY + pH },
        ];
        for (const c of corners) {
          const grad = ctx.createRadialGradient(
            c.x,
            c.y,
            4,
            c.x,
            c.y,
            Math.max(pW, pH) * 0.42
          );
          grad.addColorStop(
            0,
            curWeather === 'UCL_NIGHT'
              ? 'rgba(250, 204, 21, 0.16)'
              : curWeather === 'SNOW_WINTER'
                ? 'rgba(226, 232, 240, 0.16)'
                : 'rgba(56, 189, 248, 0.14)'
          );
          grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(padX, padY, pW, pH);
        }
      }

      // Animated Diagonal Rain Streaks (RAINY_STORM Mode)
      if (curWeather === 'RAINY_STORM') {
        ctx.save();
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.38)';
        ctx.lineWidth = 1.2;
        for (let i = 0; i < RAIN_CAP; i++) {
          const rd = rainDrops[i];
          rd.y += dt * rd.speed;
          rd.x -= dt * rd.speed * 0.22;
          if (rd.y > 1) rd.y -= 1;
          if (rd.x < 0) rd.x += 1;
          const rx = padX + rd.x * pW;
          const ry = padY + rd.y * pH;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + rd.len);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Animated Winter Snowflakes & Mist (SNOW_WINTER Mode)
      if (curWeather === 'SNOW_WINTER') {
        ctx.save();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.78)';
        for (let i = 0; i < SNOW_CAP; i++) {
          const sf = snowFlakes[i];
          sf.y += dt * sf.speedY;
          sf.x += Math.sin(now * 0.002 + sf.swayPhase) * dt * 0.08;
          if (sf.y > 1) sf.y -= 1;
          if (sf.x > 1) sf.x -= 1;
          if (sf.x < 0) sf.x += 1;
          const sx = padX + sf.x * pW;
          const sy = padY + sf.y * pH;
          ctx.beginPath();
          ctx.arc(sx, sy, sf.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating Action Callout
      if (callout.timer > 0) {
        const cx = padX + callout.x * pW;
        const cy =
          padY + callout.y * pH - (1.2 - Math.min(1.2, callout.timer)) * 16;
        ctx.font = '700 12px "Barlow Condensed", sans-serif';
        const metrics = ctx.measureText(callout.text);
        const bw = metrics.width + 16;
        const bh = 20;
        ctx.fillStyle = 'rgba(9, 17, 30, 0.92)';
        ctx.fillRect(cx - bw / 2, cy - bh / 2, bw, bh);
        ctx.strokeStyle = callout.color;
        ctx.lineWidth = 1.4;
        ctx.strokeRect(cx - bw / 2, cy - bh / 2, bw, bh);
        ctx.fillStyle = callout.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(callout.text, cx, cy + 1);
      }

      ctx.restore();

      // Sync unified 3D live snapshot every frame (100% parity across Career, Timnas & Multiplayer)
      if (manual3DTriggersRef.current.walkoutTimer > 0) {
        manual3DTriggersRef.current.walkoutTimer = Math.max(
          0,
          manual3DTriggersRef.current.walkoutTimer - wallDt
        );
      }
      if (manual3DTriggersRef.current.varTimer > 0) {
        manual3DTriggersRef.current.varTimer = Math.max(
          0,
          manual3DTriggersRef.current.varTimer - wallDt
        );
      }

      const activeAwayKit = resolveAwayKitDisplayColors(hc, ac);
      const isFinalMatch3D = Boolean(
        curFix.stageLabel &&
          /FINAL|SUPER/i.test(curFix.stageLabel) &&
          !/SEMI|QUARTER|PEREMPAT/i.test(curFix.stageLabel)
      );
      const autoTrophyOnFinalEnd =
        isFinalMatch3D &&
        (curFix.played || simMinuteFloat >= 90) &&
        matchState.homeGoals !== matchState.awayGoals;

      // Evaluate FM Automatic 2D <-> 3D Highlight Director every frame ONLY when optional 3D is active and WebGL is healthy
      if (
        !optional3DEnabledRef.current ||
        webgl3DFailedRef.current ||
        fmDirectorStateRef.current.mode === 'FULL_2D'
      ) {
        fmHangoverTimerRef.current = 0;
        fmTempoMultRef.current = 1.0;
        if (fmDirectorStateRef.current.lastActiveCam !== '2D_CLASSIC') {
          fmDirectorStateRef.current.lastActiveCam = '2D_CLASSIC';
          setCamera3DPreset('2D_CLASSIC');
        }
        if (fmDirectorStateRef.current.lastReason !== null) {
          fmDirectorStateRef.current.lastReason = null;
          setFmHighlightReasonLabel(null);
        }
      } else {
        const maxMinEval = matchState.extraTimeTriggered ? 120 : 90;
        const fmEval = evaluateFMHighlightDirector({
          directorMode: fmDirectorStateRef.current.mode,
          preferred3DCamera: fmDirectorStateRef.current.preferredCam,
          isMatchActive:
            activePlay &&
            simMinuteFloat < maxMinEval &&
            !matchState.finishedTriggered,
          ballNormX: ball.x,
          ballNormY: ball.y,
          shotActive: ball.shotActive,
          goalCelebrationTimer: ball.goalResetTimer,
          setPieceActive: setPiece.active,
          setPieceKind: setPiece.kind,
          varActive:
            manual3DTriggersRef.current.varTimer > 0 ||
            (varBannerTimer > 0 && ball.goalResetTimer <= 0),
          walkoutTimer: Math.max(
            walkoutTimer * 4.5,
            manual3DTriggersRef.current.walkoutTimer
          ),
          trophyCeremonyActive:
            manual3DTriggersRef.current.trophyActive || autoTrophyOnFinalEnd,
          penaltyShootoutActive: matchState.penaltyShootout.active,
          cardOrSubActive:
            (callout.timer > 0 &&
              (callout.text.includes('KARTU') ||
                callout.text.includes('PENALTI'))) ||
            officials.fourthBoard.timer > 0,
          prevHangoverTimer: fmHangoverTimerRef.current,
          dt,
        });
        fmHangoverTimerRef.current = fmEval.nextHangoverTimer;
        fmTempoMultRef.current = fmEval.tempoMultiplier;
        if (fmEval.activeCameraPreset !== fmDirectorStateRef.current.lastActiveCam) {
          fmDirectorStateRef.current.lastActiveCam = fmEval.activeCameraPreset;
          setCamera3DPreset(fmEval.activeCameraPreset);
        }
        if (fmEval.highlightReasonLabel !== fmDirectorStateRef.current.lastReason) {
          fmDirectorStateRef.current.lastReason = fmEval.highlightReasonLabel;
          setFmHighlightReasonLabel(fmEval.highlightReasonLabel);
        }
      }

      live3DSnapshotRef.current = {
        minute: Math.floor(simMinuteFloat),
        homeScore: matchState.homeGoals,
        awayScore: matchState.awayGoals,
        homeName: hc.name,
        awayName: ac.name,
        homeColorPrimary: hc.primaryColor,
        homeColorSecondary: hc.secondaryColor,
        awayColorPrimary: activeAwayKit.primary,
        awayColorSecondary: activeAwayKit.secondary,
        competitionName: curFix.competition,
        stageLabel: curFix.stageLabel,
        weather: curWeather,
        actors: actors
          .filter((a) => !a.sentOff)
          .map((a) => ({
            id: a.id,
            team: a.team,
            role:
              a.slotIndex === 0 || a.player.position === 'GK'
                ? ('GK' as const)
                : ['LB', 'CB', 'RB'].includes(a.player.position)
                ? ('DEF' as const)
                : ['LW', 'RW', 'ST'].includes(a.player.position)
                ? ('FWD' as const)
                : ('MID' as const),
            x: a.x * 105,
            y: a.y * 68,
            vx: a.vx * 18,
            vy: a.vy * 18,
            z: a.z * 2.2,
            vz: a.vz,
            facingX: Math.cos(a.angle),
            facingY: Math.sin(a.angle),
            stamina: a.player.abilities?.stamina ?? 85,
            stridePhase: a.runPhase,
            kickSwing:
              ball.shotShooterId === a.id && ball.shotActive
                ? 0.85
                : ball.lastPasserId === a.id && ball.passLineTimer > 0.15
                ? 0.52
                : a.flashTimer > 0
                ? 0.45
                : 0,
            gkDiveTimer:
              a.slotIndex === 0 && a.aerialAction === 'GK_DIVE' && a.aerialTimer > 0
                ? a.aerialTimer
                : 0,
            diveDirY: a.diveDirY,
            diveBallZ: ball.z * 2.4,
            gkPunchTimer: a.gkPunchTimer,
            slideTackleTimer: a.slideTackleTimer,
            knockedDownTimer: a.knockedDownTimer,
            aerialAction: a.aerialAction,
            player: a.player,
            shirtNumber: a.player.number || a.slotIndex + 1,
            heightCm: getPlayerHeightCmAndAerialBonus(a.player).heightCm,
            isCaptain: a.isCaptain,
            isPenaltyTaker:
              setPiece.active &&
              setPiece.kind === 'PENALTY' &&
              setPiece.kickerId === a.id,
          })),
        ball: {
          x: ball.x * 105,
          y: ball.y * 68,
          z: ball.z * 2.4,
          vx: ball.vx * 105,
          vy: ball.vy * 68,
          vz: ball.vz,
          spinAngle: ball.spinAngle,
          carrierId: ball.carrierId,
          targetX: ball.targetX * 105,
          targetY: ball.targetY * 68,
          inFlight: ball.inFlight,
        },
        officials: {
          refX: officials.referee.x * 105,
          refY: officials.referee.y * 68,
          whistleTimer: officials.referee.whistleTimer,
          cardColor:
            callout.timer > 0 && callout.text.includes('KARTU MERAH')
              ? 'RED'
              : callout.timer > 0 && callout.text.includes('KARTU KUNING')
              ? 'YELLOW'
              : 'NONE',
          cardText:
            callout.timer > 0 &&
            (callout.text.includes('KARTU MERAH') ||
              callout.text.includes('KARTU KUNING'))
              ? callout.text
              : undefined,
          linesmanTopX: officials.linesmanTop.x * 105,
          linesmanTopFlagTimer: officials.linesmanTop.flagTimer,
          linesmanBotX: officials.linesmanBottom.x * 105,
          linesmanBotFlagTimer: officials.linesmanBottom.flagTimer,
          fourthOfficialBoardTimer: officials.fourthBoard.timer,
          stoppageMin: officials.fourthBoard.stoppageMin || 0,
          subNumberIn: officials.fourthBoard.inNum,
          subNumberOut: officials.fourthBoard.outNum,
          subPlayerInName: activeSubAnim.active ? activeSubAnim.inName : undefined,
          subPlayerOutName: activeSubAnim.active ? activeSubAnim.outName : undefined,
          subTeam: activeSubAnim.active
            ? activeSubAnim.team
            : officials.fourthBoard.clubShort === ac.shortName
              ? 'AWAY'
              : 'HOME',
          subOutId: activeSubAnim.active ? activeSubAnim.outId : undefined,
          subInId: activeSubAnim.active ? activeSubAnim.inId : undefined,
          subOutStartX: activeSubAnim.active ? activeSubAnim.outStartX : undefined,
          subOutStartY: activeSubAnim.active ? activeSubAnim.outStartY : undefined,
          subInTargetX: activeSubAnim.active ? activeSubAnim.inTargetX : undefined,
          subInTargetY: activeSubAnim.active ? activeSubAnim.inTargetY : undefined,
          subProgress: activeSubAnim.active
            ? Math.min(1, activeSubAnim.elapsed / Math.max(0.5, activeSubAnim.duration))
            : undefined,
          subOutPlayer: activeSubAnim.active ? activeSubAnim.outPlayer || undefined : undefined,
          subInPlayer: activeSubAnim.active ? activeSubAnim.inPlayer || undefined : undefined,
        },
        stoppageDisplay: stoppageDisplay || undefined,
        offsideLine: {
          active: offsideFlash.active && offsideFlash.timer > 0,
          x: offsideFlash.lineX,
          timer: offsideFlash.timer,
        },
        setPieceType: setPiece.active ? setPiece.kind : 'NONE',
        setPieceTimer: setPiece.active ? setPiece.timer : 0,
        setPieceBallX: setPiece.ballX * 105,
        setPieceBallY: setPiece.ballY * 68,
        setPieceAttTeam: setPiece.attTeam,
        goalNetRipple: {
          side:
            netRippleLeft > 0.02
              ? 'LEFT'
              : netRippleRight > 0.02
              ? 'RIGHT'
              : null,
          timer: Math.max(netRippleLeft, netRippleRight),
          impactY: 1.25,
          impactZ:
            ((netRippleLeft > 0.02 ? netImpactYLeft : netImpactYRight) - 0.5) *
            6.5,
        },
        woodworkImpact: {
          side: woodworkImpact.side,
          timer: woodworkImpact.timer,
          impactZ: woodworkImpact.impactZ,
        },
        goalCelebrationTimer: ball.goalResetTimer,
        celebratingTeam:
          ball.goalResetTimer > 0 ? ball.shotAttTeam : null,
        lastScorerId:
          ball.goalResetTimer > 0
            ? ball.lastGoalScorerId || ball.shotShooterId || null
            : ball.shotShooterId || null,
        lastScorerName: ball.lastGoalScorerName || undefined,
        lastScorerNumber: ball.lastGoalScorerNumber,
        lastGoalMinute: ball.lastGoalMinute,
        lastGoalBadge: ball.lastGoalBadge,
        celebrationStyle: ball.celebrationStyle,
        varActive:
          manual3DTriggersRef.current.varTimer > 0 ||
          (varBannerTimer > 0 && ball.goalResetTimer <= 0),
        varDecisionText:
          varCheckBannerRef.current ||
          (callout.timer > 0 && callout.text.includes('VAR')
            ? callout.text
            : 'VAR Check: Memeriksa tayangan ulang gol / penalti di monitor RRA...'),
        walkoutTimer: Math.max(
          walkoutTimer * 4.5,
          manual3DTriggersRef.current.walkoutTimer
        ),
        trophyCeremonyActive:
          manual3DTriggersRef.current.trophyActive || autoTrophyOnFinalEnd,
        trophyWinnerTeam:
          matchState.homeGoals >= matchState.awayGoals ? 'HOME' : 'AWAY',
        homeFormation: hc.tactics.formation,
        awayFormation: ac.tactics.formation,
        homeLineupNames: actors
          .filter((a) => a.team === 'HOME' && !a.sentOff)
          .map((a) => ({
            number: a.player.number || a.slotIndex + 1,
            name: a.player.name,
            pos: a.player.position,
          })),
        awayLineupNames: actors
          .filter((a) => a.team === 'AWAY' && !a.sentOff)
          .map((a) => ({
            number: a.player.number || a.slotIndex + 1,
            name: a.player.name,
            pos: a.player.position,
          })),
        isMatchPaused: !activePlay,
        goalReplayFrames:
          ball.goalResetTimer > 0 && frozenGoalReplayBuffer.length >= 4
            ? frozenGoalReplayBuffer
            : undefined,
        penaltyShootout: matchState.penaltyShootout.active
          ? (() => {
              const ps = matchState.penaltyShootout;
              const takerActorObj = actors.find((a) => a.id === ps.curTakerId);
              const gkTeam: 'HOME' | 'AWAY' =
                ps.curTakerTeam === 'HOME' ? 'AWAY' : 'HOME';
              const gkActorObj = actors.find(
                (a) => a.team === gkTeam && a.slotIndex === 0
              );
              return {
                active: true,
                round: Math.floor(ps.turn / 2) + 1,
                homeScore: ps.homeScore,
                awayScore: ps.awayScore,
                homeDots: [...ps.homeDots],
                awayDots: [...ps.awayDots],
                takerId: ps.curTakerId || null,
                gkId: gkActorObj?.id || null,
                takerTeam: ps.curTakerTeam,
                takerName: takerActorObj?.player.name,
              };
            })()
          : undefined,
      };

      if (propsRef.current.isPlaying) {
        frameId = requestAnimationFrame(tick);
      } else {
        timerId = window.setTimeout(() => {
          frameId = requestAnimationFrame(tick);
        }, 60);
      }
    };

    let timerId = 0;
    frameId = requestAnimationFrame(tick);

    return () => {
      window.clearTimeout(timerId);
      cancelAnimationFrame(frameId);
      ro.disconnect();
      canvas.removeEventListener('click', handleCanvasClick);
    };
  }, []);

  const userClub =
    userClubId === homeClub.id
      ? homeClub
      : userClubId === awayClub.id
        ? awayClub
        : homeClub;
  const npcClub = userClub.id === homeClub.id ? awayClub : homeClub;
  const isNpcAway = npcClub.id === awayClub.id;

  const npcRedCount = useMemo(
    () =>
      liveEvents.filter((ev) => ev.type === 'RED' && ev.teamId === npcClub.id)
        .length,
    [liveEvents, npcClub.id]
  );
  const userRedCount = useMemo(
    () =>
      liveEvents.filter((ev) => ev.type === 'RED' && ev.teamId === userClub.id)
        .length,
    [liveEvents, userClub.id]
  );

  const npcTacticalPlan = useMemo(
    () =>
      evaluateNpcManagerTactics({
        npcClub,
        opponentClub: userClub,
        fixture,
        matchMinute,
        npcGoals: isNpcAway ? score.away : score.home,
        opponentGoals: isNpcAway ? score.home : score.away,
        npcRedCards: npcRedCount,
        opponentRedCards: userRedCount,
        previousFixtures: allFixtures,
      }),
    [
      npcClub,
      userClub,
      fixture,
      matchMinute,
      isNpcAway,
      score.home,
      score.away,
      npcRedCount,
      userRedCount,
      allFixtures,
    ]
  );

  const prevNpcPlanSigRef = useRef<string>('');
  useEffect(() => {
    const sig = `${fixture.id}:${npcTacticalPlan.scenarioId}:${npcTacticalPlan.tactics.mentality}:${npcTacticalPlan.tactics.passingStyle}:${npcTacticalPlan.tactics.pressing}`;
    if (!prevNpcPlanSigRef.current) {
      prevNpcPlanSigRef.current = sig;
      return;
    }
    if (prevNpcPlanSigRef.current !== sig) {
      prevNpcPlanSigRef.current = sig;
      if (!fixture.played) {
        tacticalSignalRef.current = {
          text: `🧠 ADAPTASI ${npcClub.shortName}: ${npcTacticalPlan.mentalityLabel.toUpperCase()} · ${npcTacticalPlan.passingLabel.toUpperCase()}`,
          color: '#F59E0B',
        };
        setBannerText(
          `🧠 Pelatih ${npcClub.manager2015} (${npcClub.shortName}): ${npcTacticalPlan.adaptationNote}`
        );
      }
    }
  }, [
    fixture.id,
    fixture.played,
    npcClub.shortName,
    npcClub.manager2015,
    npcTacticalPlan.scenarioId,
    npcTacticalPlan.tactics.mentality,
    npcTacticalPlan.tactics.passingStyle,
    npcTacticalPlan.tactics.pressing,
    npcTacticalPlan.mentalityLabel,
    npcTacticalPlan.passingLabel,
    npcTacticalPlan.adaptationNote,
  ]);

  const effectiveHomeClub = useMemo(
    () =>
      homeClub.id === npcClub.id
        ? { ...homeClub, tactics: npcTacticalPlan.tactics }
        : homeClub,
    [homeClub, npcClub.id, npcTacticalPlan.tactics]
  );
  const effectiveAwayClub = useMemo(
    () =>
      awayClub.id === npcClub.id
        ? { ...awayClub, tactics: npcTacticalPlan.tactics }
        : awayClub,
    [awayClub, npcClub.id, npcTacticalPlan.tactics]
  );

  const homeStrength = calculateTeamStrength(effectiveHomeClub);
  const awayStrength = calculateTeamStrength(effectiveAwayClub);
  const userStrength =
    userClub.id === awayClub.id ? awayStrength : homeStrength;

  const clubMap = useMemo(
    () => new Map(clubs.map((c) => [c.id, c])),
    [clubs]
  );

  // Other matches in the same calendar week
  const weekFixtures = useMemo(
    () =>
      allFixtures.filter((f) => f.calendarWeek === fixture.calendarWeek),
    [allFixtures, fixture.calendarWeek]
  );

  const inspectedOtherFixture = useMemo(() => {
    if (inspectedOtherFixtureId) {
      const found = allFixtures.find((f) => f.id === inspectedOtherFixtureId);
      if (found) return found;
    }
    return (
      weekFixtures.find((f) => f.id !== fixture.id) ||
      weekFixtures[0] ||
      fixture
    );
  }, [inspectedOtherFixtureId, allFixtures, weekFixtures, fixture]);

  const availableUclGroups = useMemo(() => {
    const set = new Set<UclGroupId>();
    for (const f of allFixtures) {
      if (f.competition === 'UCL_GROUP' && f.uclGroup) {
        set.add(f.uclGroup);
      }
    }
    return Array.from(set).sort();
  }, [allFixtures]);

  const isUclGroupModeTable =
    fixture.competition.startsWith('UCL') && availableUclGroups.length > 0;

  // Live league or UCL/Multiplayer group standings & top scorers for the 4th tab
  const miniLeagueStandings = useMemo(() => {
    const projectedFixtures =
      matchMinute > 0 && !fixture.played
        ? allFixtures.map((f) =>
            f.id === fixture.id
              ? {
                  ...f,
                  played: true,
                  homeGoals: score.home,
                  awayGoals: score.away,
                }
              : f
          )
        : allFixtures;

    if (isUclGroupModeTable) {
      const activeGrp = availableUclGroups.includes(miniUclGroupFilter)
        ? miniUclGroupFilter
        : availableUclGroups[0];
      const grpFixes = projectedFixtures.filter(
        (f) => f.competition === 'UCL_GROUP' && f.uclGroup === activeGrp
      );
      const grpClubIds = new Set<string>();
      for (const gf of grpFixes) {
        grpClubIds.add(gf.homeClubId);
        grpClubIds.add(gf.awayClubId);
      }
      const grpClubs = clubs.filter((c) => grpClubIds.has(c.id));
      return calculateStandings(grpClubs, grpFixes);
    }

    const lClubs = clubs.filter((c) => c.leagueId === miniLeagueFilter);
    const lFixes = projectedFixtures.filter(
      (f) => f.competition === miniLeagueFilter
    );
    return calculateStandings(lClubs, lFixes);
  }, [
    clubs,
    allFixtures,
    miniLeagueFilter,
    miniUclGroupFilter,
    isUclGroupModeTable,
    availableUclGroups,
    matchMinute,
    fixture.id,
    fixture.played,
    score.home,
    score.away,
  ]);

  const topScorersMini = useMemo(() => {
    const activeClubIdSet = new Set<string>();
    for (const f of allFixtures) {
      activeClubIdSet.add(f.homeClubId);
      activeClubIdSet.add(f.awayClubId);
    }
    const sourceClubs =
      activeClubIdSet.size > 0
        ? clubs.filter((c) => activeClubIdSet.has(c.id))
        : clubs;
    return sourceClubs
      .flatMap((c) => c.players.map((p) => ({ player: p, club: c })))
      .sort(
        (a, b) =>
          b.player.stats.goals - a.player.stats.goals ||
          b.player.stats.assists - a.player.stats.assists ||
          b.player.abilities.shooting - a.player.abilities.shooting
      )
      .slice(0, 6);
  }, [clubs, allFixtures]);

  const homeStarters = useMemo(() => {
    const base = resolveMatchEligibleStarters(homeClub);
    return (matchMinute > 0 || fixture.played) && liveLineups.home.length === 11
      ? liveLineups.home
      : base;
  }, [homeClub, matchMinute, fixture.played, liveLineups.home]);
  const awayStarters = useMemo(() => {
    const base = resolveMatchEligibleStarters(awayClub);
    return (matchMinute > 0 || fixture.played) && liveLineups.away.length === 11
      ? liveLineups.away
      : base;
  }, [awayClub, matchMinute, fixture.played, liveLineups.away]);

  const subbedInIds = useMemo(() => {
    const ids = new Set<string>();
    for (const ev of liveEvents) {
      if (ev.type === 'SUB') ids.add(ev.playerId);
    }
    return ids;
  }, [liveEvents]);

  // Compute Live Man of the Match (MOTM) from liveRatings
  const motmEntry = useMemo(() => {
    const candidates = [
      ...homeStarters.map((p) => ({
        player: p,
        club: homeClub,
        rating: liveRatings[p.id] ?? 6.8,
      })),
      ...awayStarters.map((p) => ({
        player: p,
        club: awayClub,
        rating: liveRatings[p.id] ?? 6.8,
      })),
    ];
    if (fixture.played && fixture.motmPlayerId) {
      const exact = candidates.find((c) => c.player.id === fixture.motmPlayerId);
      if (exact) return exact;
    }
    candidates.sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      const aTele = livePlayerStats[a.player.id];
      const bTele = livePlayerStats[b.player.id];
      const aScore =
        (aTele?.goals ?? 0) * 3.5 +
        (aTele?.assists ?? 0) * 2.2 +
        a.player.overall2015 * 0.05;
      const bScore =
        (bTele?.goals ?? 0) * 3.5 +
        (bTele?.assists ?? 0) * 2.2 +
        b.player.overall2015 * 0.05;
      return bScore - aScore;
    });
    return candidates[0] || null;
  }, [
    homeStarters,
    awayStarters,
    homeClub,
    awayClub,
    liveRatings,
    livePlayerStats,
    fixture.played,
    fixture.motmPlayerId,
  ]);


  const awayPoss = 100 - liveStats.homePoss;
  const homeXgEst = fixture.played
    ? fixture.homeXg
    : Number(
        (liveStats.homeShots * 0.11 + liveStats.homeShotsOT * 0.16).toFixed(2)
      );
  const awayXgEst = fixture.played
    ? fixture.awayXg
    : Number(
        (liveStats.awayShots * 0.11 + liveStats.awayShotsOT * 0.16).toFixed(2)
      );

  const userIsHomeSide = userClub.id === homeClub.id;
  const liveWinProb = useMemo(
    () =>
      computeLiveWinProbability({
        minute: matchMinute,
        played: fixture.played,
        homeGoals: score.home,
        awayGoals: score.away,
        homeXg: homeXgEst,
        awayXg: awayXgEst,
        homePossession: liveStats.homePoss,
        homeStrength: homeStrength.overall,
        awayStrength: awayStrength.overall,
      }),
    [
      matchMinute,
      fixture.played,
      score.home,
      score.away,
      homeXgEst,
      awayXgEst,
      liveStats.homePoss,
      homeStrength.overall,
      awayStrength.overall,
    ]
  );

  const assistantAdvice = useMemo(
    () =>
      computeAssistantMatchAdvice({
        minute: matchMinute,
        played: fixture.played,
        userIsHome: userIsHomeSide,
        userGoals: userIsHomeSide ? score.home : score.away,
        oppGoals: userIsHomeSide ? score.away : score.home,
        userPossession: userIsHomeSide ? liveStats.homePoss : awayPoss,
        userXg: userIsHomeSide ? homeXgEst : awayXgEst,
        oppXg: userIsHomeSide ? awayXgEst : homeXgEst,
        userShots: userIsHomeSide ? liveStats.homeShots : liveStats.awayShots,
        userShotsOnTarget: userIsHomeSide
          ? liveStats.homeShotsOT
          : liveStats.awayShotsOT,
        userYellowCards: userIsHomeSide
          ? liveStats.homeYellowCards
          : liveStats.awayYellowCards,
        userSubsUsed: userIsHomeSide ? subCounts.home : subCounts.away,
        userTactics: userClub.tactics,
        oppTactics: npcTacticalPlan.tactics,
        userLineup: userIsHomeSide ? liveLineups.home : liveLineups.away,
      }),
    [
      matchMinute,
      fixture.played,
      userIsHomeSide,
      score.home,
      score.away,
      liveStats.homePoss,
      awayPoss,
      homeXgEst,
      awayXgEst,
      liveStats.homeShots,
      liveStats.awayShots,
      liveStats.homeShotsOT,
      liveStats.awayShotsOT,
      liveStats.homeYellowCards,
      liveStats.awayYellowCards,
      subCounts.home,
      subCounts.away,
      userClub.tactics,
      npcTacticalPlan.tactics,
      liveLineups.home,
      liveLineups.away,
    ]
  );

  const excitingMetrics = useMemo(
    () =>
      computeExcitingMatchMetrics({
        homeGoals: score.home,
        awayGoals: score.away,
        homeShots: liveStats.homeShots,
        awayShots: liveStats.awayShots,
        homeShotsOT: liveStats.homeShotsOT,
        awayShotsOT: liveStats.awayShotsOT,
        homeTackles: liveStats.homeTackles,
        awayTackles: liveStats.awayTackles,
        homeDribbles: liveStats.homeDribbles,
        awayDribbles: liveStats.awayDribbles,
        homeLineup: liveLineups.home,
        awayLineup: liveLineups.away,
        liveRatings,
        livePlayerStats,
      }),
    [
      score.home,
      score.away,
      liveStats.homeShots,
      liveStats.awayShots,
      liveStats.homeShotsOT,
      liveStats.awayShotsOT,
      liveStats.homeTackles,
      liveStats.awayTackles,
      liveStats.homeDribbles,
      liveStats.awayDribbles,
      liveLineups.home,
      liveLineups.away,
      liveRatings,
      livePlayerStats,
    ]
  );

  const filteredTimelineEvents = useMemo(
    () => filterMatchTimelineEvents(liveEvents, timelineFilter),
    [liveEvents, timelineFilter]
  );

  const handleApplyAssistantAdvice = (item: AssistantAdviceItem) => {
    soundEngine.playUiClick(1.1);
    if (item.openSubModal) {
      setSelectedSubOutId(null);
      setSubModalOpen(true);
      return;
    }
    if (item.tacticsPatch) {
      if (item.tacticsPatch.attackFocus) {
        setAttackFocus(item.tacticsPatch.attackFocus);
      }
      onUpdateUserTactics(item.tacticsPatch);
      tacticalSignalRef.current = {
        text: `SARAN ASISTEN: ${item.actionLabel.toUpperCase()}`,
        color: '#34D399',
      };
      setBannerText(
        `💡 Asisten [${userClub.shortName}]: ${item.actionLabel} diterapkan (${item.title})`
      );
      return;
    }
    if (fixture.played) {
      onAdvanceToNextWeek();
    }
  };

  const isUclMatch = fixture.competition.startsWith('UCL');
  const isWorldCupMatch = fixture.competition.startsWith('INTL_');
  const isDomesticCupMatch = fixture.competition === 'DOMESTIC_CUP';
  const awayKitClashInfo = useMemo(
    () => resolveAwayKitDisplayColors(homeClub, awayClub),
    [homeClub, awayClub]
  );

  // Compute "As It Stands" live league/group table rank or knockout context for userClub
  const asItStandsContext = useMemo(() => {
    if (fixture.competition === 'UCL_GROUP' && fixture.uclGroup) {
      const grpFixes = allFixtures
        .filter(
          (f) =>
            f.competition === 'UCL_GROUP' && f.uclGroup === fixture.uclGroup
        )
        .map((f) =>
          f.id === fixture.id
            ? {
                ...f,
                played: true,
                homeGoals: score.home,
                awayGoals: score.away,
              }
            : f
        );
      const grpClubIds = new Set<string>();
      for (const gf of grpFixes) {
        grpClubIds.add(gf.homeClubId);
        grpClubIds.add(gf.awayClubId);
      }
      const grpClubs = clubs.filter((c) => grpClubIds.has(c.id));
      const projStandings = calculateStandings(grpClubs, grpFixes);
      const userRowIdx = projStandings.findIndex(
        (r) => r.clubId === userClub.id
      );
      if (userRowIdx >= 0) {
        const row = projStandings[userRowIdx];
        return `📊 Dampak Klasemen Grup ${fixture.uclGroup} ("As It Stands"): ${userClub.shortName} di peringkat #${userRowIdx + 1} (${row.points} Pts, SG ${row.gd >= 0 ? `+${row.gd}` : row.gd})`;
      }
    }
    if (fixture.competition.startsWith('UCL_')) {
      const fixLeg = (fixture as { leg?: 1 | 2 }).leg;
      const fixTieId = (fixture as { tieId?: string }).tieId;
      const prevLeg =
        fixLeg === 2 && fixTieId
          ? allFixtures.find(
              (f) =>
                f.id !== fixture.id &&
                (f as { tieId?: string }).tieId === fixTieId &&
                (f as { leg?: 1 | 2 }).leg === 1
            )
          : undefined;
      const aggHome =
        score.home +
        (prevLeg
          ? prevLeg.homeClubId === fixture.homeClubId
            ? prevLeg.homeGoals ?? 0
            : prevLeg.awayGoals ?? 0
          : 0);
      const aggAway =
        score.away +
        (prevLeg
          ? prevLeg.homeClubId === fixture.awayClubId
            ? prevLeg.homeGoals ?? 0
            : prevLeg.awayGoals ?? 0
          : 0);
      const diff = aggHome - aggAway;
      if (diff === 0) {
        return fixLeg === 1
          ? `⚖️ Leg 1 Imbang Sementara (${score.home}-${score.away}) — Penentuan kelolosan dilanjutkan di Leg 2!`
          : `⚖️ Skor Agregat Sementara Imbang (${aggHome}-${aggAway}) — Perpanjangan waktu & Adu Penalti menentukan kelolosan!`;
      }
      const leader = diff > 0 ? homeClub.shortName : awayClub.shortName;
      return `🏆 As It Stands: ${leader} unggul agregat sementara ${Math.max(aggHome, aggAway)}-${Math.min(aggHome, aggAway)} (${fixture.stageLabel})`;
    }
    if (fixture.competition === 'DOMESTIC_CUP' || fixture.competition === 'INTL_KNOCKOUT') {
      const diff = score.home - score.away;
      if (diff === 0) {
        return `⚖️ As It Stands (${fixture.stageLabel}): Imbang ${score.home}-${score.away} — Laga berpotensi lanjut ke Extra Time & Adu Penalti!`;
      }
      const leader = diff > 0 ? homeClub.name : awayClub.name;
      return `🏆 As It Stands (${fixture.stageLabel}): ${leader} di jalur lolos ke babak berikutnya!`;
    }
    if (fixture.competition === 'INTL_GROUP' || fixture.competition === 'INTL_QUALIFIER') {
      const stagePrefix = fixture.stageLabel.split('·')[0].trim();
      const simulatedFixes = allFixtures.map((f) =>
        f.id === fixture.id
          ? { ...f, played: true, homeGoals: score.home, awayGoals: score.away }
          : f
      );
      const grpFixes = simulatedFixes.filter(
        (f) =>
          f.competition === fixture.competition &&
          f.stageLabel.split('·')[0].trim() === stagePrefix
      );
      const grpClubIds = new Set<string>([fixture.homeClubId, fixture.awayClubId]);
      for (const gf of grpFixes) {
        grpClubIds.add(gf.homeClubId);
        grpClubIds.add(gf.awayClubId);
      }
      const grpClubs = clubs.filter((c) => grpClubIds.has(c.id));
      const projStandings = calculateStandings(grpClubs, grpFixes);
      const userRowIdx = projStandings.findIndex((r) => r.clubId === userClub.id);
      if (userRowIdx >= 0) {
        const row = projStandings[userRowIdx];
        const statusTag = userRowIdx < 2 ? 'Zona Lolos Top 2' : 'Di Luar Top 2';
        return `📊 Klasemen Sementara (${stagePrefix}): ${userClub.name} #${userRowIdx + 1} (${row.points} Pts, SG ${row.gd >= 0 ? `+${row.gd}` : row.gd} · ${statusTag})`;
      }
    }
    // League match: compute projected points & rank
    const lClubs = clubs.filter((c) => c.leagueId === fixture.competition);
    const simulatedFixes = allFixtures.map((f) =>
      f.id === fixture.id
        ? { ...f, played: true, homeGoals: score.home, awayGoals: score.away }
        : f
    );
    const projStandings = calculateStandings(
      lClubs,
      simulatedFixes.filter((f) => f.competition === fixture.competition)
    );
    const userRowIdx = projStandings.findIndex((r) => r.clubId === userClub.id);
    if (userRowIdx >= 0) {
      const row = projStandings[userRowIdx];
      return `📊 Dampak Klasemen ("As It Stands"): ${userClub.shortName} di peringkat #${userRowIdx + 1} (${row.points} Pts, SG ${row.gd >= 0 ? `+${row.gd}` : row.gd})`;
    }
    return `📊 As It Stands: ${homeClub.shortName} ${score.home} - ${score.away} ${awayClub.shortName}`;
  }, [fixture, score.home, score.away, homeClub, awayClub, clubs, allFixtures, userClub]);

  const containerThemeClass = isUclMatch
    ? 'bg-gradient-to-b from-[#060E26] via-[#060C19] to-[#040915]'
    : isWorldCupMatch
      ? 'bg-gradient-to-b from-[#071A19] via-[#070E18] to-[#0B120C]'
      : isDomesticCupMatch
        ? 'bg-gradient-to-b from-[#1A0B17] via-[#090D18] to-[#060C17]'
        : 'bg-[#060C17]';

  const outerShellClass = isLandscapeMode
    ? isRotatedPortrait
      ? 'fixed inset-0 z-50 bg-[#030712] overflow-hidden flex items-center justify-center select-none'
      : `fixed inset-0 z-50 ${containerThemeClass} p-2 sm:p-3 overflow-hidden flex flex-col gap-1.5 select-none`
    : `w-full h-full overflow-y-auto overflow-x-hidden lg:overflow-hidden ${containerThemeClass} p-2 sm:p-3.5 select-none flex flex-col gap-2`;

  const rotatedInnerStyle = isRotatedPortrait
    ? {
        width: '100dvh',
        height: '100dvw',
        transform: 'rotate(90deg)',
        transformOrigin: 'center center',
      }
    : undefined;

  return (
    <div className={outerShellClass}>
      <div
        style={rotatedInnerStyle}
        className={
          isRotatedPortrait
            ? `flex flex-col gap-1.5 p-2 ${containerThemeClass}`
            : 'w-full h-full flex flex-col gap-2 min-h-0'
        }
      >
      {/* ==================== SLEEK BROADCAST SCOREBOARD BAR ==================== */}
      <div
        className={`bg-[#0A1324] border border-slate-800/80 rounded-xl shrink-0 shadow-lg flex justify-between ${
          isRotatedPortrait
            ? 'px-2.5 py-1 flex-row items-center gap-2'
            : 'px-2.5 sm:px-3.5 py-2 flex-col md:flex-row md:items-center gap-2'
        }`}
      >
        {/* Teams & Score (Balanced 3-Column Broadcast Header on Mobile) */}
        <div
          className={`grid grid-cols-[1fr_auto_1fr] items-center min-w-0 flex-1 ${
            isRotatedPortrait ? 'gap-2 max-w-[46%]' : 'gap-1.5 sm:gap-2.5'
          }`}
        >
          {/* Home Team */}
          <div
            className={`flex items-center gap-1.5 min-w-0 transition-all duration-500 ease-out ${
              scoreFlashSide === 'HOME' || scoreFlashSide === 'BOTH'
                ? 'scale-[1.03] drop-shadow-[0_0_12px_rgba(16,185,129,0.55)]'
                : 'scale-100'
            }`}
          >
            <ClubBadge club={homeClub} size={isRotatedPortrait ? 'xs' : 'sm'} />
            <div className="min-w-0 flex-1">
              <div
                className={`font-display font-bold leading-tight flex items-center gap-1.5 min-w-0 transition-colors duration-300 ${
                  scoreFlashSide === 'HOME' || scoreFlashSide === 'BOTH'
                    ? 'text-amber-300'
                    : 'text-white'
                } ${isRotatedPortrait ? 'text-xs' : 'text-xs sm:text-sm xl:text-base'}`}
              >
                <span className={isRotatedPortrait ? 'truncate' : 'sm:hidden truncate'}>
                  {homeClub.shortName}
                </span>
                {!isRotatedPortrait && (
                  <span className="hidden sm:inline truncate">{homeClub.name}</span>
                )}
                {(scoreFlashSide === 'HOME' || scoreFlashSide === 'BOTH') && (
                  <span
                    data-testid="score-flash-badge-home"
                    className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[9px] font-extrabold uppercase tracking-wider animate-bounce shrink-0"
                  >
                    ⚽ +1 GOL
                  </span>
                )}
              </div>
              {!isRotatedPortrait && (
                <div className="hidden sm:flex mt-0.5 items-center gap-1 overflow-hidden">
                  <ClubFormBadges
                    clubId={homeClub.id}
                    fixtures={allFixtures}
                    size="xs"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Center Score Pill + Active Competition & Stage Identity */}
          <div
            data-testid="scoreboard-center-pill"
            className={`relative flex flex-col items-center justify-center rounded-xl shrink-0 transition-all duration-500 ease-out ${
              scoreFlashSide
                ? 'bg-gradient-to-r from-emerald-500/25 via-amber-400/20 to-emerald-500/25 border border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)] scale-105 ring-2 ring-amber-400/40'
                : 'bg-[#060C17] border border-emerald-500/30 shadow-inner scale-100'
            } ${isRotatedPortrait ? 'px-2 py-0.5' : 'px-2.5 sm:px-3.5 py-1'}`}
          >
            {!isRotatedPortrait && (
              <div
                data-testid="pitch-competition-stage-badge"
                className="flex items-center gap-1 text-[9px] sm:text-[10px] font-mono font-bold text-amber-300/95 mb-0.5 max-w-[180px] sm:max-w-[270px] truncate"
              >
                <LeagueLogo competitionId={fixture.competition} size="xs" />
                <span className="truncate">{fixture.stageLabel}</span>
              </div>
            )}
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span
                data-testid="scoreboard-readout"
                aria-live="polite"
                className={`font-mono font-bold text-white tabular-nums tracking-tight whitespace-nowrap inline-flex items-center gap-1 ${
                  isRotatedPortrait ? 'text-sm' : 'text-lg sm:text-2xl'
                }`}
              >
                <span
                  data-testid="score-digit-home"
                  className={`inline-block transition-all duration-300 ease-out ${
                    scoreFlashSide === 'HOME' || scoreFlashSide === 'BOTH'
                      ? 'scale-125 -translate-y-0.5 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                      : 'scale-100 translate-y-0 text-white'
                  }`}
                >
                  {score.home}
                </span>
                <span
                  className={`transition-colors duration-300 ${
                    scoreFlashSide ? 'text-amber-400 animate-pulse' : 'text-slate-400'
                  }`}
                >
                  :
                </span>
                <span
                  data-testid="score-digit-away"
                  className={`inline-block transition-all duration-300 ease-out ${
                    scoreFlashSide === 'AWAY' || scoreFlashSide === 'BOTH'
                      ? 'scale-125 -translate-y-0.5 text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.85)]'
                      : 'scale-100 translate-y-0 text-white'
                  }`}
                >
                  {score.away}
                </span>
              </span>
              <span className="text-[10px] sm:text-xs font-mono font-bold text-amber-400 tabular-nums border-l border-slate-800 pl-1.5">
                {penaltyHud.active
                  ? `PEN ${penaltyHud.home}-${penaltyHud.away}`
                  : fixture.played
                    ? 'FT'
                    : stoppageDisplay
                      ? stoppageDisplay
                      : matchMinute > 90
                        ? `ET ${matchMinute}'`
                        : matchMinute === 45 && !isPlaying
                          ? 'HT'
                          : `${matchMinute}'`}
              </span>
              {secondHalfFlipped && !fixture.played && (
                <span
                  title="Pergantian sisi lapangan babak kedua aktif"
                  className="hidden sm:inline-block text-[9px] font-mono px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-400/30"
                >
                  ↔ B2
                </span>
              )}
            </div>

            {scoreFlashSide && (
              <div
                data-testid="score-change-toast"
                className="mt-0.5 px-2 py-0.2 rounded-full bg-amber-400/20 border border-amber-400/50 text-[9px] font-mono font-extrabold text-amber-300 uppercase tracking-widest animate-pulse"
              >
                {scoreFlashSide === 'HOME'
                  ? `⚽ GOL ${homeClub.shortName}!`
                  : scoreFlashSide === 'AWAY'
                    ? `⚽ GOL ${awayClub.shortName}!`
                    : '⚽ PERUBAHAN SKOR!'}
              </div>
            )}

            {/* Interactive 5-Dot Penalty Shootout Indicator when Shootout is Active */}
            {penaltyHud.active && (
              <div
                data-testid="penalty-shootout-dots"
                className="flex items-center gap-2 mt-0.5 text-[9px] font-mono"
              >
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: Math.max(5, (penaltyHud.homeDots || []).length) }).map(
                    (_, i) => {
                      const d = (penaltyHud.homeDots || [])[i];
                      return (
                        <span
                          key={`hdot-${i}`}
                          className={`inline-block w-2 h-2 rounded-full ${
                            d === 'GOAL'
                              ? 'bg-emerald-400'
                              : d === 'MISS'
                                ? 'bg-rose-500'
                                : 'bg-slate-700'
                          }`}
                        />
                      );
                    }
                  )}
                </div>
                <span className="text-slate-500">R{penaltyHud.round}</span>
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: Math.max(5, (penaltyHud.awayDots || []).length) }).map(
                    (_, i) => {
                      const d = (penaltyHud.awayDots || [])[i];
                      return (
                        <span
                          key={`adot-${i}`}
                          className={`inline-block w-2 h-2 rounded-full ${
                            d === 'GOAL'
                              ? 'bg-emerald-400'
                              : d === 'MISS'
                                ? 'bg-rose-500'
                                : 'bg-slate-700'
                          }`}
                        />
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Away Team */}
          <div
            className={`flex items-center gap-1.5 min-w-0 justify-end text-right transition-all duration-500 ease-out ${
              scoreFlashSide === 'AWAY' || scoreFlashSide === 'BOTH'
                ? 'scale-[1.03] drop-shadow-[0_0_12px_rgba(56,189,248,0.55)]'
                : 'scale-100'
            }`}
          >
            <div className="min-w-0 flex-1">
              <div
                className={`font-display font-bold leading-tight flex items-center justify-end gap-1.5 min-w-0 transition-colors duration-300 ${
                  scoreFlashSide === 'AWAY' || scoreFlashSide === 'BOTH'
                    ? 'text-amber-300'
                    : 'text-white'
                } ${isRotatedPortrait ? 'text-xs' : 'text-xs sm:text-sm xl:text-base'}`}
              >
                {(scoreFlashSide === 'AWAY' || scoreFlashSide === 'BOTH') && (
                  <span
                    data-testid="score-flash-badge-away"
                    className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[9px] font-extrabold uppercase tracking-wider animate-bounce shrink-0"
                  >
                    ⚽ +1 GOL
                  </span>
                )}
                <span className={isRotatedPortrait ? 'truncate' : 'sm:hidden truncate'}>
                  {awayClub.shortName}
                </span>
                {!isRotatedPortrait && (
                  <span className="hidden sm:inline truncate">{awayClub.name}</span>
                )}
              </div>
              {!isRotatedPortrait && (
                <div className="hidden sm:flex mt-0.5 items-center justify-end gap-1 overflow-hidden">
                  <ClubFormBadges
                    clubId={awayClub.id}
                    fixtures={allFixtures}
                    size="xs"
                  />
                </div>
              )}
            </div>
            <ClubBadge club={awayClub} size={isRotatedPortrait ? 'xs' : 'sm'} />
          </div>
        </div>

        {/* Match Controls */}
        <div
          className={`flex gap-1.5 ${
            isRotatedPortrait
              ? 'items-center justify-end flex-nowrap shrink-0'
              : 'flex-col md:flex-row md:items-center md:justify-end pt-1.5 md:pt-0 border-t md:border-t-0 border-slate-800/70'
          }`}
        >
          {!fixture.played ? (
            <div className="flex items-center gap-1.5 w-full md:w-auto">
              <button
                type="button"
                data-testid="btn-toggle-play"
                onClick={() => {
                  soundEngine.unlockAudio();
                  soundEngine.playWhistle(false);
                  setIsPlaying((p) => !p);
                }}
                className={`flex-1 md:flex-initial min-h-[34px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center ${
                  isPlaying
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {isPlaying
                  ? '⏸ Jeda'
                  : matchMinute > 0
                    ? '▶ Lanjut'
                    : '▶ Kick-Off'}
              </button>

              <div className="flex items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5 shrink-0">
                {([1, 2, 4] as const).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSimSpeed(spd);
                    }}
                    className={`min-h-[30px] px-2.5 py-1 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                      simSpeed === spd
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between w-full md:w-auto gap-2">
              <span className="text-xs font-mono text-emerald-400 truncate">
                Selesai ({homeClub.shortName} {fixture.homeGoals}-{fixture.awayGoals} {awayClub.shortName})
              </span>
              <button
                type="button"
                data-testid="btn-next-week"
                onClick={() => {
                  soundEngine.playUiClick(1.1);
                  setIsLandscapeMode(false);
                  onAdvanceToNextWeek();
                }}
                className="min-h-[32px] px-3.5 py-1 rounded-lg text-xs font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {completedActionLabel}
              </button>
            </div>
          )}

          <div
            className={
              isRotatedPortrait
                ? 'flex items-center gap-1 shrink-0'
                : 'flex flex-wrap md:flex-nowrap items-center justify-end gap-1 sm:gap-1.5 w-full md:w-auto'
            }
          >
            {!fixture.played && optional3DEnabled && (
              <button
                type="button"
                data-testid="btn-toggle-key-highlights"
                title="Mode Sutradara Highlight FM: Klik untuk mengganti antara Key 3D (2D biasa -> Auto 3D saat peluang emas), Extended 3D, Full 3D, atau Full 2D"
                onClick={() => {
                  soundEngine.playUiClick();
                  const order: FMHighlightDirectorMode[] = [
                    'FULL_2D',
                    'AUTO_KEY_3D',
                    'AUTO_EXTENDED_3D',
                    'FULL_3D',
                  ];
                  const nextIdx =
                    (order.indexOf(fmDirectorMode) + 1) % order.length;
                  handleSelectFmDirectorMode(order[nextIdx]);
                }}
                className={`min-h-[32px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center truncate ${
                  fmDirectorMode === 'AUTO_KEY_3D' ||
                  fmDirectorMode === 'AUTO_EXTENDED_3D'
                    ? 'bg-amber-400/20 border-amber-400/60 text-amber-300'
                    : fmDirectorMode === 'FULL_3D'
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                <span className="sm:hidden">
                  {fmDirectorMode === 'AUTO_KEY_3D'
                    ? '🎬 Key'
                    : fmDirectorMode === 'AUTO_EXTENDED_3D'
                    ? '📽️ Ext'
                    : fmDirectorMode === 'FULL_3D'
                    ? '🏟️ 3D'
                    : '📋 2D'}
                </span>
                <span className="hidden sm:inline">
                  {fmDirectorMode === 'AUTO_KEY_3D'
                    ? '🎬 Key 3D (FM)'
                    : fmDirectorMode === 'AUTO_EXTENDED_3D'
                    ? '📽️ Extended 3D'
                    : fmDirectorMode === 'FULL_3D'
                    ? '🏟️ Full 3D'
                    : '📋 Full 2D'}
                </span>
              </button>
            )}

            {/* Voice Commentary On/Off Button */}
            <button
              type="button"
              data-testid="btn-toggle-voice-commentary"
              title="Komentar Audio Bahasa Indonesia (On/Off)"
              onClick={() => {
                const nextState = soundEngine.toggleVoiceCommentary();
                setVoiceOn(nextState);
                soundEngine.playUiClick();
                if (nextState) {
                  soundEngine.speakCommentary(
                    `Komentator suara aktif untuk laga ${homeClub.name} melawan ${awayClub.name}.`,
                    true
                  );
                }
              }}
              className={`min-h-[32px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center ${
                voiceOn
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <span className="sm:hidden">🎙️ {voiceOn ? 'ON' : 'OFF'}</span>
              <span className="hidden sm:inline">🎙️ {voiceOn ? 'Komentator ON' : 'Komentator OFF'}</span>
            </button>

            {isLandscapeMode && isPortraitViewport && (
              <button
                type="button"
                data-testid="btn-toggle-rotate-90"
                onClick={() => {
                  soundEngine.playUiClick();
                  setRotateInLandscape((r) => !r);
                }}
                className={`min-h-[32px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center ${
                  rotateInLandscape
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-300'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                🔄 {rotateInLandscape ? '90°' : 'Normal'}
              </button>
            )}

            {optional3DEnabled && !webgl3DFailed && (
              <button
                type="button"
                data-testid="btn-toggle-2d-3d-view"
                title="Ganti Kamera Lapangan: 2D Taktis Klasik <-> 3D Stadion Penuh (TV Broadcast / Dynamic / Behind Goal)"
                onClick={() => {
                  soundEngine.playUiClick();
                  if (camera3DPreset !== '2D_CLASSIC') {
                    handleSelectFmDirectorMode('FULL_2D');
                  } else {
                    handleSelectFmDirectorMode('FULL_3D');
                  }
                }}
                className={`min-h-[32px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-extrabold border transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center truncate ${
                  camera3DPreset !== '2D_CLASSIC'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-lg'
                    : 'bg-sky-500/20 border-sky-400/60 text-sky-200 hover:bg-sky-500/30'
                }`}
              >
                <span className="sm:hidden">
                  {camera3DPreset !== '2D_CLASSIC' ? '📋 2D' : '🎥 3D'}
                </span>
                <span className="hidden sm:inline">
                  {camera3DPreset !== '2D_CLASSIC'
                    ? '📋 Ke Kamera 2D'
                    : '🎥 Mode 3D Stadion'}
                </span>
              </button>
            )}

            <button
              type="button"
              data-testid="btn-toggle-landscape"
              title="Perbesar lapangan ke Mode Landscape layar penuh"
              onClick={() => {
                soundEngine.playUiClick();
                setIsLandscapeMode((prev) => !prev);
              }}
              className={`min-h-[32px] px-1.5 sm:px-2.5 py-1 rounded-lg text-[10px] sm:text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center ${
                isLandscapeMode
                  ? 'bg-rose-500/20 border-rose-400/60 text-rose-200 hover:bg-rose-500/30'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
              }`}
            >
              <span className="sm:hidden">{isLandscapeMode ? '✕' : '📺 Luas'}</span>
              <span className="hidden sm:inline">{isLandscapeMode ? '✕ Keluar Landscape' : '📺 Mode Landscape'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================== MAIN 2-COLUMN CONSOLE ==================== */}
      <div
        className={
          isLandscapeMode
            ? 'flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden'
            : 'flex-1 lg:min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 lg:overflow-hidden'
        }
      >
        {/* LEFT 7 COLS (OR FULL WIDTH IN LANDSCAPE): 2D/3D PITCH + COMMENTARY + TOUCHLINE TACTICS */}
        <div
          className={
            isLandscapeMode
              ? 'flex-1 min-h-0 flex flex-col gap-1.5'
              : 'lg:col-span-7 flex flex-col gap-2 lg:min-h-0'
          }
        >
          {/* Unified 2D / 3D Pitch Frame (Generous Hero Viewport on Mobile & Desktop) */}
          <div
            data-testid="pitch-frame-container"
            className={
              isLandscapeMode
                ? 'relative flex-1 min-h-0 w-full bg-[#06101E] border border-emerald-500/30 rounded-xl overflow-hidden shadow-2xl'
                : 'relative h-[300px] sm:h-[370px] landscape:h-[clamp(260px,70dvh,540px)] lg:h-auto lg:flex-1 lg:min-h-[340px] bg-[#06101E] border border-slate-800/80 rounded-xl overflow-hidden shadow-inner shrink-0'
            }
          >
            {/* 3D WebGL Stadium View — Mounted ONLY when optional 3D is active AND WebGL is healthy */}
            {optional3DEnabled && !webgl3DFailed && fmDirectorMode !== 'FULL_2D' && (
              <div
                className={
                  camera3DPreset !== '2D_CLASSIC'
                    ? 'absolute inset-0 z-10 opacity-100 pointer-events-auto transition-opacity duration-200'
                    : 'absolute inset-0 z-0 opacity-0 pointer-events-none'
                }
              >
                <MatchPitch3DCanvas
                  snapshotRef={live3DSnapshotRef}
                  isVisible={camera3DPreset !== '2D_CLASSIC'}
                  onWebGLUnavailable={() => {
                    setWebgl3DFailed(true);
                    handleSelectFmDirectorMode('FULL_2D');
                  }}
                  cameraPreset={
                    camera3DPreset === '2D_CLASSIC'
                      ? preferred3DCamera
                      : camera3DPreset
                  }
                  onChangeCameraPreset={(preset) => {
                    soundEngine.playUiClick();
                    if (preset === '2D_CLASSIC') {
                      handleSelectFmDirectorMode('FULL_2D');
                    } else {
                      setPreferred3DCamera(preset);
                      saveMatch3DPreferences({ preferred3DCamera: preset });
                      fmDirectorStateRef.current.preferredCam = preset;
                      fmDirectorStateRef.current.lastActiveCam = preset;
                      setCamera3DPreset(preset);
                    }
                  }}
                  stadiumArch={stadiumArch3D}
                  onChangeStadiumArch={(arch) => {
                    soundEngine.playUiClick();
                    setStadiumArch3D(arch);
                    saveMatch3DPreferences({ stadiumArch: arch });
                  }}
                  turfPattern={turfPattern3D}
                  onChangeTurfPattern={(pat) => {
                    soundEngine.playUiClick();
                    setTurfPattern3D(pat);
                    saveMatch3DPreferences({ turfPattern: pat });
                  }}
                  lightingMode={lightingMode3D}
                  onChangeLightingMode={(light) => {
                    soundEngine.playUiClick();
                    setLightingMode3D(light);
                    saveMatch3DPreferences({ lightingMode: light });
                  }}
                  onTriggerWalkout={() => {
                    soundEngine.playUiClick();
                    manual3DTriggersRef.current.trophyActive = false;
                    manual3DTriggersRef.current.varTimer = 0;
                    manual3DTriggersRef.current.walkoutTimer = 6.5;
                  }}
                  onTriggerVarCheck={() => {
                    soundEngine.playWhistle(false);
                    manual3DTriggersRef.current.trophyActive = false;
                    manual3DTriggersRef.current.walkoutTimer = 0;
                    manual3DTriggersRef.current.varTimer = 4.5;
                  }}
                  onTriggerTrophyCeremony={() => {
                    soundEngine.playGoalFanfare();
                    manual3DTriggersRef.current.trophyActive =
                      !manual3DTriggersRef.current.trophyActive;
                  }}
                  showMiniRadar={show3DMiniRadar}
                  onToggleMiniRadar={() =>
                    setShow3DMiniRadar((prev) => {
                      const next = !prev;
                      saveMatch3DPreferences({ showMiniRadar: next });
                      return next;
                    })
                  }
                  fmDirectorMode={fmDirectorMode}
                  onChangeFmDirectorMode={(mode) => {
                    soundEngine.playUiClick();
                    handleSelectFmDirectorMode(mode);
                  }}
                  fmHighlightReasonLabel={fmHighlightReasonLabel}
                />
              </div>
            )}

            {/* 2D Canvas — NEVER hidden unless optional 3D is enabled, healthy, and active! */}
            <canvas
              ref={canvasRef}
              data-testid="match-pitch-2d"
              className={
                !(
                  optional3DEnabled &&
                  !webgl3DFailed &&
                  fmDirectorMode !== 'FULL_2D' &&
                  camera3DPreset !== '2D_CLASSIC'
                )
                  ? 'relative z-[5] block w-full h-full cursor-pointer'
                  : show3DMiniRadar
                  ? 'absolute bottom-2 left-2 z-20 w-32 h-20 sm:w-44 sm:h-28 rounded-lg border border-emerald-400/70 shadow-2xl opacity-90 hover:opacity-100 transition-opacity cursor-pointer'
                  : 'opacity-0 pointer-events-none absolute inset-0 w-full h-full'
              }
            />

            {/* FM Highlight Director Status & Mode Switcher floating on 2D View (Shown ONLY when optional 3D is enabled) */}
            {optional3DEnabled && !webgl3DFailed && camera3DPreset === '2D_CLASSIC' && (
              <div className="hidden sm:flex absolute bottom-2 right-2 z-20 items-center gap-1 bg-slate-950/92 border border-white/15 px-2 py-1 rounded-md shadow-lg">
                {(fmDirectorMode === 'AUTO_KEY_3D' ||
                  fmDirectorMode === 'AUTO_EXTENDED_3D') && (
                  <span
                    data-testid="fm-2d-director-status-pill"
                    className="text-[10px] font-mono font-bold text-amber-300 mr-1"
                  >
                    {isPlaying
                      ? '2D Taktis · Auto 3D saat Momen Kunci'
                      : 'FM Auto 3D Highlights'}
                  </span>
                )}
                <div className="flex items-center gap-1">
                  {FM_HIGHLIGHT_DIRECTOR_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={
                        m.id === 'FULL_3D'
                          ? 'pitch-quick-3d-broadcast'
                          : `pitch-fm-mode-${m.id}`
                      }
                      title={m.description}
                      onClick={() => {
                        soundEngine.playUiClick();
                        handleSelectFmDirectorMode(m.id);
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold transition cursor-pointer ${
                        fmDirectorMode === m.id
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Drama VAR Check Broadcast Overlay Pill (never duplicates 3D VAR review banner!) */}
            {varCheckBanner &&
              (!(
                optional3DEnabled &&
                !webgl3DFailed &&
                fmDirectorMode !== 'FULL_2D' &&
                camera3DPreset !== '2D_CLASSIC'
              ) ||
                !live3DSnapshotRef.current.varActive) && (
              <div
                data-testid="var-check-overlay"
                className="pointer-events-none absolute top-10 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-xl bg-slate-950/95 border-2 border-purple-400 text-purple-200 font-mono text-[10px] sm:text-xs font-extrabold shadow-2xl flex items-center gap-2 max-w-[92%]"
              >
                <span className="px-1.5 py-0.5 rounded bg-purple-500 text-slate-950 text-[10px] font-black shrink-0">
                  VAR
                </span>
                <span className="truncate">{varCheckBanner}</span>
              </div>
            )}

            {/* Broadcast TV Substitution Strip (top-center so it never overlaps the bottom touchline handshake!) */}
            {subBroadcastOverlay && (
              <div
                data-testid="sub-broadcast-banner"
                className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/95 border border-emerald-400/55 shadow-2xl max-w-[94%]"
              >
                <span
                  className="px-1.5 py-0.5 rounded font-mono text-[10px] font-black text-white shrink-0"
                  style={{ backgroundColor: subBroadcastOverlay.primaryColor }}
                >
                  {subBroadcastOverlay.clubShort}
                </span>
                <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono min-w-0">
                  <span className="flex items-center gap-1 text-rose-400 font-bold truncate">
                    <span>▼ #{subBroadcastOverlay.outNum}</span>
                    <span className="text-slate-200 truncate max-w-[92px] sm:max-w-[130px]">
                      {getDisplayShortName(subBroadcastOverlay.outName)}
                    </span>
                  </span>
                  <span className="text-amber-300 font-black">→</span>
                  <span className="flex items-center gap-1 text-emerald-400 font-bold truncate">
                    <span>▲ #{subBroadcastOverlay.inNum}</span>
                    <span className="text-white truncate max-w-[92px] sm:max-w-[130px]">
                      {getDisplayShortName(subBroadcastOverlay.inName)}
                    </span>
                  </span>
                </div>
                <span className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-[9px] font-mono font-bold text-emerald-300 shrink-0">
                  {subBroadcastOverlay.phaseLabel}
                </span>
              </div>
            )}
          </div>

          {/* Real-Time Live Match Stats HUD Strip (Possession %, Shots, Fouls, Corners, Passes, Cards) */}
          {!isRotatedPortrait && (
            <div
              data-testid="live-2d-stats-strip"
              className="bg-[#0A1324] border border-slate-800/80 rounded-lg px-2.5 sm:px-3 py-1.5 flex flex-col xl:flex-row xl:items-center justify-between gap-1.5 shrink-0 font-mono text-[11px] tabular-nums"
            >
              {/* Dual Live Possession % Bar */}
              <div className="flex items-center gap-2 min-w-[210px] sm:min-w-[250px]">
                <span
                  data-testid="live-stat-possession-home"
                  className="font-bold text-emerald-400 whitespace-nowrap"
                >
                  {homeClub.shortName} {liveStats.homePoss}%
                </span>
                <div className="flex-1 h-2 bg-slate-900 rounded-full overflow-hidden flex border border-slate-800">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-200"
                    style={{ width: `${liveStats.homePoss}%` }}
                  />
                  <div
                    className="h-full bg-sky-500 transition-all duration-200"
                    style={{ width: `${awayPoss}%` }}
                  />
                </div>
                <span
                  data-testid="live-stat-possession-away"
                  className="font-bold text-sky-400 whitespace-nowrap"
                >
                  {awayPoss}% {awayClub.shortName}
                </span>
              </div>

              {/* Real-Time Telemetry Pills: Shots (On Target), Fouls, Corners, Pass Acc, Cards */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px]">
                <div
                  data-testid="live-stat-shots"
                  className="px-2 py-0.5 rounded bg-[#060C17] border border-slate-800 flex items-center gap-1.5"
                  title="Total Tembakan (Tepat Sasaran)"
                >
                  <span className="text-emerald-400 font-bold">
                    {liveStats.homeShots}({liveStats.homeShotsOT})
                  </span>
                  <span className="text-slate-400 font-sans">Tembakan</span>
                  <span className="text-sky-400 font-bold">
                    {liveStats.awayShots}({liveStats.awayShotsOT})
                  </span>
                </div>

                <div
                  data-testid="live-stat-fouls"
                  className="px-2 py-0.5 rounded bg-[#060C17] border border-slate-800 flex items-center gap-1.5"
                  title="Total Pelanggaran (Fouls)"
                >
                  <span className="text-emerald-400 font-bold">
                    {liveStats.homeFouls}
                  </span>
                  <span className="text-slate-400 font-sans">Pelanggaran</span>
                  <span className="text-sky-400 font-bold">
                    {liveStats.awayFouls}
                  </span>
                </div>

                <div
                  data-testid="live-stat-corners"
                  className="px-2 py-0.5 rounded bg-[#060C17] border border-slate-800 flex items-center gap-1.5"
                  title="Sepak Pojok (Corners)"
                >
                  <span className="text-emerald-400 font-bold">
                    {liveStats.homeCorners}
                  </span>
                  <span className="text-slate-400 font-sans">Pojok</span>
                  <span className="text-sky-400 font-bold">
                    {liveStats.awayCorners}
                  </span>
                </div>

                <div
                  data-testid="live-stat-passes"
                  className="px-2 py-0.5 rounded bg-[#060C17] border border-slate-800 flex items-center gap-1.5"
                  title="Akurasi Umpan Sukses"
                >
                  <span className="text-emerald-400 font-bold">
                    {liveStats.homePassAcc}%
                  </span>
                  <span className="text-slate-400 font-sans">Umpan</span>
                  <span className="text-sky-400 font-bold">
                    {liveStats.awayPassAcc}%
                  </span>
                </div>

                <div
                  data-testid="live-stat-cards"
                  className="px-2 py-0.5 rounded bg-[#060C17] border border-slate-800 flex items-center gap-1.5"
                  title="Kartu Kuning & Kartu Merah"
                >
                  <span className="text-amber-300 font-bold">
                    🟨 {liveStats.homeYellowCards}-{liveStats.awayYellowCards}
                  </span>
                  {(liveStats.homeRedCards > 0 || liveStats.awayRedCards > 0) && (
                    <span className="text-rose-400 font-bold">
                      🟥 {liveStats.homeRedCards}-{liveStats.awayRedCards}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Live Ticker + Weather Bar (hidden when rotated 90° on mobile to maximize pitch area) */}
          {!isRotatedPortrait && (
          <div className="bg-[#0A1324] border border-slate-800/80 rounded-lg px-2.5 sm:px-3 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <span className="text-[10px] font-mono font-bold text-emerald-400 shrink-0">
                LIVE
              </span>
              {awayKitClashInfo.clashed && (
                <span
                  data-testid="kit-clash-badge"
                  title="Jersey tandang otomatis diganti ke warna kedua karena mirip warna tuan rumah"
                  className="hidden sm:inline-block px-1.5 py-0.2 rounded bg-sky-500/15 border border-sky-400/30 text-[9px] font-mono text-sky-300 shrink-0"
                >
                  👕 Kit Swap
                </span>
              )}
              <span className="text-slate-700">·</span>
              <span className="text-xs text-slate-200 truncate">
                {bannerText}
              </span>
            </div>

            <div
              data-testid="weather-switcher"
              title={
                matchMinute > 0 || isPlaying || fixture.played
                  ? 'Cuaca pertandingan terkunci setelah Kick-Off dimulai'
                  : 'Pilih kondisi cuaca sebelum Kick-Off'
              }
              className="grid grid-cols-4 sm:flex items-center gap-0.5 bg-[#060C17] border border-slate-800 rounded-lg p-0.5 shrink-0 w-full sm:w-auto"
            >
              {(
                [
                  { id: 'DAY_SUNNY', label: '☀️ Siang' },
                  { id: 'UCL_NIGHT', label: '✨ Malam' },
                  { id: 'RAINY_STORM', label: '🌧️ Hujan' },
                  { id: 'SNOW_WINTER', label: '❄️ Salju' },
                ] as { id: WeatherAtmosphere; label: string }[]
              ).map((w) => {
                const weatherLocked = matchMinute > 0 || isPlaying || fixture.played;
                return (
                  <button
                    key={w.id}
                    type="button"
                    disabled={weatherLocked}
                    data-testid={`weather-btn-${w.id.toLowerCase()}`}
                    onClick={() => {
                      if (weatherLocked) return;
                      soundEngine.playUiClick();
                      setWeatherMode(w.id);
                      const nextLight: Stadium3DLightingId =
                        w.id === 'UCL_NIGHT'
                          ? 'NIGHT_FLOODLIGHTS'
                          : w.id === 'RAINY_STORM'
                          ? 'GOLDEN_DUSK'
                          : 'SUNNY_DAY';
                      setLightingMode3D(nextLight);
                    }}
                    className={`px-1.5 sm:px-2 py-1 rounded text-[10px] font-medium transition-colors whitespace-nowrap text-center ${
                      weatherMode === w.id
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : weatherLocked
                          ? 'text-slate-600 cursor-not-allowed'
                          : 'text-slate-400 hover:text-white cursor-pointer'
                    }`}
                  >
                    {w.label}
                    {weatherLocked && weatherMode === w.id ? ' 🔒' : ''}
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* Clean Touchline Tactical Bar (Manual Scenario Triggers Permanently Removed) */}
          <div
            className={`bg-[#0A1324] border border-slate-800/80 rounded-lg flex items-center justify-between gap-1.5 shrink-0 ${
              isRotatedPortrait
                ? 'px-2 py-1 flex-nowrap overflow-x-auto scrollbar-none'
                : 'px-2.5 py-1.5 flex-wrap'
            }`}
          >
            <div
              className={
                isRotatedPortrait
                  ? 'flex items-center gap-1.5 shrink-0'
                  : 'flex flex-wrap items-center gap-1.5'
              }
            >
              <div className="flex items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5">
                {(
                  [
                    {
                      id: 'DEFENSIVE',
                      label: 'Bertahan',
                      color: '#38BDF8',
                      desc: 'Blok rendah rapat, kurangi risiko serangan balik lawan',
                    },
                    {
                      id: 'BALANCED',
                      label: 'Seimbang',
                      color: '#10B981',
                      desc: 'Struktur lini stabil antara serangan & pertahanan',
                    },
                    {
                      id: 'ATTACKING',
                      label: 'Menyerang',
                      color: '#F59E0B',
                      desc: 'Garis maju tinggi, agresivitas tembakan & overlap meningkat',
                    },
                    {
                      id: 'ALL_OUT_ATTACK',
                      label: 'All-Out',
                      color: '#F43F5E',
                      desc: 'Gempur total kotak penalti lawan!',
                    },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    data-testid={`tactic-mentality-${m.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateUserTactics({
                        mentality: m.id,
                        defensiveLine:
                          m.id === 'DEFENSIVE'
                            ? 'DEEP'
                            : m.id === 'BALANCED'
                            ? 'STANDARD'
                            : 'HIGH_LINE',
                      });
                      tacticalSignalRef.current = {
                        text: `TAKTIK AKTIF: ${m.label.toUpperCase()} (${userClub.tactics.formation})`,
                        color: m.color,
                      };
                      setBannerText(
                        `⚡ Instruksi Taktik ${userClub.shortName}: Mentalitas ${m.label} — ${m.desc}.`
                      );
                    }}
                    className={`px-2 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      userClub.tactics.mentality === m.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5">
                {(
                  [
                    {
                      id: 'TIKI_TAKA_SHORT',
                      label: 'Tiki-Taka',
                      color: '#38BDF8',
                      desc: 'Umpan pendek rapat & kombinasi segitiga cepat',
                    },
                    {
                      id: 'MIXED',
                      label: 'Mixed',
                      color: '#A78BFA',
                      desc: 'Variasi umpan pendek & terobosan fleksibel',
                    },
                    {
                      id: 'DIRECT_COUNTER',
                      label: 'Counter',
                      color: '#F59E0B',
                      desc: 'Umpan vertikal langsung ke lini depan saat transisi',
                    },
                  ] as const
                ).map((ps) => (
                  <button
                    key={ps.id}
                    type="button"
                    data-testid={`tactic-passing-${ps.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateUserTactics({ passingStyle: ps.id });
                      tacticalSignalRef.current = {
                        text: `GAYA UMPAN: ${ps.label.toUpperCase()}`,
                        color: ps.color,
                      };
                      setBannerText(
                        `⚡ Instruksi Taktik ${userClub.shortName}: Gaya Umpan ${ps.label} — ${ps.desc}.`
                      );
                    }}
                    className={`px-2 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      userClub.tactics.passingStyle === ps.id
                        ? 'bg-sky-400 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {ps.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5">
                {(
                  [
                    {
                      id: 'LOW_BLOCK',
                      label: 'Low Block',
                      color: '#38BDF8',
                      desc: 'Jaga bentuk pertahanan rapat & hemat stamina',
                    },
                    {
                      id: 'MID_BLOCK',
                      label: 'Mid Block',
                      color: '#10B981',
                      desc: 'Pressing terukur di area tengah lapangan',
                    },
                    {
                      id: 'GEGENPRESS',
                      label: 'Gegenpress',
                      color: '#F59E0B',
                      desc: 'Kejar pembawa bola lawan secara agresif',
                    },
                  ] as const
                ).map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    data-testid={`tactic-pressing-${pr.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      onUpdateUserTactics({ pressing: pr.id });
                      tacticalSignalRef.current = {
                        text: `PRESSING: ${pr.label.toUpperCase()}`,
                        color: pr.color,
                      };
                      setBannerText(
                        `⚡ Instruksi Taktik ${userClub.shortName}: ${pr.label} — ${pr.desc}.`
                      );
                    }}
                    className={`px-2 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      userClub.tactics.pressing === pr.id
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>

              {/* Mobile toggle for advanced pitch instructions (desktop always shows them inline) */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setShowAdvancedMatchControls((v) => !v);
                }}
                className={`sm:hidden px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  showAdvancedMatchControls
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#060C17] border-slate-800 text-slate-300'
                }`}
              >
                {showAdvancedMatchControls ? 'Tutup Opsi ▲' : 'Opsi Taktik ▾'}
              </button>

              {/* Live Attack Focus Selector (Kiri / Tengah / Kanan) */}
              <div
                className={`${
                  showAdvancedMatchControls ? 'flex' : 'hidden sm:flex'
                } items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5`}
              >
                {(
                  [
                    { id: 'LEFT_WING', label: '↖ Kiri' },
                    { id: 'BALANCED', label: '⊕ Fokus' },
                    { id: 'CENTRAL', label: '⬆ Tengah' },
                    { id: 'RIGHT_WING', label: '↗ Kanan' },
                  ] as { id: AttackFocusZone; label: string }[]
                ).map((af) => (
                  <button
                    key={af.id}
                    type="button"
                    data-testid={`attack-focus-${af.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setAttackFocus(af.id);
                      onUpdateUserTactics({
                        attackFocus: af.id as TeamTactics['attackFocus'],
                      });
                      setBannerText(
                        `🎯 Fokus Serangan ${userClub.shortName} diarahkan ke: ${af.label}`
                      );
                    }}
                    className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      attackFocus === af.id
                        ? 'bg-purple-400 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {af.label}
                  </button>
                ))}
              </div>

              {/* Corner Routine & GK Distribution Quick Selectors */}
              <div
                className={`${
                  showAdvancedMatchControls ? 'flex' : 'hidden sm:flex'
                } items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5`}
              >
                {(
                  [
                    { id: 'NEAR_POST', label: '🚩 Near' },
                    { id: 'FAR_POST', label: '🚩 Far' },
                    { id: 'SHORT_CORNER', label: '🚩 Pendek' },
                  ] as { id: CornerRoutineStyle; label: string }[]
                ).map((cr) => (
                  <button
                    key={cr.id}
                    type="button"
                    data-testid={`corner-routine-${cr.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setCornerRoutine(cr.id);
                      onUpdateUserTactics({
                        cornerRoutine: cr.id as TeamTactics['cornerRoutine'],
                      });
                      setBannerText(
                        `🚩 Rutinitas Sepak Pojok ${userClub.shortName}: ${cr.label}`
                      );
                    }}
                    className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      cornerRoutine === cr.id
                        ? 'bg-emerald-400 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {cr.label}
                  </button>
                ))}
              </div>

              <div
                className={`${
                  showAdvancedMatchControls ? 'flex' : 'hidden sm:flex'
                } items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5`}
              >
                {(
                  [
                    { id: 'SHORT_BUILD', label: '🧤 GK Pendek' },
                    { id: 'FAST_COUNTER', label: '🧤 GK Cepat' },
                    { id: 'LONG_TARGET', label: '🧤 GK Jauh' },
                  ] as { id: GkDistributionStyle; label: string }[]
                ).map((gd) => (
                  <button
                    key={gd.id}
                    type="button"
                    data-testid={`gk-dist-${gd.id.toLowerCase()}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setGkDistribution(gd.id);
                      onUpdateUserTactics({ gkDistribution: gd.id });
                      setBannerText(
                        `🧤 Distribusi Bola Kiper ${userClub.shortName}: ${gd.label}`
                      );
                    }}
                    className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      gkDistribution === gd.id
                        ? 'bg-sky-400 text-slate-950 font-bold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {gd.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto sm:ml-auto">
              {/* Live Analytical Overlays: Heatmap, Passing Network, Shot Map */}
              <div className="flex items-center bg-[#060C17] border border-slate-800 rounded-lg p-0.5">
                <button
                  type="button"
                  data-testid="btn-toggle-heatmap"
                  title="Tampilkan Heatmap pergerakan bola di atas rumput 2D"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowHeatmapOverlay((v) => !v);
                  }}
                  className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    showHeatmapOverlay
                      ? 'bg-rose-500 text-white font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🔥 Heatmap
                </button>
                <button
                  type="button"
                  data-testid="btn-toggle-passing-map"
                  title="Tampilkan Peta Jaringan Umpan (Passing Network) di lapangan 2D"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowPassingMapOverlay((v) => !v);
                  }}
                  className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    showPassingMapOverlay
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🕸️ Umpan
                </button>
                <button
                  type="button"
                  data-testid="btn-toggle-shot-map"
                  title="Tampilkan Peta Tembakan (Shot Map xG) di lapangan 2D"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowShotMapOverlay((v) => !v);
                  }}
                  className={`px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    showShotMapOverlay
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  🎯 Shot Map
                </button>
              </div>

              <div
                data-testid="live-tactical-power-badge"
                className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#060C17] border border-slate-800 text-[10px] font-mono tabular-nums"
                title="Kekuatan efektif lini secara real-time berdasarkan taktik & kecocokan slot pemain"
              >
                <span className="text-emerald-400 font-bold">
                  ATT {userStrength.attack.toFixed(1)}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-sky-400 font-bold">
                  MID {userStrength.midfield.toFixed(1)}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-amber-400 font-bold">
                  DEF {userStrength.defense.toFixed(1)}
                </span>
              </div>

              {/* FM 2024 Touchline Shouts (Instruksi Pinggir Lapangan) */}
              {!fixture.played && (
                <div
                  data-testid="fm-touchline-shouts-bar"
                  className="grid grid-cols-4 sm:flex items-center bg-[#060C17] border border-amber-500/30 rounded-lg p-0.5 gap-0.5 w-full sm:w-auto"
                >
                  {(
                    [
                      {
                        id: 'DEMAND_MORE',
                        label: '🔥 Tuntut Lebih',
                        short: '🔥 Semangat',
                        color: '#F59E0B',
                        ratingBoost: 0.14,
                        momPush: 16,
                        msg: 'Manajer berteriak dari pinggir lapangan menuntut intensitas & determinasi lebih tinggi!',
                      },
                      {
                        id: 'PRAISE',
                        label: '👏 Puji Tim',
                        short: '👏 Puji',
                        color: '#10B981',
                        ratingBoost: 0.12,
                        momPush: 12,
                        msg: 'Manajer memberikan tepuk tangan apresiasi untuk menjaga kepercayaan diri & ketenangan umpan skuad!',
                      },
                      {
                        id: 'CALM_DOWN',
                        label: '🧘 Tenang',
                        short: '🧘 Tenang',
                        color: '#38BDF8',
                        ratingBoost: 0.1,
                        momPush: 8,
                        msg: 'Manajer meminta skuad tetap tenang, menjaga disiplin posisi, dan mengontrol tempo!',
                      },
                      {
                        id: 'PUSH_FORWARD',
                        label: '⚡ Gempur!',
                        short: '⚡ Gempur',
                        color: '#F43F5E',
                        ratingBoost: 0.15,
                        momPush: 20,
                        msg: 'Manajer menginstruksikan seluruh lini mendorong garis permainan ke kotak penalti lawan!',
                      },
                    ] as const
                  ).map((shout) => {
                    const onCooldown =
                      matchMinute > 0 && matchMinute - lastShoutMinute < 6;
                    const isCurrentShout = activeShoutLabel === shout.id;
                    return (
                      <button
                        key={shout.id}
                        type="button"
                        disabled={onCooldown}
                        data-testid={`fm-shout-${shout.id.toLowerCase()}`}
                        title={
                          onCooldown
                            ? `Instruksi Pinggir Lapangan sedang jeda (${Math.max(
                                1,
                                6 - (matchMinute - lastShoutMinute)
                              )} menit lagi)`
                            : `${shout.label}: ${shout.msg}`
                        }
                        onClick={() => {
                          if (onCooldown) return;
                          soundEngine.playUiClick(1.15);
                          setLastShoutMinute(matchMinute);
                          setActiveShoutLabel(shout.id);
                          tacticalSignalRef.current = {
                            text: `📢 SHOUT: ${shout.label.toUpperCase()}`,
                            color: shout.color,
                          };
                          setBannerText(
                            `📢 [${userClub.shortName}] ${shout.msg}`
                          );
                          // Boost active user starters' live ratings & match momentum bin
                          const userIsHome = userClub.id === homeClub.id;
                          const userLineup = userIsHome
                            ? liveLineups.home
                            : liveLineups.away;
                          setLiveRatings((prev) => {
                            const next = { ...prev };
                            for (const p of userLineup) {
                              next[p.id] = Math.min(
                                9.9,
                                Number(
                                  ((next[p.id] ?? 6.8) + shout.ratingBoost).toFixed(
                                    2
                                  )
                                )
                              );
                            }
                            return next;
                          });
                          setMomentumBins((prev) => {
                            const binIdx = Math.min(
                              17,
                              Math.max(0, Math.floor(matchMinute / 5))
                            );
                            const next = [...prev];
                            const dir = userIsHome ? 1 : -1;
                            next[binIdx] = Math.max(
                              -95,
                              Math.min(
                                95,
                                (next[binIdx] || 0) + dir * shout.momPush
                              )
                            );
                            return next;
                          });
                        }}
                        className={`px-1 sm:px-1.5 py-1 text-[10px] font-medium rounded transition-colors whitespace-nowrap text-center ${
                          isCurrentShout && !onCooldown
                            ? 'bg-amber-400 text-slate-950 font-bold cursor-pointer'
                            : onCooldown
                            ? 'text-slate-600 cursor-not-allowed'
                            : 'text-amber-300 hover:bg-amber-400/20 hover:text-white cursor-pointer'
                        }`}
                      >
                        <span className="hidden xl:inline">{shout.label}</span>
                        <span className="xl:hidden">{shout.short}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {!fixture.played && (
                <button
                  type="button"
                  data-testid="open-live-sub-modal-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedSubOutId(null);
                    setSubModalOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  🔄 Ganti ({userClub.id === homeClub.id ? subCounts.home : subCounts.away}/5)
                </button>
              )}

              <button
                type="button"
                data-testid="open-tactics-board-btn"
                onClick={() => {
                  soundEngine.playUiClick();
                  onOpenTacticsModal();
                }}
                className="px-2.5 py-1 rounded-lg text-[10px] font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                ⚙{' '}
                {
                  detectFormationShapeFromLineup(
                    getClubLineupMap(userClub),
                    userClub.tactics.formation
                  ).shortLabel
                }
              </button>
            </div>
          </div>

          {/* Real-Time NPC Manager Tactical Awareness & Adaptation Radar (hidden in landscape theater mode for max pitch height) */}
          {!isLandscapeMode && (
            <div
              data-testid="npc-coach-tactical-bar"
              className="bg-[#0A1324] border border-amber-400/25 rounded-lg px-2.5 py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 shrink-0"
            >
              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                <span className="px-1.5 py-0.5 rounded bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono text-[10px] font-bold shrink-0">
                  PELATIH LAWAN
                </span>
                <span className="text-[11px] font-bold text-white truncate">
                  {npcClub.manager2015} ({npcClub.shortName})
                </span>
                {npcTacticalPlan.managerProfile && (
                  <span
                    data-testid="npc-coach-style-badge"
                    title={npcTacticalPlan.managerProfile.keyTrait}
                    className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-400/35 text-sky-300 font-mono text-[9px] font-semibold truncate max-w-[230px]"
                  >
                    ♟ {npcTacticalPlan.managerProfile.styleTitle}
                  </span>
                )}
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-[9px] font-bold shrink-0 ${
                    npcTacticalPlan.isDecisiveMatch
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  }`}
                >
                  {npcTacticalPlan.isDecisiveMatch ? 'LAGA PENENTU' : 'LAGA BIASA'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono">
                <span className="px-1.5 py-0.5 rounded bg-[#060C17] border border-slate-800 text-amber-300 font-bold">
                  {npcTacticalPlan.mentalityLabel}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#060C17] border border-slate-800 text-sky-300 font-semibold">
                  {npcTacticalPlan.passingLabel}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-[#060C17] border border-slate-800 text-emerald-300 font-semibold">
                  {npcTacticalPlan.pressingLabel}
                </span>
                <span className="text-slate-400 font-sans truncate max-w-[260px] sm:max-w-[340px]">
                  · {npcTacticalPlan.adaptationNote}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT 5 COLS: CLEAN MULTI-TAB INSPECTOR */}
        <div
          className={
            isLandscapeMode
              ? 'hidden'
              : 'lg:col-span-5 bg-[#0B1526] border border-slate-800/80 rounded-xl flex flex-col min-h-[340px] lg:min-h-0 overflow-hidden'
          }
        >
          {/* Inspector Sub-Tabs */}
          <div className="grid grid-cols-5 gap-1 p-1.5 bg-slate-950 border-b border-slate-800/80 shrink-0">
            {(
              [
                { id: 'MATCH_STATS', label: 'Statistik' },
                { id: 'ASSISTANT', label: 'Saran' },
                { id: 'OTHER_MATCHES', label: 'Laga Lain' },
                { id: 'LINEUPS', label: 'Rating XI' },
                { id: 'LIVE_TABLE', label: 'Klasemen' },
              ] as { id: SidePanelTab; label: string }[]
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`pitch-side-tab-${t.id.toLowerCase()}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  setSideTab(t.id);
                }}
                className={`py-1.5 px-1.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                  sideTab === t.id
                    ? 'bg-emerald-500 text-slate-950 font-bold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {/* TAB 1: LIVE MATCH STATISTICS, MAN OF THE MATCH & EVENTS */}
            {sideTab === 'MATCH_STATS' && (
              <>
                {fixture.played && (
                  <div
                    data-testid="post-match-summary-card"
                    className="p-2.5 rounded-xl bg-gradient-to-r from-emerald-500/15 via-[#0B1424] to-sky-500/15 border border-emerald-500/35 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[10px] font-mono font-bold text-emerald-300 uppercase">
                          📊 Ringkasan Detail Pasca-Laga
                        </div>
                        <div className="text-xs font-bold text-white">
                          {homeClub.shortName} {score.home} - {score.away}{' '}
                          {awayClub.shortName} ·{' '}
                          <span className="font-mono text-amber-300">
                            {fixture.stageLabel}
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold shrink-0">
                        FT {matchMinute}&apos;
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        data-testid="btn-post-match-replay"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setIsPlaying(false);
                          setReplayFixtureId(fixture.id);
                        }}
                        className="py-1.5 px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-[10px] font-bold text-emerald-300 cursor-pointer transition-colors"
                      >
                        🎬 Replay 2D
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSideTab('LINEUPS');
                        }}
                        className="py-1.5 px-2 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-slate-700 text-[10px] font-semibold text-amber-300 cursor-pointer transition-colors"
                      >
                        ★ Rating XI
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSideTab('OTHER_MATCHES');
                        }}
                        className="py-1.5 px-2 rounded-lg bg-slate-950/90 hover:bg-slate-900 border border-slate-700 text-[10px] font-semibold text-sky-300 cursor-pointer transition-colors"
                      >
                        📅 Laga Lain
                      </button>
                    </div>
                  </div>
                )}

                {/* Notifikasi Dampak Klasemen / Agregat ("As It Stands") */}
                <div
                  data-testid="as-it-stands-banner"
                  className="px-2.5 py-1.5 rounded-lg bg-[#060C17] border border-emerald-500/30 text-[11px] font-mono text-emerald-300"
                >
                  {asItStandsContext}
                </div>

                {/* Live Man of the Match (MOTM) Highlight Banner */}
                {motmEntry && (
                  <button
                    type="button"
                    data-testid="motm-banner"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setSelectedPlayer(motmEntry.player);
                    }}
                    className="w-full p-2.5 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-400/60 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerPortrait
                        player={motmEntry.player}
                        club={motmEntry.club}
                        size="sm"
                        rounded="full"
                      />
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono text-amber-400">
                          ★ Pemain Terbaik (MOTM)
                        </div>
                        <div className="text-xs font-bold text-white truncate">
                          {motmEntry.player.name}{' '}
                          <span className="text-[10px] font-mono text-slate-400 font-normal">
                            · {motmEntry.player.position}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="px-2.5 py-1 rounded-lg bg-amber-400/15 border border-amber-400/40 text-amber-300 font-mono text-xs font-bold shrink-0">
                      {motmEntry.rating.toFixed(1)}
                    </div>
                  </button>
                )}

                {/* Quick Assistant Suggestion Card inside Statistik */}
                {assistantAdvice[0] && (
                  <div
                    data-testid="quick-assistant-advice-card"
                    className="p-2.5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-mono font-semibold text-emerald-400">
                        Saran Asisten · {assistantAdvice[0].category}
                      </span>
                      <button
                        type="button"
                        data-testid="btn-open-all-advice"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSideTab('ASSISTANT');
                        }}
                        className="text-slate-400 hover:text-white font-medium cursor-pointer whitespace-nowrap"
                      >
                        Semua Saran →
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">
                          {assistantAdvice[0].title}
                        </div>
                        <div className="text-[11px] text-slate-400 leading-snug line-clamp-2">
                          {assistantAdvice[0].reason}
                        </div>
                      </div>
                      {(assistantAdvice[0].tacticsPatch ||
                        assistantAdvice[0].openSubModal) && (
                        <button
                          type="button"
                          data-testid="btn-apply-quick-advice"
                          onClick={() =>
                            handleApplyAssistantAdvice(assistantAdvice[0])
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                        >
                          {assistantAdvice[0].actionLabel}
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Live Win Probability Bar */}
                <div
                  data-testid="live-win-probability-card"
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/90 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-emerald-400 font-bold">
                      {homeClub.shortName} {liveWinProb.homeWinPct}%
                    </span>
                    <span className="text-slate-400 font-sans text-[10px]">
                      Peluang Menang · Seri {liveWinProb.drawPct}%
                    </span>
                    <span className="text-sky-400 font-bold">
                      {liveWinProb.awayWinPct}% {awayClub.shortName}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full overflow-hidden bg-slate-900 flex">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${liveWinProb.homeWinPct}%` }}
                    />
                    <div
                      className="h-full bg-slate-600 transition-all duration-300"
                      style={{ width: `${liveWinProb.drawPct}%` }}
                    />
                    <div
                      className="h-full bg-sky-500 transition-all duration-300"
                      style={{ width: `${liveWinProb.awayWinPct}%` }}
                    />
                  </div>
                </div>

                {/* Exciting Key Match Efficiency & Intensity Trio */}
                <div
                  data-testid="match-efficiency-trio"
                  className="grid grid-cols-3 gap-1.5 text-center font-mono tabular-nums"
                >
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80">
                    <div className="text-[10px] font-sans text-slate-400">
                      Akurasi Tembak
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      <span className="text-emerald-400">
                        {excitingMetrics.homeShotAccuracyPct}%
                      </span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-sky-400">
                        {excitingMetrics.awayShotAccuracyPct}%
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80">
                    <div className="text-[10px] font-sans text-slate-400">
                      Konversi Gol
                    </div>
                    <div className="text-xs font-bold text-white mt-0.5">
                      <span className="text-emerald-400">
                        {excitingMetrics.homeConversionPct}%
                      </span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-sky-400">
                        {excitingMetrics.awayConversionPct}%
                      </span>
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80">
                    <div className="text-[10px] font-sans text-slate-400">
                      Duel {excitingMetrics.duelIntensityLabel}
                    </div>
                    <div className="text-xs font-bold text-amber-300 mt-0.5">
                      {excitingMetrics.totalDuels} Aksi
                    </div>
                  </div>
                </div>

                {/* Live Top Performers Strip */}
                {(excitingMetrics.topThreat || excitingMetrics.topPasser) && (
                  <div
                    data-testid="live-top-performers-strip"
                    className="grid grid-cols-2 gap-1.5"
                  >
                    {excitingMetrics.topThreat && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedPlayer(excitingMetrics.topThreat!.player);
                        }}
                        className="p-2 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-emerald-500/40 text-left cursor-pointer transition-colors"
                      >
                        <div className="text-[10px] text-slate-400">
                          Ancaman Terbesar
                        </div>
                        <div className="text-[11px] font-bold text-white truncate">
                          {excitingMetrics.topThreat.player.name}
                        </div>
                        <div className="text-[10px] font-mono text-amber-300 tabular-nums">
                          {excitingMetrics.topThreat.valueLabel}
                        </div>
                      </button>
                    )}
                    {excitingMetrics.topPasser && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedPlayer(excitingMetrics.topPasser!.player);
                        }}
                        className="p-2 rounded-lg bg-slate-950 border border-slate-800/80 hover:border-sky-500/40 text-left cursor-pointer transition-colors"
                      >
                        <div className="text-[10px] text-slate-400">
                          Pengatur Umpan
                        </div>
                        <div className="text-[11px] font-bold text-white truncate">
                          {excitingMetrics.topPasser.player.name}
                        </div>
                        <div className="text-[10px] font-mono text-sky-300 tabular-nums">
                          {excitingMetrics.topPasser.valueLabel}
                        </div>
                      </button>
                    )}
                  </div>
                )}

                {/* Grafik Momentum Pertandingan (Match Momentum Graph per 5 Menit) */}
                <div
                  data-testid="match-momentum-graph"
                  className="p-2.5 rounded-xl bg-slate-950 border border-slate-800/90 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className="text-emerald-400 font-bold">
                      ▲ Dominasi {homeClub.shortName}
                    </span>
                    <span className="text-slate-400">
                      Grafik Momentum Laga (Per 5&apos;)
                    </span>
                    <span className="text-sky-400 font-bold">
                      ▼ Dominasi {awayClub.shortName}
                    </span>
                  </div>
                  <div className="h-12 flex items-center gap-0.5 bg-[#060C17] rounded-lg px-1.5 py-1 border border-slate-900">
                    {momentumBins.map((val, idx) => {
                      const absMag = Math.min(100, Math.abs(val) * 14);
                      const isHomeDom = val >= 0;
                      return (
                        <div
                          key={idx}
                          title={`Menit ${idx * 5}'-${(idx + 1) * 5}'`}
                          className="flex-1 h-full flex flex-col justify-center items-center"
                        >
                          <div className="w-full h-1/2 flex items-end justify-center">
                            {isHomeDom && absMag > 2 && (
                              <div
                                className="w-full rounded-t bg-emerald-400/85"
                                style={{ height: `${Math.max(18, absMag)}%` }}
                              />
                            )}
                          </div>
                          <div className="w-full h-[1px] bg-slate-700/70" />
                          <div className="w-full h-1/2 flex items-start justify-center">
                            {!isHomeDom && absMag > 2 && (
                              <div
                                className="w-full rounded-b bg-sky-400/85"
                                style={{ height: `${Math.max(18, absMag)}%` }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Clean Stat Comparison Bars */}
                <div
                  data-testid="live-stats-comparison-list"
                  className="space-y-2.5 font-mono text-xs tabular-nums"
                >
                  {[
                    {
                      id: 'possession',
                      label: 'Penguasaan Bola',
                      homeVal: `${liveStats.homePoss}%`,
                      awayVal: `${awayPoss}%`,
                      homePct: liveStats.homePoss,
                    },
                    {
                      id: 'xg',
                      label: 'Expected Goals (xG)',
                      homeVal: homeXgEst.toFixed(2),
                      awayVal: awayXgEst.toFixed(2),
                      homePct:
                        homeXgEst + awayXgEst > 0
                          ? Math.round(
                              (homeXgEst / (homeXgEst + awayXgEst)) * 100
                            )
                          : 50,
                    },
                    {
                      id: 'shots',
                      label: 'Total Tembakan',
                      homeVal: String(liveStats.homeShots),
                      awayVal: String(liveStats.awayShots),
                      homePct:
                        liveStats.homeShots + liveStats.awayShots > 0
                          ? Math.round(
                              (liveStats.homeShots /
                                (liveStats.homeShots + liveStats.awayShots)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'shots-ot',
                      label: 'Tepat Sasaran',
                      homeVal: String(liveStats.homeShotsOT),
                      awayVal: String(liveStats.awayShotsOT),
                      homePct:
                        liveStats.homeShotsOT + liveStats.awayShotsOT > 0
                          ? Math.round(
                              (liveStats.homeShotsOT /
                                (liveStats.homeShotsOT +
                                  liveStats.awayShotsOT)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'fouls',
                      label: 'Pelanggaran (Fouls)',
                      homeVal: String(liveStats.homeFouls),
                      awayVal: String(liveStats.awayFouls),
                      homePct:
                        liveStats.homeFouls + liveStats.awayFouls > 0
                          ? Math.round(
                              (liveStats.homeFouls /
                                (liveStats.homeFouls + liveStats.awayFouls)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'corners',
                      label: 'Sepak Pojok (Corners)',
                      homeVal: String(liveStats.homeCorners),
                      awayVal: String(liveStats.awayCorners),
                      homePct:
                        liveStats.homeCorners + liveStats.awayCorners > 0
                          ? Math.round(
                              (liveStats.homeCorners /
                                (liveStats.homeCorners +
                                  liveStats.awayCorners)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'cards',
                      label: 'Kartu Kuning / Merah',
                      homeVal: `${liveStats.homeYellowCards}🟨 / ${liveStats.homeRedCards}🟥`,
                      awayVal: `${liveStats.awayYellowCards}🟨 / ${liveStats.awayRedCards}🟥`,
                      homePct:
                        liveStats.homeYellowCards +
                          liveStats.homeRedCards * 2 +
                          liveStats.awayYellowCards +
                          liveStats.awayRedCards * 2 >
                        0
                          ? Math.round(
                              ((liveStats.homeYellowCards +
                                liveStats.homeRedCards * 2) /
                                (liveStats.homeYellowCards +
                                  liveStats.homeRedCards * 2 +
                                  liveStats.awayYellowCards +
                                  liveStats.awayRedCards * 2)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'passes',
                      label: 'Umpan Sukses (Akurasi)',
                      homeVal:
                        liveStats.homePassesAtt > 0
                          ? `${liveStats.homePassAcc}% (${liveStats.homePassesComp}/${liveStats.homePassesAtt})`
                          : `${liveStats.homePassAcc}%`,
                      awayVal:
                        liveStats.awayPassesAtt > 0
                          ? `${liveStats.awayPassAcc}% (${liveStats.awayPassesComp}/${liveStats.awayPassesAtt})`
                          : `${liveStats.awayPassAcc}%`,
                      homePct:
                        liveStats.homePassAcc + liveStats.awayPassAcc > 0
                          ? Math.round(
                              (liveStats.homePassAcc /
                                (liveStats.homePassAcc +
                                  liveStats.awayPassAcc)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'big-chances',
                      label: 'Peluang Emas (Big Chances)',
                      homeVal: String(liveStats.homeBigChances),
                      awayVal: String(liveStats.awayBigChances),
                      homePct:
                        liveStats.homeBigChances + liveStats.awayBigChances > 0
                          ? Math.round(
                              (liveStats.homeBigChances /
                                (liveStats.homeBigChances +
                                  liveStats.awayBigChances)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'saves',
                      label: 'Penyelamatan Kiper (Saves)',
                      homeVal: String(liveStats.homeSaves),
                      awayVal: String(liveStats.awaySaves),
                      homePct:
                        liveStats.homeSaves + liveStats.awaySaves > 0
                          ? Math.round(
                              (liveStats.homeSaves /
                                (liveStats.homeSaves + liveStats.awaySaves)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'dribbles',
                      label: 'Dribble Sukses',
                      homeVal: String(liveStats.homeDribbles),
                      awayVal: String(liveStats.awayDribbles),
                      homePct:
                        liveStats.homeDribbles + liveStats.awayDribbles > 0
                          ? Math.round(
                              (liveStats.homeDribbles /
                                (liveStats.homeDribbles +
                                  liveStats.awayDribbles)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'tackles',
                      label: 'Tekel Menang',
                      homeVal: String(liveStats.homeTackles),
                      awayVal: String(liveStats.awayTackles),
                      homePct:
                        liveStats.homeTackles + liveStats.awayTackles > 0
                          ? Math.round(
                              (liveStats.homeTackles /
                                (liveStats.homeTackles +
                                  liveStats.awayTackles)) *
                                100
                            )
                          : 50,
                    },
                    {
                      id: 'offsides',
                      label: 'Offside',
                      homeVal: String(liveStats.homeOffsides),
                      awayVal: String(liveStats.awayOffsides),
                      homePct:
                        liveStats.homeOffsides + liveStats.awayOffsides > 0
                          ? Math.round(
                              (liveStats.homeOffsides /
                                (liveStats.homeOffsides +
                                  liveStats.awayOffsides)) *
                                100
                            )
                          : 50,
                    },
                  ].map((st) => (
                    <div
                      key={st.label}
                      data-testid={`stat-row-${st.id}`}
                    >
                      <div className="flex justify-between text-[11px] mb-1">
                        <span className="font-bold text-emerald-400">
                          {st.homeVal}
                        </span>
                        <span className="font-sans text-slate-400">
                          {st.label}
                        </span>
                        <span className="font-bold text-sky-400">
                          {st.awayVal}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden flex">
                        <div
                          className="h-full bg-emerald-500 transition-all duration-300"
                          style={{ width: `${st.homePct}%` }}
                        />
                        <div
                          className="h-full bg-sky-500 transition-all duration-300"
                          style={{ width: `${100 - st.homePct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Match Events Feed with Clean Highlight Filter */}
                <div className="pt-2.5 border-t border-slate-800/80">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-medium text-slate-400">
                      Linimasa Laga ({filteredTimelineEvents.length})
                    </span>
                    <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
                      {(
                        [
                          { id: 'ALL', label: 'Semua' },
                          { id: 'KEY_MOMENTS', label: 'Momen Kunci' },
                          { id: 'CARDS_SUBS', label: 'Kartu & Ganti' },
                        ] as const
                      ).map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          data-testid={`timeline-filter-${flt.id.toLowerCase()}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setTimelineFilter(flt.id);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            timelineFilter === flt.id
                              ? 'bg-emerald-500 text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {filteredTimelineEvents.length === 0 ? (
                    <div className="py-3 text-center text-xs text-slate-500">
                      Belum ada kejadian untuk filter ini.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {filteredTimelineEvents.map((ev, idx) => {
                        const evPlayer = ev.playerId
                          ? homeClub.players.find((p) => p.id === ev.playerId) ||
                            awayClub.players.find((p) => p.id === ev.playerId) ||
                            clubs
                              .flatMap((c) => c.players)
                              .find((p) => p.id === ev.playerId) ||
                            null
                          : null;
                        return (
                          <div
                            key={idx}
                            onClick={() => {
                              if (evPlayer) {
                                soundEngine.playUiClick();
                                setSelectedPlayer(evPlayer);
                              }
                            }}
                            className={`px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800/80 text-xs flex items-start justify-between gap-2 ${
                              evPlayer
                                ? 'hover:border-emerald-500/40 cursor-pointer transition-colors'
                                : ''
                            }`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <span className="font-mono font-bold text-amber-400 shrink-0">
                                {ev.minute}&apos;
                              </span>
                              <span className="text-slate-200 leading-snug">
                                {ev.description}
                              </span>
                            </div>
                            {evPlayer && (
                              <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                                👤 Profil
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}

            {/* TAB: TACTICAL ASSISTANT ADVICE & STAMINA MONITOR */}
            {sideTab === 'ASSISTANT' && (
              <div data-testid="assistant-advice-panel" className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-emerald-400">
                      Briefing Asisten Pelatih
                    </span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {userClub.shortName} · Menit {matchMinute}&apos;
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Lawan ({npcClub.manager2015}) memakai gaya{' '}
                    <span className="text-amber-300 font-semibold">
                      {npcTacticalPlan.mentalityLabel}
                    </span>{' '}
                    dengan{' '}
                    <span className="text-sky-300 font-semibold">
                      {npcTacticalPlan.pressingLabel}
                    </span>
                    . Klik saran di bawah untuk langsung mengubah instruksi tim di lapangan.
                  </p>
                </div>

                <div className="space-y-2">
                  {assistantAdvice.map((item) => (
                    <div
                      key={item.id}
                      data-testid={`advice-card-${item.id.toLowerCase()}`}
                      className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        <span
                          className={
                            item.priority === 'HIGH'
                              ? 'text-amber-300 font-bold'
                              : item.priority === 'MEDIUM'
                              ? 'text-sky-300 font-semibold'
                              : 'text-emerald-300 font-semibold'
                          }
                        >
                          Prioritas {item.priority === 'HIGH' ? 'Tinggi' : item.priority === 'MEDIUM' ? 'Sedang' : 'Taktis'} · {item.category}
                        </span>
                      </div>
                      <div>
                        <div className="text-xs font-bold text-white">
                          {item.title}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                          {item.reason}
                        </p>
                      </div>
                      {(item.tacticsPatch || item.openSubModal) && (
                        <button
                          type="button"
                          data-testid={`btn-apply-advice-${item.id.toLowerCase()}`}
                          onClick={() => handleApplyAssistantAdvice(item)}
                          className="w-full py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                        >
                          {item.actionLabel}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Starter Stamina Watch */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-bold text-slate-200">
                      Pantauan Stamina Starter
                    </span>
                    {!fixture.played && (
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setSelectedSubOutId(null);
                          setSubModalOpen(true);
                        }}
                        className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                      >
                        Atur Pergantian ({userIsHomeSide ? subCounts.home : subCounts.away}/5)
                      </button>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {(userIsHomeSide ? liveLineups.home : liveLineups.away)
                      .slice()
                      .sort((a, b) => a.condition - b.condition)
                      .slice(0, 4)
                      .map((p) => {
                        const cond = Math.round(p.condition);
                        return (
                          <div
                            key={p.id}
                            className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums"
                          >
                            <span className="font-sans text-slate-300 truncate">
                              {p.name} ({p.position})
                            </span>
                            <div className="flex items-center gap-2 shrink-0">
                              <div className="w-16 h-1.5 rounded-full bg-slate-900 overflow-hidden">
                                <div
                                  className={`h-full ${
                                    cond < 58
                                      ? 'bg-rose-500'
                                      : cond < 72
                                      ? 'bg-amber-400'
                                      : 'bg-emerald-500'
                                  }`}
                                  style={{ width: `${Math.max(10, Math.min(100, cond))}%` }}
                                />
                              </div>
                              <span
                                className={
                                  cond < 58
                                    ? 'text-rose-400 font-bold'
                                    : cond < 72
                                    ? 'text-amber-300'
                                    : 'text-emerald-400'
                                }
                              >
                                {cond}%
                              </span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: OTHER TEAMS' MATCHES & FULL TEAM STATISTICS */}
            {sideTab === 'OTHER_MATCHES' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white truncate">
                    {fixture.competition.startsWith('INTL_')
                      ? `Jadwal & Hasil Tim Lain (${fixture.stageLabel})`
                      : seasonLabel?.includes('Room ')
                        ? `Hasil & Statistik Tim Lain (Babak ${fixture.calendarWeek})`
                        : `Hasil & Statistik Tim Lain (Pekan ${fixture.calendarWeek})`}
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                    Tap Laga Lihat Statistik
                  </span>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {weekFixtures.map((wf) => {
                    const hc = clubMap.get(wf.homeClubId);
                    const ac = clubMap.get(wf.awayClubId);
                    if (!hc || !ac) return null;
                    const isSelected = inspectedOtherFixture?.id === wf.id;
                    return (
                      <div
                        key={wf.id}
                        onClick={() => {
                          soundEngine.playUiClick();
                          setInspectedOtherFixtureId(wf.id);
                        }}
                        className={`w-full px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-500/15 border-emerald-500/60'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums gap-2">
                          <span className="font-sans font-semibold text-white truncate flex items-center gap-1.5 min-w-0 flex-1">
                            <ClubBadge club={hc} size="xs" />
                            <span className="truncate">{hc.name}</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                              wf.played
                                ? 'bg-slate-800 text-emerald-400'
                                : 'bg-slate-900 text-slate-400'
                            }`}
                          >
                            {wf.played
                              ? `${wf.homeGoals} - ${wf.awayGoals}`
                              : 'VS'}
                          </span>
                          <span className="font-sans font-semibold text-white truncate flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right">
                            <span className="truncate">{ac.name}</span>
                            <ClubBadge club={ac} size="xs" />
                          </span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span>{wf.stageLabel}</span>
                          {wf.played && (
                            <span className="flex items-center gap-1.5">
                              <span>
                                Poss {wf.homePossession}%-{wf.awayPossession}% ·
                                Shots {wf.homeShots}-{wf.awayShots}
                              </span>
                              <button
                                type="button"
                                data-testid={`btn-other-row-replay-${wf.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  soundEngine.playUiClick();
                                  setIsPlaying(false);
                                  setInspectedOtherFixtureId(wf.id);
                                  setReplayFixtureId(wf.id);
                                }}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-[9px] font-bold text-emerald-300 cursor-pointer"
                              >
                                🎬 Replay 2D
                              </button>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Detailed Team Statistics of the Inspected Match */}
                {inspectedOtherFixture && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                      <span className="text-[10px] font-mono text-emerald-400">
                        STATISTIK TIM · {inspectedOtherFixture.stageLabel}
                      </span>
                      <span className="text-[10px] font-mono text-amber-400">
                        {inspectedOtherFixture.played
                          ? 'FULL TIME'
                          : 'BELUM DIMAINKAN'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between font-display text-base font-bold text-white gap-2">
                      <span className="truncate flex items-center gap-1.5 min-w-0">
                        {clubMap.get(inspectedOtherFixture.homeClubId) && (
                          <ClubBadge
                            club={
                              clubMap.get(inspectedOtherFixture.homeClubId)!
                            }
                            size="xs"
                          />
                        )}
                        <span className="truncate">
                          {clubMap.get(inspectedOtherFixture.homeClubId)?.name}
                        </span>
                      </span>
                      <span className="font-mono text-emerald-400 whitespace-nowrap shrink-0">
                        {inspectedOtherFixture.played
                          ? `${inspectedOtherFixture.homeGoals} - ${inspectedOtherFixture.awayGoals}`
                          : 'VS'}
                      </span>
                      <span className="truncate text-right flex items-center justify-end gap-1.5 min-w-0">
                        <span className="truncate">
                          {clubMap.get(inspectedOtherFixture.awayClubId)?.name}
                        </span>
                        {clubMap.get(inspectedOtherFixture.awayClubId) && (
                          <ClubBadge
                            club={
                              clubMap.get(inspectedOtherFixture.awayClubId)!
                            }
                            size="xs"
                          />
                        )}
                      </span>
                    </div>

                    {inspectedOtherFixture.played ? (
                      <>
                        <button
                          type="button"
                          data-testid="btn-other-match-replay"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setIsPlaying(false);
                            setReplayFixtureId(inspectedOtherFixture.id);
                          }}
                          className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-extrabold text-xs tracking-wide shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                        >
                          <span>🎬 Tonton Replay 2D Pertandingan Ini</span>
                        </button>

                        <div className="space-y-1 text-[11px] font-mono text-slate-300 tabular-nums">
                          <div className="flex justify-between">
                            <span className="text-emerald-400 font-bold">
                              {inspectedOtherFixture.homePossession}%
                            </span>
                            <span className="text-slate-400">
                              Penguasaan Bola
                            </span>
                            <span className="text-sky-400 font-bold">
                              {inspectedOtherFixture.awayPossession}%
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeXg}</span>
                            <span className="text-slate-400">
                              Expected Goals (xG)
                            </span>
                            <span>{inspectedOtherFixture.awayXg}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>
                              {inspectedOtherFixture.homeShots} (
                              {inspectedOtherFixture.homeShotsOnTarget})
                            </span>
                            <span className="text-slate-400">
                              Tembakan (On Target)
                            </span>
                            <span>
                              {inspectedOtherFixture.awayShots} (
                              {inspectedOtherFixture.awayShotsOnTarget})
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeBigChances ?? 0}</span>
                            <span className="text-slate-400">
                              Peluang Emas (Big Chances)
                            </span>
                            <span>{inspectedOtherFixture.awayBigChances ?? 0}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>
                              {inspectedOtherFixture.homePassAccuracy}%
                              {typeof inspectedOtherFixture.homePassesAttempted ===
                                'number' &&
                              inspectedOtherFixture.homePassesAttempted > 0
                                ? ` (${inspectedOtherFixture.homePassesCompleted ?? 0}/${inspectedOtherFixture.homePassesAttempted})`
                                : ''}
                            </span>
                            <span className="text-slate-400">
                              Umpan Sukses (Akurasi)
                            </span>
                            <span>
                              {inspectedOtherFixture.awayPassAccuracy}%
                              {typeof inspectedOtherFixture.awayPassesAttempted ===
                                'number' &&
                              inspectedOtherFixture.awayPassesAttempted > 0
                                ? ` (${inspectedOtherFixture.awayPassesCompleted ?? 0}/${inspectedOtherFixture.awayPassesAttempted})`
                                : ''}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeSaves ?? 0}</span>
                            <span className="text-slate-400">
                              Penyelamatan Kiper
                            </span>
                            <span>{inspectedOtherFixture.awaySaves ?? 0}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeDribbles}</span>
                            <span className="text-slate-400">
                              Dribble Sukses
                            </span>
                            <span>{inspectedOtherFixture.awayDribbles}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeTackles}</span>
                            <span className="text-slate-400">Tekel Menang</span>
                            <span>{inspectedOtherFixture.awayTackles}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>{inspectedOtherFixture.homeOffsides ?? 0}</span>
                            <span className="text-slate-400">Offside</span>
                            <span>{inspectedOtherFixture.awayOffsides ?? 0}</span>
                          </div>
                        </div>

                        {inspectedOtherFixture.events.length > 0 && (
                          <div className="pt-2 border-t border-slate-800 space-y-1 text-[11px] text-slate-300">
                            {inspectedOtherFixture.events.map((ev, i) => {
                              const evPlayer = ev.playerId
                                ? clubs
                                    .flatMap((c) => c.players)
                                    .find((p) => p.id === ev.playerId) || null
                                : null;
                              return (
                                <div
                                  key={i}
                                  onClick={() => {
                                    if (evPlayer) {
                                      soundEngine.playUiClick();
                                      setSelectedPlayer(evPlayer);
                                    }
                                  }}
                                  className={`flex items-center justify-between gap-2 px-1.5 py-0.5 rounded ${
                                    evPlayer
                                      ? 'hover:bg-white/[0.05] cursor-pointer'
                                      : ''
                                  }`}
                                >
                                  <span>
                                    <span className="font-mono text-amber-400 mr-1.5">
                                      {ev.minute}&apos;
                                    </span>
                                    {ev.description}
                                  </span>
                                  {evPlayer && (
                                    <span className="text-[9px] font-mono text-emerald-400 shrink-0">
                                      👤 Profil
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-xs text-slate-400">
                        Selesaikan atau simulasikan pekan ini untuk melihat
                        statistik lengkap pertandingan kedua tim ini.
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: STARTING XI & LIVE MATCH RATINGS (6.0 - 10.0) + MOTM STAR */}
            {sideTab === 'LINEUPS' && (
              <div className="space-y-2.5">
                {motmEntry && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-400/50 flex items-center justify-between text-[11px]">
                    <span className="font-mono text-amber-300 font-bold">
                      ★ MOTM Saat Ini: {motmEntry.player.name} ({motmEntry.club.shortName})
                    </span>
                    <span className="font-mono font-extrabold text-amber-400">
                      Rating {motmEntry.rating.toFixed(1)}
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {/* Home XI */}
                  <div>
                    <div className="text-xs font-bold text-white mb-1.5 flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 truncate">
                        <ClubBadge club={homeClub} size="xs" />
                        {homeClub.shortName} XI
                      </span>
                      <span
                        data-testid="home-subs-badge"
                        className="text-[10px] font-mono text-emerald-400 shrink-0"
                      >
                        SUB {subCounts.home}/5 · RTG
                      </span>
                    </div>
                    <div className="space-y-1">
                      {homeStarters.map((p) => {
                        const rtg = liveRatings[p.id] ?? 6.8;
                        const pTele = livePlayerStats[p.id];
                        const isMotm = motmEntry?.player.id === p.id;
                        const condPct = Math.round(p.condition);
                        const isSubIn = subbedInIds.has(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedPlayer(p);
                            }}
                            className={`w-full px-2 py-1 rounded border flex items-center justify-between text-[11px] cursor-pointer ${
                              isMotm
                                ? 'bg-amber-500/15 border-amber-400/70'
                                : 'bg-slate-950 hover:bg-slate-900 border-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate min-w-0">
                              <PlayerPortrait
                                player={p}
                                club={homeClub}
                                size="xs"
                                rounded="full"
                              />
                              <span className="font-mono text-[10px] text-emerald-400 w-7 shrink-0">
                                {p.assignedSlot || p.position}
                              </span>
                              <span className="text-white font-medium truncate">
                                {getDisplayShortName(p.name)}
                              </span>
                              {pTele && pTele.passesAtt > 0 && (
                                <span
                                  title="Umpan sukses / percobaan"
                                  className="text-[8px] font-mono px-1 rounded bg-emerald-500/10 text-emerald-300 shrink-0"
                                >
                                  {pTele.passesComp}/{pTele.passesAtt}
                                </span>
                              )}
                              {isSubIn && (
                                <span className="text-[8px] font-mono px-1 rounded bg-sky-500/20 text-sky-300 shrink-0">
                                  SUB
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0 ml-1">
                              <span
                                className={`text-[9px] font-mono ${
                                  condPct >= 75
                                    ? 'text-emerald-400/80'
                                    : condPct >= 58
                                      ? 'text-amber-400/85'
                                      : 'text-rose-400'
                                }`}
                              >
                                {condPct}%
                              </span>
                              <span
                                className={`font-mono font-bold px-1.5 py-0.2 rounded text-[10px] ${
                                  isMotm
                                    ? 'bg-amber-400 text-slate-950'
                                    : rtg >= 7.5
                                      ? 'text-emerald-400'
                                      : rtg >= 6.8
                                        ? 'text-amber-300'
                                        : 'text-slate-400'
                                }`}
                              >
                                {rtg.toFixed(1)}
                                {isMotm ? '★' : ''}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Away XI */}
                  <div>
                    <div className="text-xs font-bold text-white mb-1.5 flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1.5 truncate">
                        <ClubBadge club={awayClub} size="xs" />
                        {awayClub.shortName} XI
                      </span>
                      <span
                        data-testid="away-subs-badge"
                        className="text-[10px] font-mono text-sky-400 shrink-0"
                      >
                        SUB {subCounts.away}/5 · RTG
                      </span>
                    </div>
                    <div className="space-y-1">
                      {awayStarters.map((p) => {
                        const rtg = liveRatings[p.id] ?? 6.8;
                        const pTele = livePlayerStats[p.id];
                        const isMotm = motmEntry?.player.id === p.id;
                        const condPct = Math.round(p.condition);
                        const isSubIn = subbedInIds.has(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              setSelectedPlayer(p);
                            }}
                            className={`w-full px-2 py-1 rounded border flex items-center justify-between text-[11px] cursor-pointer ${
                              isMotm
                                ? 'bg-amber-500/15 border-amber-400/70'
                                : 'bg-slate-950 hover:bg-slate-900 border-slate-800/80'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate min-w-0">
                              <PlayerPortrait
                                player={p}
                                club={awayClub}
                                size="xs"
                                rounded="full"
                              />
                              <span className="font-mono text-[10px] text-sky-400 w-7 shrink-0">
                                {p.assignedSlot || p.position}
                              </span>
                              <span className="text-white font-medium truncate">
                                {getDisplayShortName(p.name)}
                              </span>
                              {pTele && pTele.passesAtt > 0 && (
                                <span
                                  title="Umpan sukses / percobaan"
                                  className="text-[8px] font-mono px-1 rounded bg-sky-500/10 text-sky-300 shrink-0"
                                >
                                  {pTele.passesComp}/{pTele.passesAtt}
                                </span>
                              )}
                              {isSubIn && (
                                <span className="text-[8px] font-mono px-1 rounded bg-sky-500/20 text-sky-300 shrink-0">
                                  SUB
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0 ml-1">
                              <span
                                className={`text-[9px] font-mono ${
                                  condPct >= 75
                                    ? 'text-emerald-400/80'
                                    : condPct >= 58
                                      ? 'text-amber-400/85'
                                      : 'text-rose-400'
                                }`}
                              >
                                {condPct}%
                              </span>
                              <span
                                className={`font-mono font-bold px-1.5 py-0.2 rounded text-[10px] ${
                                  isMotm
                                    ? 'bg-amber-400 text-slate-950'
                                    : rtg >= 7.5
                                      ? 'text-emerald-400'
                                      : rtg >= 6.8
                                        ? 'text-sky-300'
                                        : 'text-slate-400'
                                }`}
                              >
                                {rtg.toFixed(1)}
                                {isMotm ? '★' : ''}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: LIVE LEAGUE TABLE SWITCHER (CLUB) OR INTERNATIONAL MATCH PREVIEW (TIMNAS) */}
            {sideTab === 'LIVE_TABLE' && fixture.competition.startsWith('INTL_') && (
              <div className="space-y-3">
                {(fixture.competition === 'INTL_GROUP' ||
                  fixture.competition === 'INTL_QUALIFIER') &&
                  (() => {
                    const stagePrefix = fixture.stageLabel.split('·')[0].trim();
                    const projectedFixes =
                      matchMinute > 0 && !fixture.played
                        ? allFixtures.map((f) =>
                            f.id === fixture.id
                              ? {
                                  ...f,
                                  played: true,
                                  homeGoals: score.home,
                                  awayGoals: score.away,
                                }
                              : f
                          )
                        : allFixtures;
                    const grpFixes = projectedFixes.filter(
                      (f) =>
                        f.competition === fixture.competition &&
                        f.stageLabel.split('·')[0].trim() === stagePrefix
                    );
                    const grpClubIds = new Set<string>([
                      fixture.homeClubId,
                      fixture.awayClubId,
                    ]);
                    for (const gf of grpFixes) {
                      grpClubIds.add(gf.homeClubId);
                      grpClubIds.add(gf.awayClubId);
                    }
                    const grpClubs = clubs.filter((c) => grpClubIds.has(c.id));
                    const intlRows = calculateStandings(grpClubs, grpFixes);
                    if (intlRows.length === 0) return null;
                    return (
                      <div className="bg-slate-950 border border-emerald-500/30 rounded-lg p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono text-emerald-400 uppercase font-bold">
                            📊 KLASEMEN LIVE · {stagePrefix}
                          </span>
                          <span className="text-[9px] font-mono text-amber-300">
                            Top 2 Lolos
                          </span>
                        </div>
                        <table className="w-full text-[11px] font-mono">
                          <thead>
                            <tr className="text-slate-500 border-b border-slate-800 text-[10px]">
                              <th className="py-1 text-left">#</th>
                              <th className="py-1 text-left">TIMNAS</th>
                              <th className="py-1 text-center">M</th>
                              <th className="py-1 text-center">SG</th>
                              <th className="py-1 text-right">PTS</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-900">
                            {intlRows.map((row, idx) => {
                              const c = clubMap.get(row.clubId);
                              const isInMatch =
                                row.clubId === homeClub.id ||
                                row.clubId === awayClub.id;
                              const isTop2 = idx < 2;
                              return (
                                <tr
                                  key={row.clubId}
                                  className={
                                    row.clubId === userClub.id
                                      ? 'bg-emerald-500/15 text-emerald-300 font-bold'
                                      : isInMatch
                                        ? 'bg-amber-400/10 text-amber-200'
                                        : 'text-slate-300'
                                  }
                                >
                                  <td className="py-1 pr-1">
                                    <span
                                      className={`inline-flex w-4 h-4 items-center justify-center rounded-full text-[9px] ${
                                        isTop2
                                          ? 'bg-emerald-500/25 text-emerald-300'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {idx + 1}
                                    </span>
                                  </td>
                                  <td className="py-1 font-sans truncate max-w-[115px]">
                                    {c?.name || row.clubName}
                                  </td>
                                  <td className="py-1 text-center">{row.played}</td>
                                  <td className="py-1 text-center">
                                    {row.gd > 0 ? `+${row.gd}` : row.gd}
                                  </td>
                                  <td className="py-1 text-right font-bold text-amber-300">
                                    {row.points}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}

                <div className="bg-slate-950 border border-amber-400/30 rounded-lg p-3 space-y-2.5">
                  <div className="text-[10px] font-mono text-amber-400 uppercase font-bold">
                    🌍 KOMPARASI TAKTIK &amp; KEKUATAN TIMNAS
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 rounded bg-slate-900/90 border border-emerald-500/30">
                      <div className="font-bold text-white truncate">
                        {homeClub.name}
                      </div>
                      <div className="font-mono text-[10px] text-emerald-400 mt-0.5">
                        {homeClub.tactics.formation} · OVR{' '}
                        {calculateTeamStrength(homeClub).overall}
                      </div>
                    </div>
                    <div className="p-2 rounded bg-slate-900/90 border border-sky-500/30 text-right">
                      <div className="font-bold text-white truncate">
                        {awayClub.name}
                      </div>
                      <div className="font-mono text-[10px] text-sky-400 mt-0.5">
                        {awayClub.tactics.formation} · OVR{' '}
                        {calculateTeamStrength(awayClub).overall}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5 space-y-2">
                  <div className="text-[10px] font-mono text-emerald-400 uppercase font-bold">
                    ⭐ BINTANG UTAMA DI LAGA INI
                  </div>
                  <div className="space-y-1.5">
                    {[
                      ...homeClub.players.map((p) => ({ p, c: homeClub })),
                      ...awayClub.players.map((p) => ({ p, c: awayClub })),
                    ]
                      .sort((a, b) => b.p.overall2015 - a.p.overall2015)
                      .slice(0, 6)
                      .map(({ p, c }) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSelectedPlayer(p);
                          }}
                          className="w-full px-2 py-1.5 rounded bg-slate-900/70 hover:bg-slate-900 border border-slate-800/80 flex items-center justify-between text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <PlayerPortrait
                              player={p}
                              club={c}
                              size="xs"
                              rounded="lg"
                            />
                            <div className="min-w-0 text-left">
                              <div className="font-bold text-white truncate">
                                {p.name}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
                                {c.shortName} · {p.assignedSlot || p.position}
                              </div>
                            </div>
                          </div>
                          <span className="font-mono font-bold text-amber-300 shrink-0">
                            {p.overall2015}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {sideTab === 'LIVE_TABLE' && !fixture.competition.startsWith('INTL_') && (
              <div className="space-y-3">
                {/* Group Switcher (UCL / Quick Match Multiplayer) or 8 League Switcher Pills */}
                {isUclGroupModeTable ? (
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-thin">
                    {availableUclGroups.map((gid) => (
                      <button
                        key={gid}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setMiniUclGroupFilter(gid);
                        }}
                        className={`shrink-0 py-1 px-2.5 rounded text-[10px] font-mono font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          miniUclGroupFilter === gid
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                        }`}
                      >
                        <span>🏆 Grup {gid}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-thin">
                    {(
                      [
                        'LA_LIGA',
                        'PREMIER_LEAGUE',
                        'SERIE_A',
                        'BUNDESLIGA',
                        'EURO_ELITE',
                        'PRIMEIRA_LIGA',
                        'EREDIVISIE',
                        'SUPER_LIG',
                      ] as LeagueId[]
                    ).map((lid) => (
                      <button
                        key={lid}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          setMiniLeagueFilter(lid);
                        }}
                        className={`shrink-0 py-1 px-2 rounded text-[10px] font-mono font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                          miniLeagueFilter === lid
                            ? 'bg-emerald-500 text-slate-950 font-bold'
                            : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                        }`}
                      >
                        <CountryFlag
                          country={LEAGUE_META[lid].country}
                          className="w-3.5 h-2.5"
                        />
                        <span className="truncate whitespace-nowrap">
                          {lid === 'LA_LIGA'
                            ? 'La Liga'
                            : lid === 'PREMIER_LEAGUE'
                            ? 'Premier'
                            : lid === 'SERIE_A'
                            ? 'Serie A'
                            : lid === 'BUNDESLIGA'
                            ? 'Bundesliga'
                            : lid === 'EURO_ELITE'
                            ? 'Ligue 1'
                            : lid === 'PRIMEIRA_LIGA'
                            ? 'Primeira'
                            : lid === 'EREDIVISIE'
                            ? 'Eredivisie'
                            : 'Süper Lig'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Compact Standings Table with 5-Match Form */}
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2">
                  <table className="w-full text-left border-collapse text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] text-slate-400">
                        <th className="py-1 px-1">#</th>
                        <th className="py-1 px-1">KLUB</th>
                        <th className="py-1 px-1 text-center">FORM</th>
                        <th className="py-1 px-1 text-center">SG</th>
                        <th className="py-1 px-1 text-right">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {miniLeagueStandings.map((r, idx) => {
                        const rc = clubMap.get(r.clubId);
                        return (
                          <tr
                            key={r.clubId}
                            className={
                              r.clubId === userClubId
                                ? 'bg-emerald-500/15 text-white font-bold'
                                : 'text-slate-300'
                            }
                          >
                            <td className="py-1.5 px-1 text-emerald-400">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-1 font-sans font-semibold text-white">
                              <div className="flex items-center gap-1.5">
                                {rc && <ClubBadge club={rc} size="xs" />}
                                <span className="truncate">{r.clubName}</span>
                              </div>
                            </td>
                            <td className="py-1.5 px-1 text-center">
                              <div className="inline-flex justify-center">
                                <ClubFormBadges
                                  clubId={r.clubId}
                                  fixtures={allFixtures}
                                  size="xs"
                                />
                              </div>
                            </td>
                            <td className="py-1.5 px-1 text-center">
                              {r.gd > 0 ? `+${r.gd}` : r.gd}
                            </td>
                            <td className="py-1.5 px-1 text-right font-bold text-amber-400">
                              {r.points}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Top Scorers Mini Leaderboard */}
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                  <div className="text-[10px] font-mono text-amber-400 mb-1.5">
                    ⚽ TOP SKOR EROPA SAAT INI
                  </div>
                  <div className="space-y-1 text-[11px] font-mono tabular-nums">
                    {topScorersMini.map(({ player, club }, idx) => (
                      <div
                        key={player.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="font-sans text-white truncate flex items-center gap-1.5">
                          <span className="font-mono text-slate-400">
                            {idx + 1}.
                          </span>
                          <ClubBadge club={club} size="xs" />
                          <span className="truncate">{player.name}</span>
                        </span>
                        <span className="font-bold text-emerald-400 shrink-0">
                          {player.stats.goals} Gol
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>


      {/* ==================== SELECTED PLAYER SHOWCASE & RADAR MODAL ==================== */}
      {selectedPlayer && (
        <div
          className="fixed inset-0 z-50 bg-black/88 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={() => setSelectedPlayer(null)}
        >
          <div
            className="w-full max-w-2xl bg-[#0A1324] border border-white/10 rounded-2xl p-4 sm:p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between border-b border-white/[0.08] pb-2.5 gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Profil Pemain · Rating Laga:
                </span>
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-mono text-xs font-bold">
                  {(liveRatings[selectedPlayer.id] ?? 6.8).toFixed(1)}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-emerald-300">
                  🦶 {getPlayerPreferredFoot(selectedPlayer).label}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-[11px] font-mono text-sky-300">
                  📏 {getPlayerHeightCmAndAerialBonus(selectedPlayer).heightCm} cm · Lompatan {getPlayerHeightCmAndAerialBonus(selectedPlayer).jumpingReach}
                </span>
              </div>
              <button
                type="button"
                aria-label="Tutup kartu pemain"
                onClick={() => setSelectedPlayer(null)}
                className="px-3 py-1 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-white cursor-pointer"
              >
                ✕ Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-7">
                <RF16PlayerCard
                  player={selectedPlayer}
                  club={
                    clubs.find((c) =>
                      c.players.some((p) => p.id === selectedPlayer.id)
                    ) || homeClub
                  }
                />
              </div>
              <div className="md:col-span-5">
                <RF16RadarChart player={selectedPlayer} size={210} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== QUICK LIVE SUBSTITUTION MODAL ==================== */}
      {subModalOpen && !fixture.played && (() => {
        const userSide: 'HOME' | 'AWAY' = userClub.id === homeClub.id ? 'HOME' : 'AWAY';
        const subsUsed = userSide === 'HOME' ? subCounts.home : subCounts.away;
        const onPitchPlayers =
          userSide === 'HOME'
            ? liveLineups.home.length === 11
              ? liveLineups.home
              : homeStarters
            : liveLineups.away.length === 11
              ? liveLineups.away
              : awayStarters;
        const onPitchIds = new Set(onPitchPlayers.map((p) => p.id));
        const subbedOutIds = new Set(
          liveEvents
            .filter((ev) => ev.type === 'SUB' && ev.teamId === userClub.id && ev.secondaryPlayerId)
            .map((ev) => ev.secondaryPlayerId as string)
        );
        const chosenOut = onPitchPlayers.find((p) => p.id === selectedSubOutId) || null;
        const benchPlayers = userClub.players
          .filter(
            (p) =>
              !onPitchIds.has(p.id) &&
              !subbedOutIds.has(p.id) &&
              (p.suspendedMatches ?? 0) <= 0
          )
          .sort((a, b) => {
            const wantGk = chosenOut?.position === 'GK';
            const aIsGk = a.position === 'GK';
            const bIsGk = b.position === 'GK';
            if (wantGk) {
              if (aIsGk !== bIsGk) return aIsGk ? -1 : 1;
            } else {
              if (aIsGk !== bIsGk) return aIsGk ? 1 : -1;
            }
            const aExact = chosenOut && a.position === chosenOut.position ? 1 : 0;
            const bExact = chosenOut && b.position === chosenOut.position ? 1 : 0;
            if (aExact !== bExact) return bExact - aExact;
            return b.overall2015 - a.overall2015;
          });
        return (
          <div
            data-testid="live-sub-modal"
            className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
            onClick={() => setSubModalOpen(false)}
          >
            <div
              className="w-full max-w-2xl bg-[#0A1324] border border-emerald-500/35 rounded-2xl p-4 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>🔄 Pergantian Pemain Langsung · {userClub.name}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px]">
                      {subsUsed}/5 Terpakai
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Pilih pemain di lapangan (kiri) lalu pilih pemain cadangan (kanan) untuk langsung memicu animasi pergantian di lapangan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSubModalOpen(false)}
                  className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                >
                  ✕ Tutup
                </button>
              </div>

              {subsUsed >= 5 ? (
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-center text-xs text-rose-300 font-semibold">
                  Jatah 5 pergantian pemain sudah habis untuk pertandingan ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[62vh] overflow-y-auto">
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold text-rose-400 uppercase px-1">
                      1. Pilih Pemain Keluar (OUT)
                    </div>
                    {onPitchPlayers.map((p) => {
                      const isSel = selectedSubOutId === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`sub-out-option-${p.id}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSelectedSubOutId(p.id);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                            isSel
                              ? 'bg-rose-500/20 border-rose-400 text-white'
                              : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono text-[10px] font-bold text-slate-400 w-5">
                              #{p.number}
                            </span>
                            <span className="px-1 py-0.5 rounded bg-slate-800 font-mono text-[9px] text-sky-300">
                              {p.position}
                            </span>
                            <span className="text-xs font-semibold truncate">
                              {p.name}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] text-amber-300 shrink-0">
                            OVR {p.overall2015} · {Math.round(p.condition)}%
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono font-bold text-emerald-400 uppercase px-1">
                      2. Pilih Pemain Masuk (IN) {chosenOut ? `untuk #${chosenOut.number}` : ''}
                    </div>
                    {benchPlayers.slice(0, 12).map((bp) => (
                      <button
                        key={bp.id}
                        type="button"
                        disabled={!chosenOut}
                        data-testid={`sub-in-option-${bp.id}`}
                        onClick={() => {
                          if (!chosenOut) return;
                          soundEngine.playUiClick(1.15);
                          pendingManualSubRef.current = {
                            side: userSide,
                            outPlayerId: chosenOut.id,
                            inPlayerId: bp.id,
                          };
                          setSubModalOpen(false);
                          setSelectedSubOutId(null);
                        }}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-left transition-colors ${
                          chosenOut
                            ? 'bg-slate-950/80 border-slate-800 hover:bg-emerald-500/20 hover:border-emerald-400 text-slate-200 cursor-pointer'
                            : 'bg-slate-950/40 border-slate-900 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] font-bold text-emerald-400 w-5">
                            #{bp.number}
                          </span>
                          <span className="px-1 py-0.5 rounded bg-slate-800 font-mono text-[9px] text-emerald-300">
                            {bp.position}
                          </span>
                          <span className="text-xs font-semibold truncate">
                            {bp.name}
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-emerald-300 shrink-0">
                          OVR {bp.overall2015} · {Math.round(bp.condition)}%
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {(() => {
        if (!replayFixtureId) return null;
        const targetFix =
          allFixtures.find((f) => f.id === replayFixtureId) ||
          (fixture.id === replayFixtureId ? fixture : null);
        if (!targetFix || !targetFix.played) return null;
        const rhc = clubMap.get(targetFix.homeClubId);
        const rac = clubMap.get(targetFix.awayClubId);
        if (!rhc || !rac) return null;
        return (
          <MatchReplayModal
            fixture={targetFix}
            homeClub={rhc}
            awayClub={rac}
            enableOptional3D={optional3DEnabled}
            onClose={() => setReplayFixtureId(null)}
          />
        );
      })()}
      </div>
    </div>
  );
}
