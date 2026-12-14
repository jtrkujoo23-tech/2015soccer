import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  FM_MASTER_GRID,
  FORMATIONS,
  getRoleCompatibilityMultiplier,
} from '../game/formations';
import {
  AerialActionKind,
  computeLeadPassTarget,
  computeSetPiecePositions,
  computeStoppageTimeMinutes,
  evaluateFlankCrossOpportunity,
  evaluateMagnusBezierFlight,
  evaluatePassOffside,
  evaluatePenaltyKickOutcome,
  getDisplayShortName,
  getPlayerHeightCmAndAerialBonus,
  getPlayerPreferredFoot,
  getStartersInOrder,
  pickCornerTaker,
  pickFreeKickTaker,
  pickPenaltyTaker,
  resolveAerialDuelOutcome,
  resolveAwayKitDisplayColors,
  resolveLive2DPossessionTeam,
  resolveMatchEligibleStarters,
  SetPieceKind,
} from '../game/rules';
import { Club, Fixture, Player } from '../game/types';
import {
  ClubBadge,
  LeagueLogo,
  RF16PlayerCard,
  RF16RadarChart,
} from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';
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

interface MatchReplayModalProps {
  fixture: Fixture;
  homeClub: Club;
  awayClub: Club;
  enableOptional3D?: boolean;
  onClose: () => void;
}

type ReplayWeatherMode = 'DAY_SUNNY' | 'UCL_NIGHT' | 'RAINY_STORM' | 'SNOW_WINTER';

interface PitchActor {
  id: string;
  player: Player;
  team: 'HOME' | 'AWAY';
  slotIndex: number;
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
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

interface ShotMapRecord {
  x: number;
  y: number;
  toX: number;
  toY: number;
  team: 'HOME' | 'AWAY';
  outcome: 'GOAL' | 'SAVE' | 'MISS' | 'WOODWORK' | 'BLOCKED';
  playerName?: string;
  minute: number;
  xg?: number;
}

export function MatchReplayModal({
  fixture,
  homeClub,
  awayClub,
  enableOptional3D,
  onClose,
}: MatchReplayModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actorsRef = useRef<PitchActor[]>([]);
  const resetReplayEngineRef = useRef<((targetMin: number) => void) | null>(null);

  const maxMinute = useMemo(() => {
    const highestEv = fixture.events.reduce(
      (max, ev) => Math.max(max, ev.minute),
      90
    );
    return highestEv > 90 ? 120 : 90;
  }, [fixture.events]);

  const sortedEvents = useMemo(
    () => [...fixture.events].sort((a, b) => a.minute - b.minute),
    [fixture.events]
  );

  // Start at 0' Kick-Off just like the Main Match (MatchPitch2D)
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [replaySpeed, setReplaySpeed] = useState<1 | 2 | 4 | 8>(1);
  const [currentMinute, setCurrentMinute] = useState<number>(0);
  const [weatherMode, setWeatherMode] = useState<ReplayWeatherMode>(
    fixture.competition.startsWith('UCL') ? 'UCL_NIGHT' : 'DAY_SUNNY'
  );
  const [showPassVectors, setShowPassVectors] = useState<boolean>(true);
  const [showTacticalMesh, setShowTacticalMesh] = useState<boolean>(false);
  const [showHeatmapOverlay, setShowHeatmapOverlay] = useState<boolean>(false);
  const [showPassingMapOverlay, setShowPassingMapOverlay] = useState<boolean>(false);
  const [showShotMapOverlay, setShowShotMapOverlay] = useState<boolean>(false);
  const [rightPanelTab, setRightPanelTab] = useState<'EVENTS' | 'LINEUPS'>(
    'EVENTS'
  );
  const [selectedProfile, setSelectedProfile] = useState<{
    player: Player;
    club: Club;
  } | null>(null);
  const [activeEventBanner, setActiveEventBanner] = useState<string>(
    `1' ⚽ KICK-OFF! ${homeClub.name} vs ${awayClub.name} (${fixture.stageLabel})`
  );

  const minuteRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(isPlaying);
  isPlayingRef.current = isPlaying;
  const speedRef = useRef<1 | 2 | 4 | 8>(replaySpeed);
  speedRef.current = replaySpeed;
  const weatherRef = useRef<ReplayWeatherMode>(weatherMode);
  weatherRef.current = weatherMode;
  const showPassVectorsRef = useRef<boolean>(showPassVectors);
  showPassVectorsRef.current = showPassVectors;
  const showTacticalMeshRef = useRef<boolean>(showTacticalMesh);
  showTacticalMeshRef.current = showTacticalMesh;
  const showHeatmapRef = useRef<boolean>(showHeatmapOverlay);
  showHeatmapRef.current = showHeatmapOverlay;
  const showPassingMapRef = useRef<boolean>(showPassingMapOverlay);
  showPassingMapRef.current = showPassingMapOverlay;
  const showShotMapRef = useRef<boolean>(showShotMapOverlay);
  showShotMapRef.current = showShotMapOverlay;

  // Unified 2D Classic <-> 3D Stadium Replay Camera & FM Highlight Director State (Persisted; Default 2D, 3D Optional)
  const initial3DPrefs = useMemo(() => loadMatch3DPreferences(), []);
  const optional3DEnabled =
    typeof enableOptional3D === 'boolean'
      ? enableOptional3D
      : Boolean(initial3DPrefs.enableOptional3D);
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
  const manual3DTriggersRef = useRef({
    walkoutTimer: 0,
    varTimer: 0,
    trophyActive: false,
  });

  const live3DSnapshotRef = useRef<Live3DMatchSnapshot>({
    minute: 0,
    homeScore: 0,
    awayScore: 0,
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

  const awayKitInfo = useMemo(
    () => resolveAwayKitDisplayColors(homeClub, awayClub),
    [homeClub, awayClub]
  );

  const homeStarters = useMemo(() => getStartersInOrder(homeClub), [homeClub]);
  const awayStarters = useMemo(() => getStartersInOrder(awayClub), [awayClub]);

  const findPlayerAndClub = (playerId?: string, fallbackTeamId?: string) => {
    if (playerId) {
      const hp = homeClub.players.find((p) => p.id === playerId);
      if (hp) return { player: hp, club: homeClub };
      const ap = awayClub.players.find((p) => p.id === playerId);
      if (ap) return { player: ap, club: awayClub };
    }
    if (fallbackTeamId === awayClub.id && awayClub.players[0]) {
      return { player: awayClub.players[0], club: awayClub };
    }
    if (homeClub.players[0]) {
      return { player: homeClub.players[0], club: homeClub };
    }
    return null;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        if (selectedProfile) {
          setSelectedProfile(null);
        } else {
          onClose();
        }
      } else if (e.key === ' ') {
        e.stopPropagation();
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose, selectedProfile]);

  // Dynamic score up to currentMinute
  const liveScore = useMemo(() => {
    let h = 0;
    let a = 0;
    for (const ev of sortedEvents) {
      if (ev.minute <= currentMinute + 0.05) {
        if (ev.type === 'GOAL') {
          if (ev.teamId === homeClub.id) h++;
          else if (ev.teamId === awayClub.id) a++;
        } else if (ev.type === 'OWN_GOAL') {
          if (ev.teamId === homeClub.id) a++;
          else if (ev.teamId === awayClub.id) h++;
        }
      }
    }
    if (currentMinute >= maxMinute - 0.2) {
      return { home: fixture.homeGoals, away: fixture.awayGoals };
    }
    return { home: h, away: a };
  }, [
    sortedEvents,
    currentMinute,
    maxMinute,
    homeClub.id,
    awayClub.id,
    fixture.homeGoals,
    fixture.awayGoals,
  ]);

  const jumpToMinute = (targetMin: number, autoPlay = true) => {
    const clamped = Math.max(0, Math.min(maxMinute, targetMin));
    minuteRef.current = clamped;
    setCurrentMinute(clamped);
    if (resetReplayEngineRef.current) {
      resetReplayEngineRef.current(clamped);
    }
    if (autoPlay) {
      isPlayingRef.current = true;
      setIsPlaying(true);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const normX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const normY = (e.clientY - rect.top) / Math.max(1, rect.height);

    const padX = 0.032;
    const topPad = 0.058;
    const bottomPad = 0.082;
    const px = (normX - padX) / (1 - padX * 2);
    const py = (normY - topPad) / (1 - topPad - bottomPad);

    let closest: PitchActor | null = null;
    let minDist = 0.065;
    for (const a of actorsRef.current) {
      if (a.sentOff) continue;
      const d = Math.hypot(a.x - px, a.y - py);
      if (d < minDist) {
        minDist = d;
        closest = a;
      }
    }
    if (closest) {
      soundEngine.playUiClick();
      setSelectedProfile({
        player: closest.player,
        club: closest.team === 'HOME' ? homeClub : awayClub,
      });
    }
  };

  // ==================== EXACT MATCHPITCH2D 2.5D PHYSICS, TACTICAL & RENDERING ENGINE ====================
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const PARTICLE_CAP = 54;
    const particles: PooledParticle[] = Array.from(
      { length: PARTICLE_CAP },
      () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 0.5,
        color: '#ffffff',
        size: 3,
      })
    );

    const TRAIL_CAP = 14;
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
      speed = 110
    ) => {
      let spawned = 0;
      for (let i = 0; i < PARTICLE_CAP && spawned < count; i++) {
        const p = particles[i];
        if (p.active) continue;
        const angle = (Math.PI * 2 * spawned) / count + Math.random() * 0.4;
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
        spawned++;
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
      const hc = homeClub;
      const ac = awayClub;
      const homeSlots = FORMATIONS[hc.tactics.formation] || FORMATIONS['4-3-3'];
      const awaySlots = FORMATIONS[ac.tactics.formation] || FORMATIONS['4-3-3'];
      const hStarters = resolveMatchEligibleStarters(hc);
      const aStarters = resolveMatchEligibleStarters(ac);

      const list: PitchActor[] = [];
      hStarters.forEach((p, idx) => {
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
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          goalsScored: 0,
          yellowCards: 0,
          sentOff: false,
          isCaptain: hc.tactics.captainId
            ? p.id === hc.tactics.captainId
            : idx === 2,
        });
      });

