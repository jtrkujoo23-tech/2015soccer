import type {
  Player,
  PlayerBodyBuild,
  PlayerCustomAppearance,
  PlayerHairColorTone,
  PlayerPreferredFoot,
  PlayerSleeveLength,
  PlayerSockHeight,
  PlayerWristTape,
} from './types.ts';

export type HairStyle =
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

export type FacialHairStyle =
  | 'NONE'
  | 'STUBBLE'
  | 'GOATEE'
  | 'FULL_BEARD'
  | 'MUSTACHE';

export interface PlayerPortraitTraits {
  skinTone: string;
  skinShadow: string;
  skinToneIndex: number;
  hairStyle: HairStyle;
  hairColorTone: PlayerHairColorTone;
  hairColor: string;
  hairHighlight: string;
  facialHair: FacialHairStyle;
  eyeColor: string;
  eyebrowWeight: 1 | 2 | 3;
  browAngle: number;
  jawScale: number;
  cheekboneWidth: number;
  chinLength: number;
  noseSize: number;
  eyeSize: number;
  smileCurve: number;
  headband: boolean;
  bgTint: string;
}

export const SKIN_PALETTE: { base: string; shadow: string; label: string }[] = [
  { base: '#F5D6C3', shadow: '#D8A98E', label: 'Putih Terang (Fair)' },
  { base: '#ECC2A7', shadow: '#C99577', label: 'Putih Hangat (Warm)' },
  { base: '#DFAC8B', shadow: '#B8805E', label: 'Olive Mediterania' },
  { base: '#CC936C', shadow: '#9F6744', label: 'Sawo Matang / Tan' },
  { base: '#AC724B', shadow: '#804D2C', label: 'Cokelat Medium' },
  { base: '#855133', shadow: '#5B321C', label: 'Cokelat Gelap' },
  { base: '#5E3621', shadow: '#3D2011', label: 'Ebony Gelap' },
];

export const HAIR_COLORS: Record<
  PlayerHairColorTone,
  { color: string; highlight: string; label: string }
> = {
  BLACK: { color: '#18181B', highlight: '#32323A', label: 'Hitam Pekat' },
  DARK_BROWN: { color: '#2F1E14', highlight: '#4E3425', label: 'Cokelat Tua' },
  CHESTNUT: { color: '#5A3825', highlight: '#7B5138', label: 'Chestnut' },
  BLONDE: { color: '#C69E4E', highlight: '#E5C37A', label: 'Pirang Blonde' },
  PLATINUM: { color: '#DFD6BE', highlight: '#F4EFE1', label: 'Platinum Silver' },
  GINGER: { color: '#9D4622', highlight: '#C46238', label: 'Merah Ginger' },
  SILVER: { color: '#9CA3AF', highlight: '#D1D5DB', label: 'Abu-Abu Veteran' },
};

export const HAIR_STYLE_OPTIONS: { id: HairStyle; label: string }[] = [
  { id: 'SHORT_CROP', label: 'Short Crop Klasik' },
  { id: 'SWEPT_SIDE', label: 'Belah Samping (Swept)' },
  { id: 'UNDERCUT_FADE', label: 'Undercut Fade Modern' },
  { id: 'SPIKY', label: 'Spiky Tajam' },
  { id: 'CURLY_TOP', label: 'Ikal Curly Top' },
  { id: 'AFRO', label: 'Afro Penuh' },
  { id: 'MOHAWK', label: 'Mohawk Crest' },
  { id: 'TOP_KNOT', label: 'Top Knot / Cepol' },
  { id: 'LONG_WAVY', label: 'Gondrong Bergelombang' },
  { id: 'BUZZ', label: 'Cepak Buzzcut' },
  { id: 'BALD', label: 'Plontos (Bald)' },
];

export const FACIAL_HAIR_OPTIONS: { id: FacialHairStyle; label: string }[] = [
  { id: 'NONE', label: 'Klimis (Tanpa Jenggot)' },
  { id: 'STUBBLE', label: 'Tipis (Stubble)' },
  { id: 'GOATEE', label: 'Jenggot Dagu (Goatee)' },
  { id: 'FULL_BEARD', label: 'Brewok Penuh (Full Beard)' },
  { id: 'MUSTACHE', label: 'Kumis Klasik (Mustache)' },
];

export const EYE_COLOR_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'DARK_BROWN', label: 'Cokelat Gelap', hex: '#271A12' },
  { id: 'WARM_BROWN', label: 'Cokelat Hangat', hex: '#4A3423' },
  { id: 'AMBER', label: 'Amber Madu', hex: '#854D0E' },
  { id: 'HAZEL', label: 'Hazel Hijau-Cokelat', hex: '#57534E' },
  { id: 'GREEN', label: 'Hijau Zamrud', hex: '#2F6F4E' },
  { id: 'BLUE', label: 'Biru Laut', hex: '#3B82F6' },
  { id: 'GRAY', label: 'Abu-Abu Es', hex: '#4B5563' },
];

export const BOOT_COLOR_PRESETS: { id: string; label: string; hex: string }[] = [
  { id: 'VOLT_NEON', label: 'Volt Neon Lime', hex: '#a3e635' },
  { id: 'SOLAR_RED', label: 'Mercurial Solar Red', hex: '#ef4444' },
  { id: 'GOLD_F50', label: 'Signature Gold F50', hex: '#facc15' },
  { id: 'HYPER_PINK', label: 'Hyper Punch Pink', hex: '#ec4899' },
  { id: 'ELECTRIC_CYAN', label: 'Electric Cyan Blue', hex: '#38bdf8' },
  { id: 'LASER_ORANGE', label: 'Laser Orange', hex: '#f97316' },
  { id: 'PEARL_WHITE', label: 'Pearl White Pro', hex: '#f8fafc' },
  { id: 'CLASSIC_BLACK', label: 'Classic Black Leather', hex: '#18181b' },
];

export const BODY_BUILD_OPTIONS: {
  id: PlayerBodyBuild;
  label: string;
  desc: string;
  shoulderWidth: number;
  chestMass: number;
  waistWidth: number;
  legMuscle: number;
}[] = [
  {
    id: 'LEAN',
    label: 'Ramping & Lincah (Lean)',
    desc: 'Postur ringan ala winger/playmaker cepat',
    shoulderWidth: 0.94,
    chestMass: 0.92,
    waistWidth: 0.91,
    legMuscle: 0.94,
  },
  {
    id: 'ATHLETIC',
    label: 'Atletis Proporsional',
    desc: 'Standar pesepakbola modern seimbang',
    shoulderWidth: 1.0,
    chestMass: 1.0,
    waistWidth: 0.98,
    legMuscle: 1.0,
  },
  {
    id: 'MUSCULAR',
    label: 'Berotot & Eksplosif',
    desc: 'Bahu bidang & otot paha kuat ala striker/CB',
    shoulderWidth: 1.09,
    chestMass: 1.08,
    waistWidth: 1.0,
    legMuscle: 1.1,
  },
  {
    id: 'STOCKY',
    label: 'Kekar & Kokoh (Powerhouse)',
    desc: 'Badan tebal & sulit dijatuhkan saat duel fisik',
    shoulderWidth: 1.14,
    chestMass: 1.15,
    waistWidth: 1.1,
    legMuscle: 1.14,
  },
];

interface TraitOverride {
  skinIdx?: number;
  hairStyle?: HairStyle;
  hairTone?: keyof typeof HAIR_COLORS;
  facialHair?: FacialHairStyle;
  eyeColor?: string;
}

