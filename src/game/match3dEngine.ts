import { Player } from './types';

export type Camera3DPreset =
  | '2D_CLASSIC'
  | '3D_BROADCAST'
  | '3D_DYNAMIC'
  | '3D_BEHIND_GOAL'
  | '3D_TACTICAL'
  | '3D_FREE_ORBIT';

export type Stadium3DArchitectureId =
  | 'ROYAL_CATHEDRAL'
  | 'WEMBLEY_ARCH'
  | 'ALLIANZ_DOME'
  | 'CLASSIC_ULTRAS_ARENA';

export type Turf3DPatternId =
  | 'CLASSIC_STRIPES'
  | 'CHECKERED_GRID'
  | 'CONCENTRIC_CIRCLES';

export type Stadium3DLightingId =
  | 'NIGHT_FLOODLIGHTS'
  | 'GOLDEN_DUSK'
  | 'SUNNY_DAY';

export type Trophy3DArchetypeId =
  | 'UCL_BIG_EARS'
  | 'FIFA_WORLD_CUP_GOLD'
  | 'EURO_DELAUNAY'
  | 'PREMIER_LEAGUE_CROWN'
  | 'MEISTERSCHALE_SHIELD'
  | 'COPA_ROYAL_CUP'
  | 'SUPER_CUP_PEDESTAL';

export type Player3DActionState =
  | 'IDLE'
  | 'WALK'
  | 'JOG'
  | 'SPRINT'
  | 'DRIBBLE'
  | 'ROULETTE_SKILL'
  | 'SHIELD_BALL'
  | 'CALL_FOR_BALL'
  | 'KICK_PASS'
  | 'KICK_SHOT'
  | 'CHIP_SHOT'
  | 'HEADER_JUMP'
  | 'DIVING_HEADER'
  | 'VOLLEY_KICK'
  | 'BICYCLE_KICK'
  | 'SLIDE_TACKLE'
  | 'TACKLED_FALL'
  | 'GK_DIVE'
  | 'GK_HOLD'
  | 'GK_PUNCH'
  | 'GK_DROP_KICK'
  | 'THROW_IN'
  | 'PENALTY_RUNUP'
  | 'CELEBRATE_SLIDE'
  | 'CELEBRATE_ARMS'
  | 'CELEBRATE_BACKFLIP'
  | 'CELEBRATE_DANCE'
  | 'CELEBRATE_ZEN'
  | 'CELEBRATE_ARCHER';

export interface LedAdboardCampaign {
  id: string;
  brand: string;
  headline: string;
  subline: string;
  bgPrimary: string;
  bgSecondary: string;
  textColor: string;
  accentColor: string;
  badgeText: string;
  pattern: 'SCANLINE_WAVE' | 'STARBALL_PULSE' | 'DIAGONAL_SPEED' | 'GOLD_SHIMMER';
}

export const LED_ADBOARD_CAMPAIGNS: LedAdboardCampaign[] = [
  {
    id: 'fm_dynasty',
    brand: 'FOOTBALL MANAGER 15/16',
    headline: 'BUILD YOUR FOOTBALL DYNASTY',
    subline: 'TACTICS · SCOUTING · 3D MATCH ENGINE · OUT NOW',
    bgPrimary: '#0f172a',
    bgSecondary: '#1e1b4b',
    textColor: '#f8fafc',
    accentColor: '#38bdf8',
    badgeText: 'FM PRO 3D',
    pattern: 'SCANLINE_WAVE',
  },
  {
    id: 'ucl_respect',
    brand: 'UEFA CHAMPIONS LEAGUE',
    headline: 'RESPECT · ROAD TO THE FINAL',
    subline: 'THE ULTIMATE EUROPEAN CLUB COMPETITION',
    bgPrimary: '#081229',
    bgSecondary: '#172554',
    textColor: '#ffffff',
    accentColor: '#60a5fa',
    badgeText: 'UEFA OFFICIAL',
    pattern: 'STARBALL_PULSE',
  },
  {
    id: 'fly_emirates',
    brand: 'FLY EMIRATES',
    headline: 'HELLO TOMORROW · FLY BETTER',
    subline: 'CONNECTING FANS ACROSS 150+ GLOBAL DESTINATIONS',
    bgPrimary: '#991b1b',
    bgSecondary: '#dc2626',
    textColor: '#ffffff',
    accentColor: '#fde047',
    badgeText: 'AIRLINE PARTNER',
    pattern: 'GOLD_SHIMMER',
  },
  {
    id: 'nike_mercurial',
    brand: 'NIKE FOOTBALL',
    headline: 'RISK EVERYTHING · MERCURIAL VAPOR',
    subline: 'ENGINEERED FOR EXPLOSIVE SPEED ON THE PITCH',
    bgPrimary: '#111827',
    bgSecondary: '#31102f',
    textColor: '#ffffff',
    accentColor: '#f97316',
    badgeText: 'JUST DO IT',
    pattern: 'DIAGONAL_SPEED',
  },
  {
    id: 'adidas_predator',
    brand: 'ADIDAS FOOTBALL',
    headline: 'THERE WILL BE HATERS · PREDATOR',
    subline: 'MASTER CONTROL · PRECISION SWERVE · CHAMPIONS KIT',
    bgPrimary: '#020617',
    bgSecondary: '#0f172a',
    textColor: '#f8fafc',
    accentColor: '#22c55e',
    badgeText: '3-STRIPES',
    pattern: 'DIAGONAL_SPEED',
  },
  {
    id: 'pro_tactics_sim',
    brand: 'PRO TACTICS LIVE',
    headline: 'FEEL THE GAME · TRUE BIOMECHANICS',
    subline: 'NEXT-GEN ARTICULATED MOTION & STADIUM ATMOSPHERE',
    bgPrimary: '#064e3b',
    bgSecondary: '#047857',
    textColor: '#ecfdf5',
    accentColor: '#34d399',
    badgeText: 'MATCH ENGINE',
    pattern: 'SCANLINE_WAVE',
  },
  {
    id: 'qatar_airways',
    brand: 'QATAR AIRWAYS',
    headline: 'GOING PLACES TOGETHER',
    subline: 'OFFICIAL WORLD FOOTBALL TOURNAMENT PARTNER',
    bgPrimary: '#4c0519',
    bgSecondary: '#881337',
    textColor: '#fff1f2',
    accentColor: '#fbbf24',
    badgeText: 'WORLD PARTNER',
    pattern: 'GOLD_SHIMMER',
  },
  {
    id: 'garuda_mandiri',
    brand: 'GARUDA & BANK MANDIRI',
    headline: 'GARUDA DI DADAKU · MENUJU PENTAS DUNIA',
    subline: 'DUKUNG TIMNAS & KOMPETISI SEPAKBOLA PRESTISIUS',
    bgPrimary: '#7f1d1d',
    bgSecondary: '#1e3a8a',
    textColor: '#ffffff',
    accentColor: '#facc15',
    badgeText: 'OFFICIAL PARTNER',
    pattern: 'STARBALL_PULSE',
  },
];

export interface Stadium3DPresetSpec {
  id: Stadium3DArchitectureId;
  name: string;
  subtitle: string;
  tiers: number;
  roofCoverage: number;
  hasIconicArch: boolean;
  hasGlowingDome: boolean;
  hasRunningTrack: boolean;
  facadeColor: string;
  roofColor: string;
  seatPrimary: string;
  seatSecondary: string;
}

export const STADIUM_3D_PRESETS: Stadium3DPresetSpec[] = [
  {
    id: 'ROYAL_CATHEDRAL',
    name: 'Royal Euro Cathedral',
    subtitle: 'Stadion 3 Tingkat Curam ala Bernabéu / San Siro',
    tiers: 3,
    roofCoverage: 0.78,
    hasIconicArch: false,
    hasGlowingDome: false,
    hasRunningTrack: false,
    facadeColor: '#1e293b',
    roofColor: '#334155',
    seatPrimary: '#1d4ed8',
    seatSecondary: '#eff6ff',
  },
  {
    id: 'WEMBLEY_ARCH',
    name: 'Grand Finale Arch Arena',
    subtitle: 'Lengkungan Baja Raksasa Bercahaya ala Wembley / GBK',
    tiers: 2,
    roofCoverage: 0.85,
    hasIconicArch: true,
    hasGlowingDome: false,
    hasRunningTrack: false,
    facadeColor: '#1e1b4b',
    roofColor: '#475569',
    seatPrimary: '#dc2626',
    seatSecondary: '#fef2f2',
  },
  {
    id: 'ALLIANZ_DOME',
    name: 'Neo Translucent Dome',
    subtitle: 'Fasad Kubah LED Menyala Sesuai Warna Klub ala Allianz',
    tiers: 3,
    roofCoverage: 0.92,
    hasIconicArch: false,
    hasGlowingDome: true,
    hasRunningTrack: false,
    facadeColor: '#0f172a',
    roofColor: '#e2e8f0',
    seatPrimary: '#0284c7',
    seatSecondary: '#f8fafc',
  },
  {
    id: 'CLASSIC_ULTRAS_ARENA',
    name: 'Ultras Cauldron & Track',
    subtitle: 'Stadion Terbuka Klasik dengan Lintasan Atletik & Banner Ultras',
    tiers: 2,
    roofCoverage: 0.45,
    hasIconicArch: false,
    hasGlowingDome: false,
    hasRunningTrack: true,
    facadeColor: '#27272a',
    roofColor: '#3f3f46',
    seatPrimary: '#b91c1c',
    seatSecondary: '#facc15',
  },
];

export interface Trophy3DSpec {
  archetype: Trophy3DArchetypeId;
  title: string;
  primaryMetal: string;
  secondaryMetal: string;
  ribbonColorA: string;
  ribbonColorB: string;
  heightScale: number;
}

export function resolveAuthenticTrophy3DSpec(
  competitionName?: string,
  stageLabel?: string
): Trophy3DSpec {
  const raw = `${competitionName || ''} ${stageLabel || ''}`.toUpperCase();

  if (
    raw.includes('SUPER CUP') ||
    raw.includes('SUPERCOPA') ||
    raw.includes('COMMUNITY SHIELD') ||
    raw.includes('TROPHEE DES CHAMPIONS') ||
    raw.includes('SUPERCOPIA') ||
    raw.includes('SUPERCOPPA') ||
    raw.includes('PIALA SUPER')
  ) {
    return {
      archetype: 'SUPER_CUP_PEDESTAL',
      title: 'Piala Super Resmi',
      primaryMetal: '#e2e8f0',
      secondaryMetal: '#f59e0b',
      ribbonColorA: '#38bdf8',
      ribbonColorB: '#fbbf24',
      heightScale: 1.05,
    };
  }

  if (
    raw.includes('WORLD CUP') ||
    raw.includes('PIALA DUNIA') ||
    raw.includes('WC_') ||
    raw.includes('FIFA')
  ) {
    return {
      archetype: 'FIFA_WORLD_CUP_GOLD',
      title: 'Trofi Emas Piala Dunia',
      primaryMetal: '#fbbf24',
      secondaryMetal: '#10b981',
      ribbonColorA: '#f59e0b',
      ribbonColorB: '#059669',
      heightScale: 1.15,
    };
  }

  if (
    raw.includes('CHAMPIONS LEAGUE') ||
    raw.includes('UCL') ||
    raw.includes('LIGA CHAMPIONS') ||
    raw.includes('EURO_ELITE')
  ) {
    return {
      archetype: 'UCL_BIG_EARS',
      title: 'Trofi Kuping Besar (Big Ears)',
      primaryMetal: '#f1f5f9',
      secondaryMetal: '#94a3b8',
      ribbonColorA: '#1d4ed8',
      ribbonColorB: '#ffffff',
      heightScale: 1.25,
    };
  }

  if (
    raw.includes('EURO ') ||
    raw.includes('PIALA EROPA') ||
    raw.includes('ASIAN CUP') ||
    raw.includes('PIALA ASIA') ||
    raw.includes('AFF') ||
    raw.includes('COPA AMERICA') ||
    raw.includes('INTL')
  ) {
    return {
      archetype: 'EURO_DELAUNAY',
      title: 'Trofi Kontinental Internasional',
      primaryMetal: '#e2e8f0',
      secondaryMetal: '#fbbf24',
      ribbonColorA: '#dc2626',
      ribbonColorB: '#facc15',
      heightScale: 1.15,
    };
  }

  if (
    raw.includes('BUNDESLIGA') ||
    raw.includes('JERMAN') ||
    raw.includes('MEISTERSCHALE')
  ) {
    return {
      archetype: 'MEISTERSCHALE_SHIELD',
      title: 'Meisterschale Perisai Juara',
      primaryMetal: '#e2e8f0',
      secondaryMetal: '#d97706',
      ribbonColorA: '#dc2626',
      ribbonColorB: '#111827',
      heightScale: 1.0,
    };
  }

  if (
    raw.includes('PREMIER LEAGUE') ||
    raw.includes('INGGRIS') ||
    raw.includes('EPL')
  ) {
    return {
      archetype: 'PREMIER_LEAGUE_CROWN',
      title: 'Trofi Mahkota Liga Utama',
      primaryMetal: '#f8fafc',
      secondaryMetal: '#fbbf24',
      ribbonColorA: '#7c3aed',
      ribbonColorB: '#38bdf8',
      heightScale: 1.18,
    };
  }

  if (
    raw.includes('COPA') ||
    raw.includes('FA CUP') ||
    raw.includes('POKAL') ||
    raw.includes('COPPA') ||
    raw.includes('COUPE') ||
    raw.includes('DOMESTIC_CUP') ||
    raw.includes('PIALA DOMESTIK')
  ) {
    return {
      archetype: 'COPA_ROYAL_CUP',
      title: 'Trofi Piala Domestik Kerajaan',
      primaryMetal: '#f1f5f9',
      secondaryMetal: '#fbbf24',
      ribbonColorA: '#dc2626',
      ribbonColorB: '#facc15',
      heightScale: 1.12,
    };
  }

  return {
    archetype: 'PREMIER_LEAGUE_CROWN',
    title: 'Trofi Kejuaraan Resmi',
    primaryMetal: '#f8fafc',
    secondaryMetal: '#fbbf24',
    ribbonColorA: '#2563eb',
    ribbonColorB: '#facc15',
    heightScale: 1.15,
  };
}

export interface Player3DBiomechanicsInput {
  id: string;
  team: 'HOME' | 'AWAY';
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  facingX: number;
  facingY: number;
  stamina: number;
  stridePhase: number;
  kickSwing: number;
  gkDiveTimer: number;
  diveDirY: number;
  diveBallZ?: number;
  gkPunchTimer?: number;
  slideTackleTimer: number;
  knockedDownTimer: number;
  aerialAction:
    | 'NONE'
    | 'HEADER'
    | 'BICYCLE'
    | 'VOLLEY'
    | 'DIVING_HEADER'
    | 'CLEARANCE'
    | 'GK_DIVE';
  isCarrier: boolean;
  isPenaltyTaker?: boolean;
  setPieceType?: string;
  setPieceTimer?: number;
  goalCelebrationTimer?: number;
  isGoalScorer?: boolean;
  isCelebratingTeam?: boolean;
  celebrationStyle?: GoalCelebrationStyle;
  skillMoveActive?: boolean;
}

export type GoalCelebrationStyle =
  | 'KNEE_SLIDE'
  | 'SIUU_JUMP'
  | 'AIRPLANE_RUN'
  | 'FIST_PUMP'
  | 'BACKFLIP_SALTO'
  | 'CORNER_DANCE'
  | 'ZEN_MEDITATION'
  | 'ARCHER_BOW'
  | 'HEART_CROWD'
  | 'EAR_CUP_TAUNT';

export const ALL_GOAL_CELEBRATION_STYLES: GoalCelebrationStyle[] = [
  'KNEE_SLIDE',
  'SIUU_JUMP',
  'AIRPLANE_RUN',
  'FIST_PUMP',
  'BACKFLIP_SALTO',
  'CORNER_DANCE',
  'ZEN_MEDITATION',
  'ARCHER_BOW',
  'HEART_CROWD',
  'EAR_CUP_TAUNT',
];

