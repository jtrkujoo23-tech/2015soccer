export type PositionRole =
  | 'GK'
  | 'LB'
  | 'CB'
  | 'RB'
  | 'CDM'
  | 'CM'
  | 'CAM'
  | 'LW'
  | 'RW'
  | 'ST';

export type FmSlotId =
  | 'GK'
  | 'RB'
  | 'RCB'
  | 'CB'
  | 'LCB'
  | 'LB'
  | 'RWB'
  | 'RDM'
  | 'CDM'
  | 'LDM'
  | 'LWB'
  | 'RCM'
  | 'CM'
  | 'LCM'
  | 'RM'
  | 'LM'
  | 'RAM'
  | 'CAM'
  | 'LAM'
  | 'RST'
  | 'ST'
  | 'LST';

export interface FmMasterSlot {
  id: FmSlotId;
  label: FmSlotId;
  role: PositionRole;
  // Fixed percentage coordinates on the vertical Tactics Board pitch (0..100)
  xPct: number;
  yPct: number;
  // Normalized coordinates (0..1) for the horizontal 2D Match Pitch engine
  pitchX: number;
  pitchY: number;
}

export type TacticalLineupMap = Partial<Record<FmSlotId, string>>;

export interface PlayerAbilities {
  pace: number;           // Sprint & Acceleration
  shooting: number;       // Finishing, Shot Power, Long Shots
  passing: number;        // Short Pass, Long Pass, Crossing
  dribbling: number;      // Ball Control, Agility, Dribble Skill
  defending: number;      // Standing Tackle, Interceptions, Marking
  physical: number;       // Strength, Jumping, Aggression
  vision: number;         // Playmaking, Positioning, Composure
  stamina: number;        // Work Rate & Endurance
  penalty_taking: number; // Penalty Kicks, Spot-Kick Placement & Composure
}

export interface PlayerSeasonStats {
  apps: number;
  goals: number;
  assists: number;
  cleanSheets: number;
  shots: number;
  shotsOnTarget: number;
  passesAttempted: number;
  passesCompleted: number;
  dribblesAttempted: number;
  dribblesCompleted: number;
  tacklesWon: number;
  yellowCards: number;
  ratingSum: number;
  manOfTheMatch: number;
}

export type PlayerBodyBuild = 'LEAN' | 'ATHLETIC' | 'MUSCULAR' | 'STOCKY';

export type PlayerHairStyle =
  | 'SHORT_CROP'
  | 'SWEPT_SIDE'
  | 'UNDERCUT_FADE'
  | 'CURLY_TOP'
  | 'AFRO'
  | 'MOHAWK'
  | 'BUZZ'
  | 'BALD'
  | 'LONG_WAVY'
  | 'TOP_KNOT'
  | 'SPIKY';

export type PlayerHairColorTone =
  | 'BLACK'
  | 'DARK_BROWN'
  | 'CHESTNUT'
  | 'BLONDE'
  | 'PLATINUM'
  | 'GINGER'
  | 'SILVER';

export type PlayerFacialHairStyle =
  | 'NONE'
  | 'STUBBLE'
  | 'GOATEE'
  | 'FULL_BEARD'
  | 'MUSTACHE';

export type PlayerPreferredFoot = 'RIGHT' | 'LEFT' | 'BOTH';
export type PlayerSleeveLength = 'SHORT' | 'LONG';
export type PlayerSockHeight = 'LOW' | 'STANDARD' | 'HIGH';
export type PlayerWristTape = 'NONE' | 'LEFT' | 'RIGHT' | 'BOTH';

