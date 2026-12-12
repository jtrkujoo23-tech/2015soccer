import {
  autoFillVacantFormationSlots,
  FM_MASTER_GRID,
  getClubLineupMap,
  getRoleCompatibilityMultiplier,
  syncPlayersWithLineup,
} from './formations.ts';
import {
  BODY_BUILD_OPTIONS,
  BOOT_COLOR_PRESETS,
  EYE_COLOR_PRESETS,
  FACIAL_HAIR_OPTIONS,
  HAIR_COLORS,
  HAIR_STYLE_OPTIONS,
  SKIN_PALETTE,
} from './playerPortraits.ts';
import type {
  Club,
  FmSlotId,
  Player,
  PlayerAbilities,
  PlayerCustomAppearance,
  PlayerHairColorTone,
  PlayerPreferredFoot,
  PlayerSleeveLength,
  PlayerSockHeight,
  PlayerWristTape,
  PositionRole,
} from './types.ts';

export type CustomPlayerArchetypeId =
  | 'WONDERKID_ST'
  | 'TARGET_MAN'
  | 'WING_WIZARD'
  | 'MAESTRO_10'
  | 'BOX_TO_BOX'
  | 'WALL_CB'
  | 'SWEEPER_GK';

export interface CustomPlayerArchetypeSpec {
  id: CustomPlayerArchetypeId;
  label: string;
  tagline: string;
  position: PositionRole;
  defaultAge: number;
  defaultNumber: number;
  abilities: PlayerAbilities;
  traits: string[];
  appearance: PlayerCustomAppearance;
}

export interface CustomPlayerRecord {
  id: string;
  clubId: string;
  archetypeId: CustomPlayerArchetypeId;
  createdAt: number;
  assignAsStarter?: boolean;
  player: Player;
}

export const CUSTOM_PLAYERS_STORAGE_KEY =
  'europa_tactica_2015_custom_players_v1';

export const NATIONALITY_PRESETS: { code: string; label: string }[] = [
  { code: 'IDN', label: 'Indonesia' },
  { code: 'ESP', label: 'Spanyol' },
  { code: 'BRA', label: 'Brasil' },
  { code: 'ARG', label: 'Argentina' },
  { code: 'FRA', label: 'Prancis' },
  { code: 'GER', label: 'Jerman' },
  { code: 'ENG', label: 'Inggris' },
  { code: 'POR', label: 'Portugal' },
  { code: 'ITA', label: 'Italia' },
  { code: 'NED', label: 'Belanda' },
  { code: 'JPN', label: 'Jepang' },
  { code: 'KOR', label: 'Korea Selatan' },
  { code: 'BEL', label: 'Belgia' },
  { code: 'CRO', label: 'Kroasia' },
  { code: 'URU', label: 'Uruguay' },
  { code: 'COL', label: 'Kolombia' },
  { code: 'MAR', label: 'Maroko' },
  { code: 'NGA', label: 'Nigeria' },
  { code: 'USA', label: 'Amerika Serikat' },
  { code: 'MEX', label: 'Meksiko' },
  { code: 'SWE', label: 'Swedia' },
  { code: 'POL', label: 'Polandia' },
  { code: 'TUR', label: 'Turki' },
  { code: 'MYS', label: 'Malaysia' },
];

export const CUSTOM_TRAIT_CATALOG: string[] = [
  'Clinical Finisher',
  'Speed Dribbler',
  'Playmaker',
  'Long Shot Taker',
  'Power Header',
  'Free Kick Specialist',
  'Penalty Specialist',
  'Box-to-Box Engine',
  'Tackle Master',
  'Acrobatic Finisher',
  'Leadership',
  'Super Sub',
  'Sweeper Keeper',
  'Flair Magician',
  'Engine Stamina',
];