export interface GoalCelebrationCameraInput {
  timer: number;
  scorerWorldX: number;
  scorerWorldZ: number;
  scorerFacingX: number;
  scorerFacingY: number;
  goalSide: 'LEFT' | 'RIGHT';
}

export interface Player3DJointPose {
  actionState: Player3DActionState;
  leftHipPitch: number;
  rightHipPitch: number;
  leftHipRoll: number;
  rightHipRoll: number;
  leftKneeBend: number;
  rightKneeBend: number;
  leftShoulderPitch: number;
  rightShoulderPitch: number;
  leftShoulderRoll: number;
  rightShoulderRoll: number;
  leftElbowBend: number;
  rightElbowBend: number;
  torsoPitch: number;
  torsoRoll: number;
  torsoYawOffset: number;
  headYaw: number;
  headPitch: number;
  verticalOffset: number;
  groundPitch: number;
  groundRoll: number;
  emitTurfParticles: boolean;
}

/**
 * Evaluates full articulated 3D joint angles for any football action so players
 * never move like stiff robots. Supports idle breathing, walk, jog, high-speed sprint,
 * close-control dribbling & step-overs, pass/shot swing, aerial headers & scissor volleys,
 * horizontal slide tackles, stumbling & falling when tackled, goalkeeper full-stretch dives,
 * penalty run-up stance, and knee-slide / open-arms goal celebrations.
 */