// Curated 2014/15 real-world likeness overrides for iconic Club & National Team players
const CURATED_PLAYER_TRAITS: Record<string, TraitOverride> = {
  'lionel messi': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'cristiano ronaldo': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'neymar jr': { skinIdx: 3, hairStyle: 'MOHAWK', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'neymar': { skinIdx: 3, hairStyle: 'MOHAWK', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'luis suárez': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'andrés iniesta': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'xavi hernández': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'ivan rakitić': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'NONE' },
  'sergio busquets': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'gerard piqué': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'FULL_BEARD' },
  'dani alves': { skinIdx: 4, hairStyle: 'BUZZ', hairTone: 'DARK_BROWN', facialHair: 'GOATEE' },
  'jordi alba': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'javier mascherano': { skinIdx: 2, hairStyle: 'BUZZ', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'claudio bravo': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'marc-andré ter stegen': { skinIdx: 0, hairStyle: 'UNDERCUT_FADE', hairTone: 'BLONDE', facialHair: 'NONE' },

  'gareth bale': { skinIdx: 0, hairStyle: 'TOP_KNOT', hairTone: 'CHESTNUT', facialHair: 'STUBBLE' },
  'karim benzema': { skinIdx: 2, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'FULL_BEARD' },
  'luka modrić': { skinIdx: 0, hairStyle: 'LONG_WAVY', hairTone: 'BLONDE', facialHair: 'NONE' },
  'toni kroos': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'NONE' },
  'james rodríguez': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'sergio ramos': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'FULL_BEARD' },
  'marcelo': { skinIdx: 4, hairStyle: 'AFRO', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'iker casillas': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'pepe': { skinIdx: 3, hairStyle: 'BALD', hairTone: 'BLACK', facialHair: 'NONE' },
  'dani carvajal': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'FULL_BEARD' },

  'antoine griezmann': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'NONE' },
  'diego godín': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'koke': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'jan oblak': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },

  'manuel neuer': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'NONE', eyeColor: '#3B82F6' },
  'arjen robben': { skinIdx: 0, hairStyle: 'BALD', hairTone: 'BLONDE', facialHair: 'STUBBLE', eyeColor: '#3B82F6' },
  'franck ribéry': { skinIdx: 1, hairStyle: 'BUZZ', hairTone: 'DARK_BROWN', facialHair: 'FULL_BEARD' },
  'robert lewandowski': { skinIdx: 0, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'thomas müller': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'NONE' },
  'philipp lahm': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'NONE' },
  'bastian schweinsteiger': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'STUBBLE' },
  'jérôme boateng': { skinIdx: 5, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'FULL_BEARD' },
  'david alaba': { skinIdx: 4, hairStyle: 'UNDERCUT_FADE', hairTone: 'BLACK', facialHair: 'NONE' },
  'marco reus': { skinIdx: 0, hairStyle: 'UNDERCUT_FADE', hairTone: 'BLONDE', facialHair: 'NONE' },
  'pierre-emerick aubameyang': { skinIdx: 5, hairStyle: 'MOHAWK', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'mats hummels': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'kevin de bruyne': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'GINGER', facialHair: 'NONE', eyeColor: '#3B82F6' },

  'eden hazard': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'diego costa': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'cesc fàbregas': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'thibaut courtois': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'STUBBLE' },
  'john terry': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'sergio agüero': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'david silva': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'yaya touré': { skinIdx: 6, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'FULL_BEARD' },
  'vincent kompany': { skinIdx: 5, hairStyle: 'BALD', hairTone: 'BLACK', facialHair: 'GOATEE' },
  'alexis sánchez': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'NONE' },
  'mesut özil': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'olivier giroud': { skinIdx: 1, hairStyle: 'UNDERCUT_FADE', hairTone: 'CHESTNUT', facialHair: 'FULL_BEARD' },
  'wayne rooney': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'CHESTNUT', facialHair: 'STUBBLE' },
  'ángel di maría': { skinIdx: 2, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'david de gea': { skinIdx: 0, hairStyle: 'UNDERCUT_FADE', hairTone: 'CHESTNUT', facialHair: 'FULL_BEARD' },
  'robin van persie': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'SILVER', facialHair: 'STUBBLE' },
  'marouane fellaini': { skinIdx: 3, hairStyle: 'AFRO', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'steven gerrard': { skinIdx: 0, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'philippe coutinho': { skinIdx: 2, hairStyle: 'CURLY_TOP', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'raheem sterling': { skinIdx: 5, hairStyle: 'UNDERCUT_FADE', hairTone: 'BLACK', facialHair: 'NONE' },
  'harry kane': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'STUBBLE', eyeColor: '#3B82F6' },
  'christian eriksen': { skinIdx: 0, hairStyle: 'SWEPT_SIDE', hairTone: 'BLONDE', facialHair: 'NONE' },

  'gianluigi buffon': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'andrea pirlo': { skinIdx: 1, hairStyle: 'LONG_WAVY', hairTone: 'DARK_BROWN', facialHair: 'FULL_BEARD' },
  'paul pogba': { skinIdx: 6, hairStyle: 'MOHAWK', hairTone: 'BLONDE', facialHair: 'NONE' },
  'arturo vidal': { skinIdx: 2, hairStyle: 'MOHAWK', hairTone: 'BLACK', facialHair: 'GOATEE' },
  'carlos tevez': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'giorgio chiellini': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'francesco totti': { skinIdx: 1, hairStyle: 'LONG_WAVY', hairTone: 'CHESTNUT', facialHair: 'STUBBLE' },
  'gonzalo higuaín': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'DARK_BROWN', facialHair: 'FULL_BEARD' },
  'mauro icardi': { skinIdx: 1, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'mohamed salah': { skinIdx: 3, hairStyle: 'CURLY_TOP', hairTone: 'BLACK', facialHair: 'FULL_BEARD' },

  'zlatan ibrahimović': { skinIdx: 1, hairStyle: 'TOP_KNOT', hairTone: 'DARK_BROWN', facialHair: 'GOATEE' },
  'edinson cavani': { skinIdx: 2, hairStyle: 'LONG_WAVY', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'thiago silva': { skinIdx: 4, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'marco verratti': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'alexandre lacazette': { skinIdx: 5, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'FULL_BEARD' },
  'memphis depay': { skinIdx: 4, hairStyle: 'BUZZ', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'wesley sneijder': { skinIdx: 0, hairStyle: 'BUZZ', hairTone: 'CHESTNUT', facialHair: 'STUBBLE' },

  // Asian & ASEAN National Team Stars
  'son heung-min': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'BLACK', facialHair: 'NONE' },
  'keisuke honda': { skinIdx: 1, hairStyle: 'SPIKY', hairTone: 'PLATINUM', facialHair: 'GOATEE' },
  'shinji kagawa': { skinIdx: 1, hairStyle: 'SWEPT_SIDE', hairTone: 'BLACK', facialHair: 'NONE' },
  'shinji okazaki': { skinIdx: 1, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'NONE' },
  'tim cahill': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'NONE' },
  'boaz solossa': { skinIdx: 5, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'evan dimas': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'NONE' },
  'kurnia meiga': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'andik vermansah': { skinIdx: 3, hairStyle: 'SPIKY', hairTone: 'BLACK', facialHair: 'NONE' },
  'bambang pamungkas': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'GOATEE' },
  'irfan bachdim': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'NONE' },
  'stefano lilipaly': { skinIdx: 2, hairStyle: 'UNDERCUT_FADE', hairTone: 'DARK_BROWN', facialHair: 'STUBBLE' },
  'zulham zamrun': { skinIdx: 3, hairStyle: 'MOHAWK', hairTone: 'BLACK', facialHair: 'NONE' },
  'chanathip songkrasin': { skinIdx: 3, hairStyle: 'UNDERCUT_FADE', hairTone: 'BLACK', facialHair: 'NONE' },
  'teerasil dangda': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'NONE' },
  'safiq rahim': { skinIdx: 3, hairStyle: 'SHORT_CROP', hairTone: 'BLACK', facialHair: 'STUBBLE' },
  'nguyen cong phuong': { skinIdx: 2, hairStyle: 'SWEPT_SIDE', hairTone: 'BLACK', facialHair: 'NONE' },
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getRegionProfile(nationality: string, hash: number): {
  skinIdx: number;
  hairTone: keyof typeof HAIR_COLORS;
  eyeColor: string;
} {
  const nat = nationality.toUpperCase();

  // Sub-Saharan Africa & Afro-Caribbean
  if (['NGA', 'GHA', 'CIV', 'CMR', 'SEN', 'MLI', 'COD', 'ZAM', 'TOG', 'GAB', 'JAM', 'RSA'].includes(nat)) {
    return {
      skinIdx: 5 + (hash % 2),
      hairTone: 'BLACK',
      eyeColor: '#2B1D14',
    };
  }

  // Southeast Asia
  if (['IDN', 'THA', 'MAS', 'VIE', 'SIN', 'SGP', 'PHI', 'MYA', 'LAO', 'CAM', 'BRU'].includes(nat)) {
    return {
      skinIdx: 2 + (hash % 2),
      hairTone: hash % 9 === 0 ? 'DARK_BROWN' : 'BLACK',
      eyeColor: '#271A12',
    };
  }

  // East Asia
  if (['JPN', 'KOR', 'CHN', 'PRK'].includes(nat)) {
    return {
      skinIdx: 1 + (hash % 2),
      hairTone: hash % 11 === 0 ? 'DARK_BROWN' : 'BLACK',
      eyeColor: '#241811',
    };
  }

  // North Africa & Middle East
  if (['ALG', 'EGY', 'MAR', 'TUN', 'IRN', 'IRQ', 'KSA', 'UAE', 'QAT', 'UZB', 'TUR'].includes(nat)) {
    return {
      skinIdx: 2 + (hash % 2),
      hairTone: hash % 3 === 0 ? 'DARK_BROWN' : 'BLACK',
      eyeColor: '#2F2016',
    };
  }

  // Northern / Central Europe
  if (['GER', 'ENG', 'NED', 'BEL', 'DEN', 'SWE', 'NOR', 'SUI', 'AUT', 'POL', 'CZE', 'RUS', 'UKR', 'WAL', 'SCO', 'IRL', 'ISL'].includes(nat)) {
    const hairPool: (keyof typeof HAIR_COLORS)[] = ['BLONDE', 'CHESTNUT', 'DARK_BROWN', 'BLONDE', 'GINGER'];
    const eyePool = ['#3B82F6', '#4B5563', '#2F6F4E', '#4A3423'];
    return {
      skinIdx: hash % 2,
      hairTone: hairPool[hash % hairPool.length],
      eyeColor: eyePool[(hash >> 3) % eyePool.length],
    };
  }

  // South America & Central America
  if (['BRA', 'ARG', 'COL', 'URU', 'CHI', 'ECU', 'PER', 'PAR', 'VEN', 'BOL', 'MEX', 'CRC', 'HON'].includes(nat)) {
    const isSouthernCone = ['ARG', 'URU'].includes(nat);
    return {
      skinIdx: isSouthernCone ? 1 + (hash % 2) : 2 + (hash % 3),
      hairTone: hash % 4 === 0 ? 'BLACK' : 'DARK_BROWN',
      eyeColor: '#342217',
    };
  }

  // Mediterranean / Western Europe / USA / AUS default
  return {
    skinIdx: 1 + (hash % 2),
    hairTone: hash % 5 === 0 ? 'CHESTNUT' : 'DARK_BROWN',
    eyeColor: hash % 4 === 0 ? '#3B6E8C' : '#332216',
  };
}