export const CUSTOM_PLAYER_ARCHETYPES: CustomPlayerArchetypeSpec[] = [
  {
    id: 'WONDERKID_ST',
    label: 'Wonderkid Striker',
    tagline: 'Penyerang muda tajam, lincah, & mematikan di kotak penalti',
    position: 'ST',
    defaultAge: 18,
    defaultNumber: 9,
    abilities: {
      pace: 88,
      shooting: 86,
      passing: 76,
      dribbling: 85,
      defending: 38,
      physical: 75,
      vision: 79,
      stamina: 85,
      penalty_taking: 84,
    },
    traits: ['Clinical Finisher', 'Speed Dribbler'],
    appearance: {
      useCustomFace: true,
      heightCm: 180,
      weightKg: 74,
      bodyBuild: 'ATHLETIC',
      shoulderWidth: 1.0,
      chestMass: 1.0,
      waistWidth: 0.96,
      legMuscle: 1.04,
      preferredFoot: 'RIGHT',
      weakFootStars: 4,
      skillMovesStars: 4,
      skinToneIndex: 2,
      hairStyle: 'UNDERCUT_FADE',
      hairColorTone: 'BLACK',
      facialHair: 'NONE',
      eyeColor: '#2B1B12',
      eyebrowWeight: 2,
      browAngle: -0.15,
      jawWidth: 1.0,
      cheekboneWidth: 1.02,
      chinLength: 0.0,
      noseSize: 1.0,
      eyeSize: 1.02,
      mouthExpression: 0.25,
      bootColor: '#facc15',
      sleeveLength: 'SHORT',
      sockHeight: 'STANDARD',
      wristTape: 'RIGHT',
      gloves: false,
      headband: false,
      shirtTucked: false,
      goalCelebration: 'SIUU_JUMP',
    },
  },
  {
    id: 'WING_WIZARD',
    label: 'Winger Kilat',
    tagline: 'Sayap eksplosif dengan sprint 90+ & skill dribbling 5★',
    position: 'LW',
    defaultAge: 20,
    defaultNumber: 11,
    abilities: {
      pace: 93,
      shooting: 82,
      passing: 81,
      dribbling: 92,
      defending: 40,
      physical: 68,
      vision: 83,
      stamina: 88,
      penalty_taking: 79,
    },
    traits: ['Speed Dribbler', 'Flair Magician', 'Acrobatic Finisher'],
    appearance: {
      useCustomFace: true,
      heightCm: 173,
      weightKg: 66,
      bodyBuild: 'LEAN',
      shoulderWidth: 0.94,
      chestMass: 0.92,
      waistWidth: 0.91,
      legMuscle: 0.96,
      preferredFoot: 'RIGHT',
      weakFootStars: 4,
      skillMovesStars: 5,
      skinToneIndex: 3,
      hairStyle: 'SPIKY',
      hairColorTone: 'PLATINUM',
      facialHair: 'NONE',
      eyeColor: '#3B2416',
      eyebrowWeight: 2,
      browAngle: -0.2,
      jawWidth: 0.95,
      cheekboneWidth: 1.04,
      chinLength: -0.05,
      noseSize: 0.96,
      eyeSize: 1.04,
      mouthExpression: 0.35,
      bootColor: '#ec4899',
      sleeveLength: 'SHORT',
      sockHeight: 'LOW',
      wristTape: 'BOTH',
      gloves: false,
      headband: true,
      shirtTucked: false,
      goalCelebration: 'CORNER_DANCE',
    },
  },
  {
    id: 'MAESTRO_10',
    label: 'Playmaker No. 10',
    tagline: 'Arsitek serangan dengan visi 92, umpan terobosan, & free kick',
    position: 'CAM',
    defaultAge: 22,
    defaultNumber: 10,
    abilities: {
      pace: 82,
      shooting: 84,
      passing: 91,
      dribbling: 90,
      defending: 48,
      physical: 70,
      vision: 93,
      stamina: 86,
      penalty_taking: 88,
    },
    traits: ['Playmaker', 'Free Kick Specialist', 'Long Shot Taker'],
    appearance: {
      useCustomFace: true,
      heightCm: 176,
      weightKg: 70,
      bodyBuild: 'ATHLETIC',
      shoulderWidth: 0.98,
      chestMass: 0.96,
      waistWidth: 0.95,
      legMuscle: 0.98,
      preferredFoot: 'BOTH',
      weakFootStars: 5,
      skillMovesStars: 5,
      skinToneIndex: 1,
      hairStyle: 'SWEPT_SIDE',
      hairColorTone: 'DARK_BROWN',
      facialHair: 'STUBBLE',
      eyeColor: '#1E40AF',
      eyebrowWeight: 2,
      browAngle: 0.05,
      jawWidth: 0.98,
      cheekboneWidth: 1.0,
      chinLength: 0.05,
      noseSize: 0.98,
      eyeSize: 1.02,
      mouthExpression: 0.3,
      bootColor: '#38bdf8',
      sleeveLength: 'LONG',
      sockHeight: 'STANDARD',
      wristTape: 'LEFT',
      gloves: false,
      headband: false,
      shirtTucked: false,
      goalCelebration: 'ZEN_MEDITATION',
    },
  },
  {
    id: 'TARGET_MAN',
    label: 'Target Man Raksasa',
    tagline: 'Striker jangkung 195cm spesialis duel udara & tembakan roket',
    position: 'ST',
    defaultAge: 24,
    defaultNumber: 19,
    abilities: {
      pace: 79,
      shooting: 89,
      passing: 74,
      dribbling: 77,
      defending: 44,
      physical: 92,
      vision: 76,
      stamina: 83,
      penalty_taking: 87,
    },
    traits: ['Power Header', 'Clinical Finisher', 'Long Shot Taker'],
    appearance: {
      useCustomFace: true,
      heightCm: 195,
      weightKg: 91,
      bodyBuild: 'MUSCULAR',
      shoulderWidth: 1.12,
      chestMass: 1.14,
      waistWidth: 1.04,
      legMuscle: 1.12,
      preferredFoot: 'LEFT',
      weakFootStars: 4,
      skillMovesStars: 3,
      skinToneIndex: 0,
      hairStyle: 'TOP_KNOT',
      hairColorTone: 'BLONDE',
      facialHair: 'FULL_BEARD',
      eyeColor: '#0284C7',
      eyebrowWeight: 3,
      browAngle: -0.35,
      jawWidth: 1.12,
      cheekboneWidth: 1.06,
      chinLength: 0.15,
      noseSize: 1.06,
      eyeSize: 0.96,
      mouthExpression: -0.1,
      bootColor: '#f97316',
      sleeveLength: 'SHORT',
      sockHeight: 'HIGH',
      wristTape: 'NONE',
      gloves: false,
      headband: false,
      shirtTucked: false,
      goalCelebration: 'ARCHER_BOW',
    },
  },
  {
    id: 'BOX_TO_BOX',
    label: 'Gelandang Box-to-Box',
    tagline: 'Mesin lini tengah serba bisa dengan stamina 94 & tekel bersih',
    position: 'CM',
    defaultAge: 23,
    defaultNumber: 8,
    abilities: {
      pace: 83,
      shooting: 80,
      passing: 86,
      dribbling: 83,
      defending: 81,
      physical: 85,
      vision: 85,
      stamina: 94,
      penalty_taking: 80,
    },
    traits: ['Box-to-Box Engine', 'Engine Stamina', 'Leadership'],
    appearance: {
      useCustomFace: true,
      heightCm: 183,
      weightKg: 78,
      bodyBuild: 'ATHLETIC',
      shoulderWidth: 1.04,
      chestMass: 1.04,
      waistWidth: 0.99,
      legMuscle: 1.06,
      preferredFoot: 'RIGHT',
      weakFootStars: 4,
      skillMovesStars: 4,
      skinToneIndex: 4,
      hairStyle: 'CURLY_TOP',
      hairColorTone: 'BLACK',
      facialHair: 'GOATEE',
      eyeColor: '#2B1B12',
      eyebrowWeight: 2,
      browAngle: -0.1,
      jawWidth: 1.04,
      cheekboneWidth: 1.02,
      chinLength: 0.05,
      noseSize: 1.02,
      eyeSize: 1.0,
      mouthExpression: 0.2,
      bootColor: '#10b981',
      sleeveLength: 'SHORT',
      sockHeight: 'STANDARD',
      wristTape: 'BOTH',
      gloves: false,
      headband: false,
      shirtTucked: false,
      goalCelebration: 'KNEE_SLIDE',
    },
  },
  {
    id: 'WALL_CB',
    label: 'Bek Tembok Baja',
    tagline: 'Bek tengah tangguh 191cm, raja tekel & bola mati',
    position: 'CB',
    defaultAge: 25,
    defaultNumber: 4,
    abilities: {
      pace: 79,
      shooting: 56,
      passing: 77,
      dribbling: 70,
      defending: 90,
      physical: 90,
      vision: 76,
      stamina: 86,
      penalty_taking: 72,
    },
    traits: ['Tackle Master', 'Power Header', 'Leadership'],
    appearance: {
      useCustomFace: true,
      heightCm: 191,
      weightKg: 87,
      bodyBuild: 'MUSCULAR',
      shoulderWidth: 1.1,
      chestMass: 1.12,
      waistWidth: 1.03,
      legMuscle: 1.1,
      preferredFoot: 'RIGHT',
      weakFootStars: 3,
      skillMovesStars: 2,
      skinToneIndex: 5,
      hairStyle: 'BUZZ',
      hairColorTone: 'BLACK',
      facialHair: 'FULL_BEARD',
      eyeColor: '#18181B',
      eyebrowWeight: 3,
      browAngle: -0.4,
      jawWidth: 1.1,
      cheekboneWidth: 1.08,
      chinLength: 0.12,
      noseSize: 1.04,
      eyeSize: 0.98,
      mouthExpression: -0.15,
      bootColor: '#111827',
      sleeveLength: 'SHORT',
      sockHeight: 'HIGH',
      wristTape: 'LEFT',
      gloves: false,
      headband: false,
      shirtTucked: true,
      goalCelebration: 'FIST_PUMP',
    },
  },
  {
    id: 'SWEEPER_GK',
    label: 'Kiper Sweeper Modern',
    tagline: 'Refleks kilat 193cm, jago penalti & distribusi bola panjang',
    position: 'GK',
    defaultAge: 24,
    defaultNumber: 1,
    abilities: {
      pace: 62,
      shooting: 48,
      passing: 81,
      dribbling: 64,
      defending: 90,
      physical: 86,
      vision: 83,
      stamina: 82,
      penalty_taking: 60,
    },
    traits: ['Sweeper Keeper', 'Leadership'],
    appearance: {
      useCustomFace: true,
      heightCm: 193,
      weightKg: 86,
      bodyBuild: 'ATHLETIC',
      shoulderWidth: 1.08,
      chestMass: 1.06,
      waistWidth: 1.0,
      legMuscle: 1.06,
      preferredFoot: 'RIGHT',
      weakFootStars: 4,
      skillMovesStars: 1,
      skinToneIndex: 1,
      hairStyle: 'SHORT_CROP',
      hairColorTone: 'CHESTNUT',
      facialHair: 'STUBBLE',
      eyeColor: '#15803D',
      eyebrowWeight: 2,
      browAngle: -0.2,
      jawWidth: 1.05,
      cheekboneWidth: 1.02,
      chinLength: 0.05,
      noseSize: 1.0,
      eyeSize: 1.0,
      mouthExpression: 0.15,
      bootColor: '#ef4444',
      sleeveLength: 'LONG',
      sockHeight: 'HIGH',
      wristTape: 'BOTH',
      gloves: true,
      headband: false,
      shirtTucked: true,
      goalCelebration: 'FIST_PUMP',
    },
  },
];