export function evaluatePlayer3DPose(
  input: Player3DBiomechanicsInput,
  ballX: number,
  ballY: number,
  timeSec: number
): Player3DJointPose {
  const speed = Math.hypot(input.vx, input.vy);
  const phase = input.stridePhase || timeSec * 7;

  // Target head look direction towards ball
  const playerYaw = Math.atan2(input.facingY || 0, input.facingX || 1);
  const angleToBall = Math.atan2(ballY - input.y, ballX - input.x);
  let relBallYaw = angleToBall - playerYaw;
  while (relBallYaw > Math.PI) relBallYaw -= Math.PI * 2;
  while (relBallYaw < -Math.PI) relBallYaw += Math.PI * 2;
  const clampedHeadYaw = Math.max(-0.75, Math.min(0.75, relBallYaw * 0.65));

  // 1. TACKLED FALL & TUMBLE RECOVERY
  if (input.knockedDownTimer > 0) {
    const t = input.knockedDownTimer;
    // t goes from ~1.5 down to 0
    const gettingUp = t < 0.45;
    const fallProgress = gettingUp ? t / 0.45 : Math.min(1, (1.5 - t) * 2.5);
    return {
      actionState: 'TACKLED_FALL',
      leftHipPitch: gettingUp ? -0.9 : 0.45 * Math.sin(timeSec * 8),
      rightHipPitch: gettingUp ? -0.4 : -0.35,
      leftHipRoll: 0.18,
      rightHipRoll: -0.18,
      leftKneeBend: gettingUp ? 1.35 : 0.85,
      rightKneeBend: gettingUp ? 1.1 : 0.65,
      leftShoulderPitch: gettingUp ? -1.1 : -1.4,
      rightShoulderPitch: gettingUp ? -1.1 : -1.2,
      leftShoulderRoll: 0.35,
      rightShoulderRoll: -0.35,
      leftElbowBend: 0.7,
      rightElbowBend: 0.8,
      torsoPitch: gettingUp ? 0.12 : 0.08 * fallProgress,
      torsoRoll: 0.14 * Math.sin(t * 6),
      torsoYawOffset: 0,
      headYaw: 0,
      headPitch: -0.35,
      verticalOffset: gettingUp ? -0.35 : -0.64 * fallProgress,
      groundPitch: gettingUp ? 0.45 : 1.24 * fallProgress,
      groundRoll: 0.25 * fallProgress,
      emitTurfParticles: t > 1.0,
    };
  }

  // 2. GOALKEEPER LATERAL / HIGH DIVE & PARRY (Differentiated low ground stretch vs high top-corner fingertip parry!)
  if (input.gkDiveTimer > 0) {
    // Home GK faces +X (yaw +PI/2): local -X is world +Z (South), so +groundRoll leans toward +Z (diveDirY > 0).
    // Away GK faces -X (yaw -PI/2): local -X is world -Z (North), so roll sign must flip to dive toward the ball!
    const facingSideSign = input.team === 'AWAY' ? -1 : 1;
    const dir = (input.diveDirY >= 0 ? 1 : -1) * facingSideSign;
    const diveIntensity = Math.min(1, input.gkDiveTimer * 1.4);
    const ballHeight = input.diveBallZ ?? 0.55;
    const isHighTopCornerDive = ballHeight >= 0.78;
    const diveArc = Math.sin(diveIntensity * Math.PI);
    return {
      actionState: 'GK_DIVE',
      leftHipPitch: isHighTopCornerDive ? -0.35 : -0.18,
      rightHipPitch: isHighTopCornerDive ? -0.22 : -0.1,
      leftHipRoll: (isHighTopCornerDive ? 0.22 : 0.16) * dir,
      rightHipRoll: (isHighTopCornerDive ? -0.18 : -0.12) * dir,
      leftKneeBend: isHighTopCornerDive ? 0.62 : 0.32,
      rightKneeBend: isHighTopCornerDive ? 0.45 : 0.22,
      leftShoulderPitch: isHighTopCornerDive ? -2.86 : -2.55,
      rightShoulderPitch: isHighTopCornerDive ? -2.86 : -2.55,
      leftShoulderRoll: isHighTopCornerDive ? 0.18 : 0.32,
      rightShoulderRoll: isHighTopCornerDive ? -0.18 : -0.32,
      leftElbowBend: isHighTopCornerDive ? 0.12 : 0.26,
      rightElbowBend: isHighTopCornerDive ? 0.12 : 0.26,
      torsoPitch: isHighTopCornerDive ? 0.05 : 0.16,
      torsoRoll: (isHighTopCornerDive ? 0.22 : 0.14) * dir * diveIntensity,
      torsoYawOffset: 0,
      headYaw: 0.28 * dir,
      headPitch: isHighTopCornerDive ? -0.45 : -0.22,
      verticalOffset: isHighTopCornerDive
        ? 0.56 * diveArc - 0.16 * (1 - diveIntensity)
        : 0.16 * diveArc - 0.44 * (1 - diveIntensity),
      groundPitch: isHighTopCornerDive ? 0.04 : 0.12,
      groundRoll: (isHighTopCornerDive ? 0.94 : 1.28) * dir * diveIntensity,
      emitTurfParticles: input.gkDiveTimer < 0.38,
    };
  }

  // 2b. GOALKEEPER AERIAL PUNCH / HIGH CLAIM (Leaping upward with fist/gloves above crowd in 6-yard box)
  if (
    input.role === 'GK' &&
    ((input.gkPunchTimer || 0) > 0 ||
      (input.z > 0.15 &&
        (input.aerialAction === 'HEADER' || input.aerialAction === 'CLEARANCE')))
  ) {
    return {
      actionState: 'GK_PUNCH',
      leftHipPitch: -0.58, // Lead knee raised for aerial protection
      rightHipPitch: 0.18,
      leftHipRoll: 0.12,
      rightHipRoll: -0.1,
      leftKneeBend: 1.25,
      rightKneeBend: 0.45,
      leftShoulderPitch: -1.55,
      rightShoulderPitch: -2.95, // Punching fist stretched straight vertically above head!
      leftShoulderRoll: 0.35,
      rightShoulderRoll: -0.14,
      leftElbowBend: 0.72,
      rightElbowBend: 0.12,
      torsoPitch: -0.08,
      torsoRoll: -0.12,
      torsoYawOffset: 0.16,
      headYaw: clampedHeadYaw * 0.5,
      headPitch: -0.42,
      verticalOffset: Math.max(0.42, input.z * 0.62),
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 3. SLIDE TACKLE (HORIZONTAL GROUND EXTENSION + TURF SPRAY — realistic reclined angle!)
  if (input.slideTackleTimer > 0) {
    return {
      actionState: 'SLIDE_TACKLE',
      leftHipPitch: -1.35, // Lead tackling leg extended straight forward
      rightHipPitch: -0.35, // Trailing leg tucked under
      leftHipRoll: 0.1,
      rightHipRoll: -0.25,
      leftKneeBend: 0.08, // Almost straight lead leg
      rightKneeBend: 1.45, // Deeply bent trailing leg
      leftShoulderPitch: 0.55,
      rightShoulderPitch: -0.85,
      leftShoulderRoll: 0.45,
      rightShoulderRoll: -0.45,
      leftElbowBend: 0.65,
      rightElbowBend: 0.9,
      torsoPitch: -0.18,
      torsoRoll: 0.14,
      torsoYawOffset: 0.2,
      headYaw: clampedHeadYaw,
      headPitch: 0.45,
      verticalOffset: -0.62,
      groundPitch: -0.78, // Reclined ~-55deg back into the turf slide
      groundRoll: 0.22,
      emitTurfParticles: true,
    };
  }

  // 4. GOAL CELEBRATION (MULTI-PHASE: SPRINT TO CORNER -> ICONIC KNEE SLIDE / SIUUU / AIRPLANE / FIST PUMP!)
  if ((input.goalCelebrationTimer || 0) > 0 && input.isCelebratingTeam) {
    const celebTimer = input.goalCelebrationTimer || 0;
    if (input.isGoalScorer) {
      const style: GoalCelebrationStyle = input.celebrationStyle || 'KNEE_SLIDE';

      // Initial ecstatic sprint toward the corner flag before dropping into the signature finish pose!
      if (celebTimer > 1.95) {
        const sRun = Math.sin(phase * 1.15);
        const cRun = Math.cos(phase * 1.15);
        return {
          actionState: 'CELEBRATE_ARMS',
          leftHipPitch: sRun * 1.05,
          rightHipPitch: -sRun * 1.05,
          leftHipRoll: 0.08,
          rightHipRoll: -0.08,
          leftKneeBend: 0.25 + Math.max(0, -cRun) * 1.25,
          rightKneeBend: 0.25 + Math.max(0, cRun) * 1.25,
          leftShoulderPitch: -1.55,
          rightShoulderPitch: -1.55,
          leftShoulderRoll: 1.28, // Wide outstretched airplane celebration sprint!
          rightShoulderRoll: -1.28,
          leftElbowBend: 0.25,
          rightElbowBend: 0.25,
          torsoPitch: 0.24,
          torsoRoll: Math.sin(timeSec * 5.5) * 0.18,
          torsoYawOffset: 0,
          headYaw: Math.sin(timeSec * 4) * 0.25,
          headPitch: -0.25,
          verticalOffset: Math.abs(sRun) * 0.12,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: true,
        };
      }

      if (style === 'SIUU_JUMP') {
        // Iconic leaping spin-turn and power landing with arms thrust wide & back!
        const jumpProgress = Math.max(0, Math.min(1, (1.95 - celebTimer) / 0.75));
        const inAir = jumpProgress < 0.72;
        const arc = inAir ? Math.sin((jumpProgress / 0.72) * Math.PI) : 0;
        return {
          actionState: 'CELEBRATE_SLIDE',
          leftHipPitch: inAir ? -0.35 : -0.18,
          rightHipPitch: inAir ? -0.35 : -0.18,
          leftHipRoll: inAir ? 0.16 : 0.34,
          rightHipRoll: inAir ? -0.16 : -0.34,
          leftKneeBend: inAir ? 0.85 : 0.42,
          rightKneeBend: inAir ? 0.85 : 0.42,
          leftShoulderPitch: inAir ? -2.45 : 0.55,
          rightShoulderPitch: inAir ? -2.45 : 0.55,
          leftShoulderRoll: inAir ? 0.45 : 1.05,
          rightShoulderRoll: inAir ? -0.45 : -1.05,
          leftElbowBend: inAir ? 0.75 : 0.2,
          rightElbowBend: inAir ? 0.75 : 0.2,
          torsoPitch: inAir ? -0.15 : -0.24,
          torsoRoll: 0,
          torsoYawOffset: inAir ? jumpProgress * Math.PI * 2.2 : 0,
          headYaw: 0,
          headPitch: -0.35,
          verticalOffset: inAir ? arc * 0.65 : -0.06,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: !inAir && jumpProgress < 0.9,
        };
      }

      if (style === 'AIRPLANE_RUN') {
        const sRun = Math.sin(phase * 1.1);
        const cRun = Math.cos(phase * 1.1);
        const bank = Math.sin(timeSec * 3.8) * 0.28;
        return {
          actionState: 'CELEBRATE_SLIDE',
          leftHipPitch: sRun * 0.85,
          rightHipPitch: -sRun * 0.85,
          leftHipRoll: 0.1,
          rightHipRoll: -0.1,
          leftKneeBend: 0.35 + Math.max(0, -cRun) * 0.95,
          rightKneeBend: 0.35 + Math.max(0, cRun) * 0.95,
          leftShoulderPitch: -0.15,
          rightShoulderPitch: -0.15,
          leftShoulderRoll: 1.48, // Full horizontal airplane wings!
          rightShoulderRoll: -1.48,
          leftElbowBend: 0.12,
          rightElbowBend: 0.12,
          torsoPitch: 0.18,
          torsoRoll: bank,
          torsoYawOffset: 0,
          headYaw: Math.sin(timeSec * 3.5) * 0.3,
          headPitch: -0.22,
          verticalOffset: Math.abs(sRun) * 0.11,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: true,
        };
      }

      if (style === 'FIST_PUMP' || style === 'HEART_CROWD' || style === 'EAR_CUP_TAUNT') {
        const pump = Math.sin(timeSec * 9.5);
        const jump = style === 'FIST_PUMP' ? Math.max(0, Math.sin(timeSec * 6.5)) * 0.36 : 0;
        const isHeart = style === 'HEART_CROWD';
        const isEarCup = style === 'EAR_CUP_TAUNT';
        return {
          actionState: 'CELEBRATE_SLIDE',
          leftHipPitch: -0.15,
          rightHipPitch: 0.15,
          leftHipRoll: 0.18,
          rightHipRoll: -0.18,
          leftKneeBend: jump > 0.08 ? 0.72 : 0.25,
          rightKneeBend: jump > 0.08 ? 0.72 : 0.25,
          leftShoulderPitch: isHeart ? -1.45 : isEarCup ? -0.35 : -2.25 + pump * 0.45,
          rightShoulderPitch: isHeart ? -1.45 : isEarCup ? -1.85 : -2.25 - pump * 0.45,
          leftShoulderRoll: isHeart ? -0.25 : 0.55,
          rightShoulderRoll: isHeart ? 0.25 : isEarCup ? -0.35 : -0.55,
          leftElbowBend: isHeart ? 1.35 : 0.85,
          rightElbowBend: isHeart ? 1.35 : isEarCup ? 1.45 : 0.85,
          torsoPitch: -0.22,
          torsoRoll: isEarCup ? -0.18 : pump * 0.12,
          torsoYawOffset: Math.sin(timeSec * 3.5) * 0.25,
          headYaw: isEarCup ? -0.35 : Math.sin(timeSec * 4) * 0.3,
          headPitch: -0.35,
          verticalOffset: jump,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: false,
        };
      }

      if (style === 'BACKFLIP_SALTO') {
        // Acrobatic mid-air backflip tuck -> superhero two-foot landing!
        const flipProg = Math.max(0, Math.min(1, (1.95 - celebTimer) / 0.85));
        const inAir = flipProg < 0.78;
        const arc = inAir ? Math.sin((flipProg / 0.78) * Math.PI) : 0;
        const flipPitch = inAir ? -(flipProg / 0.78) * Math.PI * 2 : 0;
        return {
          actionState: 'CELEBRATE_BACKFLIP',
          leftHipPitch: inAir ? -1.25 : -0.45,
          rightHipPitch: inAir ? -1.25 : -0.45,
          leftHipRoll: 0.2,
          rightHipRoll: -0.2,
          leftKneeBend: inAir ? 1.45 : 0.65,
          rightKneeBend: inAir ? 1.45 : 0.65,
          leftShoulderPitch: inAir ? -1.35 : -2.25,
          rightShoulderPitch: inAir ? -1.35 : -2.25,
          leftShoulderRoll: inAir ? 0.35 : 0.85,
          rightShoulderRoll: inAir ? -0.35 : -0.85,
          leftElbowBend: inAir ? 1.1 : 0.3,
          rightElbowBend: inAir ? 1.1 : 0.3,
          torsoPitch: inAir ? -0.25 : -0.18,
          torsoRoll: 0,
          torsoYawOffset: 0,
          headYaw: 0,
          headPitch: -0.3,
          verticalOffset: inAir ? arc * 0.92 : -0.12,
          groundPitch: flipPitch,
          groundRoll: 0,
          emitTurfParticles: !inAir && flipProg < 0.94,
        };
      }

      if (style === 'CORNER_DANCE') {
        // Rhythmic South American samba groove at the corner flag
        const groove = Math.sin(timeSec * 10.5);
        const step = Math.cos(timeSec * 10.5);
        return {
          actionState: 'CELEBRATE_DANCE',
          leftHipPitch: groove * 0.55 - 0.2,
          rightHipPitch: -groove * 0.55 - 0.2,
          leftHipRoll: 0.16 + groove * 0.12,
          rightHipRoll: -0.16 + groove * 0.12,
          leftKneeBend: 0.45 + Math.max(0, step) * 0.65,
          rightKneeBend: 0.45 + Math.max(0, -step) * 0.65,
          leftShoulderPitch: -0.95 + groove * 0.55,
          rightShoulderPitch: -0.95 - groove * 0.55,
          leftShoulderRoll: 0.48 + Math.abs(groove) * 0.25,
          rightShoulderRoll: -0.48 - Math.abs(groove) * 0.25,
          leftElbowBend: 1.25,
          rightElbowBend: 1.25,
          torsoPitch: 0.12,
          torsoRoll: groove * 0.24,
          torsoYawOffset: step * 0.32,
          headYaw: -groove * 0.28,
          headPitch: -0.12,
          verticalOffset: Math.abs(groove) * 0.09,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: false,
        };
      }

      if (style === 'ZEN_MEDITATION') {
        // Haaland-style seated lotus meditation on the turf with hands resting on knees
        const breathe = Math.sin(timeSec * 3.2) * 0.03;
        return {
          actionState: 'CELEBRATE_ZEN',
          leftHipPitch: -1.45,
          rightHipPitch: -1.45,
          leftHipRoll: 0.62,
          rightHipRoll: -0.62,
          leftKneeBend: 1.85,
          rightKneeBend: 1.85,
          leftShoulderPitch: -0.25,
          rightShoulderPitch: -0.25,
          leftShoulderRoll: 0.38,
          rightShoulderRoll: -0.38,
          leftElbowBend: 0.42,
          rightElbowBend: 0.42,
          torsoPitch: -0.05 + breathe,
          torsoRoll: 0,
          torsoYawOffset: 0,
          headYaw: 0,
          headPitch: -0.08,
          verticalOffset: -0.58,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: false,
        };
      }

      if (style === 'ARCHER_BOW') {
        // Cavani-style drop to one knee aiming bow and arrow toward the stadium upper tier
        const drawPull = Math.min(1, Math.max(0, (1.95 - celebTimer) * 1.4));
        return {
          actionState: 'CELEBRATE_ARCHER',
          leftHipPitch: -1.25, // Front kneeling lunged leg
          rightHipPitch: 0.22, // Back knee on turf
          leftHipRoll: 0.12,
          rightHipRoll: -0.12,
          leftKneeBend: 1.35,
          rightKneeBend: 1.65,
          leftShoulderPitch: -1.52, // Bow arm extended straight forward & up
          rightShoulderPitch: -1.42, // Draw-string arm pulled back to cheek
          leftShoulderRoll: 0.15,
          rightShoulderRoll: -0.55,
          leftElbowBend: 0.08,
          rightElbowBend: 0.55 + drawPull * 0.85,
          torsoPitch: -0.18,
          torsoRoll: -0.08,
          torsoYawOffset: 0.35,
          headYaw: -0.32,
          headPitch: -0.28,
          verticalOffset: -0.42,
          groundPitch: 0,
          groundRoll: 0,
          emitTurfParticles: false,
        };
      }

      // Default signature: Iconic KNEE SLIDE with spraying turf & wide open chest!
      const slideWave = Math.sin(timeSec * 8) * 0.08;
      return {
        actionState: 'CELEBRATE_SLIDE',
        leftHipPitch: -0.45,
        rightHipPitch: -0.45,
        leftHipRoll: 0.15,
        rightHipRoll: -0.15,
        leftKneeBend: 1.85, // Both knees bent on the turf for knee slide
        rightKneeBend: 1.85,
        leftShoulderPitch: -1.45 + slideWave,
        rightShoulderPitch: -1.45 - slideWave,
        leftShoulderRoll: 0.95, // Arms spread wide open
        rightShoulderRoll: -0.95,
        leftElbowBend: 0.35,
        rightElbowBend: 0.35,
        torsoPitch: -0.32, // Leaning back triumphantly
        torsoRoll: slideWave,
        torsoYawOffset: 0,
        headYaw: Math.sin(timeSec * 4) * 0.35,
        headPitch: -0.35, // Looking up at the crowd
        verticalOffset: -0.48,
        groundPitch: 0,
        groundRoll: 0,
        emitTurfParticles: true,
      };
    }

    const jumpCheer = Math.max(0, Math.sin(timeSec * 7 + input.x)) * 0.25;
    return {
      actionState: 'CELEBRATE_ARMS',
      leftHipPitch: Math.sin(phase) * 0.55,
      rightHipPitch: -Math.sin(phase) * 0.55,
      leftHipRoll: 0.1,
      rightHipRoll: -0.1,
      leftKneeBend: 0.45 + Math.max(0, -Math.sin(phase)) * 0.5,
      rightKneeBend: 0.45 + Math.max(0, Math.sin(phase)) * 0.5,
      leftShoulderPitch: -2.35, // Fist pump / both arms raised high
      rightShoulderPitch: -2.35,
      leftShoulderRoll: 0.55,
      rightShoulderRoll: -0.55,
      leftElbowBend: 0.45,
      rightElbowBend: 0.45,
      torsoPitch: -0.1,
      torsoRoll: Math.sin(timeSec * 6) * 0.12,
      torsoYawOffset: 0,
      headYaw: clampedHeadYaw,
      headPitch: -0.25,
      verticalOffset: jumpCheer,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 5. AERIAL HEADER / DIVING HEADER / BICYCLE SALTO & SCISSOR VOLLEY
  if (input.z > 0.12 || input.aerialAction !== 'NONE') {
    if (input.aerialAction === 'BICYCLE' && input.z >= 1.05) {
      // Full acrobatic overhead bicycle kick salto with scissoring legs!
      const pedal = Math.sin(timeSec * 14) * 0.42;
      return {
        actionState: 'BICYCLE_KICK',
        leftHipPitch: -0.75 + pedal,
        rightHipPitch: -1.95 - pedal * 0.65,
        leftHipRoll: 0.18,
        rightHipRoll: -0.22,
        leftKneeBend: 1.15,
        rightKneeBend: 0.1,
        leftShoulderPitch: -1.15,
        rightShoulderPitch: 0.55,
        leftShoulderRoll: 0.85,
        rightShoulderRoll: -0.85,
        leftElbowBend: 0.55,
        rightElbowBend: 0.55,
        torsoPitch: -0.56,
        torsoRoll: 0.16,
        torsoYawOffset: 0.18,
        headYaw: clampedHeadYaw,
        headPitch: -0.35,
        verticalOffset: Math.max(0.58, input.z * 0.68),
        groundPitch: -0.95, // Deep overhead bicycle lean!
        groundRoll: 0.18,
        emitTurfParticles: false,
      };
    }

    if (input.aerialAction === 'BICYCLE' || input.aerialAction === 'VOLLEY') {
      return {
        actionState: 'VOLLEY_KICK',
        leftHipPitch: -0.45,
        rightHipPitch: -1.75, // High scissor kick leg extension
        leftHipRoll: 0.2,
        rightHipRoll: -0.25,
        leftKneeBend: 0.95,
        rightKneeBend: 0.12,
        leftShoulderPitch: -0.95,
        rightShoulderPitch: 0.65,
        leftShoulderRoll: 0.65,
        rightShoulderRoll: -0.65,
        leftElbowBend: 0.7,
        rightElbowBend: 0.7,
        torsoPitch: -0.52,
        torsoRoll: 0.22,
        torsoYawOffset: 0.25,
        headYaw: clampedHeadYaw,
        headPitch: 0.35,
        verticalOffset: Math.max(0.35, input.z * 0.55),
        groundPitch: -0.22,
        groundRoll: 0.16,
        emitTurfParticles: false,
      };
    }

    if (input.aerialAction === 'DIVING_HEADER') {
      // Full horizontal torpedo diving header!
      return {
        actionState: 'DIVING_HEADER',
        leftHipPitch: 0.48,
        rightHipPitch: 0.56,
        leftHipRoll: 0.12,
        rightHipRoll: -0.12,
        leftKneeBend: 0.55,
        rightKneeBend: 0.65,
        leftShoulderPitch: 0.68, // Arms swept back like wings during torpedo dive
        rightShoulderPitch: 0.68,
        leftShoulderRoll: 0.72,
        rightShoulderRoll: -0.72,
        leftElbowBend: 0.35,
        rightElbowBend: 0.35,
        torsoPitch: 0.36,
        torsoRoll: 0,
        torsoYawOffset: 0,
        headYaw: clampedHeadYaw,
        headPitch: -0.48, // Forehead arched up to strike ball
        verticalOffset: Math.max(0.26, input.z * 0.45),
        groundPitch: 0.76, // Horizontal forward dive angle
        groundRoll: 0,
        emitTurfParticles: false,
      };
    }

    // Standard towering aerial header leap
    return {
      actionState: 'HEADER_JUMP',
      leftHipPitch: 0.35,
      rightHipPitch: 0.45,
      leftHipRoll: 0.1,
      rightHipRoll: -0.1,
      leftKneeBend: 0.95, // Legs tucked back in mid-air header jump
      rightKneeBend: 1.05,
      leftShoulderPitch: -0.85, // Elbows up for aerial leverage
      rightShoulderPitch: -0.85,
      leftShoulderRoll: 0.65,
      rightShoulderRoll: -0.65,
      leftElbowBend: 1.1,
      rightElbowBend: 1.1,
      torsoPitch: 0.28, // Neck/chest snap forward into header
      torsoRoll: 0,
      torsoYawOffset: 0,
      headYaw: clampedHeadYaw,
      headPitch: 0.42, // Forehead snap toward ball
      verticalOffset: Math.max(0.32, input.z * 0.55),
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 6. PENALTY KICK RUN-UP & STUTTER STANCE
  if (
    input.setPieceType === 'PENALTY' &&
    input.isPenaltyTaker &&
    (input.setPieceTimer || 0) > 0
  ) {
    const timer = input.setPieceTimer || 0;
    const isRunningUp = timer < 0.7;
    const runCycle = Math.sin(timeSec * 16);
    return {
      actionState: 'PENALTY_RUNUP',
      leftHipPitch: isRunningUp ? runCycle * 0.85 : -0.25,
      rightHipPitch: isRunningUp ? -runCycle * 0.85 : 0.35,
      leftHipRoll: 0.08,
      rightHipRoll: -0.08,
      leftKneeBend: isRunningUp ? 0.65 + Math.max(0, -runCycle) * 0.5 : 0.35,
      rightKneeBend: isRunningUp ? 0.65 + Math.max(0, runCycle) * 0.5 : 0.45,
      leftShoulderPitch: isRunningUp ? -runCycle * 0.65 : 0.25,
      rightShoulderPitch: isRunningUp ? runCycle * 0.65 : 0.25,
      leftShoulderRoll: 0.3,
      rightShoulderRoll: -0.3,
      leftElbowBend: 0.85,
      rightElbowBend: 0.85,
      torsoPitch: isRunningUp ? 0.32 : 0.18,
      torsoRoll: 0,
      torsoYawOffset: -0.15,
      headYaw: 0,
      headPitch: 0.25,
      verticalOffset: isRunningUp ? Math.abs(runCycle) * 0.08 : 0,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: isRunningUp,
    };
  }

  // 7. PASS, POWER SHOT & GK DROP-KICK SWING (SMOOTH S-CURVE WINDUP -> WHIP STRIKE -> FOLLOW-THROUGH)
  if (input.kickSwing > 0.05) {
    const isGkDropKick = input.role === 'GK' && input.kickSwing > 0.28;
    const isPowerShot = input.kickSwing > 0.65;
    // Map kickSwing (1.0 -> 0.0) into smooth cubic backswing windup, explosive whip strike, and arc follow-through
    const smoothCurve = (u: number) => {
      const c = Math.max(0, Math.min(1, u));
      return c * c * (3 - 2 * c);
    };
    let swingAngle: number;
    let strikeKnee: number;
    if (input.kickSwing > 0.66) {
      const w = smoothCurve((input.kickSwing - 0.66) / 0.34);
      swingAngle = w * 1.02; // Smooth coiled backswing
      strikeKnee = 0.28 + w * 1.12; // Heel cocks up behind thigh
    } else {
      const f = smoothCurve(1 - input.kickSwing / 0.66);
      // Explosive whip forward peak at f=0.45, then gentle arc recovery
      const strikeArc = Math.sin(f * Math.PI);
      swingAngle = -strikeArc * 1.48 + (1 - f) * 0.22;
      strikeKnee = 0.14 + Math.max(0, 1 - strikeArc * 1.35) * 0.55;
    }
    const powerScale = isGkDropKick ? 1.12 : isPowerShot ? 1.05 : 0.85;
    return {
      actionState: isGkDropKick
        ? 'GK_DROP_KICK'
        : isPowerShot
          ? 'KICK_SHOT'
          : 'KICK_PASS',
      leftHipPitch: 0.22 - Math.max(0, -swingAngle) * 0.14, // Planted support leg absorbs impact
      rightHipPitch: swingAngle * powerScale, // Striking leg
      leftHipRoll: 0.14,
      rightHipRoll: -0.16,
      leftKneeBend: 0.36 + Math.max(0, -swingAngle) * 0.12,
      rightKneeBend: strikeKnee,
      leftShoulderPitch: (isGkDropKick ? -1.32 : -0.92) + swingAngle * 0.32, // Counter-balance arm whips opposite leg
      rightShoulderPitch: (isGkDropKick ? 0.68 : 0.48) - swingAngle * 0.28,
      leftShoulderRoll: isGkDropKick ? 0.64 : 0.54,
      rightShoulderRoll: -0.34,
      leftElbowBend: isGkDropKick ? 0.35 : 0.72 + Math.max(0, -swingAngle) * 0.25,
      rightElbowBend: 0.82 + Math.max(0, swingAngle) * 0.35,
      torsoPitch: swingAngle < -0.2 ? -0.18 * Math.min(1, -swingAngle) : 0.2,
      torsoRoll: (isGkDropKick ? -0.26 : -0.2) * (0.65 + 0.35 * Math.min(1, Math.abs(swingAngle))),
      torsoYawOffset: -swingAngle * 0.28,
      headYaw: clampedHeadYaw,
      headPitch: 0.26, // Eyes locked on ball contact
      verticalOffset: (isGkDropKick ? 0.08 : 0.04) * Math.min(1, Math.abs(swingAngle) + 0.25),
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: input.kickSwing > 0.35 && input.kickSwing < 0.75,
    };
  }

  // 7b. THROW-IN OVERHEAD BALL HOLD POSE
  if (input.setPieceType === 'THROW_IN' && input.isCarrier) {
    const sway = Math.sin(timeSec * 4.5) * 0.06;
    return {
      actionState: 'THROW_IN',
      leftHipPitch: -0.18,
      rightHipPitch: 0.16,
      leftHipRoll: 0.08,
      rightHipRoll: -0.08,
      leftKneeBend: 0.24,
      rightKneeBend: 0.22,
      leftShoulderPitch: -2.72 + sway, // Both arms raised overhead holding ball behind head
      rightShoulderPitch: -2.72 + sway,
      leftShoulderRoll: 0.18,
      rightShoulderRoll: -0.18,
      leftElbowBend: 0.55,
      rightElbowBend: 0.55,
      torsoPitch: -0.12 + sway * 0.5,
      torsoRoll: 0,
      torsoYawOffset: 0,
      headYaw: 0,
      headPitch: -0.08,
      verticalOffset: 0,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 7c. GOALKEEPER BALL HOLD IN GLOVED HANDS (walking/standing inside penalty box before distribution)
  if (
    input.role === 'GK' &&
    input.isCarrier &&
    (!input.setPieceType || input.setPieceType === 'NONE')
  ) {
    const isWalking = speed > 0.25;
    const s = isWalking ? Math.sin(phase) : 0;
    const c = isWalking ? Math.cos(phase) : 0;
    const breath = Math.sin(timeSec * 3.0) * 0.03;
    return {
      actionState: 'GK_HOLD',
      leftHipPitch: isWalking ? s * 0.35 : -0.08,
      rightHipPitch: isWalking ? -s * 0.35 : -0.08,
      leftHipRoll: 0.08,
      rightHipRoll: -0.08,
      leftKneeBend: isWalking ? 0.2 + Math.max(0, -c) * 0.35 : 0.18,
      rightKneeBend: isWalking ? 0.2 + Math.max(0, c) * 0.35 : 0.18,
      leftShoulderPitch: -1.08 + breath, // Gloved hands cradling ball securely at chest height
      rightShoulderPitch: -1.08 + breath,
      leftShoulderRoll: -0.16,
      rightShoulderRoll: 0.16,
      leftElbowBend: 1.12,
      rightElbowBend: 1.12,
      torsoPitch: 0.08,
      torsoRoll: isWalking ? s * 0.04 : 0,
      torsoYawOffset: 0,
      headYaw: clampedHeadYaw * 0.4,
      headPitch: 0.08,
      verticalOffset: isWalking ? Math.abs(s) * 0.025 : 0,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 8. CLOSE-CONTROL DRIBBLING, 360° ROULETTE SKILL MOVE & BALL SHIELDING (WHEN CARRYING BALL)
  if (input.isCarrier) {
    if (input.skillMoveActive || (speed > 4.2 && Math.sin(timeSec * 2.1 + input.x * 0.45) > 0.94)) {
      const spinWave = Math.sin(timeSec * 12);
      const cosWave = Math.cos(timeSec * 12);
      return {
        actionState: 'ROULETTE_SKILL',
        leftHipPitch: spinWave * 0.88 - 0.15,
        rightHipPitch: -spinWave * 0.88 - 0.15,
        leftHipRoll: 0.24 + cosWave * 0.18,
        rightHipRoll: -0.24 + cosWave * 0.18,
        leftKneeBend: 0.55 + Math.max(0, -cosWave) * 0.85,
        rightKneeBend: 0.55 + Math.max(0, cosWave) * 0.85,
        leftShoulderPitch: -0.55 - spinWave * 0.45,
        rightShoulderPitch: -0.55 + spinWave * 0.45,
        leftShoulderRoll: 0.52,
        rightShoulderRoll: -0.52,
        leftElbowBend: 1.15,
        rightElbowBend: 1.15,
        torsoPitch: 0.28,
        torsoRoll: cosWave * 0.22,
        torsoYawOffset: Math.sin(timeSec * 8) * 1.15, // Explosive roulette body feint twist!
        headYaw: clampedHeadYaw * 0.4,
        headPitch: 0.28,
        verticalOffset: Math.abs(spinWave) * 0.08 - 0.04,
        groundPitch: 0,
        groundRoll: 0,
        emitTurfParticles: true,
      };
    }

    if (speed > 0.45) {
      const dribbleFreq = phase * 1.35;
      const s = Math.sin(dribbleFreq);
      const c = Math.cos(dribbleFreq);
      const stepOverSway = Math.sin(timeSec * 9) * 0.16;
      return {
        actionState: 'DRIBBLE',
        leftHipPitch: s * 0.78,
        rightHipPitch: -s * 0.78,
        leftHipRoll: 0.12 + stepOverSway,
        rightHipRoll: -0.12 + stepOverSway,
        leftKneeBend: 0.45 + Math.max(0, -c) * 0.75,
        rightKneeBend: 0.45 + Math.max(0, c) * 0.75,
        leftShoulderPitch: -s * 0.65,
        rightShoulderPitch: s * 0.65,
        leftShoulderRoll: 0.32,
        rightShoulderRoll: -0.32,
        leftElbowBend: 1.05,
        rightElbowBend: 1.05,
        torsoPitch: 0.26, // Low center of gravity over the ball
        torsoRoll: stepOverSway, // Upper body feint sway
        torsoYawOffset: stepOverSway * 0.5,
        headYaw: clampedHeadYaw * 0.5,
        headPitch: 0.32, // Glancing down at ball & up at pitch
        verticalOffset: Math.abs(s) * 0.06 - 0.04,
        groundPitch: 0,
        groundRoll: 0,
        emitTurfParticles: speed > 4.2,
      };
    }

    // Physical hold-up / shielding ball stance when carrier is stationary or pivoting
    const scanYaw = Math.sin(timeSec * 3.4) * 0.42;
    return {
      actionState: 'SHIELD_BALL',
      leftHipPitch: -0.32,
      rightHipPitch: -0.18,
      leftHipRoll: 0.22,
      rightHipRoll: -0.22,
      leftKneeBend: 0.52,
      rightKneeBend: 0.48,
      leftShoulderPitch: -0.35,
      rightShoulderPitch: -0.35,
      leftShoulderRoll: 0.58, // Wide elbows shielding defender
      rightShoulderRoll: -0.58,
      leftElbowBend: 1.05,
      rightElbowBend: 1.05,
      torsoPitch: 0.24,
      torsoRoll: Math.sin(timeSec * 4) * 0.06,
      torsoYawOffset: scanYaw * 0.35,
      headYaw: scanYaw,
      headPitch: 0.18,
      verticalOffset: -0.06,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // 9. LOCOMOTION TIERS: ORGANIC LIVING IDLE -> CONTINUOUS SMOOTHSTEP WALK / JOG / HIGH-SPEED SPRINT
  if (speed < 0.35) {
    const seed = (input.x * 0.19 + input.y * 0.13) % (Math.PI * 2);
    const breath = Math.sin(timeSec * 2.35 + seed);
    const weightShift = Math.sin(timeSec * 0.92 + seed * 1.7);
    const microScan = Math.sin(timeSec * 0.62 + seed * 2.3);
    const isGkReady = input.role === 'GK';
    const isFatigued = !isGkReady && input.stamina < 35;
    if (isFatigued) {
      const heavyBreath = Math.sin(timeSec * 4.2 + seed);
      return {
        actionState: 'IDLE',
        leftHipPitch: -0.14 + weightShift * 0.03,
        rightHipPitch: -0.06 - weightShift * 0.03,
        leftHipRoll: 0.11 + weightShift * 0.02,
        rightHipRoll: -0.11 + weightShift * 0.02,
        leftKneeBend: 0.28 + Math.max(0, weightShift) * 0.05,
        rightKneeBend: 0.26 + Math.max(0, -weightShift) * 0.05,
        leftShoulderPitch: 0.18 + heavyBreath * 0.05,
        rightShoulderPitch: 0.18 + heavyBreath * 0.05,
        leftShoulderRoll: 0.44 + heavyBreath * 0.025, // Hands on hips catching breath
        rightShoulderRoll: -0.44 - heavyBreath * 0.025,
        leftElbowBend: 1.28,
        rightElbowBend: 1.28,
        torsoPitch: 0.28 + heavyBreath * 0.048,
        torsoRoll: weightShift * 0.025,
        torsoYawOffset: weightShift * 0.04,
        headYaw: clampedHeadYaw * 0.6 + microScan * 0.06,
        headPitch: 0.26 + heavyBreath * 0.035,
        verticalOffset: -0.05 + heavyBreath * 0.02,
        groundPitch: 0,
        groundRoll: 0,
        emitTurfParticles: false,
      };
    }

    if (isGkReady) {
      const bounceReady = Math.sin(timeSec * 3.4 + seed) * 0.02;
      return {
        actionState: 'IDLE',
        leftHipPitch: -0.28 + weightShift * 0.04,
        rightHipPitch: -0.28 - weightShift * 0.04,
        leftHipRoll: 0.18 + weightShift * 0.02,
        rightHipRoll: -0.18 + weightShift * 0.02,
        leftKneeBend: 0.55 + bounceReady,
        rightKneeBend: 0.55 - bounceReady,
        leftShoulderPitch: -0.34 + breath * 0.05,
        rightShoulderPitch: -0.34 - breath * 0.05,
        leftShoulderRoll: 0.24 + breath * 0.02,
        rightShoulderRoll: -0.24 - breath * 0.02,
        leftElbowBend: 0.98 + breath * 0.04,
        rightElbowBend: 0.98 + breath * 0.04,
        torsoPitch: 0.24 + breath * 0.022,
        torsoRoll: -weightShift * 0.03,
        torsoYawOffset: weightShift * 0.05,
        headYaw: clampedHeadYaw + microScan * 0.05,
        headPitch: 0.06 + breath * 0.02,
        verticalOffset: -0.08 + bounceReady * 0.5,
        groundPitch: 0,
        groundRoll: 0,
        emitTurfParticles: false,
      };
    }

    // Athletic natural standing idle: relaxed shoulders with clean hip clearance, contrapposto weight shift & gentle breathing
    return {
      actionState: 'IDLE',
      leftHipPitch: -0.095 + weightShift * 0.045,
      rightHipPitch: 0.055 - weightShift * 0.045,
      leftHipRoll: 0.055 + weightShift * 0.025,
      rightHipRoll: -0.055 + weightShift * 0.025,
      leftKneeBend: 0.14 + Math.max(0, weightShift) * 0.09,
      rightKneeBend: 0.11 + Math.max(0, -weightShift) * 0.09,
      leftShoulderPitch: -0.06 + breath * 0.04 + weightShift * 0.045,
      rightShoulderPitch: 0.05 - breath * 0.04 - weightShift * 0.045,
      leftShoulderRoll: 0.115 + breath * 0.018, // Relaxed natural arms with crisp hip clearance
      rightShoulderRoll: -0.115 - breath * 0.018,
      leftElbowBend: 0.36 + breath * 0.04 + Math.max(0, -weightShift) * 0.06,
      rightElbowBend: 0.32 - breath * 0.04 + Math.max(0, weightShift) * 0.06,
      torsoPitch: 0.05 + breath * 0.026,
      torsoRoll: -weightShift * 0.036,
      torsoYawOffset: 0.04 + weightShift * 0.065,
      headYaw: Math.max(-0.75, Math.min(0.75, clampedHeadYaw + microScan * 0.1)),
      headPitch: 0.03 + Math.sin(timeSec * 1.15 + seed) * 0.032,
      verticalOffset: breath * 0.014 - Math.abs(weightShift) * 0.008,
      groundPitch: 0,
      groundRoll: 0,
      emitTurfParticles: false,
    };
  }

  // Determine gait tier label while blending ALL joint amplitudes smoothly with speed (zero stair-step pops!)
  const actionState: Player3DActionState =
    speed < 1.85 ? 'WALK' : speed < 4.35 ? 'JOG' : 'SPRINT';

  const smoothstep = (edge0: number, edge1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
  };

  const tWalk = smoothstep(0.35, 1.85, speed);
  const tJog = smoothstep(1.85, 4.35, speed);
  const tSprint = smoothstep(4.35, 6.4, speed);
  const tOverall = smoothstep(0.35, 6.2, speed);

  const hipAmp = 0.28 + tWalk * 0.24 + tJog * 0.42 + tSprint * 0.28;
  const kneeAmp = 0.34 + tWalk * 0.24 + tJog * 0.46 + tSprint * 0.38;
  const armAmp = 0.22 + tWalk * 0.22 + tJog * 0.42 + tSprint * 0.32;
  const elbowBase = 0.36 + tWalk * 0.28 + tJog * 0.56 + tSprint * 0.26;
  const torsoLean = 0.06 + tWalk * 0.06 + tJog * 0.12 + tSprint * 0.12;
  const bounceAmp = 0.016 + tWalk * 0.018 + tJog * 0.038 + tSprint * 0.042;

  const s = Math.sin(phase);
  const c = Math.cos(phase);
  const s2 = Math.sin(phase * 2 - 0.35);

  // Asymmetric athletic stride: forward thigh drive lifts higher than back push-off extension
  const leftHipRaw = s * hipAmp;
  const rightHipRaw = -s * hipAmp;
  const leftHipPitch = leftHipRaw < 0 ? leftHipRaw * (1.08 + tOverall * 0.1) : leftHipRaw * 0.92;
  const rightHipPitch = rightHipRaw < 0 ? rightHipRaw * (1.08 + tOverall * 0.1) : rightHipRaw * 0.92;

  // Dual-peak realistic knee flexion: subtle shock absorption on heel strike + deep recovery heel-kick behind
  const leftSwingFold = Math.pow(Math.max(0, -c), 1.15) * kneeAmp;
  const rightSwingFold = Math.pow(Math.max(0, c), 1.15) * kneeAmp;
  const leftImpactCushion = Math.max(0, s) * 0.12 * (0.4 + tOverall * 0.6);
  const rightImpactCushion = Math.max(0, -s) * 0.12 * (0.4 + tOverall * 0.6);

  // Dynamic elbow pumping: elbow bends tighter on forward arm drive and relaxes open slightly on backswing
  const leftArmDrive = -s * armAmp;
  const rightArmDrive = s * armAmp;
  const leftElbowDynamic = elbowBase + Math.max(0, -leftArmDrive) * 0.28 - Math.max(0, leftArmDrive) * 0.14;
  const rightElbowDynamic = elbowBase + Math.max(0, -rightArmDrive) * 0.28 - Math.max(0, rightArmDrive) * 0.14;

  // Attacking off-the-ball runner raising arm calling for a through-ball
  const isCallingForPass =
    !input.isCarrier &&
    (input.role === 'FWD' || input.role === 'MID') &&
    speed > 3.75 &&
    Math.sin(timeSec * 1.6 + input.y * 0.25) > 0.72;

  return {
    actionState: isCallingForPass ? 'CALL_FOR_BALL' : actionState,
    leftHipPitch,
    rightHipPitch,
    leftHipRoll: 0.045 + tOverall * 0.025 + c * 0.02,
    rightHipRoll: -0.045 - tOverall * 0.025 + c * 0.02,
    leftKneeBend: 0.13 + leftSwingFold + leftImpactCushion,
    rightKneeBend: 0.13 + rightSwingFold + rightImpactCushion,
    leftShoulderPitch: leftArmDrive,
    rightShoulderPitch: isCallingForPass ? -2.35 + s * 0.15 : rightArmDrive,
    leftShoulderRoll: 0.13 + tOverall * 0.09 + Math.max(0, -leftArmDrive) * 0.04,
    rightShoulderRoll: isCallingForPass
      ? -0.32
      : -0.13 - tOverall * 0.09 - Math.max(0, -rightArmDrive) * 0.04,
    leftElbowBend: Math.max(0.24, Math.min(1.68, leftElbowDynamic)),
    rightElbowBend: isCallingForPass
      ? 0.28
      : Math.max(0.24, Math.min(1.68, rightElbowDynamic)),
    torsoPitch: torsoLean + s2 * 0.018 * tOverall,
    torsoRoll: s * (0.035 + tOverall * 0.055),
    torsoYawOffset: -s * (0.065 + tOverall * 0.095),
    headYaw: clampedHeadYaw * 0.75 + s * 0.025,
    headPitch: 0.05 - tOverall * 0.16 + s2 * 0.015,
    verticalOffset: Math.abs(Math.sin(phase - 0.18)) * bounceAmp - 0.018 * tOverall,
    groundPitch: 0,
    groundRoll: 0,
    emitTurfParticles: actionState === 'SPRINT' && Math.abs(s) > 0.92,
  };
}

/**
 * Computes elastic outward vertex deformation for the 3D goal net mesh when a goal is scored.
 */
export function computeGoalNetDeformation(
  localDepthRatio: number, // 0 at goalpost frame -> 1 at back of net
  vertexY: number,
  vertexZ: number,
  impactY: number,
  impactZ: number,
  rippleTimer: number
): { dx: number; dy: number; dz: number } {
  if (rippleTimer <= 0 || localDepthRatio <= 0.02) {
    return { dx: 0, dy: 0, dz: 0 };
  }
  const distSq =
    (vertexY - impactY) * (vertexY - impactY) +
    (vertexZ - impactZ) * (vertexZ - impactZ);
  const radialFalloff = Math.exp(-distSq / 1.85);
  const wave =
    Math.sin(rippleTimer * 18 - Math.sqrt(distSq) * 3.5) *
    Math.min(1, rippleTimer * 1.2);
  const bulge =
    (0.65 * radialFalloff + 0.22 * wave) *
    Math.sin(localDepthRatio * Math.PI * 0.85) *
    Math.min(1, rippleTimer);

  return {
    dx: bulge,
    dy: (vertexY - impactY) * 0.18 * bulge,
    dz: Math.max(0, (vertexZ - impactZ) * 0.15 * bulge),
  };
}

export interface Camera3DTransform {
  position: [number, number, number];
  lookAt: [number, number, number];
  fov: number;
}

export interface FreeOrbitCameraParams {
  azimuthRad: number;
  polarRad: number;
  distance: number;
  targetX?: number;
  targetZ?: number;
}

export interface SetPieceCameraInput {
  type: string;
  ballPitchX: number; // 0..105
  ballPitchY: number; // 0..68
  attTeam?: 'HOME' | 'AWAY';
  timer: number;
}

/**
 * Computes elastic bend & oscillation for the 4 corner flags when the ball, a corner kick,
 * or a celebrating knee-sliding player passes near a corner.
 */
export function computeCornerFlagDeflection(
  cornerWorldX: number,
  cornerWorldZ: number,
  ballWorldX: number,
  ballWorldZ: number,
  celebratingNearCorner: boolean,
  timeSec: number
): { bendPitch: number; bendRoll: number; clothFlutter: number } {
  const dist = Math.hypot(ballWorldX - cornerWorldX, ballWorldZ - cornerWorldZ);
  const proximityImpulse =
    dist < 4.2 ? Math.max(0, (4.2 - dist) / 4.2) * 0.45 : 0;
  const celebrationImpulse = celebratingNearCorner ? 0.52 : 0;
  const totalAmp = Math.max(0.04, proximityImpulse + celebrationImpulse);

  return {
    bendPitch: Math.sin(timeSec * 11 + cornerWorldX) * totalAmp,
    bendRoll: Math.cos(timeSec * 9.5 + cornerWorldZ) * totalAmp * 0.85,
    clothFlutter: 0.25 + Math.sin(timeSec * 16 + cornerWorldX * 0.5) * (0.2 + totalAmp),
  };
}

/**
 * Computes crowd jump vertical bounce & excitement multiplier during goals, near misses,
 * trophy ceremonies, or attacking final-third pressure.
 */
export function computeCrowdJumpWave(
  spectatorIndex: number,
  goalCelebrationTimer: number,
  trophyCeremonyActive: boolean,
  ballWorldX: number,
  timeSec: number
): { jumpY: number; waveArmTilt: number; isPyroActive: boolean } {
  const isGoalOrTrophy = goalCelebrationTimer > 0 || trophyCeremonyActive;
  const inDangerBox = Math.abs(ballWorldX) > 36;
  const amp = isGoalOrTrophy ? 0.55 : inDangerBox ? 0.22 : 0.06;
  const freq = isGoalOrTrophy ? 11.5 : inDangerBox ? 6.5 : 2.8;
  const phase = timeSec * freq + (spectatorIndex % 17) * 0.45;

  return {
    jumpY: Math.max(0, Math.sin(phase)) * amp,
    waveArmTilt: Math.cos(phase) * (isGoalOrTrophy ? 0.45 : 0.12),
    isPyroActive: isGoalOrTrophy,
  };
}

/**
 * Computes smooth 3D camera transform in Three.js world space:
 * World coordinate mapping:
 * X: -52.5 (Left/Home goal) to +52.5 (Right/Away goal)
 * Z: -34 (Far/North touchline) to +34 (Near/South TV touchline)
 * Y: 0 (Turf level) upwards
 */
export type GoalSequencePhase = 'NORMAL' | 'GOAL_IMPACT' | 'GOAL_CLOSEUP' | 'GOAL_REPLAY';

export interface GoalSequenceState {
  phase: GoalSequencePhase;
  isGoalImpact: boolean;
  isGoalCloseUp: boolean;
  isGoalReplay: boolean;
  isSprintToCorner: boolean;
  replayProgress: number; // 0..1 during GOAL_REPLAY
}

/**
 * Evaluates the 3-act 3D Goal Sequence timeline from remaining goalCelebrationTimer (starts at 2.8):
 * - Act 1 GOAL_IMPACT (2.80 .. 2.52 @ 0.45 decay = ~0.62s): Net bulge & GK slump zoom
 * - Act 2 GOAL_CLOSEUP (2.52 .. 0.92 @ 0.45 decay = ~3.55s): Corner sprint -> signature celebration hero zoom
 * - Act 3 GOAL_REPLAY (0.92 .. 0.04 @ 0.20 decay = ~4.40s): True ~0.5x slow-motion recorded buildup + shot replay
 * - Final 0.04s holds freeze frame at replayProgress=1 cleanly until kickoff reset
 */
export function evaluateGoalSequencePhase(
  goalCelebrationTimer: number,
  autoReplayEnabled: boolean,
  hasReplayFrames: boolean
): GoalSequenceState {
  if (goalCelebrationTimer <= 0) {
    return {
      phase: 'NORMAL',
      isGoalImpact: false,
      isGoalCloseUp: false,
      isGoalReplay: false,
      isSprintToCorner: false,
      replayProgress: 0,
    };
  }

  if (goalCelebrationTimer > 2.52) {
    return {
      phase: 'GOAL_IMPACT',
      isGoalImpact: true,
      isGoalCloseUp: false,
      isGoalReplay: false,
      isSprintToCorner: true,
      replayProgress: 0,
    };
  }

  if (autoReplayEnabled && hasReplayFrames && goalCelebrationTimer <= 0.92) {
    const replayProgress = Math.max(
      0,
      Math.min(1, (0.92 - goalCelebrationTimer) / 0.84)
    );
    return {
      phase: 'GOAL_REPLAY',
      isGoalImpact: false,
      isGoalCloseUp: false,
      isGoalReplay: true,
      isSprintToCorner: false,
      replayProgress,
    };
  }

  return {
    phase: 'GOAL_CLOSEUP',
    isGoalImpact: false,
    isGoalCloseUp: true,
    isGoalReplay: false,
    isSprintToCorner: goalCelebrationTimer > 1.95,
    replayProgress: 0,
  };
}

export function computeCamera3DTransform(
  preset: Camera3DPreset,
  ballPitchX: number, // 0..105
  ballPitchY: number, // 0..68
  walkoutTimer: number,
  trophyCeremonyActive: boolean,
  varCheckActive: boolean,
  timeSec: number,
  instantReplaySide: 'LEFT' | 'RIGHT' | null = null,
  freeOrbit?: FreeOrbitCameraParams,
  penaltyShootoutActive = false,
  goalCelebration?: GoalCelebrationCameraInput | null,
  setPieceCam?: SetPieceCameraInput | null,
  replayProgress?: number
): Camera3DTransform {
  const wx = ballPitchX - 52.5;
  const wz = ballPitchY - 34;

  if (trophyCeremonyActive) {
    const orbit = Math.sin(timeSec * 0.45) * 6.5;
    return {
      position: [orbit, 5.2, 13.5],
      lookAt: [0, 2.1, 0],
      fov: 40,
    };
  }

  if (walkoutTimer > 0) {
    // Cinematic tunnel walkout & anthem pan along the lineup
    const panX = Math.sin(timeSec * 0.6) * 7.5;
    return {
      position: [panX, 3.8, 14.5],
      lookAt: [panX * 0.4, 1.4, -4.0],
      fov: 42,
    };
  }

  if (instantReplaySide) {
    // Phase C: True Slow-Mo Goal Action Replay Camera sweeping behind/beside the attacking box
    const goalX = instantReplaySide === 'LEFT' ? -52.5 : 52.5;
    const sign = instantReplaySide === 'LEFT' ? -1 : 1;
    if (typeof replayProgress === 'number') {
      const p = Math.max(0, Math.min(1, replayProgress));
      // Smooth reverse-angle TV arc following buildup -> strike -> GK dive -> net impact
      const sideSign = wz >= 0 ? -1 : 1;
      const sweepZ = sideSign * (11.5 - p * 16.5) + wz * 0.25;
      const camX = goalX - sign * (17.5 - p * 4.5);
      const camY = 6.2 - p * 1.4;
      const lookX = wx * (1 - p * 0.45) + goalX * (p * 0.45);
      const lookZ = wz * 0.55;
      return {
        position: [camX, camY, sweepZ],
        lookAt: [lookX, 1.15, lookZ],
        fov: 36,
      };
    }
    const sweepZ = Math.sin(timeSec * 1.4) * 9.5;
    return {
      position: [goalX - sign * 15.5, 5.8, sweepZ + 6.5],
      lookAt: [goalX, 1.35, wz * 0.4],
      fov: 36,
    };
  }

  if (goalCelebration && goalCelebration.timer > 0) {
    const goalX = goalCelebration.goalSide === 'LEFT' ? -52.5 : 52.5;
    const sign = goalCelebration.goalSide === 'LEFT' ? -1 : 1;

    // Phase A: Dramatic low-angle net impact zoom as the ball ripples the net!
    if (goalCelebration.timer > 2.52) {
      return {
        position: [goalX - sign * 10.6, 2.75, wz * 0.35 + 5.2],
        lookAt: [goalX + sign * 0.6, 1.35, wz * 0.25],
        fov: 33,
      };
    }

    // Phase B: FIFA / EA FC / PES Style Close-Up Goal Celebration Hero Zoom Camera!
    const sx = goalCelebration.scorerWorldX;
    const sz = goalCelebration.scorerWorldZ;
    const fMag = Math.hypot(
      goalCelebration.scorerFacingX,
      goalCelebration.scorerFacingY
    );
    const fx = fMag > 0.05 ? goalCelebration.scorerFacingX / fMag : -Math.sign(sx || 1);
    const fz = fMag > 0.05 ? goalCelebration.scorerFacingY / fMag : -Math.sign(sz || 1);

    // Smooth hero orbit across the front of the scorer so we clearly see face, jersey, full pose, and teammates mobbing
    const orbitAngle = Math.sin(timeSec * 0.85) * 0.34;
    const cosA = Math.cos(orbitAngle);
    const sinA = Math.sin(orbitAngle);
    const dirX = fx * cosA - fz * sinA;
    const dirZ = fx * sinA + fz * cosA;
    const heroDist = 4.65;

    // Keep camera safely inside stadium inner perimeter so stands/adboards never clip the shot
    let camX = sx + dirX * heroDist;
    let camZ = sz + dirZ * heroDist;
    if (Math.abs(camX) > 50.5 || Math.abs(camZ) > 32.4) {
      camX = sx - Math.sign(sx || 1) * 3.6 + sinA * 1.2;
      camZ = sz - Math.sign(sz || 1) * 2.8 + cosA * 1.0;
    }
    camX = Math.max(-50.5, Math.min(50.5, camX));
    camZ = Math.max(-32.4, Math.min(32.4, camZ));
    const camY = 1.55 + Math.sin(timeSec * 1.05) * 0.09;

    return {
      position: [camX, camY, camZ],
      lookAt: [sx, 0.98, sz],
      fov: 30,
    };
  }

  if (varCheckActive) {
    // Focus on the North Touchline VAR Referee Review Area (RRA) monitor at (4.2, 0, -35.0), clear of the center tunnel & trophy plinth
    return {
      position: [6.8, 2.55, -27.4],
      lookAt: [4.2, 1.35, -34.4],
      fov: 38,
    };
  }

  if (penaltyShootoutActive && preset !== '3D_FREE_ORBIT') {
    // Dramatic over-the-shoulder Penalty Shootout broadcast camera behind the spot (supports either end!)
    const shootGoalSign = ballPitchX < 36 ? -1 : 1;
    const swayZ = Math.sin(timeSec * 0.7) * 1.2;
    return {
      position: [shootGoalSign * 31.5, 4.1, 5.8 + swayZ],
      lookAt: [shootGoalSign * 50.5, 1.35, 0],
      fov: 37,
    };
  }

  // Dedicated Dramatic Set-Piece Broadcast Cameras (In-Match PENALTY, Attacking FREE_KICK, and CORNER!)
  if (setPieceCam && setPieceCam.timer > 0 && preset !== '3D_FREE_ORBIT') {
    const spWx = setPieceCam.ballPitchX - 52.5;
    const spWz = setPieceCam.ballPitchY - 34;
    if (setPieceCam.type === 'PENALTY') {
      const penGoalSign =
        setPieceCam.attTeam === 'AWAY'
          ? -1
          : setPieceCam.attTeam === 'HOME'
            ? 1
            : spWx < 0
              ? -1
              : 1;
      const swayZ = Math.sin(timeSec * 0.75) * 1.05;
      return {
        position: [penGoalSign * 31.5, 4.0, 5.4 + swayZ],
        lookAt: [penGoalSign * 50.5, 1.35, 0],
        fov: 37,
      };
    }
    if (setPieceCam.type === 'FREE_KICK' && Math.abs(spWx) > 14) {
      const fkGoalSign =
        setPieceCam.attTeam === 'AWAY'
          ? -1
          : setPieceCam.attTeam === 'HOME'
            ? 1
            : spWx >= 0
              ? 1
              : -1;
      const goalX = fkGoalSign * 52.5;
      const dx = goalX - spWx;
      const dz = -spWz;
      const dist = Math.max(1, Math.hypot(dx, dz));
      const ux = dx / dist;
      const uz = dz / dist;
      const camX = Math.max(-50.5, Math.min(50.5, spWx - ux * 11.2));
      const camZ = Math.max(-32.5, Math.min(32.5, spWz - uz * 11.2 + (spWz >= 0 ? 1.8 : -1.8)));
      return {
        position: [camX, 3.45, camZ],
        lookAt: [goalX * 0.94, 1.35, spWz * 0.15],
        fov: 38,
      };
    }
    if (setPieceCam.type === 'CORNER') {
      const cGoalSign = spWx >= 0 ? 1 : -1;
      const cZSign = spWz >= 0 ? 1 : -1;
      const camX = cGoalSign * 54.8;
      const camZ = cZSign * 35.8;
      return {
        position: [camX, 5.4, camZ],
        lookAt: [cGoalSign * 42.5, 1.45, -cZSign * 2.2],
        fov: 41,
      };
    }
  }

  if (preset === '3D_FREE_ORBIT' && freeOrbit) {
    const tx = freeOrbit.targetX ?? wx * 0.4;
    const tz = freeOrbit.targetZ ?? wz * 0.35;
    const dist = Math.max(12, Math.min(95, freeOrbit.distance));
    const polar = Math.max(0.18, Math.min(1.42, freeOrbit.polarRad));
    const azim = freeOrbit.azimuthRad;
    const cx = tx + dist * Math.sin(polar) * Math.sin(azim);
    const cy = Math.max(2.5, dist * Math.cos(polar));
    const cz = tz + dist * Math.sin(polar) * Math.cos(azim);
    return {
      position: [cx, cy, cz],
      lookAt: [tx, 0.8, tz],
      fov: 40,
    };
  }

  switch (preset) {
    case '3D_DYNAMIC': {
      // Low sideline Action Director camera with subtle attacking-box framing
      const goalBias = Math.abs(wx) > 26 ? Math.sign(wx) * Math.min(4.5, (Math.abs(wx) - 26) * 0.22) : 0;
      const camX = wx * 0.78 + goalBias * 0.4;
      const camZ = Math.min(39, wz * 0.42 + 23.5);
      return {
        position: [camX, 11.2, camZ],
        lookAt: [wx * 0.9 + goalBias, 0.85, wz * 0.72],
        fov: 42,
      };
    }
    case '3D_BEHIND_GOAL': {
      // End-to-end Pro camera behind the attacking goal
      const lookingRight = wx >= 0;
      const camX = lookingRight ? -66 : 66;
      return {
        position: [camX, 14.5, wz * 0.35],
        lookAt: [wx * 0.65, 1.0, wz * 0.65],
        fov: 45,
      };
    }
    case '3D_TACTICAL': {
      // High panoramic Helicopter / Tactical 3D view
      return {
        position: [wx * 0.25, 54, 42],
        lookAt: [wx * 0.25, 0, -2],
        fov: 42,
      };
    }
    case '3D_BROADCAST':
    default: {
      // Authentic TV Broadcast Master Camera (elevated south gantry with penalty-box focus zoom)
      const boxFactor = Math.max(0, Math.min(1, (Math.abs(wx) - 22) / 26));
      const goalLead = Math.sign(wx) * boxFactor * 4.8;
      const camX = wx * 0.54 + goalLead * 0.35;
      const camY = 24.5 - boxFactor * 2.2;
      const camZ = 48.5 - boxFactor * 3.5;
      const zoomFov = 38 - boxFactor * 4.2;
      return {
        position: [camX, camY, camZ],
        lookAt: [wx * 0.78 + goalLead, 0.7, wz * 0.55 - 1.2],
        fov: Math.max(32, Math.min(41, zoomFov)),
      };
    }
  }
}

export interface Live3DActorSnapshot {
  id: string;
  team: 'HOME' | 'AWAY';
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  facingX: number;
  facingY: number;
  stamina: number;
  stridePhase: number;
  kickSwing: number;
  gkDiveTimer: number;
  diveDirY: number;
  diveBallZ?: number;
  gkPunchTimer?: number;
  slideTackleTimer: number;
  knockedDownTimer: number;
  aerialAction:
    | 'NONE'
    | 'HEADER'
    | 'BICYCLE'
    | 'VOLLEY'
    | 'DIVING_HEADER'
    | 'CLEARANCE'
    | 'GK_DIVE';
  player: Player;
  shirtNumber: number;
  heightCm?: number;
  isCaptain: boolean;
  isPenaltyTaker: boolean;
}

export interface Live3DMatchSnapshot {
  minute: number;
  homeScore: number;
  awayScore: number;
  homeName: string;
  awayName: string;
  homeColorPrimary: string;
  homeColorSecondary: string;
  awayColorPrimary: string;
  awayColorSecondary: string;
  competitionName?: string;
  stageLabel?: string;
  weather: string;
  actors: Live3DActorSnapshot[];
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    spinAngle: number;
    carrierId: string | null;
    targetX?: number;
    targetY?: number;
    inFlight?: boolean;
  };
  officials: {
    refX: number;
    refY: number;
    whistleTimer: number;
    cardColor: 'NONE' | 'YELLOW' | 'RED';
    cardText?: string;
    linesmanTopX: number;
    linesmanTopFlagTimer: number;
    linesmanBotX: number;
    linesmanBotFlagTimer: number;
    fourthOfficialBoardTimer: number;
    stoppageMin?: number;
    subNumberIn?: number;
    subNumberOut?: number;
    subPlayerInName?: string;
    subPlayerOutName?: string;
    subTeam?: 'HOME' | 'AWAY';
    subOutId?: string;
    subInId?: string;
    subOutStartX?: number; // 0..1 normalized pitch X
    subOutStartY?: number; // 0..1 normalized pitch Y
    subInTargetX?: number; // 0..1 normalized pitch X
    subInTargetY?: number; // 0..1 normalized pitch Y
    subProgress?: number; // 0..1 animation progress
    subOutPlayer?: Player;
    subInPlayer?: Player;
  };
  stoppageDisplay?: string;
  offsideLine?: {
    active: boolean;
    x: number; // 0..1 normalized pitch X
    timer: number;
  };
  setPieceType: string;
  setPieceTimer: number;
  setPieceBallX?: number;
  setPieceBallY?: number;
  setPieceAttTeam?: 'HOME' | 'AWAY';
  goalNetRipple: {
    side: 'LEFT' | 'RIGHT' | null;
    timer: number;
    impactY: number;
    impactZ: number;
  };
  woodworkImpact?: {
    side: 'LEFT' | 'RIGHT' | null;
    timer: number;
    impactZ: number;
  };
  goalCelebrationTimer: number;
  celebratingTeam: 'HOME' | 'AWAY' | null;
  lastScorerId: string | null;
  lastScorerName?: string;
  lastScorerNumber?: number;
  lastGoalMinute?: number;
  lastGoalBadge?: string;
  celebrationStyle?: GoalCelebrationStyle;
  varActive: boolean;
  varPhase?: string;
  varDecisionText?: string;
  walkoutTimer: number;
  trophyCeremonyActive: boolean;
  trophyWinnerTeam: 'HOME' | 'AWAY';
  homeFormation?: string;
  awayFormation?: string;
  homeLineupNames?: { number: number; name: string; pos: string }[];
  awayLineupNames?: { number: number; name: string; pos: string }[];
  isMatchPaused?: boolean;
  goalReplayFrames?: GoalReplayFrame[];
  penaltyShootout?: {
    active: boolean;
    round: number;
    homeScore: number;
    awayScore: number;
    homeDots: ('GOAL' | 'MISS')[];
    awayDots: ('GOAL' | 'MISS')[];
    takerId: string | null;
    gkId: string | null;
    takerTeam: 'HOME' | 'AWAY';
    takerName?: string;
  };
}

export type FMHighlightDirectorMode =
  | 'AUTO_KEY_3D'
  | 'AUTO_EXTENDED_3D'
  | 'FULL_3D'
  | 'FULL_2D';

export const FM_HIGHLIGHT_DIRECTOR_MODES: {
  id: FMHighlightDirectorMode;
  shortLabel: string;
  fullLabel: string;
  description: string;
}[] = [
  {
    id: 'FULL_2D',
    shortLabel: '📋 Full 2D',
    fullLabel: '📋 Full Match 2D Taktis (Default)',
    description:
      'Tampilan 2D Taktis Klasik penuh sepanjang pertandingan — paling ringan, cepat & hemat baterai',
  },
  {
    id: 'AUTO_KEY_3D',
    shortLabel: '🎬 Key 3D',
    fullLabel: '🎬 Key Highlights 3D (Opsional)',
    description:
      '2D Taktis saat bola di tengah, otomatis pindah ke 3D Stadion saat peluang emas, tembakan, penalti, VAR & gol',
  },
  {
    id: 'AUTO_EXTENDED_3D',
    shortLabel: '📽️ Extended 3D',
    fullLabel: '📽️ Extended Highlights 3D (Opsional)',
    description:
      '2D Taktis saat biasa, otomatis pindah ke 3D Stadion lebih awal sejak build-up sepertiga akhir & seluruh bola mati',
  },
  {
    id: 'FULL_3D',
    shortLabel: '🏟️ Full 3D',
    fullLabel: '🏟️ Full Match 3D Stadion (Opsional)',
    description:
      'Tampilan 3D Stadion penuh sepanjang pertandingan tanpa kembali ke 2D',
  },
];

export interface FMHighlightEvaluationInput {
  directorMode: FMHighlightDirectorMode;
  preferred3DCamera: Exclude<Camera3DPreset, '2D_CLASSIC'>;
  isMatchActive: boolean;
  ballNormX: number;
  ballNormY: number;
  shotActive: boolean;
  goalCelebrationTimer: number;
  setPieceActive: boolean;
  setPieceKind?: string | null;
  varActive: boolean;
  walkoutTimer: number;
  trophyCeremonyActive: boolean;
  penaltyShootoutActive: boolean;
  cardOrSubActive?: boolean;
  prevHangoverTimer: number;
  dt: number;
}

export interface FMHighlightEvaluationResult {
  activeCameraPreset: Camera3DPreset;
  is3DActive: boolean;
  isHighlightMomentActive: boolean;
  nextHangoverTimer: number;
  tempoMultiplier: number;
  highlightReasonLabel: string | null;
}

/**
 * Football Manager (FM) Automatic 2D <-> 3D Highlight Director.
 * Keeps routine midfield buildup on the fast 2D Tactical Pitch, then automatically
 * transitions to the 3D Stadium Camera at 1x real-time drama speed when a Key or
 * Extended Highlight moment occurs, with a smooth hangover buffer to prevent camera flicker.
 */
export function evaluateFMHighlightDirector(
  input: FMHighlightEvaluationInput
): FMHighlightEvaluationResult {
  const {
    directorMode,
    preferred3DCamera,
    isMatchActive,
    ballNormX,
    shotActive,
    goalCelebrationTimer,
    setPieceActive,
    setPieceKind,
    varActive,
    walkoutTimer,
    trophyCeremonyActive,
    penaltyShootoutActive,
    cardOrSubActive,
    prevHangoverTimer,
    dt,
  } = input;

  if (directorMode === 'FULL_2D') {
    return {
      activeCameraPreset: '2D_CLASSIC',
      is3DActive: false,
      isHighlightMomentActive: false,
      nextHangoverTimer: 0,
      tempoMultiplier: 1.0,
      highlightReasonLabel: null,
    };
  }

  if (directorMode === 'FULL_3D') {
    return {
      activeCameraPreset: preferred3DCamera,
      is3DActive: true,
      isHighlightMomentActive: true,
      nextHangoverTimer: 0,
      tempoMultiplier: 1.0,
      highlightReasonLabel: '🏟️ FULL MATCH 3D STADIUM',
    };
  }

  // AUTO_KEY_3D or AUTO_EXTENDED_3D
  let rawReason: string | null = null;

  if (trophyCeremonyActive) {
    rawReason = '🏆 SEREMONI ANGKAT TROFI 3D';
  } else if (walkoutTimer > 0) {
    // Walkout finishes cleanly with zero hangover so Kick-Off immediately drops into fast 2D in FM mode!
    return {
      activeCameraPreset: preferred3DCamera,
      is3DActive: true,
      isHighlightMomentActive: true,
      nextHangoverTimer: 0,
      tempoMultiplier: 1.0,
      highlightReasonLabel: '🚶 WALKOUT PEMAIN & ANTHEM 3D',
    };
  } else if (goalCelebrationTimer > 0) {
    // Keep 3D locked during full goal celebration + close-up zoom + replay, then drop cleanly to 2D on kick-off reset!
    return {
      activeCameraPreset: preferred3DCamera,
      is3DActive: true,
      isHighlightMomentActive: true,
      nextHangoverTimer: goalCelebrationTimer > 0.25 ? 0.45 : 0,
      tempoMultiplier: 0.92,
      highlightReasonLabel: '⚽ GOL & SELEBRASI 3D',
    };
  } else if (varActive) {
    rawReason = '📺 PENGECEKAN VAR 3D';
  } else if (
    penaltyShootoutActive ||
    (setPieceActive && setPieceKind === 'PENALTY')
  ) {
    rawReason = '🥅 MOMEN PENALTI KRUSIAL 3D';
  } else if (isMatchActive) {
    if (shotActive) {
      rawReason = '🎯 PELUANG EMAS & TEMBAKAN 3D';
    } else if (
      setPieceActive &&
      (setPieceKind === 'CORNER' || setPieceKind === 'FREE_KICK') &&
      (ballNormX <= 0.26 || ballNormX >= 0.74)
    ) {
      rawReason = '🚩 SET-PIECE BERBAHAYA 3D';
    } else if (ballNormX <= 0.19 || ballNormX >= 0.81) {
      rawReason = '⚡ SERANGAN KOTAK PENALTI 3D';
    } else if (directorMode === 'AUTO_EXTENDED_3D') {
      if (cardOrSubActive) {
        rawReason = '🔄 INSIDEN WASIT / PERGANTIAN 3D';
      } else if (setPieceActive && setPieceKind !== 'GOAL_KICK') {
        rawReason = '🚩 BOLA MATI / SET-PIECE 3D';
      } else if (ballNormX <= 0.34 || ballNormX >= 0.66) {
        rawReason = '📽️ BUILD-UP SEPERTIGA AKHIR 3D';
      }
    }
  }

  const holdDuration = directorMode === 'AUTO_EXTENDED_3D' ? 3.4 : 2.3;
  const betweenHighlightTempo =
    directorMode === 'AUTO_KEY_3D' ? 2.4 : 1.85;

  if (rawReason !== null) {
    return {
      activeCameraPreset: preferred3DCamera,
      is3DActive: true,
      isHighlightMomentActive: true,
      nextHangoverTimer: holdDuration,
      tempoMultiplier: 0.92,
      highlightReasonLabel: rawReason,
    };
  }

  if (prevHangoverTimer > 0 && isMatchActive) {
    const nextTimer = Math.max(0, prevHangoverTimer - Math.max(0, dt));
    if (nextTimer > 0) {
      return {
        activeCameraPreset: preferred3DCamera,
        is3DActive: true,
        isHighlightMomentActive: true,
        nextHangoverTimer: nextTimer,
        tempoMultiplier: 1.0,
        highlightReasonLabel: '🎬 MOMEN HIGHLIGHT 3D',
      };
    }
  }

  return {
    activeCameraPreset: '2D_CLASSIC',
    is3DActive: false,
    isHighlightMomentActive: false,
    nextHangoverTimer: 0,
    tempoMultiplier: isMatchActive ? betweenHighlightTempo : 1.0,
    highlightReasonLabel: null,
  };
}

export interface EffectiveMatchTempoInput {
  is3DActive: boolean;
  userSpeedMult: number;
  fmTempoMultiplier: number;
  isGoalCelebration: boolean;
  isGoalReplayPhase?: boolean;
  isShotActive: boolean;
  isSetPiece: boolean;
}

export interface EffectiveMatchTempoResult {
  simDtScale: number;
  minuteStepScale: number;
  goalTimerDecayScale: number;
  penaltySimDtScale: number;
}

/**
 * Separates FM-style fast 2D routine buildup speed from smooth, enjoyable
 * real-time broadcast speed when the 3D Stadium Camera is active.
 * - In 2D mode: respects high speed multipliers (1x / 2x / 4x * between-highlight boost)
 *   so ordinary midfield phases breeze past swiftly like Football Manager.
 * - In 3D mode: decouples shots, goal celebrations, and slow-motion replays COMPLETELY
 *   from 2x/4x/8x fast-forward so the user always enjoys shot arcs, celebrations & ~0.5x replays.
 */
export function computeEffectiveMatchTempo(
  input: EffectiveMatchTempoInput
): EffectiveMatchTempoResult {
  const safeUserSpeed = Math.max(0.5, input.userSpeedMult || 1);
  const safeFmMult = Math.max(0.5, input.fmTempoMultiplier || 1);

  if (!input.is3DActive) {
    if (input.isGoalCelebration) {
      return {
        simDtScale: 0.75,
        minuteStepScale: 0,
        goalTimerDecayScale: 1.0,
        penaltySimDtScale: 1.0,
      };
    }
    const fastScale = Math.min(4.2, safeUserSpeed * safeFmMult);
    return {
      simDtScale: fastScale,
      minuteStepScale: Math.min(5.2, safeUserSpeed * safeFmMult * 1.75),
      goalTimerDecayScale: 1.0,
      penaltySimDtScale: Math.min(2.5, safeUserSpeed),
    };
  }

  // Smooth broadcast human pace in 3D (subtle user speed preference without Benny Hill fast-forward)
  let base3DScale = 0.52;
  if (safeUserSpeed >= 8) {
    base3DScale = 0.82;
  } else if (safeUserSpeed >= 4) {
    base3DScale = 0.72;
  } else if (safeUserSpeed >= 2) {
    base3DScale = 0.62;
  }

  let simDtScale = base3DScale;
  let minuteStepScale = simDtScale * 1.25;
  let goalTimerDecayScale = 1.0;

  if (input.isGoalCelebration) {
    // Strictly lock goal celebration & slow-motion replay speed regardless of 1x/2x/4x/8x!
    // Also freeze match clock during goal celebration/replay so fast mode doesn't trigger overlapping events.
    simDtScale = 0.44;
    minuteStepScale = 0;
    goalTimerDecayScale = input.isGoalReplayPhase ? 0.2 : 0.45;
  } else if (input.isShotActive) {
    // Strictly isolate live shots in 3D from 2x/4x/8x so shot arc, curve, and GK dive are always dramatic & readable!
    simDtScale = 0.46;
    minuteStepScale = 0.46;
  } else if (input.isSetPiece) {
    simDtScale = Math.min(base3DScale, 0.56);
    minuteStepScale = simDtScale * 1.1;
  }

  return {
    simDtScale,
    minuteStepScale,
    goalTimerDecayScale,
    penaltySimDtScale: Math.min(0.76, 0.62 + (safeUserSpeed > 1 ? 0.08 : 0)),
  };
}

export type CrowdSpectatorSectionRole =
  | 'HOME_PRIMARY'
  | 'HOME_SECONDARY'
  | 'AWAY_PRIMARY'
  | 'AWAY_SECONDARY'
  | 'NEUTRAL';

/**
 * Assigns each 3D crowd spectator to an authentic European stadium section:
 * - Dedicated Away Fan Sector in the East Corner/Upper stand (~18% capacity)
 * - Home Ultras & Home Club jersey majority across North & West stands (~82% capacity)
 */
export function resolveCrowdSpectatorColorRole(
  spectatorIndex: number,
  totalCount: number
): CrowdSpectatorSectionRole {
  const safeTotal = Math.max(1, totalCount);
  const ratio = spectatorIndex / safeTotal;
  // Last ~18% of spectators sit together in the dedicated Away Fans Section (East stand)
  if (ratio >= 0.82) {
    if (spectatorIndex % 5 === 0) return 'AWAY_SECONDARY';
    if (spectatorIndex % 7 === 0) return 'NEUTRAL';
    return 'AWAY_PRIMARY';
  }
  if (spectatorIndex % 4 === 0) return 'HOME_SECONDARY';
  if (spectatorIndex % 7 === 0) return 'NEUTRAL';
  return 'HOME_PRIMARY';
}

/**
 * Computes realistic shoulder-to-shoulder center-circle waiting positions
 * for non-kicking players during a 3D Penalty Shootout.
 * Home team lines up on the North side of the center circle, Away on the South side,
 * both facing the penalty goal (+X).
 */
export function computePenaltyShootoutSpectatorPosition(
  team: 'HOME' | 'AWAY',
  slotOrder: number
): { wx: number; wz: number; facingX: number; facingY: number } {
  const clampedSlot = Math.max(0, Math.min(10, slotOrder));
  const spacingZ = 0.88;
  const baseZ = team === 'HOME' ? -1.4 - clampedSlot * spacingZ : 1.4 + clampedSlot * spacingZ;
  const arcX = -1.2 - Math.abs(clampedSlot - 4.5) * 0.22;
  return {
    wx: arcX,
    wz: baseZ,
    facingX: 1,
    facingY: 0,
  };
}

export type Resolution3DPreset = 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export interface Resolution3DPresetSpec {
  id: Resolution3DPreset;
  label: string;
  shortLabel: string;
  badge: string;
  pixelRatioScale: number;
  maxPixelRatio: number;
  shadowMapSize: number;
  description: string;
}

export const RESOLUTION_3D_PRESETS: Resolution3DPresetSpec[] = [
  {
    id: 'LOW',
    label: 'SD 720p (Ringan)',
    shortLabel: 'SD 0.75x',
    badge: 'SD 0.75x',
    pixelRatioScale: 0.75,
    maxPixelRatio: 1.0,
    shadowMapSize: 512,
    description: 'Hemat baterai & FPS ringan untuk perangkat spesifikasi rendah',
  },
  {
    id: 'MEDIUM',
    label: 'HD 1080p (Standar)',
    shortLabel: 'HD 1.0x',
    badge: 'HD 1.0x',
    pixelRatioScale: 1.0,
    maxPixelRatio: 1.25,
    shadowMapSize: 1024,
    description: 'Resolusi standar seimbang & stabil 60 FPS',
  },
  {
    id: 'HIGH',
    label: 'FHD+ 1440p (Tajam)',
    shortLabel: 'FHD 1.5x',
    badge: 'FHD 1.5x',
    pixelRatioScale: 1.5,
    maxPixelRatio: 2.0,
    shadowMapSize: 2048,
    description: 'Resolusi tajam untuk detail wajah GLB, jersey, & rumput 3D',
  },
  {
    id: 'ULTRA',
    label: '4K Ultra (Maksimal)',
    shortLabel: '4K 2.25x',
    badge: '4K 2.25x',
    pixelRatioScale: 2.25,
    maxPixelRatio: 2.5,
    shadowMapSize: 2048,
    description: 'Supersampling maksimal & kualitas bayangan tertinggi',
  },
];

export function resolveEffective3DPixelRatio(
  preset: Resolution3DPreset = 'HIGH',
  _devicePixelRatio = 1,
  isSoftwareGl = false
): number {
  if (isSoftwareGl) {
    if (preset === 'LOW') return 0.75;
    if (preset === 'MEDIUM') return 1.0;
    if (preset === 'HIGH') return 1.25;
    return 1.5;
  }
  const spec =
    RESOLUTION_3D_PRESETS.find((p) => p.id === preset) ||
    RESOLUTION_3D_PRESETS[2];
  return spec.pixelRatioScale;
}

export interface Match3DUserPreferences {
  displayModeVersion?: number;
  enableOptional3D?: boolean;
  fmDirectorMode: FMHighlightDirectorMode;
  preferred3DCamera: Exclude<Camera3DPreset, '2D_CLASSIC'>;
  stadiumArch: Stadium3DArchitectureId;
  turfPattern: Turf3DPatternId;
  lightingMode: Stadium3DLightingId;
  autoGoalReplay: boolean;
  showMiniRadar: boolean;
  tacticalOverlay3D?: boolean;
  resolution3D?: Resolution3DPreset;
}

export const MATCH_3D_PREFS_STORAGE_KEY = 'europa_tactica_2015_match3d_prefs_v1';

export const DEFAULT_MATCH_3D_PREFS: Match3DUserPreferences = {
  displayModeVersion: 2,
  enableOptional3D: false,
  fmDirectorMode: 'FULL_2D',
  preferred3DCamera: '3D_BROADCAST',
  stadiumArch: 'ROYAL_CATHEDRAL',
  turfPattern: 'CLASSIC_STRIPES',
  lightingMode: 'NIGHT_FLOODLIGHTS',
  autoGoalReplay: true,
  showMiniRadar: false,
  tacticalOverlay3D: false,
  resolution3D: 'HIGH',
};

export function loadMatch3DPreferences(
  override?: Partial<Match3DUserPreferences>
): Match3DUserPreferences {
  let stored: Partial<Match3DUserPreferences> = {};
  let hasStoredRaw = false;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = window.localStorage.getItem(MATCH_3D_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          stored = parsed;
          hasStoredRaw = true;
        }
      }
    } catch {
      // ignore storage errors
    }
  }
  const isLegacyVersion = (stored.displayModeVersion ?? 1) < 2;
  const merged: Match3DUserPreferences = {
    ...DEFAULT_MATCH_3D_PREFS,
    ...stored,
    ...(override || {}),
  };
  if (
    isLegacyVersion &&
    override?.enableOptional3D !== true &&
    !override?.fmDirectorMode
  ) {
    merged.enableOptional3D = false;
    merged.fmDirectorMode = 'FULL_2D';
  }
  if (
    stored.enableOptional3D !== true &&
    override?.enableOptional3D !== true &&
    !override?.fmDirectorMode
  ) {
    merged.enableOptional3D = false;
    merged.fmDirectorMode = 'FULL_2D';
  }
  merged.displayModeVersion = 2;

  if (
    isLegacyVersion &&
    hasStoredRaw &&
    typeof window !== 'undefined' &&
    window.localStorage
  ) {
    try {
      window.localStorage.setItem(
        MATCH_3D_PREFS_STORAGE_KEY,
        JSON.stringify({
          ...DEFAULT_MATCH_3D_PREFS,
          ...stored,
          displayModeVersion: 2,
          enableOptional3D: false,
          fmDirectorMode: 'FULL_2D',
        })
      );
    } catch {
      // ignore quota/private-mode errors
    }
  }
  return merged;
}

export function saveMatch3DPreferences(
  patch: Partial<Match3DUserPreferences>
): Match3DUserPreferences {
  const normalizedPatch: Partial<Match3DUserPreferences> = {
    ...patch,
    displayModeVersion: 2,
  };
  if (
    normalizedPatch.fmDirectorMode === 'AUTO_KEY_3D' ||
    normalizedPatch.fmDirectorMode === 'AUTO_EXTENDED_3D' ||
    normalizedPatch.fmDirectorMode === 'FULL_3D'
  ) {
    if (normalizedPatch.enableOptional3D === undefined) {
      normalizedPatch.enableOptional3D = true;
    }
  } else if (normalizedPatch.fmDirectorMode === 'FULL_2D') {
    if (normalizedPatch.enableOptional3D === undefined) {
      normalizedPatch.enableOptional3D = false;
    }
  } else if (normalizedPatch.enableOptional3D === false) {
    normalizedPatch.fmDirectorMode = 'FULL_2D';
  }
  const next: Match3DUserPreferences = {
    ...loadMatch3DPreferences(normalizedPatch),
    displayModeVersion: 2,
  };
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(
        MATCH_3D_PREFS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // ignore quota/private-mode errors
    }
  }
  return next;
}

export type ClubJerseyPattern =
  | 'VERTICAL_STRIPES'
  | 'HOOPS'
  | 'SASH'
  | 'SHOULDER_YOKE'
  | 'CLASSIC_TRIM';

/**
 * Resolves an authentic football kit pattern from the club's historical identity.
 */
export function resolveClubJerseyPattern(clubName: string): ClubJerseyPattern {
  const name = (clubName || '').toUpperCase();
  if (
    name.includes('BARCELONA') ||
    name.includes('JUVENTUS') ||
    name.includes('MILAN') ||
    name.includes('INTER') ||
    name.includes('ATLETICO') ||
    name.includes('ATLÉTICO') ||
    name.includes('NEWCASTLE') ||
    name.includes('PORTO') ||
    name.includes('SOUTHAMPTON') ||
    name.includes('ATHLETIC') ||
    name.includes('UDINESE') ||
    name.includes('BRIGHTON') ||
    name.includes('PSV') ||
    name.includes('PERSIB')
  ) {
    return 'VERTICAL_STRIPES';
  }
  if (
    name.includes('CELTIC') ||
    name.includes('SPORTING') ||
    name.includes('QPR') ||
    name.includes('READING') ||
    name.includes('FLAMENGO')
  ) {
    return 'HOOPS';
  }
  if (
    name.includes('PARIS') ||
    name.includes('PSG') ||
    name.includes('AJAX') ||
    name.includes('RIVER') ||
    name.includes('CRYSTAL PALACE') ||
    name.includes('MONACO')
  ) {
    return 'SASH';
  }
  if (
    name.includes('ARSENAL') ||
    name.includes('BAYERN') ||
    name.includes('LIVERPOOL') ||
    name.includes('DORTMUND') ||
    name.includes('ROMA') ||
    name.includes('NAPOLI') ||
    name.includes('TOTTENHAM')
  ) {
    return 'SHOULDER_YOKE';
  }
  return 'CLASSIC_TRIM';
}

/**
 * Deterministically estimates a realistic player height in centimeters (166..198cm)
 * using iconic real-world heights, position archetype, and physical/heading traits.
 */
export function estimatePlayerHeightCm(player: {
  id: string;
  name: string;
  position: string;
  abilities?: { physical?: number; heading?: number };
  customAppearance?: { heightCm?: number };
}): number {
  if (typeof player.customAppearance?.heightCm === 'number') {
    return Math.max(155, Math.min(206, Math.round(player.customAppearance.heightCm)));
  }
  const upper = (player.name || '').toUpperCase();
  if (upper.includes('MESSI') || upper.includes('INSIGNE') || upper.includes('VERRATTI')) return 169;
  if (upper.includes('NEYMAR') || upper.includes('HAZARD') || upper.includes('MODRIC') || upper.includes('MODRIĆ')) return 174;
  if (upper.includes('IBRAHIMOVIC') || upper.includes('IBRAHIMOVIĆ') || upper.includes('COURTOIS') || upper.includes('NEUER') || upper.includes('VAN DIJK')) return 195;
  if (upper.includes('RONALDO') || upper.includes('POGBA') || upper.includes('BALE') || upper.includes('PIQUE') || upper.includes('PIQUÉ') || upper.includes('BUFFON')) return 189;

  let hash = 0;
  const seed = `${player.id}:${player.name}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const jitter = ((Math.abs(hash) % 9) - 4); // -4..+4 cm
  const pos = (player.position || 'CM').toUpperCase();
  let base = 180;
  if (pos === 'GK') base = 191;
  else if (pos === 'CB') base = 188;
  else if (pos === 'ST') base = 183;
  else if (pos === 'CDM') base = 182;
  else if (pos === 'LB' || pos === 'RB' || pos === 'CM') base = 178;
  else if (pos === 'CAM' || pos === 'LW' || pos === 'RW') base = 175;

  const physBonus = Math.round(((player.abilities?.physical ?? 75) - 75) * 0.12);
  const headBonus = Math.round(((player.abilities?.heading ?? 70) - 70) * 0.08);
  return Math.max(166, Math.min(198, base + jitter + physBonus + headBonus));
}

/**
 * Converts player height in cm (155..206cm) to realistic 3D rig vertical scale (0.855..1.135).
 */
export function computePlayerHeightScale(heightCm: number): number {
  const clamped = Math.max(155, Math.min(206, heightCm || 181));
  return Number((0.855 + ((clamped - 155) / 51) * 0.28).toFixed(4));
}

export interface PlayerBody3DScaleVector {
  rootScaleX: number;
  rootScaleY: number;
  rootScaleZ: number;
  shoulderScale: number;
  chestScale: number;
  waistScale: number;
  legScale: number;
  headWidthScale: number;
}

/**
 * Computes 3D anatomical scaling factors from player height (cm), weight (kg),
 * body build preset, and fine-grained shoulder/chest/waist/leg/jaw sliders.
 */
export function computePlayerBody3DScaleVector(player: {
  id: string;
  name: string;
  position: string;
  abilities?: { physical?: number; heading?: number };
  customAppearance?: {
    heightCm?: number;
    weightKg?: number;
    bodyBuild?: 'LEAN' | 'ATHLETIC' | 'MUSCULAR' | 'STOCKY';
    shoulderWidth?: number;
    chestMass?: number;
    waistWidth?: number;
    legMuscle?: number;
    jawWidth?: number;
  };
}): PlayerBody3DScaleVector {
  const heightCm = estimatePlayerHeightCm(player);
  const rootScaleY = computePlayerHeightScale(heightCm);
  const custom = player.customAppearance;

  const build = custom?.bodyBuild;
  const buildFactor =
    build === 'LEAN'
      ? 0.94
      : build === 'MUSCULAR'
        ? 1.07
        : build === 'STOCKY'
          ? 1.13
          : 1.0;

  const hMeter = heightCm / 100;
  const defaultWeight = 22.2 * hMeter * hMeter;
  const weightKg = Math.max(54, Math.min(108, custom?.weightKg ?? defaultWeight));
  const bmi = weightKg / (hMeter * hMeter);
  // BMI delta around 22.2 baseline drives lateral thickness
  const bmiThickness = Math.max(0.88, Math.min(1.18, 1 + (bmi - 22.2) * 0.018));

  const shoulderScale = Math.max(
    0.85,
    Math.min(1.22, custom?.shoulderWidth ?? buildFactor)
  );
  const chestScale = Math.max(
    0.85,
    Math.min(1.22, custom?.chestMass ?? buildFactor)
  );
  const waistScale = Math.max(
    0.85,
    Math.min(1.2, custom?.waistWidth ?? (build === 'STOCKY' ? 1.09 : 0.98))
  );
  const legScale = Math.max(
    0.85,
    Math.min(1.22, custom?.legMuscle ?? buildFactor)
  );
  const headWidthScale = Math.max(
    0.85,
    Math.min(1.18, custom?.jawWidth ?? 1.0)
  );

  const lateralAvg =
    (shoulderScale * 0.32 + chestScale * 0.28 + waistScale * 0.18 + legScale * 0.22) *
    bmiThickness;

  const rootScaleX = Number((rootScaleY * Math.max(0.86, Math.min(1.24, lateralAvg))).toFixed(4));
  const rootScaleZ = Number(
    (
      rootScaleY *
      Math.max(0.86, Math.min(1.24, (chestScale * 0.55 + waistScale * 0.25 + legScale * 0.2) * bmiThickness))
    ).toFixed(4)
  );

  return {
    rootScaleX,
    rootScaleY,
    rootScaleZ,
    shoulderScale: Number(shoulderScale.toFixed(3)),
    chestScale: Number(chestScale.toFixed(3)),
    waistScale: Number(waistScale.toFixed(3)),
    legScale: Number(legScale.toFixed(3)),
    headWidthScale: Number(headWidthScale.toFixed(3)),
  };
}

export type SubstitutionAnimPhase = 'WALK_OFF' | 'HANDSHAKE' | 'RUN_ON';

export interface SubstitutionAnimPose {
  phase: SubstitutionAnimPhase;
  outPos: { x: number; y: number };
  inPos: { x: number; y: number };
  outVisible: boolean;
  inVisible: boolean;
  outOpacity: number;
  inOpacity: number;
  handshakeActive: boolean;
  handshakePulse: number; // 0..1
  outSpeed: number;
  inSpeed: number;
}

/**
 * Deterministic 3-phase choreography for both 2D Tactical Pitch & 3D Touchline Substitutions:
 * - Phase 1 (0.00..0.44): Outgoing player jogs from their live pitch position toward halfway touchline while incoming waits beside 4th official.
 * - Phase 2 (0.44..0.58): Both players meet at the halfway touchline for a high-five / handshake pulse.
 * - Phase 3 (0.58..1.00): Outgoing player exits toward the dugout while incoming substitute sprints onto the pitch into their tactical slot.
 */
export function evaluateSubstitutionAnimation(
  progress: number,
  outStart: { x: number; y: number },
  inTarget: { x: number; y: number },
  touchline: { x: number; y: number } = { x: 0.5, y: 0.99 }
): SubstitutionAnimPose {
  const p = Math.max(0, Math.min(1, progress));
  const easeOut = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 2.2);
  const easeInOut = (t: number) => {
    const c = Math.max(0, Math.min(1, t));
    return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  };

  const meetOutX = touchline.x - 0.016;
  const meetInX = touchline.x + 0.016;
  const meetY = touchline.y;
  const benchExitY = touchline.y > 0.5 ? touchline.y + 0.045 : touchline.y - 0.045;

  if (p < 0.44) {
    const t = easeInOut(p / 0.44);
    return {
      phase: 'WALK_OFF',
      outPos: {
        x: outStart.x + (meetOutX - outStart.x) * t,
        y: outStart.y + (meetY - outStart.y) * t,
      },
      inPos: {
        x: meetInX,
        y: meetY + (touchline.y > 0.5 ? 0.012 : -0.012),
      },
      outVisible: true,
      inVisible: true,
      outOpacity: 1,
      inOpacity: 0.95,
      handshakeActive: false,
      handshakePulse: 0,
      outSpeed: 2.2,
      inSpeed: 0.1,
    };
  }

  if (p < 0.58) {
    const t = (p - 0.44) / 0.14;
    const pulse = Math.sin(t * Math.PI);
    return {
      phase: 'HANDSHAKE',
      outPos: {
        x: meetOutX + 0.008 * pulse,
        y: meetY,
      },
      inPos: {
        x: meetInX - 0.008 * pulse,
        y: meetY,
      },
      outVisible: true,
      inVisible: true,
      outOpacity: 1,
      inOpacity: 1,
      handshakeActive: true,
      handshakePulse: pulse,
      outSpeed: 0.25,
      inSpeed: 0.25,
    };
  }

  const t = easeOut((p - 0.58) / 0.42);
  const exitT = Math.min(1, (p - 0.58) / 0.28);
  return {
    phase: 'RUN_ON',
    outPos: {
      x: meetOutX - 0.025 * exitT,
      y: meetY + (benchExitY - meetY) * exitT,
    },
    inPos: {
      x: meetInX + (inTarget.x - meetInX) * t,
      y: meetY + (inTarget.y - meetY) * t,
    },
    outVisible: exitT < 0.95,
    inVisible: true,
    outOpacity: Math.max(0, 1 - exitT),
    inOpacity: 1,
    handshakeActive: false,
    handshakePulse: 0,
    outSpeed: exitT < 0.95 ? 1.1 : 0,
    inSpeed: t < 0.96 ? 3.8 : 0.4,
  };
}

export interface GoalReplayActorFrame {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  facingX: number;
  facingY: number;
  stridePhase: number;
  kickSwing: number;
  gkDiveTimer: number;
  diveDirY: number;
  diveBallZ?: number;
  gkPunchTimer?: number;
  slideTackleTimer: number;
  knockedDownTimer: number;
  aerialAction: Live3DActorSnapshot['aerialAction'];
}

export interface GoalReplayFrame {
  timestampSec: number;
  ball: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    spinAngle: number;
    carrierId: string | null;
    inFlight: boolean;
  };
  goalNetRipple: {
    side: 'LEFT' | 'RIGHT' | null;
    timer: number;
    impactY: number;
    impactZ: number;
  };
  actors: GoalReplayActorFrame[];
}

/**
 * Samples and linearly interpolates a recorded rolling ring buffer of match frames
 * for true slow-motion 3D Goal Action Replay playback (replaying the actual shot, GK dive, and net impact).
 */
export function sampleGoalReplayFrame(
  frames: GoalReplayFrame[],
  normalizedProgress: number
): GoalReplayFrame | null {
  if (!frames || frames.length === 0) return null;
  if (frames.length === 1) return frames[0];

  const clamped = Math.max(0, Math.min(1, normalizedProgress));
  const tStart = frames[0].timestampSec;
  const tEnd = frames[frames.length - 1].timestampSec;

  let idxA = 0;
  let idxB = 0;
  let alpha = 0;

  if (frames.length === 2) {
    idxA = 0;
    idxB = 1;
    alpha = clamped;
  } else if (tEnd > tStart + 0.001) {
    // Interpolate by real recorded simulation timestamp so slow-mo speed stays 100% uniform!
    const tSpan = tEnd - tStart;
    const relTarget = tSpan * clamped;
    while (idxA < frames.length - 2 && frames[idxA + 1].timestampSec - tStart < relTarget) {
      idxA++;
    }
    idxB = Math.min(frames.length - 1, idxA + 1);
    const relA = frames[idxA].timestampSec - tStart;
    const span = frames[idxB].timestampSec - frames[idxA].timestampSec;
    alpha = span > 0.0001 ? Math.max(0, Math.min(1, (relTarget - relA) / span)) : 0;
  } else {
    const exactIdx = clamped * (frames.length - 1);
    idxA = Math.floor(exactIdx);
    idxB = Math.min(frames.length - 1, idxA + 1);
    alpha = exactIdx - idxA;
  }

  const fa = frames[idxA];
  const fb = frames[idxB];
  if (idxA === idxB || alpha <= 0.001) return fa;
  if (alpha >= 0.999) return fb;

  const lerp = (a: number, b: number) => a + (b - a) * alpha;
  const actorMapB = new Map<string, GoalReplayActorFrame>();
  for (let i = 0; i < fb.actors.length; i++) {
    actorMapB.set(fb.actors[i].id, fb.actors[i]);
  }

  return {
    timestampSec: lerp(fa.timestampSec, fb.timestampSec),
    ball: {
      x: lerp(fa.ball.x, fb.ball.x),
      y: lerp(fa.ball.y, fb.ball.y),
      z: lerp(fa.ball.z, fb.ball.z),
      vx: lerp(fa.ball.vx, fb.ball.vx),
      vy: lerp(fa.ball.vy, fb.ball.vy),
      vz: lerp(fa.ball.vz, fb.ball.vz),
      spinAngle: lerp(fa.ball.spinAngle, fb.ball.spinAngle),
      carrierId: alpha < 0.5 ? fa.ball.carrierId : fb.ball.carrierId,
      inFlight: alpha < 0.5 ? fa.ball.inFlight : fb.ball.inFlight,
    },
    goalNetRipple: alpha < 0.5 ? fa.goalNetRipple : fb.goalNetRipple,
    actors: fa.actors.map((a) => {
      const b = actorMapB.get(a.id);
      if (!b) return a;
      return {
        ...a,
        x: lerp(a.x, b.x),
        y: lerp(a.y, b.y),
        z: lerp(a.z, b.z),
        vx: lerp(a.vx, b.vx),
        vy: lerp(a.vy, b.vy),
        facingX: lerp(a.facingX, b.facingX),
        facingY: lerp(a.facingY, b.facingY),
        stridePhase: lerp(a.stridePhase, b.stridePhase),
        kickSwing: lerp(a.kickSwing, b.kickSwing),
        gkDiveTimer: lerp(a.gkDiveTimer, b.gkDiveTimer),
        diveDirY: lerp(a.diveDirY, b.diveDirY),
        diveBallZ: lerp(a.diveBallZ ?? 0.55, b.diveBallZ ?? 0.55),
        gkPunchTimer: lerp(a.gkPunchTimer ?? 0, b.gkPunchTimer ?? 0),
        slideTackleTimer: lerp(a.slideTackleTimer, b.slideTackleTimer),
        knockedDownTimer: lerp(a.knockedDownTimer, b.knockedDownTimer),
        aerialAction: alpha < 0.5 ? a.aerialAction : b.aerialAction,
      };
    }),
  };
}

/**
 * Deterministically assigns varied authentic 2014/15 football boot colorways per player
 * (volt neon, solar red, hyper punch pink, electric blue, gold signature, pearl white, classic black).
 */
export function resolvePlayerBootColor(player: {
  id: string;
  name: string;
  position: string;
  customAppearance?: { bootColor?: string };
}): string {
  if (player.customAppearance?.bootColor) {
    return player.customAppearance.bootColor;
  }
  const upper = (player.name || '').toUpperCase();
  if (upper.includes('MESSI')) return '#facc15'; // Signature Gold Adizero F50
  if (upper.includes('RONALDO')) return '#f43f5e'; // CR7 Mercurial Superfly Crimson
  if (upper.includes('NEYMAR') || upper.includes('HAZARD')) return '#ec4899'; // Hyper Punch Pink
  if (upper.includes('BALE') || upper.includes('ROBBEN')) return '#a3e635'; // Electric Volt Lime

  const palette = [
    '#a3e635', // Volt Neon
    '#ef4444', // Solar Red
    '#38bdf8', // Electric Cyan
    '#f97316', // Laser Orange
    '#f8fafc', // Pearl White
    '#18181b', // Classic Black Leather
    '#ec4899', // Hyper Punch
  ];
  let hash = 0;
  const seed = `${player.id}:${player.name}`;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 33 + seed.charCodeAt(i)) | 0;
  }
  const pos = (player.position || '').toUpperCase();
  // Defenders & GKs lean slightly more toward classic black/white/blue cleats
  if ((pos === 'CB' || pos === 'GK') && Math.abs(hash) % 3 === 0) {
    return '#18181b';
  }
  return palette[Math.abs(hash) % palette.length];
}

/**
 * Evaluates damped metallic goalpost vibration when a shot strikes the woodwork.
 */
export function computeWoodworkShakeOffset(timer: number): {
  dx: number;
  dy: number;
  dz: number;
  sparkActive: boolean;
} {
  if (timer <= 0.01) {
    return { dx: 0, dy: 0, dz: 0, sparkActive: false };
  }
  const clamped = Math.min(1, timer);
  const amp = clamped * clamped * 0.095;
  const freq = 52;
  return {
    dx: Math.sin(clamped * freq) * amp,
    dy: Math.cos(clamped * freq * 1.3) * amp * 0.45,
    dz: Math.sin(clamped * freq * 0.85) * amp * 0.75,
    sparkActive: clamped >= 0.45,
  };
}

/**
 * Computes ground shadow directional offset and elongation matching the stadium lighting preset.
 */
export function computeDirectionalShadowOffset(
  lightingMode: Stadium3DLightingId
): { dx: number; dz: number; scaleX: number; scaleZ: number; opacity: number } {
  if (lightingMode === 'GOLDEN_DUSK') {
    return { dx: 0.42, dz: -0.26, scaleX: 1.55, scaleZ: 1.12, opacity: 0.72 };
  }
  if (lightingMode === 'SUNNY_DAY') {
    return { dx: 0.24, dz: -0.18, scaleX: 1.24, scaleZ: 1.06, opacity: 0.86 };
  }
  return { dx: 0.08, dz: -0.06, scaleX: 1.08, scaleZ: 1.08, opacity: 0.78 };
}

/**
 * Computes the exact 9.15m referee vanishing spray wall position & yaw orientation
 * perpendicular to the direct shot vector from the free-kick spot toward the target goal center.
 */
export function computeFreeKickWallTransform(
  ballWx: number,
  ballWz: number,
  attTeam?: 'HOME' | 'AWAY'
): { wallX: number; wallZ: number; yawRad: number } {
  const goalSign =
    attTeam === 'AWAY' ? -1 : attTeam === 'HOME' ? 1 : ballWx >= 0 ? 1 : -1;
  const goalX = goalSign * 52.5;
  const dx = goalX - ballWx;
  const dz = -ballWz;
  const dist = Math.max(1, Math.hypot(dx, dz));
  const step = Math.min(9.15, Math.max(2.5, dist - 2.0));
  const ux = dx / dist;
  const uz = dz / dist;
  return {
    wallX: ballWx + ux * step,
    wallZ: ballWz + uz * step,
    yawRad: Math.atan2(-uz, ux),
  };
}

export type Manager3DReactionMode =
  | 'CELEBRATE'
  | 'CONCEDED_DESPAIR'
  | 'WOODWORK_SHOCK'
  | 'TACTICAL';

/**
 * Resolves contextual touchline manager animation state from live goal & woodwork events.
 */
export function evaluateManagerReactionMode(
  team: 'HOME' | 'AWAY',
  goalCelebrationTimer: number,
  celebratingTeam: 'HOME' | 'AWAY' | null,
  woodworkTimer = 0
): Manager3DReactionMode {
  if (goalCelebrationTimer > 0 && celebratingTeam) {
    return celebratingTeam === team ? 'CELEBRATE' : 'CONCEDED_DESPAIR';
  }
  if (woodworkTimer > 0.1) {
    return 'WOODWORK_SHOCK';
  }
  return 'TACTICAL';
}

/**
 * Evaluates whether the 3D ball flight trail should render as a fiery power-shot comet streak.
 */
export function computePowerShotCometState(
  ballSpeed: number,
  inFlight: boolean,
  ballZ: number
): { showTrail: boolean; isPowerComet: boolean; tintHex: number; scaleBoost: number } {
  const showTrail = Boolean(inFlight) && (ballSpeed > 11 || ballZ > 0.32);
  const isPowerComet = Boolean(inFlight) && ballSpeed > 18;
  return {
    showTrail,
    isPowerComet,
    tintHex: isPowerComet ? 0xf97316 : 0xfef3c7,
    scaleBoost: isPowerComet ? 1.38 : 1.0,
  };
}