export interface PlayerCustomAppearance {
  useCustomFace?: boolean;
  // 1. Physical & Body Proportions ("badan, tinggi badan, berat badan")
  heightCm?: number;          // 155..206 cm
  weightKg?: number;          // 54..108 kg
  bodyBuild?: PlayerBodyBuild;
  shoulderWidth?: number;     // 0.85..1.20
  chestMass?: number;         // 0.85..1.22
  waistWidth?: number;        // 0.85..1.18
  legMuscle?: number;         // 0.85..1.20
  preferredFoot?: PlayerPreferredFoot;
  weakFootStars?: number;     // 1..5
  skillMovesStars?: number;   // 1..5
  // 2. Face, Hair & Head Morphs ("wajah")
  skinToneIndex?: number;     // 0..6
  hairStyle?: PlayerHairStyle;
  hairColorTone?: PlayerHairColorTone;
  facialHair?: PlayerFacialHairStyle;
  eyeColor?: string;
  eyebrowWeight?: 1 | 2 | 3;
  browAngle?: number;         // -1..1
  jawWidth?: number;          // 0.85..1.18
  cheekboneWidth?: number;    // 0.85..1.18
  chinLength?: number;        // -0.5..0.5
  noseSize?: number;          // 0.85..1.18
  eyeSize?: number;           // 0.85..1.18
  mouthExpression?: number;   // -0.5..1.0
  // 3. Kit, Boots, Accessories & Celebration ("dll lengkap banget")
  bootColor?: string;
  sleeveLength?: PlayerSleeveLength;
  sockHeight?: PlayerSockHeight;
  wristTape?: PlayerWristTape;
  gloves?: boolean;
  headband?: boolean;
  shirtTucked?: boolean;
  goalCelebration?: string;
}

export interface Player {
  id: string;
  name: string;
  number: number;
  position: PositionRole;
  age: number;
  nationality: string;
  overall2015: number;
  abilities: PlayerAbilities;
  condition: number; // 0-100
  morale: number;    // 0-100
  isStarter: boolean;
  slotIndex: number; // 0..10 for starters, 11+ for bench
  assignedSlot?: FmSlotId;
  suspendedMatches?: number;
  traits: string[];
  stats: PlayerSeasonStats;
  customAppearance?: PlayerCustomAppearance;
  isCustomCreated?: boolean;
}

export type FormationId =
  | '4-3-3'
  | '4-2-3-1'
  | '4-4-2'
  | '4-2-2-2'
  | '3-4-2-1'
  | '3-5-2'
  | '4-1-4-1'
  | '4-3-1-2'
  | '5-3-2'
  | '4-2-4'
  | '3-4-3'
  | '5-4-1';

export type Mentality = 'DEFENSIVE' | 'BALANCED' | 'ATTACKING' | 'ALL_OUT_ATTACK';
export type PassingStyle = 'TIKI_TAKA_SHORT' | 'MIXED' | 'DIRECT_COUNTER';
export type PressingStyle = 'LOW_BLOCK' | 'MID_BLOCK' | 'GEGENPRESS';
export type TempoStyle = 'SLOW_CONTROL' | 'STANDARD' | 'FAST_INTENSE';
export type AttackWidth = 'NARROW_CENTRAL' | 'BALANCED' | 'WIDE_WINGS';
export type DefensiveLine = 'DEEP' | 'STANDARD' | 'HIGH_LINE';
export type AttackFocusStyle = 'LEFT_WING' | 'BALANCED' | 'CENTRAL' | 'RIGHT_WING';
export type CornerRoutineStyle = 'NEAR_POST' | 'FAR_POST' | 'SHORT_CORNER';
export type GkDistributionStyle = 'SHORT_BUILD' | 'FAST_COUNTER' | 'LONG_TARGET';
export type MarkingStyle = 'ZONAL' | 'MAN_TO_MAN' | 'HYBRID';
export type TacklingIntensity = 'CAUTIOUS' | 'BALANCED' | 'AGGRESSIVE';
export type CreativeFreedomStyle = 'DISCIPLINED' | 'BALANCED' | 'EXPRESSIVE';
export type TimeWastingStyle = 'NEVER' | 'SOMETIMES' | 'HOLD_LEAD';