export function calculateOverallFromAbilities(
  position: PositionRole,
  ab: PlayerAbilities
): number {
  let calc = 80;
  if (position === 'GK') {
    calc =
      ab.defending * 0.56 +
      ab.physical * 0.2 +
      ab.vision * 0.14 +
      ab.passing * 0.1;
  } else if (position === 'ST') {
    calc =
      ab.shooting * 0.36 +
      ab.dribbling * 0.22 +
      ab.pace * 0.2 +
      ab.physical * 0.12 +
      ab.passing * 0.1;
  } else if (position === 'LW' || position === 'RW') {
    calc =
      ab.pace * 0.28 +
      ab.dribbling * 0.3 +
      ab.shooting * 0.22 +
      ab.passing * 0.12 +
      ab.vision * 0.08;
  } else if (position === 'CAM') {
    calc =
      ab.vision * 0.28 +
      ab.passing * 0.26 +
      ab.dribbling * 0.24 +
      ab.shooting * 0.14 +
      ab.pace * 0.08;
  } else if (position === 'CM') {
    calc =
      ab.passing * 0.26 +
      ab.vision * 0.2 +
      ab.dribbling * 0.16 +
      ab.defending * 0.15 +
      ab.stamina * 0.13 +
      ab.physical * 0.1;
  } else if (position === 'CDM') {
    calc =
      ab.defending * 0.32 +
      ab.physical * 0.22 +
      ab.passing * 0.2 +
      ab.stamina * 0.14 +
      ab.vision * 0.12;
  } else if (position === 'CB') {
    calc =
      ab.defending * 0.44 +
      ab.physical * 0.3 +
      ab.pace * 0.12 +
      ab.passing * 0.08 +
      ab.stamina * 0.06;
  } else {
    // LB / RB
    calc =
      ab.defending * 0.32 +
      ab.pace * 0.26 +
      ab.stamina * 0.16 +
      ab.passing * 0.14 +
      ab.physical * 0.12;
  }
  return Math.max(40, Math.min(99, Math.round(calc)));
}