export function serializePlayerAppearanceSig(
  custom?: PlayerCustomAppearance
): string {
  if (!custom) return '';
  return [
    custom.useCustomFace ? '1' : '0',
    custom.heightCm ?? '',
    custom.weightKg ?? '',
    custom.bodyBuild ?? '',
    custom.shoulderWidth ?? '',
    custom.chestMass ?? '',
    custom.waistWidth ?? '',
    custom.legMuscle ?? '',
    custom.skinToneIndex ?? '',
    custom.hairStyle ?? '',
    custom.hairColorTone ?? '',
    custom.facialHair ?? '',
    custom.eyeColor ?? '',
    custom.eyebrowWeight ?? '',
    custom.browAngle ?? '',
    custom.jawWidth ?? '',
    custom.cheekboneWidth ?? '',
    custom.chinLength ?? '',
    custom.noseSize ?? '',
    custom.eyeSize ?? '',
    custom.mouthExpression ?? '',
    custom.bootColor ?? '',
    custom.sleeveLength ?? '',
    custom.sockHeight ?? '',
    custom.wristTape ?? '',
    custom.gloves ? 'G' : '',
    custom.headband ? 'H' : '',
    custom.goalCelebration ?? '',
  ].join(':');
}

export function computePlayerBmi(
  heightCm: number,
  weightKg: number
): {
  bmi: number;
  categoryLabel: string;
  speedImpactLabel: string;
  strengthImpactLabel: string;
} {
  const hMeter = Math.max(1.5, Math.min(2.15, (heightCm || 180) / 100));
  const w = Math.max(50, Math.min(115, weightKg || 75));
  const bmi = Number((w / (hMeter * hMeter)).toFixed(1));
  if (bmi < 20.5) {
    return {
      bmi,
      categoryLabel: 'Ramping & Ultra-Lincah (Lean Sprinter)',
      speedImpactLabel: '+Akselerasi & Kelincahan Tinggi',
      strengthImpactLabel: 'Standar Ringan',
    };
  }
  if (bmi <= 23.4) {
    return {
      bmi,
      categoryLabel: 'Ideal Pesepakbola Pro (Elite Match Fit)',
      speedImpactLabel: 'Keseimbangan Sprint & Stamina Optimal',
      strengthImpactLabel: 'Keseimbangan Duel Optimal',
    };
  }
  if (bmi <= 25.5) {
    return {
      bmi,
      categoryLabel: 'Atletis Berotot (Explosive Power)',
      speedImpactLabel: 'Top Speed Kuat',
      strengthImpactLabel: '+Duel Bahu & Body Balance Kuat',
    };
  }
  return {
    bmi,
    categoryLabel: 'Powerhouse Kekar (Heavy Tank)',
    speedImpactLabel: 'Akselerasi Awal Lebih Berat',
    strengthImpactLabel: '++Dominasi Fisik & Duel Udara',
  };
}

export function resolvePlayerPortraitTraits(
  player: Pick<
    Player,
    'id' | 'name' | 'nationality' | 'age' | 'overall2015' | 'position'
  > & {
    customAppearance?: PlayerCustomAppearance;
  }
): PlayerPortraitTraits {
  const normName = player.name.trim().toLowerCase();
  const override = CURATED_PLAYER_TRAITS[normName];
  const hash = hashString(`${normName}:${player.nationality}`);
  const regional = getRegionProfile(player.nationality, hash);
  const custom = player.customAppearance;

  const rawSkinIdx =
    typeof custom?.skinToneIndex === 'number'
      ? custom.skinToneIndex
      : (override?.skinIdx ?? regional.skinIdx);
  const skinToneIndex = Math.max(
    0,
    Math.min(SKIN_PALETTE.length - 1, Math.round(rawSkinIdx))
  );
  const skin = SKIN_PALETTE[skinToneIndex];

  const defaultHairStyles: HairStyle[] = [
    'SHORT_CROP',
    'SWEPT_SIDE',
    'UNDERCUT_FADE',
    'SPIKY',
    'CURLY_TOP',
    'BUZZ',
  ];
  let hairStyle: HairStyle =
    custom?.hairStyle ??
    override?.hairStyle ??
    defaultHairStyles[(hash >> 4) % defaultHairStyles.length];
  if (!custom?.hairStyle && !override?.hairStyle && player.age >= 32 && hash % 7 === 0) {
    hairStyle = 'BALD';
  }

  let hairToneKey: PlayerHairColorTone =
    custom?.hairColorTone ?? override?.hairTone ?? regional.hairTone;
  if (!custom?.hairColorTone && !override?.hairTone && player.age >= 35 && hash % 5 === 0) {
    hairToneKey = 'SILVER';
  }
  const hair = HAIR_COLORS[hairToneKey] || HAIR_COLORS.DARK_BROWN;

  let facialHair: FacialHairStyle =
    custom?.facialHair ?? override?.facialHair ?? 'NONE';
  if (!custom?.facialHair && !override?.facialHair) {
    if (player.age >= 24 && (hash >> 7) % 3 === 0) facialHair = 'STUBBLE';
    else if (player.age >= 26 && (hash >> 9) % 5 === 0) facialHair = 'FULL_BEARD';
    else if (player.age >= 25 && (hash >> 11) % 7 === 0) facialHair = 'GOATEE';
  }

  const eyeColor = custom?.eyeColor ?? override?.eyeColor ?? regional.eyeColor;
  const eyebrowWeight: 1 | 2 | 3 =
    custom?.eyebrowWeight ?? (((hash >> 5) % 3 === 0 ? 3 : 2) as 1 | 2 | 3);
  const browAngle =
    typeof custom?.browAngle === 'number'
      ? Math.max(-1, Math.min(1, custom.browAngle))
      : 0;
  const jawScale =
    typeof custom?.jawWidth === 'number'
      ? Math.max(0.85, Math.min(1.18, custom.jawWidth))
      : 0.94 + ((hash >> 2) % 9) * 0.015;
  const cheekboneWidth =
    typeof custom?.cheekboneWidth === 'number'
      ? Math.max(0.85, Math.min(1.18, custom.cheekboneWidth))
      : 1.0;
  const chinLength =
    typeof custom?.chinLength === 'number'
      ? Math.max(-0.5, Math.min(0.5, custom.chinLength))
      : 0;
  const noseSize =
    typeof custom?.noseSize === 'number'
      ? Math.max(0.85, Math.min(1.18, custom.noseSize))
      : 1.0;
  const eyeSize =
    typeof custom?.eyeSize === 'number'
      ? Math.max(0.85, Math.min(1.18, custom.eyeSize))
      : 1.0;
  const smileCurve =
    typeof custom?.mouthExpression === 'number'
      ? Math.max(-0.6, Math.min(1.2, custom.mouthExpression))
      : ((hash >> 6) % 3) - 0.3;
  const headband = Boolean(custom?.headband);

  const bgTint =
    player.overall2015 >= 88
      ? '#452A06'
      : player.overall2015 >= 82
      ? '#0B2F4A'
      : '#092B22';

  return {
    skinTone: skin.base,
    skinShadow: skin.shadow,
    skinToneIndex,
    hairStyle,
    hairColorTone: hairToneKey,
    hairColor: hair.color,
    hairHighlight: hair.highlight,
    facialHair,
    eyeColor,
    eyebrowWeight,
    browAngle,
    jawScale,
    cheekboneWidth,
    chinLength,
    noseSize,
    eyeSize,
    smileCurve,
    headband,
    bgTint,
  };
}

/**
 * Resolves a complete, deterministic appearance + physical profile for any player,
 * combining authentic real-world defaults with any user customizations in `player.customAppearance`.
 */