export interface TeamTactics {
  formation: FormationId;
  mentality: Mentality;
  passingStyle: PassingStyle;
  pressing: PressingStyle;
  tempo: TempoStyle;
  width: AttackWidth;
  defensiveLine: DefensiveLine;
  captainId: string;
  playmakerId: string;
  freeKickTakerId: string;
  penaltyTakerId?: string;
  cornerTakerId?: string;
  targetManId?: string;
  attackFocus?: AttackFocusStyle;
  cornerRoutine?: CornerRoutineStyle;
  gkDistribution?: GkDistributionStyle;
  markingStyle?: MarkingStyle;
  tacklingIntensity?: TacklingIntensity;
  creativeFreedom?: CreativeFreedomStyle;
  counterAttack?: boolean;
  offsideTrap?: boolean;
  timeWasting?: TimeWastingStyle;
}

export type LeagueId =
  | 'LA_LIGA'
  | 'PREMIER_LEAGUE'
  | 'SERIE_A'
  | 'BUNDESLIGA'
  | 'EURO_ELITE'
  | 'PRIMEIRA_LIGA'
  | 'EREDIVISIE'
  | 'SUPER_LIG';

export type UclGroupId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

export type CompetitionId =
  | LeagueId
  | 'DOMESTIC_CUP'
  | 'UCL_GROUP'
  | 'UCL_R16'
  | 'UCL_QF'
  | 'UCL_SF'
  | 'UCL_FINAL'
  | 'INTL_QUALIFIER'
  | 'INTL_GROUP'
  | 'INTL_KNOCKOUT';

export interface Club {
  id: string;
  name: string;
  shortName: string;
  leagueId: LeagueId;
  country: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  stadium: string;
  manager2015: string;
  reputation2015: number;
  budgetMillion: number;
  inChampionsLeague: boolean;
  uclGroup?: UclGroupId;
  tactics: TeamTactics;
  lineup?: TacticalLineupMap;
  players: Player[];
}