      aStarters.forEach((p, idx) => {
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
          slideTackleTimer: 0,
          knockedDownTimer: 0,
          goalsScored: 0,
          yellowCards: 0,
          sentOff: false,
          isCaptain: ac.tactics.captainId
            ? p.id === ac.tactics.captainId
            : idx === 2,
        });
      });
      return list;
    };

    let actors = buildActors();
    actorsRef.current = actors;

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

      officials.fourthBoard = {
        timer: 3.6,
        outNum: activeSubAnim.outNum,
        inNum: activeSubAnim.inNum,
        stoppageMin: 0,
        clubShort: params.club.shortName,
      };
    };

    // Simulation-Clock Rolling 3D Goal Replay Buffer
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
            gkPunchTimer: 0,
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
      shotOutcome: 'NONE' as
        | 'NONE'
        | 'GOAL'
        | 'SAVE'
        | 'MISS'
        | 'WOODWORK'
        | 'OWN_GOAL',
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
    let netRippleLeft = 0;
    let netRippleRight = 0;
    let netImpactYLeft = 0.5;
    let netImpactYRight = 0.5;
    let simMinuteFloat = minuteRef.current;
    let lastUiSyncTime = 0;
    let actionCooldown = 0.28;
    let hitstopTimer = 0;
    let trauma = 0;
    let halfTimeTriggered = simMinuteFloat >= 45;
    let callout = { text: '', x: 0.5, y: 0.4, timer: 0, color: '#10B981' };
    const triggeredEventKeys = new Set<string>();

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
    const spawnTurfMark = (
      x: number,
      y: number,
      angle: number,
      isKneeSlide = false
    ) => {
      const tm = turfMarks[turfMarkIdx];
      turfMarkIdx = (turfMarkIdx + 1) % TURF_MARK_CAP;
      tm.x = x;
      tm.y = y;
      tm.angle = angle;
      tm.alpha = isKneeSlide ? 0.75 : 0.55;
      tm.isKneeSlide = isKneeSlide;
    };

    const heatmapGrid = new Float32Array(12 * 8);
    const homePassPairs = new Float32Array(11 * 11);
    const awayPassPairs = new Float32Array(11 * 11);
    const shotRecords: ShotMapRecord[] = [];

    const resetActorsForKickoff = (kickoffTeam: 'HOME' | 'AWAY') => {
      for (const a of actors) {
        if (a.slotIndex === 0) {
          a.x = a.team === 'HOME' ? 0.042 : 0.958;
          a.y = 0.5;
        } else {
          a.x =
            a.team === 'HOME'
              ? Math.min(0.47, Math.max(0.11, a.baseX * 0.72 + 0.04))
              : Math.max(
                  0.53,
                  Math.min(0.89, 1 - ((1 - a.baseX) * 0.72 + 0.04))
                );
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
        actors.find(
          (a) => a.team === kickoffTeam && a.slotIndex === 9 && !a.sentOff
        ) ||
        actors.find(
          (a) => a.team === kickoffTeam && a.slotIndex > 0 && !a.sentOff
        ) ||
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

    const syncEventsUpToMinute = (targetMin: number) => {
      actors = buildActors();
      actorsRef.current = actors;
      triggeredEventKeys.clear();
      halfTimeTriggered = targetMin >= 45;
      for (let i = 0; i < sortedEvents.length; i++) {
        const ev = sortedEvents[i];
        const evKey = `${i}:${ev.minute}:${ev.type}:${ev.playerId}`;
        if (ev.minute < targetMin - 0.1) {
          triggeredEventKeys.add(evKey);
          if (ev.type === 'SUB' && ev.playerId && ev.secondaryPlayerId) {
            const club = ev.teamId === homeClub.id ? homeClub : awayClub;
            const inP = club.players.find((p) => p.id === ev.playerId);
            const targetActor = actors.find(
              (a) => a.id === ev.secondaryPlayerId
            );
            if (inP && targetActor) {
              targetActor.id = inP.id;
              targetActor.player = cloneActorPlayer(inP);
            }
          } else if (ev.type === 'GOAL') {
            const sc = actors.find((a) => a.id === ev.playerId);
            if (sc) sc.goalsScored++;
          } else if (ev.type === 'YELLOW') {
            const yc = actors.find((a) => a.id === ev.playerId);
            if (yc) yc.yellowCards++;
          } else if (ev.type === 'RED') {
            const rc = actors.find((a) => a.id === ev.playerId);
            if (rc) rc.sentOff = true;
          }
        }
      }
      resetActorsForKickoff('HOME');
      ball.goalResetTimer = 0;
      activeSubAnim.active = false;
      liveGoalReplayBuffer.length = 0;
      frozenGoalReplayBuffer = [];
      goalReplayFrozen = false;
      goalReplayRecElapsed = 0;
      simPlayClockSec = 0;
      lastReplayRecClock = -1;
      simMinuteFloat = targetMin;
    };

    resetReplayEngineRef.current = syncEventsUpToMinute;
    resetActorsForKickoff('HOME');

    const initiateSetPiece = (
      kind: SetPieceKind,
      attTeam: 'HOME' | 'AWAY',
      bx: number,
      by: number
    ) => {
      const hc = homeClub;
      const ac = awayClub;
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
          (a) =>
            a.team === attTeam &&
            a.slotIndex === layout.kickerSlotIndex &&
            !a.sentOff
        ) ||
        actors.find(
          (a) => a.team === attTeam && a.slotIndex === 9 && !a.sentOff
        ) ||
        actors.find((a) => a.team === attTeam && !a.sentOff)!;

      setPiece.active = true;
      setPiece.kind = kind;
      setPiece.attTeam = attTeam;
      setPiece.phase = 'SETUP';
      setPiece.timer = kind === 'PENALTY' ? 0.18 : 0.45;
      setPiece.ballX = bx;
      setPiece.ballY = by;
      setPiece.kickerId = kickerActor.id;

      // Clear lingering aerial jump / GK dive state before set-piece setup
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
      if (by < 0.5)
        officials.linesmanTop.flagTimer =
          kind === 'OFFSIDE' || kind === 'THROW_IN' ? 1.5 : 1.1;
      else
        officials.linesmanBottom.flagTimer =
          kind === 'OFFSIDE' || kind === 'THROW_IN' ? 1.5 : 1.1;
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
        setActiveEventBanner(
          `${minNow}' ${label} (${attClub.shortName}) — ${kickerActor.player.name} bersiap mengambil ${kind === 'THROW_IN' ? 'lemparan ke dalam' : kind === 'GOAL_KICK' ? 'tendangan gawang' : 'bola mati'}!`
        );
      }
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

    let frameId = 0;
    let timerId = 0;
    let lastTime = performance.now();

    const tick = () => {
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      const wallDt = Math.min(Math.max(rawDt, 0), 0.08);
      lastTime = now;

      const hc = homeClub;
      const ac = awayClub;
      const activePlay = isPlayingRef.current;
      const speedMult = speedRef.current;
      const curMinuteInt = Math.floor(simMinuteFloat);

      // Update dynamic formation & 20-Position Master Grid slots or Set Piece positions (100% MatchPitch2D parity)
      const homeSlots = FORMATIONS[hc.tactics.formation] || FORMATIONS['4-3-3'];
      const awaySlots = FORMATIONS[ac.tactics.formation] || FORMATIONS['4-3-3'];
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

      actors.forEach((a) => {
        if (a.team === 'HOME') {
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
            const masterSlot = a.player.assignedSlot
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
            const masterSlot = a.player.assignedSlot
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
        officials.fourthBoard.timer = Math.max(
          0.05,
          activeSubAnim.duration - activeSubAnim.elapsed
        );
        if (activeSubAnim.elapsed >= activeSubAnim.duration) {
          activeSubAnim.active = false;
          officials.fourthBoard.timer = 0;
        }
      } else if (officials.fourthBoard.timer > 0) {
        officials.fourthBoard.timer = Math.max(
          0,
          officials.fourthBoard.timer - dt
        );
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
        if (a.slideTackleTimer > 0)
          a.slideTackleTimer = Math.max(0, a.slideTackleTimer - dt);
        if (a.knockedDownTimer > 0)
          a.knockedDownTimer = Math.max(0, a.knockedDownTimer - dt);
        a.scaleX += (1 - a.scaleX) * Math.min(1, dt * 12);
        a.scaleY += (1 - a.scaleY) * Math.min(1, dt * 12);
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

      if (hitstopTimer > 0) {
        hitstopTimer = Math.max(0, hitstopTimer - dt);
      } else if (activePlay && simMinuteFloat < maxMinute) {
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
        minuteRef.current = simMinuteFloat;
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

        if (simMinuteFloat >= maxMinute) {
          isPlayingRef.current = false;
          setIsPlaying(false);
          setCurrentMinute(maxMinute);
          officials.referee.whistleTimer = 1.2;
          soundEngine.playWhistle(true);
          setActiveEventBanner(
            `🏁 FULL TIME (${maxMinute}'): ${hc.shortName} ${fixture.homeGoals} - ${fixture.awayGoals} ${ac.shortName}`
          );
        } else if (now - lastUiSyncTime > 220) {
          lastUiSyncTime = now;
          setCurrentMinute(Number(simMinuteFloat.toFixed(1)));
        }

        // Trigger Half-Time Kick-Off Reset at 45' (identical to MatchPitch2D)
        if (simMinuteFloat >= 45 && !halfTimeTriggered) {
          halfTimeTriggered = true;
          resetActorsForKickoff('AWAY');
          officials.referee.whistleTimer = 0.9;
          soundEngine.playWhistle(false);
          callout = {
            text: `🔔 BABAK KEDUA · KICK-OFF ${ac.shortName}!`,
            x: 0.5,
            y: 0.3,
            timer: 1.5,
            color: '#FACC15',
          };
          setActiveEventBanner(
            `45' 🔔 BABAK KEDUA DIMULAI! Kick-off ${ac.shortName}`
          );
        }

        // Trigger Recorded Match Events at their exact timestamp without interrupting active shots or goal celebrations/replays!
        if (ball.goalResetTimer <= 0 && !ball.shotActive) {
        for (let evIdx = 0; evIdx < sortedEvents.length; evIdx++) {
          const ev = sortedEvents[evIdx];
          const evKey = `${evIdx}:${ev.minute}:${ev.type}:${ev.playerId}`;
          if (triggeredEventKeys.has(evKey)) continue;
          if (simMinuteFloat >= ev.minute - 0.12) {
            triggeredEventKeys.add(evKey);
            const isHomeEv = ev.teamId === hc.id;

            if (ev.type === 'GOAL' || ev.type === 'OWN_GOAL') {
              const isOwnGoal = ev.type === 'OWN_GOAL';
              const scoringTeam: 'HOME' | 'AWAY' = isOwnGoal
                ? isHomeEv
                  ? 'AWAY'
                  : 'HOME'
                : isHomeEv
                  ? 'HOME'
                  : 'AWAY';
              const scoringHome = scoringTeam === 'HOME';
              const shooter =
                actors.find((a) => a.id === ev.playerId && !a.sentOff) ||
                actors.find(
                  (a) =>
                    a.team === scoringTeam && a.slotIndex === 9 && !a.sentOff
                ) ||
                actors.find(
                  (a) => a.team === scoringTeam && a.slotIndex > 0 && !a.sentOff
                ) ||
                actors[9];

              // Ensure shooter is in natural striking range and launch a real MatchPitch2D Magnus shot into the net!
              setPiece.active = false;
              ball.goalResetTimer = 0;
              ball.offsidePending = null;
              ball.throwInPending = null;
              shooter.x = scoringHome
                ? Math.max(0.76, Math.min(0.88, shooter.x))
                : Math.min(0.24, Math.max(0.12, shooter.x));
              shooter.y = Math.max(0.3, Math.min(0.7, shooter.y));
              shooter.scaleX = 1.28;
              shooter.scaleY = 0.78;
              soundEngine.playKick(true);

              const cornerY =
                0.5 + (ev.minute % 2 === 0 ? 1 : -1) * 0.044;
              ball.fromX = shooter.x;
              ball.fromY = shooter.y;
              ball.x = shooter.x;
              ball.y = shooter.y;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = 0.42;
              ball.curveMag = (Math.random() - 0.5) * 0.055;
              ball.peakZ = 0.34;
              ball.multiBounce = false;
              ball.shotActive = true;
              ball.isSetPieceShot = false;
              ball.shotKind = 'NORMAL';
              ball.shotShooterId = shooter.id;
              ball.shotAttTeam = scoringTeam;
              ball.shotMinute = ev.minute;
              ball.carrierId = null;
              ball.shotOutcome = isOwnGoal ? 'OWN_GOAL' : 'GOAL';
              ball.targetX = scoringHome ? 1.006 : -0.006;
              ball.targetY = cornerY;
              ball.lastPasserId = ev.secondaryPlayerId || '';
              ball.lastPasserName = ev.secondaryPlayerName || '';
              ball.lastPassTeam = scoringTeam;
              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = ball.curveMag;
              ball.passColor = '#10B981';
              ball.passLineTimer = 0.48;
              break;
            } else if (ev.type === 'SUB') {
              const club = isHomeEv ? hc : ac;
              const inP = club.players.find((p) => p.id === ev.playerId);
              const targetActor = actors.find(
                (a) => a.id === ev.secondaryPlayerId
              );
              if (inP && targetActor) {
                const outPlayerSnap = cloneActorPlayer(targetActor.player);
                const outStartX = targetActor.x;
                const outStartY = targetActor.y;
                const inTargetX = targetActor.baseX;
                const inTargetY = targetActor.baseY;
                const incomingClone = cloneActorPlayer(inP);
                incomingClone.assignedSlot = targetActor.player.assignedSlot;
                if (ball.carrierId === targetActor.id) {
                  ball.carrierId = incomingClone.id;
                }
                targetActor.id = incomingClone.id;
                targetActor.player = incomingClone;
                targetActor.flashTimer = 0.65;
                targetActor.x = inTargetX;
                targetActor.y = inTargetY;
                startSubstitutionAnimation({
                  team: isHomeEv ? 'HOME' : 'AWAY',
                  club,
                  primaryColor: isHomeEv ? hc.primaryColor : awayKitInfo.primary,
                  secondaryColor: isHomeEv ? hc.secondaryColor : awayKitInfo.secondary,
                  outPlayer: outPlayerSnap,
                  inPlayer: incomingClone,
                  outStartX,
                  outStartY,
                  inTargetX,
                  inTargetY,
                });
              }
              setActiveEventBanner(`${ev.minute}' · ${ev.description}`);
              callout = {
                text: `🔄 SUB: ${getDisplayShortName(ev.playerName)} IN`,
                x: 0.5,
                y: 0.24,
                timer: 1.45,
                color: '#38BDF8',
              };
            } else if (ev.type === 'YELLOW' || ev.type === 'RED') {
              const carded =
                actors.find((a) => a.id === ev.playerId && !a.sentOff) ||
                actors.find(
                  (a) =>
                    a.team === (isHomeEv ? 'HOME' : 'AWAY') &&
                    a.slotIndex > 0 &&
                    !a.sentOff
                );
              if (carded) {
                carded.slideTackleTimer = 0.45;
                spawnTurfMark(carded.x, carded.y, carded.angle, false);
                if (ev.type === 'RED') {
                  carded.yellowCards = 2;
                  carded.sentOff = true;
                } else {
                  carded.yellowCards++;
                }
                callout = {
                  text:
                    ev.type === 'RED'
                      ? `🟥 KARTU MERAH! ${getDisplayShortName(carded.player.name)}`
                      : `🟨 KARTU KUNING! ${getDisplayShortName(carded.player.name)}`,
                  x: carded.x,
                  y: Math.max(0.12, carded.y - 0.08),
                  timer: 1.5,
                  color: ev.type === 'RED' ? '#EF4444' : '#FACC15',
                };
                if (!ball.shotActive && ball.goalResetTimer <= 0) {
                  initiateSetPiece(
                    'FREE_KICK',
                    isHomeEv ? 'AWAY' : 'HOME',
                    carded.x,
                    carded.y
                  );
                }
              }
              setActiveEventBanner(`${ev.minute}' · ${ev.description}`);
            } else {
              setActiveEventBanner(`${ev.minute}' · ${ev.description}`);
            }
          }
        }
        }

        // Real-time player stamina drain
        for (const a of actors) {
          if (a.sentOff) continue;
          const gkScale = a.slotIndex === 0 ? 0.25 : 1.0;
          a.player.condition = Math.max(
            42,
            a.player.condition - minuteStep * 0.35 * gkScale
          );
        }

        const carrier = actors.find(
          (a) => a.id === ball.carrierId && !a.sentOff
        );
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
        }

        // Accumulate live 12x8 Heatmap Grid
        const hCol = Math.max(0, Math.min(11, Math.floor(ball.x * 12)));
        const hRow = Math.max(0, Math.min(7, Math.floor(ball.y * 8)));
        heatmapGrid[hRow * 12 + hCol] = Math.min(
          100,
          heatmapGrid[hRow * 12 + hCol] + simDt * 14
        );

        // Update Main Referee & 2 Touchline Linesmen smoothly (100% MatchPitch2D parity)
        const refDiagOffsetX = ball.x > 0.5 ? -0.115 : 0.115;
        const refDiagOffsetY = ball.y > 0.5 ? -0.135 : 0.135;
        const refTx = Math.max(0.12, Math.min(0.88, ball.x + refDiagOffsetX));
        const refTy = Math.max(0.14, Math.min(0.86, ball.y + refDiagOffsetY));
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

        const awayOutfieldX = actors
          .filter((a) => a.team === 'AWAY' && a.slotIndex > 0)
          .map((a) => a.x)
          .sort((a, b) => b - a);
        const topTargetX = Math.max(
          0.5,
          Math.min(0.95, awayOutfieldX[0] ?? 0.75)
        );
        officials.linesmanTop.vx =
          (topTargetX - officials.linesmanTop.x) * 5;
        officials.linesmanTop.x += officials.linesmanTop.vx * simDt;
        officials.linesmanTop.runPhase +=
          simDt * (2 + Math.abs(officials.linesmanTop.vx) * 75);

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
          // 2. Handle Set Piece Setup & Execution (Corner, Free Kick, Goal Kick, Throw-In, Offside)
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
              actors.find(
                (a) =>
                  a.team === setPiece.attTeam &&
                  a.slotIndex === 9 &&
                  !a.sentOff
              ) ||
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
              const targetMate =
                actors.find(
                  (a) =>
                    a.team === setPiece.attTeam &&
                    a.slotIndex === 8 &&
                    !a.sentOff
                ) ||
                actors.find(
                  (a) =>
                    a.team === setPiece.attTeam &&
                    a.slotIndex === 2 &&
                    !a.sentOff
                ) ||
                kicker;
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
              ball.peakZ = 0.36;
              ball.multiBounce = true;
              ball.isLeadPass = false;
              ball.isAerialCross = false;
              ball.inFlight = true;
              ball.flightProgress = 0;
              ball.flightDuration = 0.38;
              ball.carrierId = targetMate.id;
              ball.carryTouchesLeft = 2;
              actionCooldown = 0.08;
              ball.passFromX = ball.fromX;
              ball.passFromY = ball.fromY;
              ball.passToX = ball.targetX;
              ball.passToY = ball.targetY;
              ball.passCurveMag = ball.curveMag;
              ball.passColor = '#10B981';
              ball.passLineTimer = 0.5;
            } else if (
              setPiece.kind === 'THROW_IN' ||
              setPiece.kind === 'OFFSIDE'
            ) {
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
            } else if (setPiece.kind === 'CORNER') {
              const aerialTarget =
                actors.find(
                  (a) =>
                    a.team === setPiece.attTeam &&
                    a.slotIndex === 9 &&
                    !a.sentOff
                ) ||
                actors.find(
                  (a) =>
                    a.team === setPiece.attTeam &&
                    a.slotIndex === 2 &&
                    !a.sentOff
                ) ||
                kicker;
              const defCandidates = actors.filter(
                (a) =>
                  a.team !== setPiece.attTeam && a.slotIndex > 0 && !a.sentOff
              );
              const markerDef =
                defCandidates.reduce((best, d) =>
                  Math.hypot(d.x - aerialTarget.x, d.y - aerialTarget.y) <
                  Math.hypot(best.x - aerialTarget.x, best.y - aerialTarget.y)
                    ? d
                    : best
                , defCandidates[0]) || oppGk;

              const isTopCorner = setPiece.ballY < 0.5;
              ball.lastPasserId = kicker.player.id;
              ball.lastPasserName = kicker.player.name;
              ball.lastPassTeam = setPiece.attTeam;
              ball.isSetPieceShot = false;
              ball.fromX = setPiece.ballX;
              ball.fromY = setPiece.ballY;
              ball.targetX = isHome ? 0.905 : 0.095;
              ball.targetY = 0.5 + (Math.random() - 0.5) * 0.12;
              ball.curveMag =
                (isTopCorner ? 1 : -1) * (isHome ? 0.075 : -0.075);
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
            } else {
              // FREE_KICK or PENALTY
              const fkGoalX = isHome ? 0.96 : 0.04;
              const fkDistToGoal = Math.hypot(
                fkGoalX - setPiece.ballX,
                (0.5 - setPiece.ballY) * 0.72
              );
              if (fkDistToGoal > 0.34) {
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
              } else {
                const cornerY =
                  0.5 + (Math.random() > 0.5 ? 1 : -1) * 0.048;
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = true;
                ball.fromX = setPiece.ballX;
                ball.fromY = setPiece.ballY;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = 0.36;
                ball.curveMag = (setPiece.ballY < 0.5 ? 1 : -1) * 0.058;
                ball.peakZ = 0.42;
                ball.multiBounce = false;
                ball.shotActive = true;
                ball.shotShooterId = kicker.id;
                ball.shotAttTeam = setPiece.attTeam;
                ball.shotMinute = minuteInt;
                ball.carrierId = null;
                ball.shotOutcome = 'SAVE';
                ball.targetX = oppGk.x;
                ball.targetY = cornerY;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor = '#F59E0B';
                ball.passLineTimer = 0.52;
              }
            }
          }
        } else if (ball.inFlight) {
          // 3. Evaluate 2.5D Quadratic Bézier Flight with Magnus Swerve & Multi-Bounce (100% MatchPitch2D parity)
          ball.flightProgress = Math.min(
            1,
            ball.flightProgress + simDt / Math.max(0.12, ball.flightDuration)
          );

          if (
            ball.offsidePending &&
            ball.flightProgress >= ball.offsidePending.triggerAt
          ) {
            const pending = ball.offsidePending;
            ball.offsidePending = null;
            ball.inFlight = false;
            ball.shotActive = false;
            ball.isLeadPass = false;
            ball.lastPasserId = '';
            ball.lastPasserName = '';
            offsideFlash = {
              active: true,
              lineX: pending.offsideLineX,
              timer: 1.55,
            };
            const minOff = Math.max(
              1,
              Math.min(120, Math.round(simMinuteFloat))
            );
            setActiveEventBanner(
              `${minOff}' 🚩 OFFSIDE! ${pending.attackerName} (${pending.attShort}) berdiri lebih depan dari bek terakhir ${pending.defShort} saat umpan terobosan dilepaskan.`
            );
            initiateSetPiece(
              'OFFSIDE',
              pending.defTeam,
              Math.max(0.1, Math.min(0.9, pending.x)),
              Math.max(0.14, Math.min(0.86, pending.y))
            );
          }

          if (
            !ball.shotActive &&
            !ball.throwInPending &&
            carrier &&
            ball.flightProgress < 0.75
          ) {
            ball.targetX +=
              (carrier.x - ball.targetX) * Math.min(1, simDt * 4.5);
            ball.targetY +=
              (carrier.y - ball.targetY) * Math.min(1, simDt * 4.5);
          }

          if (
            !ball.shotActive &&
            ball.isAerialCross &&
            carrier &&
            ball.flightProgress > 0.42
          ) {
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

          if (sample.bounced && Math.random() < 0.45) {
            spawnParticles(
              ball.x * canvas.width,
              ball.y * canvas.height,
              3,
              weatherRef.current === 'RAINY_STORM'
                ? '#7DD3FC'
                : weatherRef.current === 'SNOW_WINTER'
                  ? '#F8FAFC'
                  : '#4ADE80',
              45
            );
          }

          // Real-time trajectory pass interception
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
            const interceptor = actors.find(
              (d) =>
                d.team !== ball.lastPassTeam &&
                d.slotIndex > 0 &&
                !d.sentOff &&
                Math.hypot(d.x - ball.x, d.y - ball.y) < 0.022
            );
            if (interceptor && Math.random() < 0.26) {
              trajectoryStopped = true;
              ball.inFlight = false;
              ball.z = 0;
              ball.carrierId = interceptor.id;
              ball.lastTouchTeam = interceptor.team;
              ball.lastPassTeam = interceptor.team;
              ball.carryTouchesLeft = 2;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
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

              if (
                ball.shotOutcome === 'GOAL' ||
                ball.shotOutcome === 'OWN_GOAL'
              ) {
                const isOwnGoal = ball.shotOutcome === 'OWN_GOAL';
                if (isHome) {
                  netRippleRight = 1.0;
                  netImpactYRight = ball.y;
                } else {
                  netRippleLeft = 1.0;
                  netImpactYLeft = ball.y;
                }
                if (!isOwnGoal) {
                  shooter.goalsScored++;
                }

                spawnTurfMark(
                  isHome ? 0.89 : 0.11,
                  shooter.y < 0.5 ? 0.16 : 0.84,
                  shooter.angle,
                  true
                );

                const assistText = ball.lastPasserName
                  ? ` (Assist: ${ball.lastPasserName})`
                  : '';
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;

                setActiveEventBanner(
                  `${minuteInt}' ⚽ GOOOL ${attClub.shortName}! ${shooter.player.name}${assistText} menjebol gawang ${defClub.shortName}!`
                );

                callout = {
                  text: isOwnGoal
                    ? `⚽ OWN GOAL! ${attClub.shortName}`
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
                        (minuteInt + (shooter.player.number || 0)) %
                          ALL_GOAL_CELEBRATION_STYLES.length
                      ];
                ball.lastGoalScorerId = shooter.id;
                ball.lastGoalScorerName = isOwnGoal
                  ? `${shooter.player.name} (OG)`
                  : shooter.player.name;
                ball.lastGoalScorerNumber =
                  shooter.player.number || shooter.slotIndex + 1;
                ball.lastGoalMinute = minuteInt;
                ball.lastGoalBadge = isOwnGoal ? '⚽ OWN GOAL!' : '⚽ GOOOL!';
                const kickOffTeam = isHome ? 'AWAY' : 'HOME';
                const kickOffSt = actors.find(
                  (a) =>
                    a.team === kickOffTeam && a.slotIndex === 9 && !a.sentOff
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

                const saveRoll = Math.random();
                if (saveRoll < 0.35) {
                  const cornerY = ball.y < 0.5 ? 0.02 : 0.98;
                  const cornerX = isHome ? 0.99 : 0.01;
                  initiateSetPiece(
                    'CORNER',
                    ball.shotAttTeam,
                    cornerX,
                    cornerY
                  );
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
                  setActiveEventBanner(
                    `${minuteInt}' 🧤 TERBANG MENEPIS! ${oppGk.player.name} melayang di udara menggagalkan ${finishKind === 'HEADER' ? 'sundulan tajam' : finishKind === 'VOLLEY' ? 'tendangan voli' : 'tembakan keras'} ${shooter.player.name}!`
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
                soundEngine.playPostClang();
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
                setActiveEventBanner(
                  `${minuteInt}' ⚠️ CLANG! TIANG GAWANG! Tembakan ${shooter.player.name} (${attClub.shortName}) menghantam mistar gawang!`
                );
                callout = {
                  text: `🔔 CLANG! TIANG GAWANG!`,
                  x: isHome ? 0.92 : 0.08,
                  y: 0.3,
                  timer: 1.35,
                  color: '#FACC15',
                };
              } else {
                ball.lastPasserId = '';
                ball.lastPasserName = '';
                ball.isSetPieceShot = false;
                trauma = 0.18;
                const defTeam = isHome ? 'AWAY' : 'HOME';
                const gkKickX = isHome ? 0.945 : 0.055;
                setActiveEventBanner(
                  `${minuteInt}' 💨 MELEBAR! Tembakan ${shooter.player.name} (${attClub.shortName}) keluar garis gawang — Tendangan Gawang untuk ${defClub.shortName}.`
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
              ball.isAerialCross = false;
              const isHome = carrier.team === 'HOME';
              const attClub = isHome ? hc : ac;
              const defClub = isHome ? ac : hc;
              const oppGk = actors.find(
                (a) => a.team !== carrier.team && a.slotIndex === 0
              )!;
              const marker =
                actors.find(
                  (a) => a.id === ball.aerialMarkerId && !a.sentOff
                ) ||
                actors.find(
                  (a) =>
                    a.team !== carrier.team && a.slotIndex === 2 && !a.sentOff
                )!;
              const minuteInt = Math.max(
                1,
                Math.min(120, Math.round(simMinuteFloat))
              );

              const attAerial = getPlayerHeightCmAndAerialBonus(carrier.player);
              const defAerial = marker
                ? getPlayerHeightCmAndAerialBonus(marker.player)
                : { heightCm: 184, aerialBonus: 4 };
              const duel = resolveAerialDuelOutcome(
                carrier.player.abilities.shooting + attAerial.aerialBonus,
                carrier.player.abilities.stamina,
                carrier.player.abilities.dribbling,
                (marker ? marker.player.abilities.defending : 74) +
                  defAerial.aerialBonus,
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
                marker.aerialAction = 'CLEARANCE';
                marker.aerialTimer = 0.65;
                marker.flashTimer = 0.22;
                marker.scaleX = 1.26;
                marker.scaleY = 0.8;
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
                  midMates[Math.floor(Math.random() * midMates.length)] ||
                  marker;
                ball.fromX = ball.x;
                ball.fromY = ball.y;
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
                setActiveEventBanner(
                  `${minuteInt}' 🛡️ SAPUAN SUNDULAN! ${marker.player.name} (${defClub.shortName}) melompat tinggi menyundul keluar umpan silang berbahaya!`
                );
                callout = {
                  text: `🛡️ HEADING CLEAR! ${getDisplayShortName(marker.player.name)}`,
                  x: marker.x,
                  y: Math.max(0.14, marker.y - 0.08),
                  timer: 1.15,
                  color: '#38BDF8',
                };
              } else {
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
                const cornerY =
                  0.5 +
                  (Math.random() > 0.5 ? 1 : -1) *
                    (0.03 + Math.random() * 0.036);
                ball.fromX = ball.x;
                ball.fromY = ball.y;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = isVolley ? 0.21 : 0.27;
                ball.curveMag = (Math.random() - 0.5) * 0.035;
                ball.peakZ = isVolley ? 0.24 : 0.34;
                ball.multiBounce = !isVolley && Math.random() < 0.45;
                ball.shotActive = true;
                ball.isSetPieceShot = false;
                ball.shotKind = isVolley ? 'VOLLEY' : 'HEADER';
                ball.shotShooterId = carrier.id;
                ball.shotAttTeam = carrier.team;
                ball.shotMinute = minuteInt;
                ball.carrierId = null;
                ball.shotOutcome = Math.random() < 0.72 ? 'SAVE' : 'WOODWORK';
                ball.targetX = oppGk.x;
                ball.targetY = cornerY;
                ball.passFromX = ball.fromX;
                ball.passFromY = ball.fromY;
                ball.passToX = ball.targetX;
                ball.passToY = ball.targetY;
                ball.passCurveMag = ball.curveMag;
                ball.passColor = '#F59E0B';
                ball.passLineTimer = 0.45;
                setActiveEventBanner(
                  isVolley
                    ? `${minuteInt}' 🚀 TENDANGAN VOLI! ${carrier.player.name} (${attClub.shortName}) menyambar bola di udara dengan sepakan voli keras!`
                    : `${minuteInt}' 💥 SUNDULAN TAJAM! ${carrier.player.name} (${attClub.shortName}) melompat tinggi menyambut umpan silang!`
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
            } else if (carrier) {
              carrier.scaleX = 1.2;
              carrier.scaleY = 0.84;
              ball.firstTouchTimer = 0.18;
              if (ball.carryTouchesLeft <= 0) {
                ball.carryTouchesLeft =
                  carrier.player.abilities.dribbling >= 85 ? 3 : 2;
              }
            }
          }
        } else if (carrier && carrier.slotIndex === 0) {
          // 4a. Goalkeeper Holding Ball Inside Penalty Box before distributing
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
          // 4. Authentic Ball Carrying & First Touch Dribble Stride (100% MatchPitch2D parity)
          const isHome = carrier.team === 'HOME';
          const attackDir = isHome ? 1 : -1;
          const goalX = isHome ? 0.96 : 0.04;
          const goalY = 0.5;

          let desiredVx = goalX - carrier.x;
          let desiredVy = (goalY - carrier.y) * 0.52;
          const distToGoal = Math.hypot(desiredVx, desiredVy) || 1;
          desiredVx /= distToGoal;
          desiredVy /= distToGoal;

          let blockersAhead = 0;
          let blockerBiasY = 0;
          for (const d of actors) {
            if (d.team === carrier.team || d.slotIndex === 0 || d.sentOff)
              continue;
            const dx = carrier.x - d.x;
            const dy = carrier.y - d.y;
            const dist = Math.hypot(dx, dy);
            const fwdAhead = (d.x - carrier.x) * attackDir;
            if (
              fwdAhead > 0.01 &&
              fwdAhead < 0.16 &&
              Math.abs(d.y - carrier.y) < 0.095
            ) {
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
            desiredVy += blockerBiasY >= 0 ? -0.68 : 0.68;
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

          const sinStride = Math.sin(carrier.runPhase);
          const curSign = sinStride >= 0 ? 1 : -1;
          if (curSign !== ball.lastTouchPhaseSign) {
            ball.lastTouchPhaseSign = curSign;
            if (ball.carryTouchesLeft > 0) {
              ball.carryTouchesLeft--;
            }
          }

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

        // 5. Move all 22 players (Goal Celebration Runs, Set Pieces, Role-Driven Off-the-Ball Runs, Coordinated Press + Cover Shadow & Boids Separation)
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
            const activeScorerId = ball.lastGoalScorerId || ball.shotShooterId;
            const scorerActor = actors.find((p) => p.id === activeScorerId);
            if (a.team === ball.shotAttTeam && a.slotIndex > 0) {
              if (a.id === activeScorerId) {
                if (ball.goalResetTimer > 1.95) {
                  tx = ball.celebrationX;
                  ty = ball.celebrationY;
                } else {
                  tx = a.x + (ball.celebrationX - a.x) * 0.2;
                  ty = a.y + (ball.celebrationY - a.y) * 0.2;
                }
              } else if (a.slotIndex >= 6 && scorerActor) {
                const ringAngle = ((a.slotIndex - 6) / 5) * Math.PI * 1.4 - 0.7;
                const mobRadius = 0.026;
                tx = Math.max(
                  0.04,
                  Math.min(0.96, scorerActor.x - Math.cos(ringAngle) * mobRadius * (ball.shotAttTeam === 'HOME' ? 1 : -1))
                );
                ty = Math.max(
                  0.06,
                  Math.min(0.94, scorerActor.y + Math.sin(ringAngle) * mobRadius * 1.35)
                );
              } else {
                tx = a.baseX;
                ty = a.baseY;
              }
            } else {
              tx = a.baseX;
              ty = a.baseY;
            }
          } else if (setPiece.active) {
            tx = a.baseX;
            ty = a.baseY;
          } else {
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
                const retreatDepth = isLowBlockTeam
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
                const nearestOpp = actors
                  .filter(
                    (o) => o.team !== a.team && o.slotIndex > 0 && !o.sentOff
                  )
                  .sort(
                    (o1, o2) =>
                      Math.hypot(o1.x - a.x, o1.y - a.y) -
                      Math.hypot(o2.x - a.x, o2.y - a.y)
                  )[0];
                const trackPullY =
                  nearestOpp &&
                  Math.hypot(nearestOpp.x - a.x, nearestOpp.y - a.y) < 0.24
                    ? (nearestOpp.y - a.baseY) * 0.32
                    : 0;
                const compactPullY = isLowBlockTeam
                  ? (ball.y - a.baseY) * 0.28
                  : 0;
                a.runOffsetY =
                  compactPullY + trackPullY + (Math.random() - 0.5) * 0.018;
              }
            }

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

            if (
              a.slotIndex > 0 &&
              a.team === possessionTeam &&
              (slotRole === 'ST' || slotRole === 'LW' || slotRole === 'RW')
            ) {
              const disciplineMargin =
                a.player.abilities.vision >= 78 ? 0.008 : -0.006;
              if (a.team === 'HOME') {
                const safeLimitX = Math.max(
                  ball.x,
                  awayOffsideLineX - disciplineMargin
                );
                tx = Math.min(tx, safeLimitX);
              } else {
                const safeLimitX = Math.min(
                  ball.x,
                  homeOffsideLineX + disciplineMargin
                );
                tx = Math.max(tx, safeLimitX);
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
                  const tightness =
                    pressClub.tactics.pressing === 'GEGENPRESS'
                      ? 0.035
                      : pressClub.tactics.pressing === 'LOW_BLOCK'
                        ? 0.055
                        : 0.075;
                  tx = carrier.x + (goalProtectX - carrier.x) * tightness;
                  ty = carrier.y + (0.5 - carrier.y) * 0.06;
                } else {
                  const shadowX = carrier.x + (goalProtectX - carrier.x) * 0.16;
                  const shadowY =
                    carrier.y * 0.42 + 0.5 * 0.28 + a.baseY * 0.3;
                  tx = tx * 0.45 + shadowX * 0.55;
                  ty = ty * 0.45 + shadowY * 0.55;
                }
              }
            } else if (
              ball.inFlight &&
              !ball.shotActive &&
              a.id === ball.carrierId
            ) {
              tx = ball.targetX;
              ty = ball.targetY;
            }

            // Boids separation (skip for GK so defenders never push GK off goal line)
            let sepX = 0;
            let sepY = 0;
            if (a.slotIndex !== 0) {
              for (const other of actors) {
                if (other.id === a.id || other.slotIndex === 0 || other.sentOff)
                  continue;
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
            a.slotIndex === 0
              ? 1.0
              : 0.74 + 0.26 * (a.player.condition / 100);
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
          const tempoMult =
            attClub.tactics.tempo === 'FAST_INTENSE'
              ? 0.84
              : attClub.tactics.tempo === 'SLOW_CONTROL'
                ? 1.28
                : 1.0;
          actionCooldown = (0.26 + Math.random() * 0.18) * tempoMult;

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

          if (defDist < 0.088 && Math.random() < 0.48) {
            const dribScore =
              (carrier.player.abilities.dribbling * 0.65 +
                carrier.player.abilities.pace * 0.35) *
                carrierCompat +
              (Math.random() - 0.5) * 22;
            const tackleScore =
              (nearestDef.player.abilities.defending * 0.65 +
                nearestDef.player.abilities.physical * 0.35) *
                defCompat +
              (Math.random() - 0.5) * 22;
            const nearSideline = carrier.y < 0.15 || carrier.y > 0.85;
            const minuteInt = Math.max(
              1,
              Math.min(120, Math.round(simMinuteFloat))
            );

            if (nearSideline && Math.random() < 0.25) {
              soundEngine.playKick(true);
              const outY = carrier.y < 0.5 ? 0.015 : 0.985;
              const outX = Math.max(0.12, Math.min(0.88, carrier.x));
              initiateSetPiece('THROW_IN', carrier.team, outX, outY);
            } else if (dribScore >= tackleScore) {
              carrier.scaleX = 1.24;
              carrier.scaleY = 0.82;
              const burstDir = isHome ? 1 : -1;
              const evadeY = carrier.y >= nearestDef.y ? 0.095 : -0.095;
              carrier.vx = burstDir * 0.23;
              carrier.vy += evadeY;
              nearestDef.vx *= -0.2;
              ball.carryTouchesLeft = 2;
              setActiveEventBanner(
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
              ball.carrierId = nearestDef.id;
              ball.lastTouchTeam = nearestDef.team;
              ball.lastPassTeam = nearestDef.team;
              ball.lastPasserId = '';
              ball.lastPasserName = '';
              ball.carryTouchesLeft = 2;
              nearestDef.flashTimer = 0.14;
              nearestDef.slideTackleTimer = 0.38;
              carrier.knockedDownTimer = 0.35;
              spawnTurfMark(
                nearestDef.x,
                nearestDef.y,
                nearestDef.angle,
                false
              );
              nearestDef.scaleX = 1.2;
              nearestDef.scaleY = 0.84;
              hitstopTimer = 0.025;
              setActiveEventBanner(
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
          } else if (distToGoal < 0.27 && Math.random() < 0.52) {
            // Open-play shot on goal (resolves to SAVE, WOODWORK, or MISS so recorded score stays exact)
            soundEngine.playKick(true);
            carrier.scaleX = 1.28;
            carrier.scaleY = 0.78;
            const minuteInt = Math.max(
              1,
              Math.min(120, Math.round(simMinuteFloat))
            );
            const cornerY =
              0.5 +
              (Math.random() > 0.5 ? 1 : -1) *
                (0.012 + Math.random() * 0.032);
            const missY =
              0.5 +
              (Math.random() > 0.5 ? 1 : -1) * (0.068 + Math.random() * 0.048);

            ball.fromX = ball.x;
            ball.fromY = ball.y;
            ball.inFlight = true;
            ball.flightProgress = 0;
            ball.flightDuration = Math.max(0.18, distToGoal * 0.85);
            ball.curveMag = (Math.random() - 0.5) * 0.055;
            ball.peakZ = 0.36;
            ball.multiBounce = false;
            ball.shotActive = true;
            ball.isSetPieceShot = false;
            ball.shotKind = 'NORMAL';
            ball.shotShooterId = carrier.id;
            ball.shotAttTeam = carrier.team;
            ball.shotMinute = minuteInt;
            ball.carrierId = null;

            const roll = Math.random();
            if (roll < 0.62) {
              ball.shotOutcome = 'SAVE';
              ball.targetX = oppGk.x + (isHome ? -0.005 : 0.005);
              ball.targetY = Math.max(
                0.452,
                Math.min(0.548, cornerY * 0.85 + 0.5 * 0.15)
              );
              ball.passColor = '#F59E0B';
            } else if (roll < 0.76) {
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
          } else {
            // Check for Wide Flank Crossing Opportunity ("Umpan Silang Sayap")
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

            if (crossEval.shouldCross && Math.random() < 0.65) {
              const markerDef =
                defenders.reduce((best, d) =>
                  Math.hypot(d.x - crossEval.targetX, d.y - crossEval.targetY) <
                  Math.hypot(
                    best.x - crossEval.targetX,
                    best.y - crossEval.targetY
                  )
                    ? d
                    : best
                , defenders[0]) || oppGk;

              soundEngine.playKick(true);
              carrier.scaleX = 1.26;
              carrier.scaleY = 0.8;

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
              setActiveEventBanner(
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
              // Smart Pass Selection driven by Passing Style + Switch of Play!
              const isTikiTaka =
                attClub.tactics.passingStyle === 'TIKI_TAKA_SHORT';
              const isDirectCounter =
                attClub.tactics.passingStyle === 'DIRECT_COUNTER';
              const idealPassDist = isTikiTaka
                ? 0.14
                : isDirectCounter
                  ? 0.3
                  : 0.21;
              const progWeight = isDirectCounter
                ? 3.65
                : isTikiTaka
                  ? 1.5
                  : 2.25;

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
                  isTikiTaka && dist <= 0.2 ? 0.65 : 0;
                const switchOfPlayBonus =
                  !isTikiTaka &&
                  Math.abs(t.y - carrier.y) > 0.44 &&
                  nearestEnemyDist > 0.16 &&
                  carrier.player.abilities.vision >= 80
                    ? 0.38
                    : 0;
                const scoreVal =
                  prog * progWeight +
                  nearestEnemyDist * 1.55 -
                  Math.abs(dist - idealPassDist) * 0.9 +
                  shortTriangleBonus +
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
              const passDist = Math.hypot(
                targetMate.x - carrier.x,
                targetMate.y - carrier.y
              );
              const isForwardThroughBall =
                (isHome
                  ? targetMate.x >
                    carrier.x + (isDirectCounter ? 0.05 : 0.08)
                  : targetMate.x <
                    carrier.x - (isDirectCounter ? 0.05 : 0.08)) &&
                ['ST', 'LW', 'RW', 'CAM'].includes(targetRole);
              const isSwitchOfPlay = Math.abs(targetMate.y - carrier.y) > 0.44;

              ball.fromX = ball.x;
              ball.fromY = ball.y;
              ball.passFromX = ball.x;
              ball.passFromY = ball.y;
              ball.passLineTimer = 0.42;
              ball.curveMag =
                (Math.random() - 0.5) * Math.min(0.065, passDist * 0.19);
              ball.passCurveMag = ball.curveMag;
              ball.peakZ = isSwitchOfPlay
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
                    defenderPositionsX: [
                      ...defenders.map((d) => d.x),
                      oppGk.x,
                    ],
                    ballX: ball.x,
                  })
                : { isOffside: false, offsideLineX: 0.5 };

              if (offsideCheck.isOffside && Math.random() < 0.75) {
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
                ball.flightDuration = Math.max(
                  0.22,
                  Math.min(0.45, passDist * 0.92)
                );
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
              } else if (Math.random() < 0.84) {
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
                  : targetMate.player.abilities.dribbling >= 84
                    ? 3
                    : 2;
                ball.inFlight = true;
                ball.flightProgress = 0;
                ball.flightDuration = Math.max(
                  0.15,
                  Math.min(0.44, passDist * (isTikiTaka ? 0.85 : 0.92))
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

                targetMate.vx =
                  (leadTarget.x - targetMate.x) /
                  Math.max(0.18, ball.flightDuration);
                targetMate.vy =
                  (leadTarget.y - targetMate.y) /
                  Math.max(0.18, ball.flightDuration);
              } else {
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
      }

      // ==================== RENDER 2.5D FM MOBILE PITCH, DUGOUTS, OFFICIALS & SILHOUETTES ====================
      const W = canvas.width;
      const H = canvas.height;
      const curWeather = weatherRef.current;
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
      const bottomPad = H * 0.082;
      const pW = W - padX * 2;
      const pH = H - padY - bottomPad;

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

      if (curWeather === 'SNOW_WINTER') {
        ctx.save();
        ctx.fillStyle = 'rgba(226, 232, 240, 0.09)';
        ctx.fillRect(padX, padY, pW, pH);
        ctx.restore();
      }

      if (curWeather === 'DAY_SUNNY') {
        ctx.save();
        ctx.fillStyle = 'rgba(4, 12, 24, 0.22)';
        ctx.beginPath();
        ctx.moveTo(padX, padY);
        ctx.lineTo(padX + pW, padY);
        ctx.lineTo(padX + pW * 0.92, padY + pH * 0.14);
        ctx.lineTo(padX + pW * 0.06, padY + pH * 0.19);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(padX, padY + pH);
        ctx.lineTo(padX + pW, padY + pH);
        ctx.lineTo(padX + pW * 0.95, padY + pH * 0.91);
        ctx.lineTo(padX + pW * 0.04, padY + pH * 0.93);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Turf Marks from Slide Tackles & Knee-Slide Celebrations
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

      // Live Heatmap Overlay (12x8 Grid)
      const HEAT_COLS = 12;
      const HEAT_ROWS = 8;
      if (showHeatmapRef.current) {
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

      // Stadium Crowd Stand Backdrop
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
        const botY =
          H -
          Math.max(3, bottomPad * 0.12) +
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
      ctx.fillStyle = fixture.competition.startsWith('UCL')
        ? '#091230'
        : fixture.competition.startsWith('INTL_')
          ? '#0A1E24'
          : fixture.competition === 'DOMESTIC_CUP'
            ? '#1E0D1B'
            : '#071020';
      ctx.fillRect(padX, padY - adH - 3, pW, adH);
      ctx.strokeStyle = fixture.competition.startsWith('UCL')
        ? 'rgba(99, 102, 241, 0.5)'
        : fixture.competition.startsWith('INTL_')
          ? 'rgba(250, 204, 21, 0.45)'
          : fixture.competition === 'DOMESTIC_CUP'
            ? 'rgba(244, 63, 94, 0.45)'
            : 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padX, padY - adH - 3, pW, adH);

      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      ctx.font = `600 ${Math.max(7, Math.round(adH * 0.62))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const perimeterLabel = fixture.competition.startsWith('UCL')
        ? `★ UEFA CHAMPIONS LEAGUE · ${hc.stadium.toUpperCase()} ★`
        : fixture.competition.startsWith('INTL_')
          ? `🌍 PIALA DUNIA & TURNAMEN INTERNASIONAL · ${hc.stadium.toUpperCase()}`
          : `${hc.stadium.toUpperCase()} · ${fixture.stageLabel.toUpperCase()}`;
      ctx.fillText(perimeterLabel, padX + pW * 0.5, padY - adH * 0.5 - 2.5);

      // Technical Area & Substitute Dugouts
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
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(dx - 6, techY, dugoutW + 12, dugoutH + 3);
        ctx.restore();

        ctx.fillStyle = '#0B1526';
        ctx.fillRect(dx, techY + 3, dugoutW, dugoutH - 2);
        ctx.fillStyle = club.primaryColor;
        ctx.fillRect(dx, techY + 3, dugoutW, 3);
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 1;
        ctx.strokeRect(dx, techY + 3, dugoutW, dugoutH - 2);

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

        if (curMinuteInt >= 52 && simMinuteFloat < maxMinute) {
          for (let wIdx = 0; wIdx < 2; wIdx++) {
            const jogOffset =
              Math.sin(now * 0.0038 + wIdx * 1.9 + (isHomeBench ? 0 : 1)) * 12;
            const wx =
              (isHomeBench ? padX + pW * 0.14 : padX + pW * 0.86) + jogOffset;
            const wy = techY + 4;
            ctx.fillStyle = '#A3E635';
            ctx.beginPath();
            ctx.arc(wx, wy, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      drawDugoutBench(homeDugoutX, hc, true);
      drawDugoutBench(awayDugoutX, ac, false);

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
        ctx.fillStyle = '#EF4444';
        ctx.fillText(`▼${fb.outNum}`, fourthX - 11, by + boardH * 0.5);
        ctx.fillStyle = '#4ADE80';
        ctx.fillText(`▲${fb.inNum}`, fourthX + 11, by + boardH * 0.5);
        ctx.restore();
      }

      // Pitch White Markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.84)';
      ctx.lineWidth = Math.max(1.5, W * 0.002);
      ctx.strokeRect(padX, padY, pW, pH);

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

      const boxW = pW * 0.15;
      const boxH = pH * 0.56;
      const boxTop = padY + (pH - boxH) * 0.5;
      ctx.strokeRect(padX, boxTop, boxW, boxH);
      ctx.strokeRect(padX + pW - boxW, boxTop, boxW, boxH);

      ctx.beginPath();
      ctx.arc(padX + pW * 0.115, padY + pH * 0.5, 2.6, 0, Math.PI * 2);
      ctx.arc(padX + pW * 0.885, padY + pH * 0.5, 2.6, 0, Math.PI * 2);
      ctx.fill();

      const sixW = pW * 0.055;
      const sixH = pH * 0.27;
      const sixTop = padY + (pH - sixH) * 0.5;
      ctx.strokeRect(padX, sixTop, sixW, sixH);
      ctx.strokeRect(padX + pW - sixW, sixTop, sixW, sixH);

      ctx.beginPath();
      ctx.arc(padX + boxW * 0.72, padY + pH * 0.5, pH * 0.11, -0.65, 0.65);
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

      // 2.5D Isometric Goalposts & Deformable Net Mesh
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

        ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        ctx.fillRect(
          isLeftGoal ? lineX - goalDepth : lineX,
          goalTop + 2,
          goalDepth,
          goalH
        );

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

          ctx.beginPath();
          ctx.moveTo(lineX, ry);
          ctx.lineTo(backX, ry);
          ctx.stroke();
        }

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

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(lineX + dir * goalDepth, goalTop);
        ctx.lineTo(lineX, goalTop);
        ctx.lineTo(lineX, goalBot);
        ctx.lineTo(lineX + dir * goalDepth, goalBot);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(lineX, goalTop, 2.8, 0, Math.PI * 2);
        ctx.arc(lineX, goalBot, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      drawGoal25D(true, netRippleLeft, netImpactYLeft);
      drawGoal25D(false, netRippleRight, netImpactYRight);

      // 4 Animated Corner Flags
      const cornerCoords = [
        { x: padX, y: padY, dirX: -1 },
        { x: padX + pW, y: padY, dirX: 1 },
        { x: padX, y: padY + pH, dirX: -1 },
        { x: padX + pW, y: padY + pH, dirX: 1 },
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
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cc.x, cc.y);
        ctx.lineTo(cc.x + 6, cc.y + 3);
        ctx.stroke();

        const poleTopX = cc.x + cc.dirX * 2 + flutter * 0.25;
        const poleTopY = cc.y - 11;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cc.x, cc.y);
        ctx.lineTo(poleTopX, poleTopY);
        ctx.stroke();

        ctx.fillStyle = idx % 2 === 0 ? '#EF4444' : '#FACC15';
        ctx.beginPath();
        ctx.moveTo(poleTopX, poleTopY);
        ctx.lineTo(poleTopX + 8.5, poleTopY + 2.5 + flutter * 0.45);
        ctx.lineTo(poleTopX, poleTopY + 5.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });

      // Vanishing Spray during Free Kick Setup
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

        ctx.setLineDash([]);
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(wallPx, wallPy - pH * 0.068);
        ctx.lineTo(wallPx, wallPy + pH * 0.068);
        ctx.stroke();
        ctx.restore();
      }

      // Live Passing Network Overlay (Peta Umpan)
      if (showPassingMapRef.current) {
        ctx.save();
        for (const side of ['HOME', 'AWAY'] as const) {
          const passMatrix = side === 'HOME' ? homePassPairs : awayPassPairs;
          const teamActors = actors.filter((a) => a.team === side);
          for (let s1 = 0; s1 < 11; s1++) {
            for (let s2 = s1 + 1; s2 < 11; s2++) {
              const count =
                passMatrix[s1 * 11 + s2] + passMatrix[s2 * 11 + s1];
              if (count <= 0) continue;
              const a1 = teamActors.find((a) => a.slotIndex === s1);
              const a2 = teamActors.find((a) => a.slotIndex === s2);
              if (!a1 || !a2) continue;
              ctx.strokeStyle =
                side === 'HOME'
                  ? `rgba(16, 185, 129, ${Math.min(0.85, 0.2 + count * 0.12)})`
                  : `rgba(56, 189, 248, ${Math.min(0.85, 0.2 + count * 0.12)})`;
              ctx.lineWidth = Math.min(5.5, 1.2 + count * 0.65);
              ctx.beginPath();
              ctx.moveTo(padX + a1.x * pW, padY + a1.y * pH);
              ctx.lineTo(padX + a2.x * pW, padY + a2.y * pH);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }

      // Live Shot Map Overlay
      if (showShotMapRef.current) {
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
          ctx.beginPath();
          ctx.arc(sx, sy, 4.6, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // VAR Offside Trap Flash Line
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
      if (showTacticalMeshRef.current) {
        const homeActors = actors.filter(
          (a) => a.team === 'HOME' && a.slotIndex > 0 && !a.sentOff
        );
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.4;
        for (let i = 0; i < homeActors.length; i++) {
          for (let j = i + 1; j < homeActors.length; j++) {
            const a1 = homeActors[i];
            const a2 = homeActors[j];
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
      if (ball.passLineTimer > 0 && showPassVectorsRef.current) {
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

      // Draw 22 Players with 2.5D Shoulder Silhouettes & Stride Boots
      const tokenRadius = Math.max(
        8.5,
        Math.min(14.5, Math.min(W * 0.0155, H * 0.028))
      );
      const homeCaptainId = hc.tactics.captainId;
      const awayCaptainId = ac.tactics.captainId;
      const tokenObstacles: { x1: number; y1: number; x2: number; y2: number }[] =
        [];

      for (const a of actors) {
        if (a.sentOff) continue;
        const cx = padX + a.x * pW;
        const cy = padY + a.y * pH;
        const isHome = a.team === 'HOME';
        const effectivePrimaryColor = isHome
          ? hc.primaryColor
          : awayKitInfo.primary;
        const effectiveSecondaryColor = isHome
          ? hc.secondaryColor
          : awayKitInfo.secondary;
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

        const jumpLoftPx = a.z * 26;
        const jumpScale = 1 + a.z * 0.26;
        const shadowScale = Math.max(0.54, 1 - a.z * 0.28);

        const shadowOffsets = [
          { ox: -2.2 + jumpLoftPx * 0.35, oy: 2.8 + jumpLoftPx * 0.15 },
          { ox: 2.2 + jumpLoftPx * 0.35, oy: 2.8 + jumpLoftPx * 0.15 },
          {
            ox: jumpLoftPx * 0.35,
            oy: tokenRadius * 0.78 + jumpLoftPx * 0.15,
          },
        ];
        ctx.fillStyle =
          a.z > 0.05 ? 'rgba(0, 0, 0, 0.19)' : 'rgba(0, 0, 0, 0.24)';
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

        ctx.translate(0, -jumpLoftPx);
        ctx.scale(
          a.scaleX * strideBob * jumpScale,
          (a.scaleY / strideBob) * jumpScale
        );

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

        if (isPassTarget) {
          ctx.strokeStyle = ball.isAerialCross
            ? 'rgba(244, 63, 94, 0.95)'
            : 'rgba(56, 189, 248, 0.9)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, tokenRadius + 5, 0, Math.PI * 2);
          ctx.stroke();
        }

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

        ctx.save();
        const isGkDiving =
          a.slotIndex === 0 &&
          a.aerialAction === 'GK_DIVE' &&
          a.aerialTimer > 0;
        const torsoTwist = strideSin * 0.14 * speedNorm;
        if (isGkDiving) {
          const diveAngle =
            (isHome ? 0 : Math.PI) + (a.diveDirY >= 0 ? 1 : -1) * 1.15;
          ctx.rotate(diveAngle);
          ctx.scale(1.36, 0.78);
        } else {
          ctx.rotate(a.angle + torsoTwist);
        }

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

          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(
            tokenRadius * 1.62,
            -tokenRadius * 0.32,
            3.3,
            0,
            Math.PI * 2
          );
          ctx.arc(
            tokenRadius * 1.62,
            tokenRadius * 0.32,
            3.3,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        const strideReach =
          a.aerialAction === 'VOLLEY'
            ? tokenRadius * 0.75
            : (2.5 + speedNorm * 5.2) * strideSin;
        const bootOffsetLat = tokenRadius * 0.44;
        ctx.fillStyle = a.aerialAction === 'VOLLEY' ? '#F97316' : '#090D16';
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
          ctx.arc(
            -tokenRadius * 0.72,
            -tokenRadius * 0.72,
            4.2,
            0,
            Math.PI * 2
          );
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

      // Priority-Sorted Non-Overlapping Player Name Labels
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
        .filter((a) => !a.sentOff)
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

        const belowY = cy + tokenRadius + 10.5;
        const candBelow = {
          x1: cx - pillW / 2,
          y1: belowY - pillH / 2,
          x2: cx + pillW / 2,
          y2: belowY + pillH / 2,
        };
        const aboveY = cy - tokenRadius - 8.5;
        const candAbove = {
          x1: cx - pillW / 2,
          y1: aboveY - pillH / 2,
          x2: cx + pillW / 2,
          y2: aboveY + pillH / 2,
        };

        const selfTokenIdx = actors.indexOf(a);
        const hitsOtherToken = (cand: typeof candBelow) =>
          tokenObstacles.some(
            (to, tIdx) => tIdx !== selfTokenIdx && boxesOverlap(cand, to)
          );
        const hitsPlacedLabel = (cand: typeof candBelow) =>
          placedLabelBoxes.some((pb) => boxesOverlap(cand, pb));

        let chosenBox: (typeof candBelow & { cy: number }) | null = null;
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

      // Draw Main Referee & 2 Touchline Linesmen
      const refR = tokenRadius * 0.84;
      const refCx = padX + officials.referee.x * pW;
      const refCy = padY + officials.referee.y * pH;
      ctx.save();
      ctx.translate(refCx, refCy);
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(0, refR * 0.8, refR * 0.9, refR * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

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

      ctx.fillStyle = '#EAB308';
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

        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.ellipse(0, 0, lr * 1.15, lr * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, 0, lr * 0.52, 0, Math.PI * 2);
        ctx.fill();

        const flagRaise = flagTimer > 0 ? 1 : 0.35;
        const wave = Math.sin(now * 0.012 + rPhase) * (flagTimer > 0 ? 3.5 : 1);
        const fDirY = isTop ? -1 : 1;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(lr * 0.8, 0);
        ctx.lineTo(
          lr * 0.8 + 7 * flagRaise,
          fDirY * 7 * flagRaise + wave * 0.3
        );
        ctx.stroke();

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

      // Smooth Ball Motion Trail Ribbon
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
        ctx.fillStyle = ball.shotActive || isHiVisBall ? '#FACC15' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(tx, ty, tRad, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Ball with 3D Loft Height (z) & Rotating Panels
      const bx = padX + ball.x * pW;
      const by = padY + ball.y * pH;
      const loftPx = ball.z * 22;
      const loftScale = 1 + ball.z * 0.38;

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

      // Stadium Corner Floodlight Beams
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

      // Floating Action Callout (identical to MatchPitch2D)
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

      // Sync unified 3D live snapshot in Replay mode (100% parity with MatchPitch2D)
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

      const isFinalMatch = Boolean(
        fixture.stageLabel &&
          /FINAL|SUPER/i.test(fixture.stageLabel) &&
          !/SEMI|QUARTER|PEREMPAT/i.test(fixture.stageLabel)
      );
      const autoTrophyOnFinalEnd =
        isFinalMatch &&
        simMinuteFloat >= maxMinute &&
        fixture.homeGoals !== fixture.awayGoals;

      // Evaluate FM Automatic 2D <-> 3D Highlight Director every frame in Replay ONLY when optional 3D is active & WebGL is healthy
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
        const fmEval = evaluateFMHighlightDirector({
          directorMode: fmDirectorStateRef.current.mode,
          preferred3DCamera: fmDirectorStateRef.current.preferredCam,
          isMatchActive: isPlayingRef.current && simMinuteFloat < maxMinute,
          ballNormX: ball.x,
          ballNormY: ball.y,
          shotActive: ball.shotActive,
          goalCelebrationTimer: ball.goalResetTimer,
          setPieceActive: setPiece.active,
          setPieceKind: setPiece.kind,
          varActive: manual3DTriggersRef.current.varTimer > 0,
          walkoutTimer: manual3DTriggersRef.current.walkoutTimer,
          trophyCeremonyActive:
            manual3DTriggersRef.current.trophyActive || autoTrophyOnFinalEnd,
          penaltyShootoutActive: false,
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
        homeScore: fixture.homeGoals,
        awayScore: fixture.awayGoals,
        homeName: homeClub.name,
        awayName: awayClub.name,
        homeColorPrimary: homeClub.primaryColor,
        homeColorSecondary: homeClub.secondaryColor,
        awayColorPrimary: awayKitInfo.primary,
        awayColorSecondary: awayKitInfo.secondary,
        competitionName: fixture.competition,
        stageLabel: fixture.stageLabel,
        weather: weatherRef.current,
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
            gkPunchTimer: 0,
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
            : officials.fourthBoard.clubShort === awayClub.shortName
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
        varActive: manual3DTriggersRef.current.varTimer > 0,
        varDecisionText:
          'VAR Replay Review: Wasit memeriksa layar monitor 3D RRA di pinggir lapangan...',
        walkoutTimer: manual3DTriggersRef.current.walkoutTimer,
        trophyCeremonyActive:
          manual3DTriggersRef.current.trophyActive || autoTrophyOnFinalEnd,
        trophyWinnerTeam:
          fixture.homeGoals >= fixture.awayGoals ? 'HOME' : 'AWAY',
        homeFormation: homeClub.tactics.formation,
        awayFormation: awayClub.tactics.formation,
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
      };

      if (isPlayingRef.current) {
        frameId = requestAnimationFrame(tick);
      } else {
        timerId = window.setTimeout(() => {
          frameId = requestAnimationFrame(tick);
        }, 60);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => {
      window.clearTimeout(timerId);
      cancelAnimationFrame(frameId);
      ro.disconnect();
    };
  }, [
    homeClub,
    awayClub,
    awayKitInfo,
    sortedEvents,
    maxMinute,
    fixture.homeGoals,
    fixture.awayGoals,
    fixture.competition,
    fixture.stageLabel,
  ]);

  return (
    <div
      data-testid="match-replay-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`Replay 2D ${homeClub.name} vs ${awayClub.name}`}
      className="fixed inset-0 z-[90] bg-black/90 flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[1180px] bg-[#081020] border border-emerald-500/35 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Broadcast Header */}
        <div className="px-3.5 sm:px-5 py-3 bg-gradient-to-r from-[#0B162C] via-[#0F1E3A] to-[#0B162C] border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <LeagueLogo competitionId={fixture.competition} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 font-bold">
                  {optional3DEnabled
                    ? '🎬 MATCH 2D / 3D & REPLAY PERTANDINGAN'
                    : '🎬 MATCH 2D & REPLAY PERTANDINGAN'}
                </span>
                <span className="truncate">{fixture.stageLabel}</span>
              </div>
              <div className="text-xs text-slate-300 truncate mt-0.5">
                {homeClub.stadium} · Formasi {homeClub.tactics.formation} vs{' '}
                {awayClub.tactics.formation} · Skor Akhir: {homeClub.shortName}{' '}
                {fixture.homeGoals} - {fixture.awayGoals} {awayClub.shortName}
              </div>
            </div>
          </div>

          {/* Live Replay Scoreboard Readout */}
          <div className="flex items-center gap-2.5 bg-[#050A14] border border-slate-800 px-3.5 py-1.5 rounded-xl">
            <div className="flex items-center gap-1.5">
              <ClubBadge club={homeClub} size="xs" />
              <span className="font-display font-bold text-sm sm:text-base text-white">
                {homeClub.shortName}
              </span>
            </div>
            <div
              data-testid="replay-score-readout"
              className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 font-mono font-bold text-base sm:text-lg text-emerald-300 tabular-nums"
            >
              {liveScore.home} - {liveScore.away}
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-sm sm:text-base text-white">
                {awayClub.shortName}
              </span>
              <ClubBadge club={awayClub} size="xs" />
            </div>
            <span
              data-testid="replay-clock-readout"
              className="ml-1 px-2 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 font-mono text-xs font-bold text-amber-300 tabular-nums"
            >
              {Math.floor(currentMinute)}&apos;
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {optional3DEnabled && !webgl3DFailed && (
              <>
                <button
                  type="button"
                  data-testid="btn-replay-cycle-fm-highlights"
                  title="Ganti Mode Sutradara Highlight FM (Key 3D / Extended 3D / Full 3D / Full 2D)"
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
                  className="px-2.5 py-1.5 rounded-xl text-xs font-extrabold border border-amber-400/50 bg-amber-400/15 text-amber-300 cursor-pointer transition-colors"
                >
                  {fmDirectorMode === 'AUTO_KEY_3D'
                    ? '🎬 Key 3D (FM)'
                    : fmDirectorMode === 'AUTO_EXTENDED_3D'
                    ? '📽️ Extended 3D'
                    : fmDirectorMode === 'FULL_3D'
                    ? '🏟️ Full 3D'
                    : '📋 Full 2D'}
                </button>

                <button
                  type="button"
                  data-testid="btn-replay-toggle-2d-3d"
                  onClick={() => {
                    soundEngine.playUiClick();
                    if (camera3DPreset !== '2D_CLASSIC') {
                      handleSelectFmDirectorMode('FULL_2D');
                    } else {
                      handleSelectFmDirectorMode('FULL_3D');
                    }
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer transition-colors ${
                    camera3DPreset !== '2D_CLASSIC'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : 'bg-sky-500/20 text-sky-200 border-sky-400/50 hover:bg-sky-500/30'
                  }`}
                >
                  {camera3DPreset !== '2D_CLASSIC'
                    ? '📋 Ke Kamera 2D'
                    : '🎥 Mode 3D Stadion'}
                </button>
              </>
            )}

            <button
              type="button"
              data-testid="btn-close-replay-modal"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer transition-colors"
            >
              ✕ Tutup Replay
            </button>
          </div>
        </div>

        {/* Main Body: 2D / 3D Stadium Canvas Left (8 Cols) + Highlights & Full 9-Stat Telemetry Right (4 Cols) */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 sm:p-4 overflow-y-auto">
          {/* Left 8 Cols: Weather/Overlay Strip + 2D/3D Pitch Canvas + Timeline Scrubber + Highlight Chips */}
          <div className="lg:col-span-8 flex flex-col gap-2">
            {/* Stadium Atmosphere & Tactical Overlay Controls (100% Parity with MatchPitch2D) */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[#050A14] border border-slate-800 text-[11px]">
              <div className="flex flex-wrap items-center gap-1">
                <span className="font-mono text-slate-400 mr-1">Cuaca 2D:</span>
                {(
                  [
                    { id: 'DAY_SUNNY', label: '☀️ Siang' },
                    { id: 'UCL_NIGHT', label: '🌙 Malam' },
                    { id: 'RAINY_STORM', label: '🌧️ Hujan' },
                    { id: 'SNOW_WINTER', label: '❄️ Salju' },
                  ] as const
                ).map((wm) => (
                  <button
                    key={wm.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setWeatherMode(wm.id);
                    }}
                    className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                      weatherMode === wm.id
                        ? 'bg-emerald-500 text-slate-950 font-bold'
                        : 'bg-slate-900 text-slate-300 hover:text-white'
                    }`}
                  >
                    {wm.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowHeatmapOverlay((v) => !v);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                    showHeatmapOverlay
                      ? 'bg-rose-500/20 border-rose-400/50 text-rose-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  🔥 Heatmap
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowPassingMapOverlay((v) => !v);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                    showPassingMapOverlay
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  🕸️ Peta Umpan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowShotMapOverlay((v) => !v);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                    showShotMapOverlay
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  🎯 Shot Map
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowPassVectors((v) => !v);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                    showPassVectors
                      ? 'bg-sky-500/20 border-sky-400/50 text-sky-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  📐 Vektor Umpan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setShowTacticalMesh((v) => !v);
                  }}
                  className={`px-2 py-0.5 rounded border text-[10px] font-mono cursor-pointer ${
                    showTacticalMesh
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300 font-bold'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  🕸️ Jaring Taktik
                </button>
              </div>
            </div>

            <div className="relative w-full aspect-[16/10] bg-[#040914] rounded-xl border border-slate-800 overflow-hidden shadow-inner">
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

              <canvas
                ref={canvasRef}
                data-testid="replay-pitch-canvas"
                onClick={handleCanvasClick}
                title="Klik pemain di lapangan untuk melihat profil & atribut lengkap"
                width={860}
                height={538}
                className={
                  !(
                    optional3DEnabled &&
                    !webgl3DFailed &&
                    fmDirectorMode !== 'FULL_2D' &&
                    camera3DPreset !== '2D_CLASSIC'
                  )
                    ? 'relative z-[5] w-full h-full object-contain block cursor-pointer'
                    : show3DMiniRadar
                    ? 'absolute bottom-2 left-2 z-20 w-32 h-20 sm:w-44 sm:h-28 rounded-lg border border-emerald-400/70 shadow-2xl opacity-90 hover:opacity-100 transition-opacity cursor-pointer'
                    : 'opacity-0 pointer-events-none absolute inset-0 w-full h-full'
                }
              />
              {optional3DEnabled && !webgl3DFailed && camera3DPreset === '2D_CLASSIC' && (
                <div className="absolute bottom-2 right-2.5 z-20 flex flex-wrap items-center gap-1 bg-slate-950/85 border border-white/15 px-2 py-1 rounded-md">
                  <span className="text-[10px] font-mono text-amber-300 mr-1">
                    📡 FM Replay:
                  </span>
                  {FM_HIGHLIGHT_DIRECTOR_MODES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      title={m.description}
                      onClick={() => {
                        soundEngine.playUiClick();
                        handleSelectFmDirectorMode(m.id);
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                        fmDirectorMode === m.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {m.shortLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Active Event Commentary Strip */}
            <div className="px-3 py-2 rounded-xl bg-[#050A14] border border-slate-800 flex items-center justify-between gap-2 text-xs">
              <span className="font-mono text-amber-300 font-semibold truncate">
                {activeEventBanner}
              </span>
              <span className="text-[10px] font-mono text-slate-400 shrink-0">
                FT: {fixture.homeGoals}-{fixture.awayGoals}
              </span>
            </div>

            {/* Playback Controls & Timeline Scrubber */}
            <div className="p-3 rounded-xl bg-[#0B1526] border border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="btn-replay-toggle-play"
                    onClick={() => {
                      soundEngine.playUiClick();
                      if (currentMinute >= maxMinute) {
                        jumpToMinute(0, true);
                      } else {
                        setIsPlaying((p) => !p);
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
                  >
                    {isPlaying
                      ? '⏸ Jeda'
                      : currentMinute >= maxMinute
                        ? '↻ Putar Ulang'
                        : '▶ Putar'}
                  </button>
                  <button
                    type="button"
                    data-testid="btn-replay-restart"
                    onClick={() => {
                      soundEngine.playUiClick();
                      jumpToMinute(0, true);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    ⏮ Kick-Off (0&apos;)
                  </button>
                </div>

                {/* Speed Buttons */}
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
                  <span className="text-[10px] font-mono text-slate-400 px-1.5">
                    Kecepatan:
                  </span>
                  {([1, 2, 4, 8] as const).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      data-testid={`btn-replay-speed-${spd}`}
                      onClick={() => {
                        soundEngine.playUiClick();
                        setReplaySpeed(spd);
                      }}
                      className={`px-2 py-0.5 rounded text-xs font-mono font-bold cursor-pointer transition-colors ${
                        replaySpeed === spd
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {spd}x
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrubber Slider */}
              <div className="space-y-1">
                <input
                  type="range"
                  data-testid="replay-timeline-slider"
                  aria-label="Garis Waktu Replay Menit Pertandingan"
                  min={0}
                  max={maxMinute}
                  step={0.2}
                  value={currentMinute}
                  onChange={(e) => {
                    jumpToMinute(Number(e.target.value), false);
                  }}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>0&apos; Kick-Off</span>
                  <span>45&apos; HT</span>
                  <span>{maxMinute}&apos; FT</span>
                </div>
              </div>

              {/* Quick Jump Highlight Chips */}
              {sortedEvents.length > 0 && (
                <div className="pt-1 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-mono uppercase text-slate-400 mr-1">
                    Lompat Momen:
                  </span>
                  {sortedEvents.map((ev, idx) => {
                    const isGoal =
                      ev.type === 'GOAL' || ev.type === 'OWN_GOAL';
                    const isCard = ev.type === 'RED' || ev.type === 'YELLOW';
                    const isSub = ev.type === 'SUB';
                    const icon = isGoal
                      ? '⚽'
                      : ev.type === 'RED'
                        ? '🟥'
                        : ev.type === 'YELLOW'
                          ? '🟨'
                          : isSub
                            ? '🔄'
                            : '⚡';
                    return (
                      <button
                        key={`${ev.minute}-${ev.type}-${idx}`}
                        type="button"
                        onClick={() => {
                          soundEngine.playUiClick();
                          jumpToMinute(Math.max(0, ev.minute - 0.5), true);
                        }}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border cursor-pointer transition-colors ${
                          isGoal
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                            : isCard
                              ? 'bg-amber-400/15 border-amber-400/40 text-amber-300 hover:bg-amber-400/25'
                              : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {icon} {ev.minute}&apos;{' '}
                        {getDisplayShortName(ev.playerName)}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right 4 Cols: Full 9-Stat Match Telemetry + Tabbed Events / Starting XI Lineups */}
          <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
            {/* Full 9-Metric Match Statistics Card */}
            <div className="p-3 rounded-xl bg-[#0B1526] border border-slate-800 space-y-2 shrink-0">
              <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-slate-400">
                <span>{homeClub.shortName}</span>
                <span className="text-emerald-400 font-bold">
                  Statistik Laga Lengkap
                </span>
                <span>{awayClub.shortName}</span>
              </div>

              {(
                [
                  {
                    label: 'Penguasaan Bola',
                    home: `${fixture.homePossession}%`,
                    away: `${fixture.awayPossession}%`,
                  },
                  {
                    label: 'Expected Goals (xG)',
                    home: fixture.homeXg.toFixed(2),
                    away: fixture.awayXg.toFixed(2),
                  },
                  {
                    label: 'Tembakan (On Target)',
                    home: `${fixture.homeShots} (${fixture.homeShotsOnTarget})`,
                    away: `${fixture.awayShots} (${fixture.awayShotsOnTarget})`,
                  },
                  {
                    label: 'Peluang Emas (Big Chances)',
                    home: `${fixture.homeBigChances ?? Math.max(1, fixture.homeGoals)}`,
                    away: `${fixture.awayBigChances ?? Math.max(1, fixture.awayGoals)}`,
                  },
                  {
                    label: 'Umpan Sukses (Akurasi)',
                    home: `${fixture.homePassesCompleted ?? Math.round((fixture.homePossession * 4.2 * fixture.homePassAccuracy) / 100)}/${fixture.homePassesAttempted ?? Math.round(fixture.homePossession * 4.2)} (${fixture.homePassAccuracy}%)`,
                    away: `${fixture.awayPassesCompleted ?? Math.round((fixture.awayPossession * 4.2 * fixture.awayPassAccuracy) / 100)}/${fixture.awayPassesAttempted ?? Math.round(fixture.awayPossession * 4.2)} (${fixture.awayPassAccuracy}%)`,
                  },
                  {
                    label: 'Penyelamatan Kiper',
                    home: `${fixture.homeSaves ?? Math.max(0, fixture.awayShotsOnTarget - fixture.awayGoals)}`,
                    away: `${fixture.awaySaves ?? Math.max(0, fixture.homeShotsOnTarget - fixture.homeGoals)}`,
                  },
                  {
                    label: 'Dribble Sukses',
                    home: `${fixture.homeDribbles}`,
                    away: `${fixture.awayDribbles}`,
                  },
                  {
                    label: 'Tekel Menang',
                    home: `${fixture.homeTackles}`,
                    away: `${fixture.awayTackles}`,
                  },
                  {
                    label: 'Akurasi Tembak',
                    home: `${fixture.homeShots > 0 ? Math.round((fixture.homeShotsOnTarget / fixture.homeShots) * 100) : 0}%`,
                    away: `${fixture.awayShots > 0 ? Math.round((fixture.awayShotsOnTarget / fixture.awayShots) * 100) : 0}%`,
                  },
                  {
                    label: 'Konversi Gol',
                    home: `${fixture.homeShots > 0 ? Math.round((fixture.homeGoals / fixture.homeShots) * 100) : 0}%`,
                    away: `${fixture.awayShots > 0 ? Math.round((fixture.awayGoals / fixture.awayShots) * 100) : 0}%`,
                  },
                  {
                    label: 'Offside',
                    home: `${fixture.homeOffsides ?? 0}`,
                    away: `${fixture.awayOffsides ?? 0}`,
                  },
                ] as const
              ).map((st) => (
                <div
                  key={st.label}
                  className="flex items-center justify-between text-[11px] border-t border-slate-800/70 pt-1"
                >
                  <span className="font-mono font-bold text-emerald-300">
                    {st.home}
                  </span>
                  <span className="text-slate-400 text-[10px]">{st.label}</span>
                  <span className="font-mono font-bold text-sky-300">
                    {st.away}
                  </span>
                </div>
              ))}
            </div>

            {/* Right Panel Sub-Tabs: Timeline Events vs Starting XI Lineups */}
            <div className="flex-1 min-h-0 p-3 rounded-xl bg-[#0B1526] border border-slate-800 flex flex-col">
              <div className="grid grid-cols-2 gap-1.5 mb-2.5 bg-[#050A14] p-1 rounded-lg border border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setRightPanelTab('EVENTS');
                  }}
                  className={`py-1 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                    rightPanelTab === 'EVENTS'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  📋 Timeline ({sortedEvents.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setRightPanelTab('LINEUPS');
                  }}
                  className={`py-1 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                    rightPanelTab === 'LINEUPS'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  👕 Susunan Pemain
                </button>
              </div>

              {rightPanelTab === 'EVENTS' ? (
                <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[260px] lg:max-h-none">
                  {sortedEvents.length === 0 ? (
                    <div className="text-xs text-slate-400 py-6 text-center">
                      Tidak ada insiden kunci tercatat pada laga ini.
                    </div>
                  ) : (
                    sortedEvents.map((ev, idx) => {
                      const isActive =
                        Math.abs(currentMinute - ev.minute) <= 1.25;
                      const isHome = ev.teamId === homeClub.id;
                      const club = isHome ? homeClub : awayClub;
                      const matchedProfile = findPlayerAndClub(
                        ev.playerId,
                        ev.teamId
                      );
                      return (
                        <div
                          key={`${ev.minute}-${ev.type}-${idx}`}
                          className={`w-full text-left p-2 rounded-lg border transition-all flex items-start justify-between gap-2 ${
                            isActive
                              ? 'bg-emerald-500/20 border-emerald-400 text-white shadow-md'
                              : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              soundEngine.playUiClick();
                              jumpToMinute(Math.max(0, ev.minute - 0.5), true);
                            }}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <div className="flex items-center justify-between text-[10px] font-mono">
                              <span className="font-bold text-amber-300">
                                {ev.minute}&apos; · {ev.type}
                              </span>
                              <span className="text-slate-400">
                                {club.shortName}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-200 mt-0.5 leading-snug">
                              {ev.description}
                            </div>
                          </button>
                          {matchedProfile && (
                            <button
                              type="button"
                              title={`Lihat profil ${matchedProfile.player.name}`}
                              onClick={() => {
                                soundEngine.playUiClick();
                                setSelectedProfile(matchedProfile);
                              }}
                              className="shrink-0 px-2 py-1 rounded bg-slate-800 hover:bg-emerald-500/25 border border-slate-700 hover:border-emerald-400/50 text-[10px] font-mono text-emerald-300 cursor-pointer"
                            >
                              👤 Profil
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-3 pr-1 max-h-[260px] lg:max-h-none">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold mb-1">
                      {homeClub.name} ({homeClub.tactics.formation})
                    </div>
                    <div className="space-y-1">
                      {homeStarters.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSelectedProfile({ player: p, club: homeClub });
                          }}
                          className="w-full flex items-center justify-between px-2 py-1 rounded bg-slate-900/80 hover:bg-emerald-500/15 border border-slate-800 hover:border-emerald-500/40 text-left text-[11px] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] text-slate-400 w-5">
                              #{p.number}
                            </span>
                            <span className="px-1 py-0.2 rounded bg-slate-800 font-mono text-[9px] text-emerald-300">
                              {p.assignedSlot || p.position}
                            </span>
                            <span className="text-slate-200 font-medium truncate">
                              {p.name}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] font-bold text-amber-300 shrink-0">
                            OVR {p.overall2015}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-sky-400 font-bold mb-1">
                      {awayClub.name} ({awayClub.tactics.formation})
                    </div>
                    <div className="space-y-1">
                      {awayStarters.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            soundEngine.playUiClick();
                            setSelectedProfile({ player: p, club: awayClub });
                          }}
                          className="w-full flex items-center justify-between px-2 py-1 rounded bg-slate-900/80 hover:bg-sky-500/15 border border-slate-800 hover:border-sky-500/40 text-left text-[11px] cursor-pointer transition-colors"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-mono text-[10px] text-slate-400 w-5">
                              #{p.number}
                            </span>
                            <span className="px-1 py-0.2 rounded bg-slate-800 font-mono text-[9px] text-sky-300">
                              {p.assignedSlot || p.position}
                            </span>
                            <span className="text-slate-200 font-medium truncate">
                              {p.name}
                            </span>
                          </div>
                          <span className="font-mono text-[10px] font-bold text-amber-300 shrink-0">
                            OVR {p.overall2015}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Player Profile Inspection Sub-Modal */}
      {selectedProfile && (
        <div
          className="fixed inset-0 z-[100] bg-black/88 flex items-center justify-center p-3 sm:p-5"
          onClick={(e) => {
            e.stopPropagation();
            setSelectedProfile(null);
          }}
        >
          <div
            className="w-full max-w-2xl bg-[#0A1326] border border-emerald-500/40 rounded-2xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#060C18] border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ClubBadge club={selectedProfile.club} size="sm" />
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                    Profil Pemain Replay 2D · {selectedProfile.club.name}
                  </div>
                  <div className="text-sm sm:text-base font-display font-bold text-white">
                    #{selectedProfile.player.number}{' '}
                    {selectedProfile.player.name} (
                    {selectedProfile.player.position})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="px-3 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-xs font-bold text-rose-200 cursor-pointer"
              >
                ✕ Tutup Profil
              </button>
            </div>

            <div className="p-4 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5 flex flex-col items-center gap-2">
                <RF16PlayerCard
                  player={selectedProfile.player}
                  club={selectedProfile.club}
                />
              </div>

              <div className="sm:col-span-7 space-y-3">
                <div className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
                  <PlayerPortrait
                    player={selectedProfile.player}
                    club={selectedProfile.club}
                    size="md"
                  />
                  <div className="text-xs space-y-1">
                    <div className="text-slate-300">
                      Usia:{' '}
                      <strong className="text-white">
                        {selectedProfile.player.age} thn
                      </strong>{' '}
                      · Tinggi:{' '}
                      <strong className="text-white">
                        {
                          getPlayerHeightCmAndAerialBonus(
                            selectedProfile.player
                          ).heightCm
                        }{' '}
                        cm
                      </strong>
                    </div>
                    <div className="text-slate-300">
                      Kaki Dominan:{' '}
                      <strong className="text-emerald-300">
                        {
                          getPlayerPreferredFoot(selectedProfile.player)
                            .label
                        }
                      </strong>{' '}
                      · Kondisi:{' '}
                      <strong className="text-amber-300">
                        {Math.round(selectedProfile.player.condition)}%
                      </strong>
                    </div>
                    <div className="text-slate-400 text-[11px]">
                      Musim Ini: ⚽ {selectedProfile.player.stats.goals} Gol ·
                      🎯 {selectedProfile.player.stats.assists} Assist · ⭐
                      Rating{' '}
                      {(selectedProfile.player.stats.apps > 0
                        ? selectedProfile.player.stats.ratingSum /
                          selectedProfile.player.stats.apps
                        : 6.8
                      ).toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-center bg-[#060C18] p-2 rounded-xl border border-slate-800">
                  <RF16RadarChart
                    player={selectedProfile.player}
                    size={168}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