export function resolvePlayerAppearance(
  player: Pick<
    Player,
    'id' | 'name' | 'nationality' | 'age' | 'overall2015' | 'position'
  > & {
    abilities?: Partial<Player['abilities']>;
    customAppearance?: PlayerCustomAppearance;
  }
): Required<PlayerCustomAppearance> {
  const traits = resolvePlayerPortraitTraits(player);
  const custom = player.customAppearance || {};
  const lower = (player.name || '').toLowerCase();
  const hash = hashString(`${player.id}:${player.name}`);

  // 1. Default Height (cm)
  let defaultHeightCm = 180;
  if (lower.includes('ibrahimovi') || lower.includes('courtois') || lower.includes('mertesacker')) {
    defaultHeightCm = 196;
  } else if (
    lower.includes('piqué') ||
    lower.includes('pique') ||
    lower.includes('boateng') ||
    lower.includes('hummels') ||
    lower.includes('neuer') ||
    lower.includes('varane') ||
    lower.includes('pogba')
  ) {
    defaultHeightCm = 192;
  } else if (
    lower.includes('ronaldo') ||
    lower.includes('bale') ||
    lower.includes('benzema') ||
    lower.includes('lewandowski') ||
    lower.includes('cavani') ||
    lower.includes('diego costa') ||
    lower.includes('ramos')
  ) {
    defaultHeightCm = 186;
  } else if (
    lower.includes('messi') ||
    lower.includes('iniesta') ||
    lower.includes('xavi') ||
    lower.includes('modri') ||
    lower.includes('verratti') ||
    lower.includes('cazorla') ||
    lower.includes('jordi alba') ||
    lower.includes('lahm')
  ) {
    defaultHeightCm = 170;
  } else {
    const roleBase =
      player.position === 'GK'
        ? 190
        : player.position === 'CB'
          ? 188
          : player.position === 'ST'
            ? 183
            : player.position === 'CDM' || player.position === 'CM'
              ? 181
              : 176;
    const phys = player.abilities?.physical ?? 76;
    defaultHeightCm = Math.max(
      166,
      Math.min(198, roleBase + Math.round((phys - 76) * 0.35))
    );
  }
  const heightCm = Math.max(
    155,
    Math.min(206, Math.round(custom.heightCm ?? defaultHeightCm))
  );

  // 2. Default Weight (kg) & Body Build
  const physScore = player.abilities?.physical ?? 76;
  const paceScore = player.abilities?.pace ?? 76;
  let defaultBuild: PlayerBodyBuild = 'ATHLETIC';
  if (physScore >= 86 && paceScore < 80) defaultBuild = 'STOCKY';
  else if (physScore >= 82) defaultBuild = 'MUSCULAR';
  else if (paceScore >= 85 && physScore <= 74) defaultBuild = 'LEAN';

  const bodyBuild: PlayerBodyBuild = custom.bodyBuild ?? defaultBuild;
  const buildPreset =
    BODY_BUILD_OPTIONS.find((b) => b.id === bodyBuild) || BODY_BUILD_OPTIONS[1];

  const baseWeightFromHeight = Math.round(
    22.2 * Math.pow(heightCm / 100, 2) + (physScore - 76) * 0.28
  );
  const weightKg = Math.max(
    54,
    Math.min(108, Math.round(custom.weightKg ?? baseWeightFromHeight))
  );

  // 3. Preferred Foot, Weak Foot Stars & Skill Moves Stars
  let defaultFoot: PlayerPreferredFoot = 'RIGHT';
  let defaultWeakFoot = 3;
  if (
    lower.includes('cazorla') ||
    lower.includes('kroos') ||
    lower.includes('pedro') ||
    lower.includes('sneijder') ||
    lower.includes('neymar') ||
    lower.includes('ronaldo')
  ) {
    defaultFoot = 'BOTH';
    defaultWeakFoot = 5;
  } else if (
    lower.includes('messi') ||
    lower.includes('bale') ||
    lower.includes('robben') ||
    lower.includes('ozil') ||
    lower.includes('özil') ||
    lower.includes('di maría') ||
    lower.includes('di maria') ||
    lower.includes('david silva') ||
    lower.includes('griezmann') ||
    lower.includes('alaba') ||
    lower.includes('jordi alba') ||
    lower.includes('marcelo') ||
    lower.includes('chiellini') ||
    lower.includes('courtois') ||
    player.position === 'LB'
  ) {
    defaultFoot = 'LEFT';
    defaultWeakFoot = 3;
  } else if (hash % 5 === 0) {
    defaultFoot = 'LEFT';
    defaultWeakFoot = 3;
  } else {
    defaultFoot = 'RIGHT';
    defaultWeakFoot = 4;
  }

  const dribScore = player.abilities?.dribbling ?? 75;
  const defaultSkillStars =
    player.position === 'GK'
      ? 1
      : dribScore >= 90
        ? 5
        : dribScore >= 82
          ? 4
          : dribScore >= 73
            ? 3
            : 2;

  // 4. Default Boot Color
  let defaultBoot = BOOT_COLOR_PRESETS[hash % BOOT_COLOR_PRESETS.length].hex;
  if (lower.includes('messi')) defaultBoot = '#facc15';
  else if (lower.includes('ronaldo')) defaultBoot = '#ef4444';
  else if (lower.includes('neymar') || lower.includes('hazard')) defaultBoot = '#ec4899';
  else if (lower.includes('bale') || lower.includes('robben')) defaultBoot = '#a3e635';

  // 5. Default Celebration
  const defaultCelebrations = [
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
  let defaultCeleb = defaultCelebrations[hash % defaultCelebrations.length];
  if (lower.includes('ronaldo')) defaultCeleb = 'SIUU_JUMP';
  else if (lower.includes('bale') || lower.includes('di maria')) defaultCeleb = 'HEART_CROWD';
  else if (lower.includes('neymar') || lower.includes('pogba')) defaultCeleb = 'CORNER_DANCE';
  else if (lower.includes('klose') || lower.includes('Aubameyang')) defaultCeleb = 'BACKFLIP_SALTO';

  const sleeveLength: PlayerSleeveLength =
    custom.sleeveLength ?? (lower.includes('ronaldo') || player.position === 'GK' ? 'LONG' : 'SHORT');
  const sockHeight: PlayerSockHeight = custom.sockHeight ?? 'STANDARD';
  const wristTape: PlayerWristTape =
    custom.wristTape ?? (lower.includes('suarez') || lower.includes('suárez') || lower.includes('benzema') ? 'RIGHT' : 'NONE');

  return {
    useCustomFace: Boolean(custom.useCustomFace),
    heightCm,
    weightKg,
    bodyBuild,
    shoulderWidth: Number((custom.shoulderWidth ?? buildPreset.shoulderWidth).toFixed(2)),
    chestMass: Number((custom.chestMass ?? buildPreset.chestMass).toFixed(2)),
    waistWidth: Number((custom.waistWidth ?? buildPreset.waistWidth).toFixed(2)),
    legMuscle: Number((custom.legMuscle ?? buildPreset.legMuscle).toFixed(2)),
    preferredFoot: custom.preferredFoot ?? defaultFoot,
    weakFootStars: Math.max(1, Math.min(5, Math.round(custom.weakFootStars ?? defaultWeakFoot))),
    skillMovesStars: Math.max(1, Math.min(5, Math.round(custom.skillMovesStars ?? defaultSkillStars))),
    skinToneIndex: traits.skinToneIndex,
    hairStyle: traits.hairStyle,
    hairColorTone: traits.hairColorTone,
    facialHair: traits.facialHair,
    eyeColor: traits.eyeColor,
    eyebrowWeight: traits.eyebrowWeight,
    browAngle: Number(traits.browAngle.toFixed(2)),
    jawWidth: Number(traits.jawScale.toFixed(2)),
    cheekboneWidth: Number(traits.cheekboneWidth.toFixed(2)),
    chinLength: Number(traits.chinLength.toFixed(2)),
    noseSize: Number(traits.noseSize.toFixed(2)),
    eyeSize: Number(traits.eyeSize.toFixed(2)),
    mouthExpression: Number(traits.smileCurve.toFixed(2)),
    bootColor: custom.bootColor ?? defaultBoot,
    sleeveLength,
    sockHeight,
    wristTape,
    gloves: custom.gloves ?? player.position === 'GK',
    headband: traits.headband,
    shirtTucked: custom.shirtTucked ?? false,
    goalCelebration: custom.goalCelebration ?? defaultCeleb,
  };
}

// Lightweight LRU cache of tiny 56x56 WebP/PNG data URLs (instant re-renders, low memory footprint)
const PORTRAIT_CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 650;

function rememberPortrait(key: string, dataUrl: string) {
  if (PORTRAIT_CACHE.size >= MAX_CACHE_ENTRIES) {
    const firstKey = PORTRAIT_CACHE.keys().next().value;
    if (firstKey) PORTRAIT_CACHE.delete(firstKey);
  }
  PORTRAIT_CACHE.set(key, dataUrl);
}

function buildFallbackSvgDataUrl(
  traits: PlayerPortraitTraits,
  primaryColor: string,
  secondaryColor: string
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56" width="56" height="56"><rect width="56" height="56" fill="#0B1528"/><circle cx="28" cy="24" r="22" fill="${traits.bgTint}" opacity="0.7"/><path d="M8 56 C10 42 18 39 28 39 C38 39 46 42 48 56 Z" fill="${primaryColor}"/><path d="M22 40 L28 48 L34 40 Z" fill="${secondaryColor}"/><rect x="24" y="32" width="8" height="9" rx="3" fill="${traits.skinShadow}"/><ellipse cx="28" cy="24" rx="10.5" ry="12.5" fill="${traits.skinTone}"/><circle cx="23.5" cy="23.5" r="1.4" fill="#111827"/><circle cx="32.5" cy="23.5" r="1.4" fill="#111827"/><path d="M18 20 C18 11 38 11 38 20 C35 15 21 15 18 20 Z" fill="${traits.hairColor}"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/**
 * Generates and caches a crisp low-resolution (56x56px) footballer portrait data URL.
 * Works 100% offline with zero network calls or broken image links.
 */
export function getPlayerPortraitDataUrl(
  player: Pick<
    Player,
    'id' | 'name' | 'nationality' | 'age' | 'overall2015' | 'position'
  > & {
    customAppearance?: PlayerCustomAppearance;
  },
  primaryColor = '#10B981',
  secondaryColor = '#0F172A'
): string {
  const customSig = serializePlayerAppearanceSig(player.customAppearance);
  const key = `${player.id}|${player.name}|${primaryColor}|${secondaryColor}|${customSig}`;
  const cached = PORTRAIT_CACHE.get(key);
  if (cached) return cached;

  const traits = resolvePlayerPortraitTraits(player);

  if (typeof document === 'undefined') {
    const fallback = buildFallbackSvgDataUrl(traits, primaryColor, secondaryColor);
    rememberPortrait(key, fallback);
    return fallback;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 56;
  canvas.height = 56;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    const fallback = buildFallbackSvgDataUrl(traits, primaryColor, secondaryColor);
    rememberPortrait(key, fallback);
    return fallback;
  }

  const cx = 28;

  // 1. Soft photographic studio vignette background
  const bgGrad = ctx.createRadialGradient(cx, 22, 4, cx, 28, 36);
  bgGrad.addColorStop(0, traits.bgTint);
  bgGrad.addColorStop(0.65, '#0B162C');
  bgGrad.addColorStop(1, '#050A14');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 56, 56);

  // Subtle ambient team color rim glow
  ctx.save();
  ctx.globalAlpha = 0.22;
  const rimGrad = ctx.createRadialGradient(cx, 48, 4, cx, 48, 28);
  rimGrad.addColorStop(0, primaryColor);
  rimGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, 56, 56);
  ctx.restore();

  // 2. Back hair layer for long wavy styles
  if (traits.hairStyle === 'LONG_WAVY') {
    ctx.fillStyle = traits.hairColor;
    ctx.beginPath();
    ctx.ellipse(cx, 27, 13.8, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Shoulders & Team Jersey Kit
  const jerseyGrad = ctx.createLinearGradient(10, 39, 46, 56);
  jerseyGrad.addColorStop(0, primaryColor);
  jerseyGrad.addColorStop(1, secondaryColor);
  ctx.fillStyle = jerseyGrad;
  ctx.beginPath();
  ctx.moveTo(6, 56);
  ctx.quadraticCurveTo(9, 40.5, 22, 39);
  ctx.lineTo(34, 39);
  ctx.quadraticCurveTo(47, 40.5, 50, 56);
  ctx.closePath();
  ctx.fill();

  // Subtle center kit accent stripe & crisp collar
  ctx.fillStyle = secondaryColor;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(cx - 3.2, 42, 6.4, 14);
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.moveTo(21, 39.2);
  ctx.lineTo(28, 46.5);
  ctx.lineTo(35, 39.2);
  ctx.lineTo(32.2, 38.6);
  ctx.lineTo(28, 43.4);
  ctx.lineTo(23.8, 38.6);
  ctx.closePath();
  ctx.fill();

  // 4. Neck with chin shadow
  ctx.fillStyle = traits.skinTone;
  ctx.beginPath();
  ctx.roundRect(cx - 4.3, 31.5, 8.6, 10, 3);
  ctx.fill();

  ctx.fillStyle = traits.skinShadow;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.ellipse(cx, 35, 4.4, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // 5. Ears
  const cheekW = 10.4 * traits.cheekboneWidth;
  const jawW = 10.4 * traits.jawScale;
  const chinY = 35.5 + traits.chinLength * 2.2;
  ctx.fillStyle = traits.skinShadow;
  ctx.beginPath();
  ctx.ellipse(cx - cheekW * 1.02, 24.5, 1.9, 3.2, -0.1, 0, Math.PI * 2);
  ctx.ellipse(cx + cheekW * 1.02, 24.5, 1.9, 3.2, 0.1, 0, Math.PI * 2);
  ctx.fill();

  // 6. Head, Cheekbone & Jawline Shading
  const hw = jawW;
  const headGrad = ctx.createRadialGradient(cx - 2.5, 19, 2, cx, 24.5, 15);
  headGrad.addColorStop(0, traits.skinTone);
  headGrad.addColorStop(0.75, traits.skinTone);
  headGrad.addColorStop(1, traits.skinShadow);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.moveTo(cx - cheekW, 21);
  ctx.quadraticCurveTo(cx - cheekW, 10.5, cx, 10.5);
  ctx.quadraticCurveTo(cx + cheekW, 10.5, cx + cheekW, 21);
  ctx.quadraticCurveTo(cx + jawW * 0.95, 32, cx, chinY);
  ctx.quadraticCurveTo(cx - jawW * 0.95, 32, cx - cheekW, 21);
  ctx.closePath();
  ctx.fill();

  // Subtle cheekbone / forehead light catch
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath();
  ctx.ellipse(cx - 2.5, 16.5, 4.2, 1.8, -0.15, 0, Math.PI * 2);
  ctx.fill();

  // 7. Facial Hair Layer (Beard / Goatee / Stubble / Mustache)
  if (traits.facialHair === 'STUBBLE') {
    ctx.fillStyle = traits.hairColor;
    ctx.globalAlpha = 0.25;
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.88, 25.5);
    ctx.quadraticCurveTo(cx - hw * 0.85, 33, cx, chinY + 0.1);
    ctx.quadraticCurveTo(cx + hw * 0.85, 33, cx + hw * 0.88, 25.5);
    ctx.quadraticCurveTo(cx, 30.8, cx - hw * 0.88, 25.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (traits.facialHair === 'FULL_BEARD') {
    ctx.fillStyle = traits.hairColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.96, 23.5);
    ctx.quadraticCurveTo(cx - hw * 0.92, 34, cx, chinY + 1.1);
    ctx.quadraticCurveTo(cx + hw * 0.92, 34, cx + hw * 0.96, 23.5);
    ctx.quadraticCurveTo(cx + hw * 0.55, 29.2, cx, 29.4);
    ctx.quadraticCurveTo(cx - hw * 0.55, 29.2, cx - hw * 0.96, 23.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (traits.facialHair === 'GOATEE') {
    ctx.fillStyle = traits.hairColor;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.ellipse(cx, chinY - 2.5, 3.6, 2.7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  } else if (traits.facialHair === 'MUSTACHE') {
    ctx.fillStyle = traits.hairColor;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(cx - 3.9, 28.8);
    ctx.quadraticCurveTo(cx, 27.1, cx + 3.9, 28.8);
    ctx.quadraticCurveTo(cx, 28.2, cx - 3.9, 28.8);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // 8. Eyes & Eyebrows
  const eyeY = 22.8;
  const eyeDx = 4.1;
  const eyeScale = traits.eyeSize || 1.0;
  const browTilt = (traits.browAngle || 0) * 0.9;

  // Eyebrows
  ctx.strokeStyle = traits.hairStyle === 'BALD' ? '#3B2C22' : traits.hairColor;
  ctx.lineWidth = traits.eyebrowWeight * 0.72;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - eyeDx - 2.3, eyeY - 2.7 - browTilt);
  ctx.quadraticCurveTo(cx - eyeDx, eyeY - 3.6, cx - eyeDx + 2.0, eyeY - 2.6 + browTilt);
  ctx.moveTo(cx + eyeDx - 2.0, eyeY - 2.6 + browTilt);
  ctx.quadraticCurveTo(cx + eyeDx, eyeY - 3.6, cx + eyeDx + 2.3, eyeY - 2.7 - browTilt);
  ctx.stroke();

  // Sclera & Iris
  for (const side of [-1, 1]) {
    const ex = cx + side * eyeDx;
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 2.0 * eyeScale, 1.35 * eyeScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = traits.eyeColor;
    ctx.beginPath();
    ctx.arc(ex, eyeY, 1.05 * eyeScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#090D16';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 0.55 * eyeScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(ex - 0.45, eyeY - 0.55, 0.45, 0.45);
  }

  // 9. Nose shading & Mouth
  const noseScale = traits.noseSize || 1.0;
  ctx.strokeStyle = traits.skinShadow;
  ctx.lineWidth = 1.0 * noseScale;
  ctx.beginPath();
  ctx.moveTo(cx - 0.3, 22.8);
  ctx.lineTo(cx - 0.6 * noseScale, 26.8);
  ctx.lineTo(cx + 0.9 * noseScale, 27.1);
  ctx.stroke();

  ctx.strokeStyle =
    traits.facialHair === 'FULL_BEARD'
      ? 'rgba(226,160,145,0.65)'
      : 'rgba(130,65,55,0.72)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(cx - 2.8, 30.1);
  ctx.quadraticCurveTo(cx, 30.3 + traits.smileCurve, cx + 2.8, 30.1);
  ctx.stroke();

  // 10. Hair Layer (11 Distinct Footballer Cuts)
  ctx.fillStyle = traits.hairColor;
  switch (traits.hairStyle) {
    case 'BALD': {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(cx - 2.5, 13.5, 3.8, 1.8, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'BUZZ': {
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.ellipse(cx, 15.2, hw * 0.94, 5.2, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'AFRO': {
      ctx.beginPath();
      ctx.arc(cx, 16, 14.5, 0, Math.PI * 2);
      ctx.fill();
      // Cut back bottom face opening
      ctx.fillStyle = traits.skinTone;
      ctx.beginPath();
      ctx.ellipse(cx, 24.5, hw * 0.95, 9.2, 0, 0, Math.PI);
      ctx.fill();
      // Restore hair crown curls
      ctx.fillStyle = traits.hairHighlight;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(cx - 4, 9.5, 4.2, 0, Math.PI * 2);
      ctx.arc(cx + 4, 10, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'MOHAWK': {
      // Shaved sides
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.ellipse(cx, 16.5, hw * 0.95, 4.5, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      // Central crest
      ctx.beginPath();
      ctx.moveTo(cx - 3.6, 16.5);
      ctx.quadraticCurveTo(cx - 4, 6.2, cx, 5.8);
      ctx.quadraticCurveTo(cx + 4, 6.2, cx + 3.6, 16.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = traits.hairHighlight;
      ctx.fillRect(cx - 1.2, 7.5, 2.2, 7.5);
      break;
    }
    case 'TOP_KNOT': {
      // Bun on crown
      ctx.beginPath();
      ctx.arc(cx, 7.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - hw, 20);
      ctx.quadraticCurveTo(cx - hw, 9.5, cx, 9.2);
      ctx.quadraticCurveTo(cx + hw, 9.5, cx + hw, 20);
      ctx.quadraticCurveTo(cx, 14.8, cx - hw, 20);
      ctx.fill();
      break;
    }
    case 'SPIKY': {
      ctx.beginPath();
      ctx.moveTo(cx - hw, 19);
      ctx.lineTo(cx - 9, 10.5);
      ctx.lineTo(cx - 4.5, 13);
      ctx.lineTo(cx - 2, 7.5);
      ctx.lineTo(cx + 2, 11.5);
      ctx.lineTo(cx + 5.5, 8);
      ctx.lineTo(cx + 9.5, 12.5);
      ctx.lineTo(cx + hw, 19);
      ctx.quadraticCurveTo(cx, 15, cx - hw, 19);
      ctx.fill();
      break;
    }
    case 'CURLY_TOP': {
      const puffs = [
        [cx - 7.5, 14.5, 4.2],
        [cx - 3.5, 11.5, 4.8],
        [cx + 1.5, 11.2, 4.8],
        [cx + 6.5, 13.8, 4.2],
        [cx, 13.8, 4.5],
      ];
      for (const [px, py, pr] of puffs) {
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'UNDERCUT_FADE': {
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.92, 18.5);
      ctx.quadraticCurveTo(cx - hw * 0.88, 8.8, cx - 1, 8.6);
      ctx.quadraticCurveTo(cx + hw * 0.95, 8.8, cx + hw * 0.92, 18.5);
      ctx.quadraticCurveTo(cx + 3, 14, cx - hw * 0.92, 16.5);
      ctx.fill();
      ctx.fillStyle = traits.hairHighlight;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.ellipse(cx + 1, 11.2, 5.2, 1.5, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'SWEPT_SIDE': {
      ctx.beginPath();
      ctx.moveTo(cx - hw * 1.02, 20.5);
      ctx.quadraticCurveTo(cx - hw, 9.2, cx, 9.0);
      ctx.quadraticCurveTo(cx + hw * 1.05, 9.5, cx + hw * 1.02, 20);
      ctx.quadraticCurveTo(cx + 2, 13.8, cx - hw * 0.9, 17.5);
      ctx.fill();
      ctx.fillStyle = traits.hairHighlight;
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      ctx.ellipse(cx - 2, 11.8, 5.5, 1.6, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      break;
    }
    case 'LONG_WAVY': {
      ctx.beginPath();
      ctx.moveTo(cx - hw * 1.08, 22);
      ctx.quadraticCurveTo(cx - hw, 8.8, cx, 8.6);
      ctx.quadraticCurveTo(cx + hw, 8.8, cx + hw * 1.08, 22);
      ctx.quadraticCurveTo(cx + 4, 14.2, cx, 15.2);
      ctx.quadraticCurveTo(cx - 4, 14.2, cx - hw * 1.08, 22);
      ctx.fill();
      break;
    }
    case 'SHORT_CROP':
    default: {
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.98, 20);
      ctx.quadraticCurveTo(cx - hw * 0.95, 9.5, cx, 9.5);
      ctx.quadraticCurveTo(cx + hw * 0.95, 9.5, cx + hw * 0.98, 20);
      ctx.quadraticCurveTo(cx, 15, cx - hw * 0.98, 20);
      ctx.fill();
      break;
    }
  }

  if (traits.headband) {
    ctx.strokeStyle = secondaryColor || '#F8FAFC';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(cx - cheekW * 0.96, 17.6);
    ctx.quadraticCurveTo(cx, 15.6, cx + cheekW * 0.96, 17.6);
    ctx.stroke();
  }

  let dataUrl = '';
  try {
    dataUrl = canvas.toDataURL('image/webp', 0.72);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/png');
    }
  } catch {
    dataUrl = buildFallbackSvgDataUrl(traits, primaryColor, secondaryColor);
  }

  rememberPortrait(key, dataUrl);
  return dataUrl;
}

// ============================================================================
// REAL FOOTBALLER PHOTO RESOLVER (Wikimedia Commons / Wikipedia REST v1 API)
// ============================================================================

const WIKI_PHOTO_STORAGE_KEY = 'et2015_real_player_photos_v2';
const REAL_PHOTO_CACHE = new Map<string, string>();
const IN_FLIGHT_PHOTO_REQUESTS = new Map<string, Promise<string | null>>();
let storageHydrated = false;

function hydratePhotoCacheFromStorage() {
  if (storageHydrated) return;
  storageHydrated = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(WIKI_PHOTO_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, string>;
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.startsWith('http')) {
        REAL_PHOTO_CACHE.set(k, v);
      }
    }
  } catch {
    // Ignore storage access or parse issues
  }
}

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePersistPhotoCache() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
  } catch {
    return;
  }
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    try {
      const obj: Record<string, string> = {};
      let count = 0;
      for (const [k, v] of REAL_PHOTO_CACHE.entries()) {
        if (v && v.startsWith('http')) {
          obj[k] = v;
          count++;
          if (count >= 900) break;
        }
      }
      window.localStorage.setItem(WIKI_PHOTO_STORAGE_KEY, JSON.stringify(obj));
    } catch {
      // Ignore quota or access errors
    }
  }, 600);
}

// Curated mappings for single-name / disambiguated 2014/15 footballers
export const WIKI_PLAYER_TITLE_MAP: Record<string, string> = {
  'lionel messi': 'Lionel_Messi',
  'cristiano ronaldo': 'Cristiano_Ronaldo',
  'neymar jr': 'Neymar',
  'neymar': 'Neymar',
  'luis suárez': 'Luis_Suárez',
  'andrés iniesta': 'Andrés_Iniesta',
  'xavi hernández': 'Xavi_(footballer,_born_1980)',
  'ivan rakitić': 'Ivan_Rakitić',
  'sergio busquets': 'Sergio_Busquets',
  'gerard piqué': 'Gerard_Piqué',
  'dani alves': 'Dani_Alves',
  'jordi alba': 'Jordi_Alba',
  'javier mascherano': 'Javier_Mascherano',
  'claudio bravo': 'Claudio_Bravo',
  'marc-andré ter stegen': 'Marc-André_ter_Stegen',
  'pedro rodríguez': 'Pedro_(footballer,_born_1987)',
  'rafinha': 'Rafinha_(footballer,_born_February_1993)',
  'rafinha alcântara': 'Rafinha_(footballer,_born_February_1993)',
  'adriano': 'Adriano_(footballer,_born_1984)',
  'marc bartra': 'Marc_Bartra',
  'jérémy mathieu': 'Jérémy_Mathieu',

  'gareth bale': 'Gareth_Bale',
  'karim benzema': 'Karim_Benzema',
  'luka modrić': 'Luka_Modrić',
  'toni kroos': 'Toni_Kroos',
  'james rodríguez': 'James_Rodríguez',
  'sergio ramos': 'Sergio_Ramos',
  'marcelo': 'Marcelo_(footballer,_born_1988)',
  'iker casillas': 'Iker_Casillas',
  'pepe': 'Pepe_(footballer,_born_1983)',
  'dani carvajal': 'Dani_Carvajal',
  'isco': 'Isco',
  'keylor navas': 'Keylor_Navas',
  'raphaël varane': 'Raphaël_Varane',
  'javier hernández': 'Javier_Hernández',
  'jesé': 'Jesé',
  'casemiro': 'Casemiro',

  'antoine griezmann': 'Antoine_Griezmann',
  'diego godín': 'Diego_Godín',
  'koke': 'Koke_(footballer,_born_1992)',
  'jan oblak': 'Jan_Oblak',
  'arda turan': 'Arda_Turan',
  'mario mandžukić': 'Mario_Mandžukić',
  'fernando torres': 'Fernando_Torres',
  'gabi': 'Gabi_(footballer)',
  'juanfran': 'Juanfran_(footballer,_born_1985)',
  'miranda': 'Miranda_(footballer,_born_1984)',
  'tiago': 'Tiago_Mendes',
  'miguel moyá': 'Miguel_Ángel_Moyá',
  'raúl garcía': 'Raúl_García_(footballer)',

  'eden hazard': 'Eden_Hazard',
  'diego costa': 'Diego_Costa',
  'cesc fàbregas': 'Cesc_Fàbregas',
  'thibaut courtois': 'Thibaut_Courtois',
  'john terry': 'John_Terry',
  'branislav ivanović': 'Branislav_Ivanović',
  'nemanja matić': 'Nemanja_Matić',
  'oscar': 'Oscar_(footballer,_born_1991)',
  'willian': 'Willian_(footballer,_born_1988)',
  'didier drogba': 'Didier_Drogba',
  'petr čech': 'Petr_Čech',
  'ramires': 'Ramires',
  'filipe luís': 'Filipe_Luís',
  'césar azpilicueta': 'César_Azpilicueta',
  'gary cahill': 'Gary_Cahill',

  'sergio agüero': 'Sergio_Agüero',
  'david silva': 'David_Silva',
  'yaya touré': 'Yaya_Touré',
  'vincent kompany': 'Vincent_Kompany',
  'joe hart': 'Joe_Hart',
  'pablo zabaleta': 'Pablo_Zabaleta',
  'fernandinho': 'Fernandinho_(footballer)',
  'fernando': 'Fernando_(footballer,_born_1987)',
  'edin džeko': 'Edin_Džeko',
  'samir nasri': 'Samir_Nasri',
  'james milner': 'James_Milner',

  'alexis sánchez': 'Alexis_Sánchez',
  'mesut özil': 'Mesut_Özil',
  'olivier giroud': 'Olivier_Giroud',
  'santi cazorla': 'Santi_Cazorla',
  'aaron ramsey': 'Aaron_Ramsey',
  'laurent koscielny': 'Laurent_Koscielny',
  'per mertesacker': 'Per_Mertesacker',
  'theo walcott': 'Theo_Walcott',
  'jack wilshere': 'Jack_Wilshere',
  'danny welbeck': 'Danny_Welbeck',

  'wayne rooney': 'Wayne_Rooney',
  'ángel di maría': 'Ángel_Di_María',
  'david de gea': 'David_de_Gea',
  'robin van persie': 'Robin_van_Persie',
  'juan mata': 'Juan_Mata',
  'ander herrera': 'Ander_Herrera',
  'michael carrick': 'Michael_Carrick',
  'radamel falcao': 'Radamel_Falcao',
  'marouane fellaini': 'Marouane_Fellaini',
  'daley blind': 'Daley_Blind',
  'ashley young': 'Ashley_Young',
  'antonio valencia': 'Antonio_Valencia',

  'steven gerrard': 'Steven_Gerrard',
  'philippe coutinho': 'Philippe_Coutinho',
  'raheem sterling': 'Raheem_Sterling',
  'daniel sturridge': 'Daniel_Sturridge',
  'jordan henderson': 'Jordan_Henderson',
  'martin škrtel': 'Martin_Škrtel',
  'mario balotelli': 'Mario_Balotelli',
  'adam lallana': 'Adam_Lallana',
  'lucas leiva': 'Lucas_Leiva',

  'harry kane': 'Harry_Kane',
  'christian eriksen': 'Christian_Eriksen',
  'hugo lloris': 'Hugo_Lloris',
  'jan vertonghen': 'Jan_Vertonghen',
  'mousa dembélé': 'Mousa_Dembélé',
  'romelu lukaku': 'Romelu_Lukaku',
  'leighton baines': 'Leighton_Baines',
  'ross barkley': 'Ross_Barkley',
  'tim howard': 'Tim_Howard',

  'gianluigi buffon': 'Gianluigi_Buffon',
  'andrea pirlo': 'Andrea_Pirlo',
  'paul pogba': 'Paul_Pogba',
  'arturo vidal': 'Arturo_Vidal',
  'carlos tevez': 'Carlos_Tevez',
  'giorgio chiellini': 'Giorgio_Chiellini',
  'leonardo bonucci': 'Leonardo_Bonucci',
  'claudio marchisio': 'Claudio_Marchisio',
  'álvaro morata': 'Álvaro_Morata',
  'patrice evra': 'Patrice_Evra',
  'stephan lichtsteiner': 'Stephan_Lichtsteiner',
  'andrea barzagli': 'Andrea_Barzagli',

  'francesco totti': 'Francesco_Totti',
  'daniele de rossi': 'Daniele_De_Rossi',
  'miralem pjanić': 'Miralem_Pjanić',
  'radja nainggolan': 'Radja_Nainggolan',
  'gervinho': 'Gervinho',
  'maicon': 'Maicon_(footballer,_born_1981)',
  'kostas manolas': 'Kostas_Manolas',

  'gonzalo higuaín': 'Gonzalo_Higuaín',
  'marek hamšík': 'Marek_Hamšík',
  'josé callejón': 'José_Callejón',
  'dries mertens': 'Dries_Mertens',
  'lorenzo insigne': 'Lorenzo_Insigne',
  'kalidou koulibaly': 'Kalidou_Koulibaly',
  'mauro icardi': 'Mauro_Icardi',
  'samir handanović': 'Samir_Handanović',
  'mateo kovačić': 'Mateo_Kovačić',
  'rodrigo palacio': 'Rodrigo_Palacio',
  'hernanes': 'Hernanes',
  'juan jesus': 'Juan_Jesus',
  'jérémy ménez': 'Jérémy_Ménez',
  'keisuke honda': 'Keisuke_Honda',
  'stephan el shaarawy': 'Stephan_El_Shaarawy',
  'riccardo montolivo': 'Riccardo_Montolivo',
  'nigel de jong': 'Nigel_de_Jong',
  'diego lópez': 'Diego_López_(footballer,_born_November_1981)',
  'mohamed salah': 'Mohamed_Salah',
  'mario gómez': 'Mario_Gómez',
  'borja valero': 'Borja_Valero',
  'miroslav klose': 'Miroslav_Klose',
  'felipe anderson': 'Felipe_Anderson',
  'antonio candreva': 'Antonio_Candreva',

  'manuel neuer': 'Manuel_Neuer',
  'arjen robben': 'Arjen_Robben',
  'franck ribéry': 'Franck_Ribéry',
  'robert lewandowski': 'Robert_Lewandowski',
  'thomas müller': 'Thomas_Müller',
  'philipp lahm': 'Philipp_Lahm',
  'bastian schweinsteiger': 'Bastian_Schweinsteiger',
  'jérôme boateng': 'Jérôme_Boateng',
  'david alaba': 'David_Alaba',
  'xabi alonso': 'Xabi_Alonso',
  'thiago alcântara': 'Thiago_Alcântara',
  'mario götze': 'Mario_Götze',
  'medhi benatia': 'Medhi_Benatia',
  'dante': 'Dante_(footballer)',

  'marco reus': 'Marco_Reus',
  'pierre-emerick aubameyang': 'Pierre-Emerick_Aubameyang',
  'mats hummels': 'Mats_Hummels',
  'ilkay gündoğan': 'İlkay_Gündoğan',
  'henrikh mkhitaryan': 'Henrikh_Mkhitaryan',
  'shinji kagawa': 'Shinji_Kagawa',
  'ciro immobile': 'Ciro_Immobile',
  'kevin de bruyne': 'Kevin_De_Bruyne',
  'bas dost': 'Bas_Dost',
  'ivan perišić': 'Ivan_Perišić',
  'andré schürrle': 'André_Schürrle',
  'luiz gustavo': 'Luiz_Gustavo',
  'naldo': 'Naldo_(footballer,_born_1982)',
  'ricardo rodríguez': 'Ricardo_Rodríguez_(footballer)',
  'son heung-min': 'Son_Heung-min',
  'hakan çalhanoğlu': 'Hakan_Çalhanoğlu',
  'karim bellarabi': 'Karim_Bellarabi',
  'klaas-jan huntelaar': 'Klaas-Jan_Huntelaar',
  'julian draxler': 'Julian_Draxler',
  'leroy sané': 'Leroy_Sané',
  'benedikt höwedes': 'Benedikt_Höwedes',
  'roberto firmino': 'Roberto_Firmino',
  'timo werner': 'Timo_Werner',
  'joshua kimmich': 'Joshua_Kimmich',

  'zlatan ibrahimović': 'Zlatan_Ibrahimović',
  'edinson cavani': 'Edinson_Cavani',
  'thiago silva': 'Thiago_Silva',
  'marco verratti': 'Marco_Verratti',
  'david luiz': 'David_Luiz',
  'blaise matuidi': 'Blaise_Matuidi',
  'javier pastore': 'Javier_Pastore',
  'lucas moura': 'Lucas_Moura',
  'marquinhos': 'Marquinhos',
  'maxwell': 'Maxwell_(footballer)',
  'ezequiel lavezzi': 'Ezequiel_Lavezzi',
  'thiago motta': 'Thiago_Motta',
  'salvatore sirigu': 'Salvatore_Sirigu',

  'joão moutinho': 'João_Moutinho',
  'bernardo silva': 'Bernardo_Silva',
  'anthony martial': 'Anthony_Martial',
  'fabinho': 'Fabinho_(footballer,_born_1993)',
  'dimitar berbatov': 'Dimitar_Berbatov',
  'geoffrey kondogbia': 'Geoffrey_Kondogbia',
  'yannick carrasco': 'Yannick_Carrasco',
  'ricardo carvalho': 'Ricardo_Carvalho',
  'danijel subašić': 'Danijel_Subašić',
  'alexandre lacazette': 'Alexandre_Lacazette',
  'nabil fekir': 'Nabil_Fekir',
  'corentin tolisso': 'Corentin_Tolisso',
  'samuel umtiti': 'Samuel_Umtiti',
  'anthony lopes': 'Anthony_Lopes',
  'dimitri payet': 'Dimitri_Payet',
  'andré-pierre gignac': 'André-Pierre_Gignac',
  'steve mandanda': 'Steve_Mandanda',
  'andré ayew': 'André_Ayew',
  'michy batshuayi': 'Michy_Batshuayi',
  'florian thauvin': 'Florian_Thauvin',

  'jackson martínez': 'Jackson_Martínez',
  'yacine brahimi': 'Yacine_Brahimi',
  'danilo': 'Danilo_(footballer,_born_1991)',
  'alex sandro': 'Alex_Sandro',
  'héctor herrera': 'Héctor_Herrera',
  'ricardo quaresma': 'Ricardo_Quaresma',
  'rúben neves': 'Rúben_Neves',
  'óutsider': 'Óliver_Torres',
  'óiver torres': 'Óliver_Torres',
  'óliver torres': 'Óliver_Torres',
  'nicolás gaitán': 'Nicolás_Gaitán',
  'jonas': 'Jonas_(footballer,_born_1984)',
  'lima': 'Lima_(footballer,_born_1983)',
  'luisão': 'Luisão',
  'eduardo salvio': 'Eduardo_Salvio',
  'júlio césar': 'Júlio_César_(footballer,_born_1979)',
  'pizzi': 'Pizzi_(Portuguese_footballer)',
  'nani': 'Nani_(footballer)',
  'william carvalho': 'William_Carvalho',
  'rui patrício': 'Rui_Patrício',
  'islam slimani': 'Islam_Slimani',
  'adrien silva': 'Adrien_Silva',
  'joão mário': 'João_Mário_(footballer,_born_January_1993)',
  'cedric soares': 'Cédric_Soares',
  'cédric soares': 'Cédric_Soares',

  'memphis depay': 'Memphis_Depay',
  'luuk de jong': 'Luuk_de_Jong',
  'georginio wijnaldum': 'Georginio_Wijnaldum',
  'andrés guardado': 'Andrés_Guardado',
  'jetro willems': 'Jetro_Willems',
  'jeffrey bruma': 'Jeffrey_Bruma',
  'jeroen zoet': 'Jeroen_Zoet',
  'davy klaassen': 'Davy_Klaassen',
  'arkadiusz milik': 'Arkadiusz_Milik',
  'jasper cillessen': 'Jasper_Cillessen',
  'joël veltman': 'Joël_Veltman',
  'lasse schöne': 'Lasse_Schöne',
  'anwar el ghazi': 'Anwar_El_Ghazi',

  'wesley sneijder': 'Wesley_Sneijder',
  'fernando muslera': 'Fernando_Muslera',
  'burak yılmaz': 'Burak_Yılmaz',
  'selçuk inan': 'Selçuk_İnan',
  'aurélien chedjou': 'Aurélien_Chedjou',
  'alex telles': 'Alex_Telles',
  'hamit altıntop': 'Hamit_Altıntop',
  'goran pandev': 'Goran_Pandev',
  'dirk kuyt': 'Dirk_Kuyt',
  'diego ribas': 'Diego_(footballer,_born_1985)',
  'emre belözoğlu': 'Emre_Belözoğlu',
  'moussa sow': 'Moussa_Sow',
  'volkan demirel': 'Volkan_Demirel',
  'caner erkin': 'Caner_Erkin',
  'gökhan gönül': 'Gökhan_Gönül',
  'demba ba': 'Demba_Ba',
  'gökhan töre': 'Gökhan_Töre',
  'josé sosa': 'José_Sosa',
  'olcay şahan': 'Olcay_Şahan',
  'atiba hutchinson': 'Atiba_Hutchinson',
  'oscar cardozo': 'Óscar_Cardozo',
  'óscar cardozo': 'Óscar_Cardozo',

  // Indonesian & Asian Timnas legends
  'boaz solossa': 'Boaz_Solossa',
  'evan dimas': 'Evan_Dimas',
  'kurnia meiga': 'Kurnia_Meiga',
  'andik vermansah': 'Andik_Vermansah',
  'bambang pamungkas': 'Bambang_Pamungkas',
  'irfan bachdim': 'Irfan_Bachdim',
  'stefano lilipaly': 'Stefano_Lilipaly',
  'zulham zamrun': 'Zulham_Zamrun',
  'ferdinand sinaga': 'Ferdinand_Sinaga',
  'cristian gonzáles': 'Cristian_Gonzáles',
  'ahmad bustomi': 'Ahmad_Bustomi',
  'firman utina': 'Firman_Utina',
  'victor igbonefo': 'Victor_Igbonefo',
  'fachruddin aryanto': 'Fachruddin_Aryanto',
  'rizky pora': 'Rizky_Pora',
  'hansamu yama': 'Hansamu_Yama',
  'chanathip songkrasin': 'Chanathip_Songkrasin',
  'teerasil dangda': 'Teerasil_Dangda',
  'theerathon bunmathan': 'Theerathon_Bunmathan',
  'kawin thamsatchanan': 'Kawin_Thamsatchanan',
  'safiq rahim': 'Safiq_Rahim',
  'khairul fahmi': 'Khairul_Fahmi_Che_Mat',
  'nguyen cong phuong': 'Nguyễn_Công_Phượng',
  'le cong vinh': 'Lê_Công_Vinh',
  'tim cahill': 'Tim_Cahill',
  'mile jedinak': 'Mile_Jedinak',
  'mathew ryan': 'Mathew_Ryan',
  'shinji okazaki': 'Shinji_Okazaki',
  'maya yoshida': 'Maya_Yoshida',
  'yuto nagatomo': 'Yuto_Nagatomo',
  'eiji kawashima': 'Eiji_Kawashima',
  'ki sung-yueng': 'Ki_Sung-yueng',
};

export function resolvePlayerWikiTitle(
  playerOrName: Pick<Player, 'name'> | string
): string {
  const rawName =
    typeof playerOrName === 'string' ? playerOrName : playerOrName.name;
  const norm = rawName.trim().toLowerCase();
  if (WIKI_PLAYER_TITLE_MAP[norm]) {
    return WIKI_PLAYER_TITLE_MAP[norm];
  }
  return rawName.trim().replace(/\s+/g, '_');
}

export function getCachedRealPlayerPhotoUrl(
  player: Pick<Player, 'id' | 'name' | 'nationality'>
): string | null {
  hydratePhotoCacheFromStorage();
  const key = player.name.trim().toLowerCase();
  const val = REAL_PHOTO_CACHE.get(key);
  if (!val || val === 'NONE') return null;
  return val;
}

async function queryWikiSummaryThumbnail(
  lang: 'en' | 'id',
  title: string
): Promise<string | null> {
  try {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
      title
    )}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.type === 'disambiguation') return null;
    const src: string | undefined = data?.thumbnail?.source;
    if (typeof src === 'string' && src.startsWith('http')) {
      return src;
    }
    return null;
  } catch {
    return null;
  }
}

export function fetchRealPlayerPhotoUrl(
  player: Pick<Player, 'id' | 'name' | 'nationality'>
): Promise<string | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  hydratePhotoCacheFromStorage();
  const key = player.name.trim().toLowerCase();
  if (REAL_PHOTO_CACHE.has(key)) {
    const val = REAL_PHOTO_CACHE.get(key);
    return Promise.resolve(val && val !== 'NONE' ? val : null);
  }

  const existing = IN_FLIGHT_PHOTO_REQUESTS.get(key);
  if (existing) return existing;

  const baseTitle = resolvePlayerWikiTitle(player);
  const isIndonesianOrAsean = ['IDN', 'MAS', 'THA', 'VIE', 'SIN', 'SGP', 'PHI', 'MYA'].includes(
    player.nationality.toUpperCase()
  );

  const req = (async (): Promise<string | null> => {
    try {
      let thumb = await queryWikiSummaryThumbnail('en', baseTitle);
      if (!thumb && !baseTitle.includes('_(footballer')) {
        thumb = await queryWikiSummaryThumbnail('en', `${baseTitle}_(footballer)`);
      }
      if (!thumb && isIndonesianOrAsean) {
        thumb = await queryWikiSummaryThumbnail('id', baseTitle);
      }
      if (!thumb) {
        thumb = await queryWikiSummaryThumbnail('id', baseTitle);
      }
      if (thumb) {
        REAL_PHOTO_CACHE.set(key, thumb);
        schedulePersistPhotoCache();
        return thumb;
      }
      REAL_PHOTO_CACHE.set(key, 'NONE');
      return null;
    } finally {
      IN_FLIGHT_PHOTO_REQUESTS.delete(key);
    }
  })();

  IN_FLIGHT_PHOTO_REQUESTS.set(key, req);
  return req;
}