export interface StandingRow {
  clubId: string;
  clubName: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface MatchEvent {
  minute: number;
  type:
    | 'GOAL'
    | 'OWN_GOAL'
    | 'YELLOW'
    | 'RED'
    | 'VAR'
    | 'SHOT_SAVED'
    | 'DRIBBLE_RUN'
    | 'KEY_PASS'
    | 'TACKLE'
    | 'SUB';
  teamId: string;
  playerId: string;
  playerName: string;
  secondaryPlayerId?: string;
  secondaryPlayerName?: string;
  description: string;
}

export interface LiveMatchOverridePayload {
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  homePossession?: number;
  homeShots?: number;
  awayShots?: number;
  homeShotsOnTarget?: number;
  awayShotsOnTarget?: number;
  homeDribbles?: number;
  awayDribbles?: number;
  homeTackles?: number;
  awayTackles?: number;
  homeXg?: number;
  awayXg?: number;
  homePassAccuracy?: number;
  awayPassAccuracy?: number;
  homePassesAttempted?: number;
  homePassesCompleted?: number;
  awayPassesAttempted?: number;
  awayPassesCompleted?: number;
  homeSaves?: number;
  awaySaves?: number;
  homeOffsides?: number;
  awayOffsides?: number;
  homeBigChances?: number;
  awayBigChances?: number;
  homeFouls?: number;
  awayFouls?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeYellowCards?: number;
  awayYellowCards?: number;
  homeRedCards?: number;
  awayRedCards?: number;
  finalMinute?: number;
  playerStats?: Record<
    string,
    {
      goals: number;
      assists: number;
      shots: number;
      passesAtt: number;
      passesComp: number;
      tackles: number;
      saves: number;
    }
  >;
  playerRatings?: Record<string, number>;
}

export interface Fixture {
  id: string;
  calendarWeek: number;
  matchday: number;
  competition: CompetitionId;
  uclGroup?: UclGroupId;
  stageLabel: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homePassAccuracy: number;
  awayPassAccuracy: number;
  homePassesAttempted?: number;
  homePassesCompleted?: number;
  awayPassesAttempted?: number;
  awayPassesCompleted?: number;
  homeSaves?: number;
  awaySaves?: number;
  homeOffsides?: number;
  awayOffsides?: number;
  homeBigChances?: number;
  awayBigChances?: number;
  homeFouls?: number;
  awayFouls?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeYellowCards?: number;
  awayYellowCards?: number;
  homeRedCards?: number;
  awayRedCards?: number;
  homeDribbles: number;
  awayDribbles: number;
  homeTackles: number;
  awayTackles: number;
  events: MatchEvent[];
  motmPlayerId?: string;
  playerRatings?: Record<string, number>;
  playerStats?: LiveMatchOverridePayload['playerStats'];
}

export interface SeasonCalendarWeek {
  week: number;
  label: string;
  competitionType:
    | 'LEAGUE'
    | 'UCL_GROUP'
    | 'UCL_R16'
    | 'UCL_QF'
    | 'UCL_SF'
    | 'UCL_FINAL';
  roundNumber: number;
  completed: boolean;
}

export interface FormationSlot {
  slotIndex: number;
  role: PositionRole;
  label: string;
  // Normalized pitch coordinates (0..1, where x=0 is own goal line, x=1 is opponent goal line, y=0 is top touchline, y=1 is bottom touchline)
  x: number;
  y: number;
}

export type GameShellState =
  | 'title'
  | 'standalone_settings'
  | 'standalone_create_player'
  | 'playing'
  | 'world_cup'
  | 'quick_match'
  | 'paused'
  | 'gameover';
export type ManagerTab =
  | 'PITCH_MATCH'
  | 'TACTICS'
  | 'SQUAD'
  | 'TRANSFER_HUB'
  | 'LEAGUES'
  | 'DOMESTIC_CUPS'
  | 'CHAMPIONS_LEAGUE'
  | 'WORLD_CUP'
  | 'HALL_OF_FAME'
  | 'STATS'
  | 'TV_STUDIO'
  | 'CREATE_PLAYER'
  | 'SETTINGS';

export type TrainingFocusId =
  | 'RECOVERY_PHYSIO'
  | 'ATTACK_FINISHING'
  | 'TIKI_TAKA_PASSING'
  | 'DEFENSIVE_SHAPE'
  | 'YOUTH_ACADEMY';

export interface TransferLogEntry {
  id: string;
  week: number;
  seasonLabel: string;
  playerId: string;
  playerName: string;
  position: PositionRole;
  overall: number;
  fromClubId: string;
  fromClubName: string;
  fromClubShort: string;
  toClubId: string;
  toClubName: string;
  toClubShort: string;
  feeMillion: number;
  initiatedBy: 'USER_BUY' | 'USER_SELL' | 'NPC_AI';
}

export interface GameSettings {
  masterVolume: number; // 0..100
  muted: boolean;
  backgroundMusic?: boolean;
  crowdAmbience?: boolean;
  voiceCommentary?: boolean;
  defaultSimSpeed: 1 | 2 | 4;
  matchDurationPace: 'FAST' | 'STANDARD' | 'DETAILED';
  showTacticalMeshLines: boolean;
  showPlayerNamesOnPitch: boolean;
  showPassVectorLines: boolean;
  autoShowWeekToast: boolean;
  difficulty: 'CASUAL' | 'REALISTIC_2015' | 'HARDCORE';
  displayModeVersion?: number;
  enableOptional3D?: boolean;
  enableTitle3DBackground?: boolean;
  fmDirectorMode?: 'AUTO_KEY_3D' | 'AUTO_EXTENDED_3D' | 'FULL_3D' | 'FULL_2D';
  preferred3DCamera?:
    | '3D_BROADCAST'
    | '3D_DYNAMIC'
    | '3D_BEHIND_GOAL'
    | '3D_TACTICAL'
    | '3D_FREE_ORBIT';
  stadiumArch3D?:
    | 'ROYAL_CATHEDRAL'
    | 'WEMBLEY_ARCH'
    | 'ALLIANZ_DOME'
    | 'CLASSIC_ULTRAS_ARENA';
  turfPattern3D?:
    | 'CLASSIC_STRIPES'
    | 'CHECKERED_GRID'
    | 'CONCENTRIC_CIRCLES';
  lightingMode3D?: 'NIGHT_FLOODLIGHTS' | 'GOLDEN_DUSK' | 'SUNNY_DAY';
  autoGoalReplay3D?: boolean;
}