export function estimateCustomPlayerValueAndWage(
  overall: number,
  age: number
): { marketValueM: number; wageK: number } {
  const ovrFactor = Math.max(0, overall - 65);
  const ageMultiplier =
    age <= 21 ? 1.35 : age <= 26 ? 1.15 : age <= 30 ? 0.92 : 0.62;
  const rawVal = (1.5 + Math.pow(ovrFactor, 1.82) * 0.22) * ageMultiplier;
  const marketValueM = Number(Math.max(1, Math.min(180, rawVal)).toFixed(1));
  const wageK = Math.max(
    12,
    Math.min(420, Math.round(10 + Math.pow(ovrFactor, 1.55) * 1.45))
  );
  return { marketValueM, wageK };
}

export function createEmptyPlayerStats() {
  return {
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
  };
}

export function createDraftCustomPlayer(
  archetypeId: CustomPlayerArchetypeId = 'WONDERKID_ST',
  overrides?: {
    id?: string;
    name?: string;
    nationality?: string;
    number?: number;
    age?: number;
    slotIndex?: number;
  }
): Player {
  const spec =
    CUSTOM_PLAYER_ARCHETYPES.find((a) => a.id === archetypeId) ||
    CUSTOM_PLAYER_ARCHETYPES[0];
  const id =
    overrides?.id ||
    `custom_player_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const abilities: PlayerAbilities = { ...spec.abilities };
  const overall2015 = calculateOverallFromAbilities(spec.position, abilities);
  return {
    id,
    name: overrides?.name ?? '',
    number: overrides?.number ?? spec.defaultNumber,
    position: spec.position,
    age: overrides?.age ?? spec.defaultAge,
    nationality: overrides?.nationality ?? 'IDN',
    overall2015,
    abilities,
    condition: 100,
    morale: 95,
    isStarter: false,
    slotIndex: overrides?.slotIndex ?? 18,
    traits: [...spec.traits],
    stats: createEmptyPlayerStats(),
    customAppearance: {
      ...spec.appearance,
      useCustomFace: true,
    },
    isCustomCreated: true,
  };
}

export function generateRandomCustomAppearance(
  position: PositionRole
): PlayerCustomAppearance {
  const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
  const hairToneKeys = Object.keys(HAIR_COLORS) as PlayerHairColorTone[];
  const build = pick(BODY_BUILD_OPTIONS);
  const heightCm =
    position === 'GK' || position === 'CB'
      ? Math.round(184 + Math.random() * 18)
      : Math.round(166 + Math.random() * 28);
  const hm = heightCm / 100;
  const weightKg = Math.round((20.8 + Math.random() * 4.2) * hm * hm);
  const celebrations = [
    'KNEE_SLIDE',
    'SIUU_JUMP',
    'BACKFLIP_SALTO',
    'CORNER_DANCE',
    'ZEN_MEDITATION',
    'ARCHER_BOW',
    'AIRPLANE_RUN',
    'FIST_PUMP',
    'HEART_CROWD',
    'EAR_CUP_TAUNT',
  ];
  return {
    useCustomFace: true,
    heightCm,
    weightKg,
    bodyBuild: build.id,
    shoulderWidth: build.shoulderWidth,
    chestMass: build.chestMass,
    waistWidth: build.waistWidth,
    legMuscle: build.legMuscle,
    preferredFoot: pick(['RIGHT', 'LEFT', 'BOTH'] as PlayerPreferredFoot[]),
    weakFootStars: Math.floor(3 + Math.random() * 3),
    skillMovesStars:
      position === 'GK' ? 1 : Math.floor(2 + Math.random() * 4),
    skinToneIndex: Math.floor(Math.random() * SKIN_PALETTE.length),
    hairStyle: pick(HAIR_STYLE_OPTIONS).id,
    hairColorTone: pick(hairToneKeys),
    facialHair: pick(FACIAL_HAIR_OPTIONS).id,
    eyeColor: pick(EYE_COLOR_PRESETS).hex,
    eyebrowWeight: pick([1, 2, 3] as (1 | 2 | 3)[]),
    browAngle: Number(((Math.random() - 0.5) * 1.2).toFixed(2)),
    jawWidth: Number((0.92 + Math.random() * 0.22).toFixed(2)),
    cheekboneWidth: Number((0.92 + Math.random() * 0.22).toFixed(2)),
    chinLength: Number(((Math.random() - 0.5) * 0.6).toFixed(2)),
    noseSize: Number((0.92 + Math.random() * 0.2).toFixed(2)),
    eyeSize: Number((0.94 + Math.random() * 0.18).toFixed(2)),
    mouthExpression: Number(((Math.random() - 0.25) * 1.0).toFixed(2)),
    bootColor: pick(BOOT_COLOR_PRESETS).hex,
    sleeveLength: pick(['SHORT', 'LONG'] as PlayerSleeveLength[]),
    sockHeight: pick(['LOW', 'STANDARD', 'HIGH'] as PlayerSockHeight[]),
    wristTape: pick(['NONE', 'LEFT', 'RIGHT', 'BOTH'] as PlayerWristTape[]),
    gloves: position === 'GK' || Math.random() < 0.2,
    headband: Math.random() < 0.22,
    shirtTucked: Math.random() < 0.28,
    goalCelebration: pick(celebrations),
  };
}

export function loadSavedCustomPlayers(): CustomPlayerRecord[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_PLAYERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomPlayerRecord =>
        Boolean(item && typeof item.id === 'string' && item.player?.id && item.clubId)
    );
  } catch {
    return [];
  }
}

export function saveCustomPlayersList(records: CustomPlayerRecord[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(
      CUSTOM_PLAYERS_STORAGE_KEY,
      JSON.stringify(records)
    );
  } catch {
    // ignore quota errors
  }
}

export function upsertCustomPlayerRecord(
  records: CustomPlayerRecord[],
  record: CustomPlayerRecord
): CustomPlayerRecord[] {
  const existsIdx = records.findIndex(
    (r) => r.id === record.id || r.player.id === record.player.id
  );
  if (existsIdx >= 0) {
    const next = records.slice();
    next[existsIdx] = record;
    return next;
  }
  return [record, ...records];
}

export function deleteCustomPlayerRecord(
  records: CustomPlayerRecord[],
  playerId: string
): CustomPlayerRecord[] {
  return records.filter((r) => r.id !== playerId && r.player.id !== playerId);
}

/**
 * Promotes a player into the club's Starting XI in the best matching formation slot,
 * keeping `club.lineup` and `player.isStarter / slotIndex / assignedSlot` fully synchronized.
 */
export function assignPlayerToClubStartingXI(
  club: Club,
  playerId: string
): Club {
  const player = club.players.find((p) => p.id === playerId);
  if (!player) return club;

  const lineup = { ...getClubLineupMap(club) };
  const activeSlots = Object.keys(lineup) as FmSlotId[];
  if (activeSlots.length === 0) return club;

  // Already in starting XI
  if (activeSlots.some((s) => lineup[s] === playerId)) {
    return {
      ...club,
      lineup,
      players: syncPlayersWithLineup(
        club.players,
        lineup,
        club.tactics.formation
      ),
    };
  }

  const playersById = new Map(club.players.map((p) => [p.id, p]));
  let chosenSlot: FmSlotId = activeSlots[0];

  if (player.position === 'GK') {
    chosenSlot = activeSlots.includes('GK') ? 'GK' : activeSlots[0];
  } else {
    const outfieldSlots = activeSlots.filter((s) => s !== 'GK');
    const candidates = outfieldSlots.length > 0 ? outfieldSlots : activeSlots;
    let bestScore = -Infinity;
    for (const slotId of candidates) {
      const slotMeta = FM_MASTER_GRID[slotId];
      const occupant = lineup[slotId]
        ? playersById.get(lineup[slotId]!)
        : undefined;
      const compat = slotMeta
        ? getRoleCompatibilityMultiplier(player.position, slotMeta.role)
        : 0.85;
      const occupantPenalty = occupant
        ? occupant.overall2015 * 0.45 + (occupant.isCustomCreated ? 22 : 0)
        : -50;
      const score = compat * 100 - occupantPenalty;
      if (score > bestScore) {
        bestScore = score;
        chosenSlot = slotId;
      }
    }
  }

  lineup[chosenSlot] = playerId;
  return {
    ...club,
    lineup,
    players: syncPlayersWithLineup(club.players, lineup, club.tactics.formation),
  };
}

/**
 * Removes a custom player cleanly from all clubs and auto-fills any vacated Starting XI slot.
 */
export function removeCustomPlayerFromClubs(
  clubs: Club[],
  playerId: string
): Club[] {
  return clubs.map((club) => {
    const hadPlayer = club.players.some((p) => p.id === playerId);
    if (!hadPlayer) return club;
    const remainingPlayers = club.players.filter((p) => p.id !== playerId);
    const currentLineup = getClubLineupMap(club);
    const wasInLineup = Object.values(currentLineup).includes(playerId);
    if (!wasInLineup) {
      return { ...club, players: remainingPlayers };
    }
    const cleanedLineup = { ...currentLineup };
    (Object.keys(cleanedLineup) as FmSlotId[]).forEach((slotId) => {
      if (cleanedLineup[slotId] === playerId) {
        delete cleanedLineup[slotId];
      }
    });
    const filled = autoFillVacantFormationSlots({
      tactics: club.tactics,
      players: remainingPlayers,
      lineup: cleanedLineup,
    });
    return {
      ...club,
      lineup: filled.lineup,
      players: filled.players,
    };
  });
}

/**
 * Injects all user-created custom players into their target clubs (or replaces an existing copy by player.id).
 * Safe to call repeatedly (idempotent) when starting Career, Quick Match, or editing custom players.
 */
export function mergeCustomPlayersIntoClubs(
  clubs: Club[],
  customRecords: CustomPlayerRecord[]
): Club[] {
  if (!customRecords || customRecords.length === 0) return clubs;
  const customIds = new Set(customRecords.map((r) => r.player.id));

  // Remove any stale copies of custom players from clubs where they no longer belong
  // while preserving active lineup assignments for players staying in their club
  const cleanedClubs: Club[] = clubs.map((club) => {
    const remaining = club.players.filter((p) => !customIds.has(p.id));
    if (remaining.length === club.players.length) return { ...club };
    const existingLineup = club.lineup ? { ...club.lineup } : undefined;
    if (existingLineup) {
      let mutated = false;
      (Object.keys(existingLineup) as FmSlotId[]).forEach((slotId) => {
        const pid = existingLineup[slotId];
        if (pid && customIds.has(pid)) {
          const rec = customRecords.find((r) => r.player.id === pid);
          if (!rec || rec.clubId !== club.id) {
            delete existingLineup[slotId];
            mutated = true;
          }
        }
      });
      if (mutated) {
        const filled = autoFillVacantFormationSlots({
          tactics: club.tactics,
          players: remaining,
          lineup: existingLineup,
        });
        return {
          ...club,
          lineup: filled.lineup,
          players: filled.players,
        };
      }
    }
    return {
      ...club,
      players: remaining,
    };
  });

  const clubIdxMap = new Map<string, number>();
  cleanedClubs.forEach((c, idx) => clubIdxMap.set(c.id, idx));

  for (const rec of customRecords) {
    const targetIdx = clubIdxMap.has(rec.clubId)
      ? clubIdxMap.get(rec.clubId)!
      : 0;
    const targetClub = cleanedClubs[targetIdx];
    if (!targetClub) continue;
    const clonedPlayer: Player = {
      ...rec.player,
      isCustomCreated: true,
      slotIndex: Math.max(11, targetClub.players.length),
      abilities: { ...rec.player.abilities },
      traits: [...rec.player.traits],
      stats: { ...createEmptyPlayerStats(), ...(rec.player.stats || {}) },
      customAppearance: rec.player.customAppearance
        ? { ...rec.player.customAppearance, useCustomFace: true }
        : { useCustomFace: true },
    };
    let updatedClub: Club = {
      ...targetClub,
      players: [...targetClub.players, clonedPlayer],
    };
    if (rec.assignAsStarter) {
      updatedClub = assignPlayerToClubStartingXI(updatedClub, clonedPlayer.id);
    } else if (updatedClub.lineup) {
      updatedClub = {
        ...updatedClub,
        players: syncPlayersWithLineup(
          updatedClub.players,
          updatedClub.lineup,
          updatedClub.tactics.formation
        ),
      };
    }
    cleanedClubs[targetIdx] = updatedClub;
  }

  return cleanedClubs;
}
