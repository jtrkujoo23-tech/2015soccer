import {
  FM_MASTER_GRID,
  FORMATION_ACTIVE_SLOTS,
  getRoleCompatibilityMultiplier,
  syncPlayersWithLineup,
} from './formations';
import { calculateTeamStrength, createSeededRng } from './rules';
import {
  Club,
  Fixture,
  FormationId,
  MatchEvent,
  Player,
  PlayerAbilities,
  PositionRole,
  TacticalLineupMap,
  TeamTactics,
} from './types';

export type ConfederationId = 'UEFA' | 'CONMEBOL' | 'AFC' | 'CAF' | 'CONCACAF';

export type IntlTournamentType =
  | 'WORLD_CUP_FULL'
  | 'WORLD_CUP_FINALS'
  | 'AFF_CUP'
  | 'COPA_AMERICA'
  | 'EURO_CUP'
  | 'ASIAN_CUP'
  | 'AFCON';

export interface IntlTournamentMeta {
  id: IntlTournamentType;
  name: string;
  shortName: string;
  subtitle: string;
  icon: string;
  hasQualification: boolean;
}

export const INTL_TOURNAMENT_LIST: IntlTournamentMeta[] = [
  {
    id: 'WORLD_CUP_FULL',
    name: 'FIFA World Cup™ (Kualifikasi Konfederasi → Putaran Final)',
    shortName: 'FIFA World Cup™ (Kualifikasi)',
    subtitle: '48 Negara · 8 Zona Kualifikasi (Sep–Nov) → Putaran Final 16 Besar (Jun–Jul)',
    icon: '🌍',
    hasQualification: true,
  },
  {
    id: 'EURO_CUP',
    name: 'UEFA EURO™ European Championship',
    shortName: 'UEFA EURO™',
    subtitle: '16 Timnas Elite Eropa · Grup A–D → Perempat Final → Final (10 Jun–10 Jul)',
    icon: '🇪🇺',
    hasQualification: false,
  },
  {
    id: 'COPA_AMERICA',
    name: 'CONMEBOL Copa América™',
    shortName: 'CONMEBOL Copa América™',
    subtitle: '12 Timnas Amerika Selatan & Tamu · Grup A–C → 8 Besar → Final (11 Jun–4 Jul)',
    icon: '🏆',
    hasQualification: false,
  },
  {
    id: 'ASIAN_CUP',
    name: 'AFC Asian Cup™ (Piala Asia Resmi)',
    shortName: 'AFC Asian Cup™',
    subtitle: '12 Timnas Terbaik Asia & ASEAN · Grup A–C → 8 Besar → Final (9–31 Jan)',
    icon: '⛩️',
    hasQualification: false,
  },
  {
    id: 'AFF_CUP',
    name: 'AFF Mitsubishi Electric Cup™ (Piala AFF)',
    shortName: 'Piala AFF™ (ASEAN)',
    subtitle: '8 Timnas Asia Tenggara · Grup A–B → Semifinal → Grand Final (22 Nov–20 Des)',
    icon: '🌏',
    hasQualification: false,
  },
  {
    id: 'AFCON',
    name: 'TotalEnergies CAF AFCON™ & Gold Cup',
    shortName: 'CAF AFCON™',
    subtitle: '8 Timnas Afrika & Amerika Utara · Grup A–B → Semifinal → Final (17 Jan–8 Feb)',
    icon: '🦁',
    hasQualification: false,
  },
  {
    id: 'WORLD_CUP_FINALS',
    name: 'FIFA World Cup™ Finals (Langsung Putaran Final 16 Besar)',
    shortName: 'FIFA World Cup™ Finals',
    subtitle: '16 Negara Unggulan · Langsung Fase Grup A–D → 8 Besar → Final (14 Jun–15 Jul)',
    icon: '🥇',
    hasQualification: false,
  },
];

export interface NationalTeamDefinition {
  id: string;
  code: string;
  name: string;
  confederation: ConfederationId;
  isAff?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  worldTitles: number;
  baseOvr: number;
  managerName: string;
  stadium: string;
  formation: FormationId;
}

export const ALL_NATIONAL_TEAM_DEFINITIONS: NationalTeamDefinition[] = [
  // ==================== UEFA (16 Nations) ====================
  { id: 'ger', code: 'GER', name: 'Jerman', confederation: 'UEFA', primaryColor: '#FFFFFF', secondaryColor: '#111111', accentColor: '#F59E0B', worldTitles: 4, baseOvr: 88, managerName: 'Joachim Löw', stadium: 'Olympiastadion Berlin', formation: '4-2-3-1' },
  { id: 'esp', code: 'ESP', name: 'Spanyol', confederation: 'UEFA', primaryColor: '#AA151B', secondaryColor: '#F1BF00', accentColor: '#0039A6', worldTitles: 1, baseOvr: 87, managerName: 'Vicente del Bosque', stadium: 'Santiago Bernabéu', formation: '4-3-3' },
  { id: 'fra', code: 'FRA', name: 'Prancis', confederation: 'UEFA', primaryColor: '#002395', secondaryColor: '#FFFFFF', accentColor: '#ED2939', worldTitles: 1, baseOvr: 85, managerName: 'Didier Deschamps', stadium: 'Stade de France', formation: '4-3-3' },
  { id: 'ned', code: 'NED', name: 'Belanda', confederation: 'UEFA', primaryColor: '#F97316', secondaryColor: '#FFFFFF', accentColor: '#1E3A8A', worldTitles: 0, baseOvr: 85, managerName: 'Guus Hiddink', stadium: 'Johan Cruijff ArenA', formation: '4-3-3' },
  { id: 'bel', code: 'BEL', name: 'Belgia', confederation: 'UEFA', primaryColor: '#EF3340', secondaryColor: '#111111', accentColor: '#FDDA24', worldTitles: 0, baseOvr: 85, managerName: 'Marc Wilmots', stadium: 'King Baudouin Stadium', formation: '4-2-3-1' },
  { id: 'ita', code: 'ITA', name: 'Italia', confederation: 'UEFA', primaryColor: '#0066CC', secondaryColor: '#FFFFFF', accentColor: '#009246', worldTitles: 4, baseOvr: 85, managerName: 'Antonio Conte', stadium: 'Stadio Olimpico', formation: '3-5-2' },
  { id: 'por', code: 'POR', name: 'Portugal', confederation: 'UEFA', primaryColor: '#DC2626', secondaryColor: '#006600', accentColor: '#FACC15', worldTitles: 0, baseOvr: 84, managerName: 'Fernando Santos', stadium: 'Estádio da Luz', formation: '4-3-3' },
  { id: 'eng', code: 'ENG', name: 'Inggris', confederation: 'UEFA', primaryColor: '#FFFFFF', secondaryColor: '#1E3A8A', accentColor: '#CE1124', worldTitles: 1, baseOvr: 83, managerName: 'Roy Hodgson', stadium: 'Wembley Stadium', formation: '4-2-3-1' },
  { id: 'cro', code: 'CRO', name: 'Kroasia', confederation: 'UEFA', primaryColor: '#FF0000', secondaryColor: '#FFFFFF', accentColor: '#171796', worldTitles: 0, baseOvr: 83, managerName: 'Niko Kovač', stadium: 'Stadion Maksimir', formation: '4-2-3-1' },
  { id: 'pol', code: 'POL', name: 'Polandia', confederation: 'UEFA', primaryColor: '#FFFFFF', secondaryColor: '#DC143C', accentColor: '#DC143C', worldTitles: 0, baseOvr: 80, managerName: 'Adam Nawałka', stadium: 'Stadion Narodowy', formation: '4-4-2' },
  { id: 'sui', code: 'SUI', name: 'Swiss', confederation: 'UEFA', primaryColor: '#FF0000', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 80, managerName: 'Vladimir Petković', stadium: 'St. Jakob-Park', formation: '4-2-3-1' },
  { id: 'swe', code: 'SWE', name: 'Swedia', confederation: 'UEFA', primaryColor: '#FECC02', secondaryColor: '#006AA7', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 79, managerName: 'Erik Hamrén', stadium: 'Friends Arena', formation: '4-4-2' },
  { id: 'wal', code: 'WAL', name: 'Wales', confederation: 'UEFA', primaryColor: '#D30731', secondaryColor: '#00AB39', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 79, managerName: 'Chris Coleman', stadium: 'Cardiff City Stadium', formation: '5-3-2' },
  { id: 'den', code: 'DEN', name: 'Denmark', confederation: 'UEFA', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 79, managerName: 'Morten Olsen', stadium: 'Parken Stadium', formation: '4-3-3' },
  { id: 'tur', code: 'TUR', name: 'Turki', confederation: 'UEFA', primaryColor: '#E30A17', secondaryColor: '#FFFFFF', accentColor: '#E30A17', worldTitles: 0, baseOvr: 78, managerName: 'Fatih Terim', stadium: 'Atatürk Olympic', formation: '4-2-3-1' },
  { id: 'gre', code: 'GRE', name: 'Yunani', confederation: 'UEFA', primaryColor: '#0D5EAF', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 77, managerName: 'Claudio Ranieri', stadium: 'Karaiskakis Stadium', formation: '4-1-4-1' },

  // ==================== CONMEBOL (10 Nations) ====================
  { id: 'arg', code: 'ARG', name: 'Argentina', confederation: 'CONMEBOL', primaryColor: '#74ACDF', secondaryColor: '#FFFFFF', accentColor: '#F6B40E', worldTitles: 2, baseOvr: 88, managerName: 'Gerardo Martino', stadium: 'Estadio Monumental', formation: '4-2-3-1' },
  { id: 'bra', code: 'BRA', name: 'Brasil', confederation: 'CONMEBOL', primaryColor: '#FEDF00', secondaryColor: '#009B3A', accentColor: '#002776', worldTitles: 5, baseOvr: 86, managerName: 'Dunga', stadium: 'Maracanã', formation: '4-2-3-1' },
  { id: 'uru', code: 'URU', name: 'Uruguay', confederation: 'CONMEBOL', primaryColor: '#38BDF8', secondaryColor: '#111827', accentColor: '#FCD116', worldTitles: 2, baseOvr: 84, managerName: 'Óscar Tabárez', stadium: 'Estadio Centenario', formation: '4-4-2' },
  { id: 'col', code: 'COL', name: 'Kolombia', confederation: 'CONMEBOL', primaryColor: '#FCD116', secondaryColor: '#003893', accentColor: '#CE1126', worldTitles: 0, baseOvr: 84, managerName: 'José Pékerman', stadium: 'Metropolitano Barranquilla', formation: '4-2-3-1' },
  { id: 'chi', code: 'CHI', name: 'Cile', confederation: 'CONMEBOL', primaryColor: '#D52B1E', secondaryColor: '#0039A6', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 83, managerName: 'Jorge Sampaoli', stadium: 'Estadio Nacional', formation: '4-3-3' },
  { id: 'ecu', code: 'ECU', name: 'Ekuador', confederation: 'CONMEBOL', primaryColor: '#FFD100', secondaryColor: '#0072CE', accentColor: '#EF3340', worldTitles: 0, baseOvr: 77, managerName: 'Gustavo Quinteros', stadium: 'Olímpico Atahualpa', formation: '4-4-2' },
  { id: 'per', code: 'PER', name: 'Peru', confederation: 'CONMEBOL', primaryColor: '#FFFFFF', secondaryColor: '#D91023', accentColor: '#D91023', worldTitles: 0, baseOvr: 76, managerName: 'Ricardo Gareca', stadium: 'Estadio Nacional Lima', formation: '4-2-3-1' },
  { id: 'par', code: 'PAR', name: 'Paraguay', confederation: 'CONMEBOL', primaryColor: '#D52B1E', secondaryColor: '#FFFFFF', accentColor: '#0038A8', worldTitles: 0, baseOvr: 75, managerName: 'Ramón Díaz', stadium: 'Defensores del Chaco', formation: '4-4-2' },
  { id: 'ven', code: 'VEN', name: 'Venezuela', confederation: 'CONMEBOL', primaryColor: '#6E132B', secondaryColor: '#FCE300', accentColor: '#00247D', worldTitles: 0, baseOvr: 74, managerName: 'Noel Sanvicente', stadium: 'Polideportivo Cachamay', formation: '4-2-3-1' },
  { id: 'bol', code: 'BOL', name: 'Bolivia', confederation: 'CONMEBOL', primaryColor: '#007A33', secondaryColor: '#F4E400', accentColor: '#DA291C', worldTitles: 0, baseOvr: 71, managerName: 'Mauricio Soria', stadium: 'Hernando Siles', formation: '5-3-2' },

  // ==================== AFC & AFF ASEAN (12 Nations) ====================
  { id: 'jpn', code: 'JPN', name: 'Jepang', confederation: 'AFC', primaryColor: '#002F6C', secondaryColor: '#FFFFFF', accentColor: '#BC002D', worldTitles: 0, baseOvr: 78, managerName: 'Javier Aguirre', stadium: 'Saitama Stadium', formation: '4-2-3-1' },
  { id: 'kor', code: 'KOR', name: 'Korea Selatan', confederation: 'AFC', primaryColor: '#CD2E3A', secondaryColor: '#FFFFFF', accentColor: '#0047A0', worldTitles: 0, baseOvr: 77, managerName: 'Uli Stielike', stadium: 'Seoul World Cup', formation: '4-2-3-1' },
  { id: 'aus', code: 'AUS', name: 'Australia', confederation: 'AFC', primaryColor: '#FFCD00', secondaryColor: '#00843D', accentColor: '#00008B', worldTitles: 0, baseOvr: 75, managerName: 'Ange Postecoglou', stadium: 'Stadium Australia', formation: '4-3-3' },
  { id: 'irn', code: 'IRN', name: 'Iran', confederation: 'AFC', primaryColor: '#FFFFFF', secondaryColor: '#239F40', accentColor: '#DA0000', worldTitles: 0, baseOvr: 75, managerName: 'Carlos Queiroz', stadium: 'Azadi Stadium', formation: '4-1-4-1' },
  { id: 'tha', code: 'THA', name: 'Thailand', confederation: 'AFC', isAff: true, primaryColor: '#1E3A8A', secondaryColor: '#FFFFFF', accentColor: '#A51931', worldTitles: 0, baseOvr: 69, managerName: 'Kiatisuk Senamuang', stadium: 'Rajamangala Stadium', formation: '4-3-3' },
  { id: 'vie', code: 'VIE', name: 'Vietnam', confederation: 'AFC', isAff: true, primaryColor: '#DA251D', secondaryColor: '#FFFF00', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 68, managerName: 'Toshiya Miura', stadium: 'My Dinh Stadium', formation: '4-4-2' },
  { id: 'idn', code: 'IDN', name: 'Indonesia', confederation: 'AFC', isAff: true, primaryColor: '#CE1126', secondaryColor: '#FFFFFF', accentColor: '#FACC15', worldTitles: 0, baseOvr: 67, managerName: 'Alfred Riedl', stadium: 'Gelora Bung Karno', formation: '4-2-3-1' },
  { id: 'mas', code: 'MAS', name: 'Malaysia', confederation: 'AFC', isAff: true, primaryColor: '#FACC15', secondaryColor: '#111827', accentColor: '#CC0001', worldTitles: 0, baseOvr: 66, managerName: 'Dollah Salleh', stadium: 'Bukit Jalil', formation: '4-4-2' },
  { id: 'sin', code: 'SIN', name: 'Singapura', confederation: 'AFC', isAff: true, primaryColor: '#EF3340', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 65, managerName: 'Bernd Stange', stadium: 'National Stadium SG', formation: '4-2-3-1' },
  { id: 'phi', code: 'PHI', name: 'Filipina', confederation: 'AFC', isAff: true, primaryColor: '#0038A8', secondaryColor: '#FFFFFF', accentColor: '#CE1126', worldTitles: 0, baseOvr: 65, managerName: 'Thomas Dooley', stadium: 'Rizal Memorial', formation: '4-4-2' },
  { id: 'mya', code: 'MYA', name: 'Myanmar', confederation: 'AFC', isAff: true, primaryColor: '#EA2839', secondaryColor: '#FFFFFF', accentColor: '#FECB00', worldTitles: 0, baseOvr: 62, managerName: 'Radojko Avramović', stadium: 'Thuwunna Stadium', formation: '4-4-2' },
  { id: 'lao', code: 'LAO', name: 'Laos', confederation: 'AFC', isAff: true, primaryColor: '#002868', secondaryColor: '#CE1126', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 59, managerName: 'David Booth', stadium: 'New Laos National', formation: '5-3-2' },

  // ==================== CAF (6 Nations) ====================
  { id: 'civ', code: 'CIV', name: 'Pantai Gading', confederation: 'CAF', primaryColor: '#F77F00', secondaryColor: '#FFFFFF', accentColor: '#009E60', worldTitles: 0, baseOvr: 81, managerName: 'Hervé Renard', stadium: 'Stade Félix Houphouët', formation: '4-3-3' },
  { id: 'alg', code: 'ALG', name: 'Aljazair', confederation: 'CAF', primaryColor: '#FFFFFF', secondaryColor: '#006233', accentColor: '#D21034', worldTitles: 0, baseOvr: 79, managerName: 'Christian Gourcuff', stadium: 'Stade 5 Juillet', formation: '4-2-3-1' },
  { id: 'nga', code: 'NGA', name: 'Nigeria', confederation: 'CAF', primaryColor: '#008751', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 78, managerName: 'Stephen Keshi', stadium: 'Abuja National', formation: '4-3-3' },
  { id: 'gha', code: 'GHA', name: 'Ghana', confederation: 'CAF', primaryColor: '#FFFFFF', secondaryColor: '#000000', accentColor: '#FCD116', worldTitles: 0, baseOvr: 78, managerName: 'Avram Grant', stadium: 'Accra Sports Stadium', formation: '4-4-2' },
  { id: 'cmr', code: 'CMR', name: 'Kamerun', confederation: 'CAF', primaryColor: '#007A5E', secondaryColor: '#CE1126', accentColor: '#FCD116', worldTitles: 0, baseOvr: 77, managerName: 'Volker Finke', stadium: 'Stade Ahmadou Ahidjo', formation: '4-3-3' },
  { id: 'egy', code: 'EGY', name: 'Mesir', confederation: 'CAF', primaryColor: '#CE1126', secondaryColor: '#FFFFFF', accentColor: '#000000', worldTitles: 0, baseOvr: 77, managerName: 'Héctor Cúper', stadium: 'Cairo International', formation: '4-2-3-1' },

  // ==================== CONCACAF (4 Nations) ====================
  { id: 'mex', code: 'MEX', name: 'Meksiko', confederation: 'CONCACAF', primaryColor: '#006847', secondaryColor: '#FFFFFF', accentColor: '#CE1126', worldTitles: 0, baseOvr: 80, managerName: 'Miguel Herrera', stadium: 'Estadio Azteca', formation: '5-3-2' },
  { id: 'usa', code: 'USA', name: 'Amerika Serikat', confederation: 'CONCACAF', primaryColor: '#FFFFFF', secondaryColor: '#0A3161', accentColor: '#B31942', worldTitles: 0, baseOvr: 78, managerName: 'Jürgen Klinsmann', stadium: 'Rose Bowl', formation: '4-4-2' },
  { id: 'crc', code: 'CRC', name: 'Kosta Rika', confederation: 'CONCACAF', primaryColor: '#CE1126', secondaryColor: '#002B7F', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 77, managerName: 'Paulo Wanchope', stadium: 'Estadio Nacional CR', formation: '5-3-2' },
  { id: 'can', code: 'CAN', name: 'Kanada', confederation: 'CONCACAF', primaryColor: '#FF0000', secondaryColor: '#FFFFFF', accentColor: '#FFFFFF', worldTitles: 0, baseOvr: 70, managerName: 'Benito Floro', stadium: 'BMO Field', formation: '4-1-4-1' },
];

// Iconic real-life national stars for countries outside the 50 European club set & key role specialists
const ICONIC_NATIONAL_STARS: Record<
  string,
  { name: string; pos: PositionRole; ovr: number; club: string }[]
> = {
  ARG: [
    { name: 'Sergio Romero', pos: 'GK', ovr: 82, club: 'Sampdoria' },
    { name: 'Marcos Rojo', pos: 'LB', ovr: 81, club: 'Man United' },
    { name: 'Lucas Biglia', pos: 'CDM', ovr: 82, club: 'SS Lazio' },
  ],
  POR: [
    { name: 'Éder', pos: 'ST', ovr: 78, club: 'Braga' },
    { name: 'Fábio Coentrão', pos: 'LB', ovr: 81, club: 'Real Madrid' },
  ],
  BEL: [
    { name: 'Thomas Meunier', pos: 'RB', ovr: 79, club: 'Club Brugge' },
    { name: 'Jordan Lukaku', pos: 'LB', ovr: 77, club: 'Oostende' },
  ],
  SWE: [
    { name: 'Andreas Isaksson', pos: 'GK', ovr: 78, club: 'Kasımpaşa' },
    { name: 'Kim Källström', pos: 'CM', ovr: 79, club: 'Spartak Moscow' },
    { name: 'Sebastian Larsson', pos: 'RW', ovr: 78, club: 'Sunderland' },
    { name: 'Pontus Jansson', pos: 'CB', ovr: 77, club: 'Torino' },
  ],
  WAL: [
    { name: 'Wayne Hennessey', pos: 'GK', ovr: 76, club: 'Crystal Palace' },
    { name: 'Hal Robson-Kanu', pos: 'ST', ovr: 75, club: 'Reading' },
  ],
  IDN: [
    { name: 'Boaz Solossa', pos: 'ST', ovr: 71, club: 'Persipura' },
    { name: 'Evan Dimas', pos: 'CM', ovr: 70, club: 'Persebaya' },
    { name: 'Andik Vermansah', pos: 'RW', ovr: 69, club: 'Selangor' },
    { name: 'Stefano Lilipaly', pos: 'CAM', ovr: 69, club: 'Telstar' },
    { name: 'Kurnia Meiga', pos: 'GK', ovr: 70, club: 'Arema' },
    { name: 'Bambang Pamungkas', pos: 'ST', ovr: 68, club: 'Persija' },
    { name: 'Firman Utina', pos: 'CM', ovr: 68, club: 'Persib' },
    { name: 'Zulham Zamrun', pos: 'LW', ovr: 67, club: 'Mitra Kukar' },
    { name: 'Fachruddin Aryanto', pos: 'CB', ovr: 67, club: 'Sriwijaya' },
    { name: 'Ahmad Jufriyanto', pos: 'CB', ovr: 67, club: 'Persib' },
    { name: 'Manahati Lestusen', pos: 'CDM', ovr: 66, club: 'Barito Putera' },
    { name: 'Rizky Pora', pos: 'LB', ovr: 66, club: 'Barito Putera' },
    { name: 'Supardi Nasir', pos: 'RB', ovr: 66, club: 'Persib' },
  ],
  THA: [
    { name: 'Chanathip Songkrasin', pos: 'CAM', ovr: 72, club: 'BEC Tero' },
    { name: 'Teerasil Dangda', pos: 'ST', ovr: 72, club: 'Almería' },
    { name: 'Theerathon Bunmathan', pos: 'LB', ovr: 70, club: 'Buriram' },
    { name: 'Kawin Thamsatchanan', pos: 'GK', ovr: 70, club: 'Muangthong' },
    { name: 'Sarach Yooyen', pos: 'CM', ovr: 69, club: 'Muangthong' },
    { name: 'Tristan Do', pos: 'RB', ovr: 68, club: 'BEC Tero' },
    { name: 'Charyl Chappuis', pos: 'CM', ovr: 68, club: 'Suphanburi' },
  ],
  VIE: [
    { name: 'Lê Công Vinh', pos: 'ST', ovr: 71, club: 'Bình Dương' },
    { name: 'Nguyễn Văn Quyết', pos: 'LW', ovr: 69, club: 'Hà Nội T&T' },
    { name: 'Quế Ngọc Hải', pos: 'CB', ovr: 68, club: 'SLNA' },
    { name: 'Nguyễn Công Phượng', pos: 'CAM', ovr: 68, club: 'HAGL' },
    { name: 'Lương Xuân Trường', pos: 'CM', ovr: 67, club: 'HAGL' },
  ],
  MAS: [
    { name: 'Safiq Rahim', pos: 'CM', ovr: 68, club: 'Johor DT' },
    { name: 'Norshahrul Idlan', pos: 'ST', ovr: 67, club: 'ATM' },
    { name: 'Safee Sali', pos: 'ST', ovr: 67, club: 'Johor DT' },
    { name: 'Khairul Fahmi', pos: 'GK', ovr: 67, club: 'Kelantan' },
    { name: 'Aidil Zafuan', pos: 'CB', ovr: 66, club: 'Johor DT' },
  ],
  SIN: [
    { name: 'Khairul Amri', pos: 'ST', ovr: 66, club: 'LionsXII' },
    { name: 'Hariss Harun', pos: 'CDM', ovr: 67, club: 'Johor DT' },
    { name: 'Shahril Ishak', pos: 'CAM', ovr: 66, club: 'JDT II' },
    { name: 'Hassan Sunny', pos: 'GK', ovr: 66, club: 'Warriors' },
  ],
  PHI: [
    { name: 'Phil Younghusband', pos: 'ST', ovr: 67, club: 'Loyola' },
    { name: 'Neil Etheridge', pos: 'GK', ovr: 69, club: 'Charlton' },
    { name: 'Stephan Schröck', pos: 'CM', ovr: 67, club: 'Greuther Fürth' },
  ],
  JPN: [
    { name: 'Keisuke Honda', pos: 'CAM', ovr: 81, club: 'AC Milan' },
    { name: 'Shinji Kagawa', pos: 'CAM', ovr: 82, club: 'Dortmund' },
    { name: 'Shinji Okazaki', pos: 'ST', ovr: 80, club: 'Mainz 05' },
    { name: 'Yuto Nagatomo', pos: 'LB', ovr: 79, club: 'Inter Milan' },
    { name: 'Atsuto Uchida', pos: 'RB', ovr: 79, club: 'Schalke 04' },
    { name: 'Makoto Hasebe', pos: 'CDM', ovr: 78, club: 'Frankfurt' },
    { name: 'Maya Yoshida', pos: 'CB', ovr: 77, club: 'Southampton' },
    { name: 'Eiji Kawashima', pos: 'GK', ovr: 77, club: 'Standard' },
  ],
  KOR: [
    { name: 'Son Heung-min', pos: 'LW', ovr: 83, club: 'Leverkusen' },
    { name: 'Ki Sung-yueng', pos: 'CM', ovr: 79, club: 'Swansea' },
    { name: 'Koo Ja-cheol', pos: 'CAM', ovr: 78, club: 'Mainz 05' },
    { name: 'Lee Chung-yong', pos: 'RW', ovr: 78, club: 'Bolton' },
    { name: 'Kim Jin-su', pos: 'LB', ovr: 76, club: 'Hoffenheim' },
    { name: 'Hong Jeong-ho', pos: 'CB', ovr: 76, club: 'Augsburg' },
    { name: 'Kim Seung-gyu', pos: 'GK', ovr: 76, club: 'Ulsan' },
  ],
  AUS: [
    { name: 'Tim Cahill', pos: 'ST', ovr: 78, club: 'NY Red Bulls' },
    { name: 'Mile Jedinak', pos: 'CDM', ovr: 77, club: 'Crystal Palace' },
    { name: 'Mathew Ryan', pos: 'GK', ovr: 77, club: 'Club Brugge' },
    { name: 'Robbie Kruse', pos: 'RW', ovr: 75, club: 'Leverkusen' },
  ],
  IRN: [
    { name: 'Ashkan Dejagah', pos: 'RW', ovr: 76, club: 'Al-Arabi' },
    { name: 'Reza Ghoochannejhad', pos: 'ST', ovr: 75, club: 'Charlton' },
    { name: 'Javad Nekounam', pos: 'CDM', ovr: 76, club: 'Osasuna' },
    { name: 'Sardar Azmoun', pos: 'ST', ovr: 76, club: 'Rubin Kazan' },
  ],
  MEX: [
    { name: 'Javier Hernández', pos: 'ST', ovr: 82, club: 'Real Madrid' },
    { name: 'Guillermo Ochoa', pos: 'GK', ovr: 81, club: 'Málaga CF' },
    { name: 'Andrés Guardado', pos: 'CM', ovr: 80, club: 'PSV' },
    { name: 'Héctor Herrera', pos: 'CM', ovr: 80, club: 'FC Porto' },
    { name: 'Giovani dos Santos', pos: 'CAM', ovr: 80, club: 'Villarreal' },
    { name: 'Carlos Vela', pos: 'RW', ovr: 82, club: 'Real Sociedad' },
    { name: 'Rafael Márquez', pos: 'CB', ovr: 78, club: 'Hellas Verona' },
  ],
  USA: [
    { name: 'Clint Dempsey', pos: 'ST', ovr: 80, club: 'Seattle' },
    { name: 'Tim Howard', pos: 'GK', ovr: 81, club: 'Everton' },
    { name: 'Michael Bradley', pos: 'CM', ovr: 79, club: 'Toronto FC' },
    { name: 'Fabian Johnson', pos: 'LB', ovr: 78, club: 'Gladbach' },
    { name: 'Christian Pulisic', pos: 'CAM', ovr: 76, club: 'Dortmund' },
  ],
  CRC: [
    { name: 'Keylor Navas', pos: 'GK', ovr: 84, club: 'Real Madrid' },
    { name: 'Bryan Ruiz', pos: 'CAM', ovr: 79, club: 'Fulham' },
    { name: 'Joel Campbell', pos: 'RW', ovr: 77, club: 'Villarreal' },
  ],
  EGY: [
    { name: 'Mohamed Salah', pos: 'RW', ovr: 83, club: 'Fiorentina' },
    { name: 'Mohamed Elneny', pos: 'CDM', ovr: 77, club: 'Basel' },
    { name: 'Essam El-Hadary', pos: 'GK', ovr: 76, club: 'Ismaily' },
  ],
  NGA: [
    { name: 'John Obi Mikel', pos: 'CDM', ovr: 80, club: 'Chelsea' },
    { name: 'Ahmed Musa', pos: 'LW', ovr: 79, club: 'CSKA' },
    { name: 'Victor Moses', pos: 'RW', ovr: 78, club: 'Stoke' },
    { name: 'Vincent Enyeama', pos: 'GK', ovr: 81, club: 'Lille' },
    { name: 'Emmanuel Emenike', pos: 'ST', ovr: 78, club: 'Fenerbahçe' },
  ],
  ALG: [
    { name: 'Yacine Brahimi', pos: 'LW', ovr: 81, club: 'FC Porto' },
    { name: 'Riyad Mahrez', pos: 'RW', ovr: 80, club: 'Leicester' },
    { name: 'Islam Slimani', pos: 'ST', ovr: 79, club: 'Sporting CP' },
    { name: 'Sofiane Feghouli', pos: 'RW', ovr: 80, club: 'Valencia' },
  ],
  GHA: [
    { name: 'Asamoah Gyan', pos: 'ST', ovr: 80, club: 'Al Ain' },
    { name: 'André Ayew', pos: 'LW', ovr: 79, club: 'Marseille' },
    { name: 'Christian Atsu', pos: 'RW', ovr: 77, club: 'Everton' },
    { name: 'Kwadwo Asamoah', pos: 'CM', ovr: 80, club: 'Juventus' },
  ],
  CMR: [
    { name: "Samuel Eto'o", pos: 'ST', ovr: 81, club: 'Sampdoria' },
    { name: 'Nicolas Nkoulou', pos: 'CB', ovr: 79, club: 'Marseille' },
    { name: 'Eric Maxim Choupo-Moting', pos: 'LW', ovr: 78, club: 'Schalke 04' },
  ],
  ECU: [
    { name: 'Antonio Valencia', pos: 'RB', ovr: 80, club: 'Man United' },
    { name: 'Enner Valencia', pos: 'ST', ovr: 78, club: 'West Ham' },
    { name: 'Jefferson Montero', pos: 'LW', ovr: 77, club: 'Swansea' },
  ],
  PER: [
    { name: 'Paolo Guerrero', pos: 'ST', ovr: 79, club: 'Corinthians' },
    { name: 'Jefferson Farfán', pos: 'RW', ovr: 79, club: 'Schalke 04' },
    { name: 'Juan Manuel Vargas', pos: 'LB', ovr: 76, club: 'Fiorentina' },
  ],
  PAR: [
    { name: 'Roque Santa Cruz', pos: 'ST', ovr: 76, club: 'Málaga CF' },
    { name: 'Derlis González', pos: 'RW', ovr: 75, club: 'Basel' },
  ],
  VEN: [
    { name: 'Salomón Rondón', pos: 'ST', ovr: 78, club: 'Zenit' },
    { name: 'Juan Arango', pos: 'CAM', ovr: 76, club: 'Tijuana' },
  ],
  DEN: [
    { name: 'Christian Eriksen', pos: 'CAM', ovr: 84, club: 'Tottenham' },
    { name: 'Kasper Schmeichel', pos: 'GK', ovr: 79, club: 'Leicester' },
    { name: 'Daniel Agger', pos: 'CB', ovr: 79, club: 'Brøndby' },
    { name: 'Nicklas Bendtner', pos: 'ST', ovr: 76, club: 'Wolfsburg' },
  ],
};

function makeAbilitiesForRole(role: PositionRole, ovr: number): PlayerAbilities {
  const clamp = (v: number) => Math.max(45, Math.min(97, Math.round(v)));
  if (role === 'GK') {
    return {
      pace: clamp(ovr - 24),
      shooting: clamp(ovr - 40),
      passing: clamp(ovr - 12),
      dribbling: clamp(ovr - 26),
      defending: clamp(ovr + 3),
      physical: clamp(ovr - 2),
      vision: clamp(ovr - 4),
      stamina: clamp(ovr - 10),
      penalty_taking: clamp(ovr - 30),
    };
  }
  if (role === 'CB' || role === 'LB' || role === 'RB') {
    return {
      pace: clamp(role === 'CB' ? ovr - 8 : ovr + 1),
      shooting: clamp(ovr - 18),
      passing: clamp(ovr - 4),
      dribbling: clamp(ovr - 8),
      defending: clamp(ovr + 4),
      physical: clamp(ovr + 2),
      vision: clamp(ovr - 5),
      stamina: clamp(ovr + 1),
      penalty_taking: clamp(role === 'CB' ? ovr - 12 : ovr - 6),
    };
  }
  if (role === 'CDM' || role === 'CM' || role === 'CAM') {
    return {
      pace: clamp(ovr - 4),
      shooting: clamp(role === 'CAM' ? ovr : ovr - 6),
      passing: clamp(ovr + 4),
      dribbling: clamp(ovr + 1),
      defending: clamp(role === 'CDM' ? ovr + 2 : role === 'CM' ? ovr - 4 : ovr - 16),
      physical: clamp(ovr - 3),
      vision: clamp(ovr + 4),
      stamina: clamp(ovr + 2),
      penalty_taking: clamp(role === 'CAM' ? ovr + 3 : ovr - 1),
    };
  }
  // LW, RW, ST
  return {
    pace: clamp(role === 'ST' ? ovr : ovr + 4),
    shooting: clamp(role === 'ST' ? ovr + 4 : ovr),
    passing: clamp(ovr - 3),
    dribbling: clamp(ovr + 3),
    defending: clamp(ovr - 34),
    physical: clamp(role === 'ST' ? ovr : ovr - 8),
    vision: clamp(ovr - 2),
    stamina: clamp(ovr - 1),
    penalty_taking: clamp(role === 'ST' ? ovr + 5 : ovr + 2),
  };
}

export function buildNationalTeamSquad(
  def: NationalTeamDefinition,
  clubs: Club[]
): {
  players: Player[];
  tactics: TeamTactics;
  lineup: TacticalLineupMap;
  starPlayers: {
    id: string;
    name: string;
    position: string;
    overall: number;
    clubName: string;
  }[];
  computedOvr: number;
} {
  const pool: { player: Player; clubName: string }[] = [];
  const seenNames = new Set<string>();

  // 1. Collect matching stars from the 50 European Clubs database (prioritize up to 2 GKs first)
  const allClubPlayers = clubs
    .flatMap((c) => c.players.map((p) => ({ p, clubName: c.shortName })))
    .filter((x) => x.p.nationality.toUpperCase() === def.code)
    .sort((a, b) => b.p.overall2015 - a.p.overall2015);

  const iconic = ICONIC_NATIONAL_STARS[def.code] || [];
  let jerseyCounter = 2;
  const pushClubItem = (item: { p: Player; clubName: string }) => {
    if (seenNames.has(item.p.name)) return false;
    seenNames.add(item.p.name);
    pool.push({
      player: {
        ...item.p,
        id: `natp-${def.id}-${item.p.id}`,
        condition: 100,
        morale: 92,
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
      },
      clubName: item.clubName,
    });
    return true;
  };

  const pushIconicStar = (star: { name: string; pos: PositionRole; ovr: number; club: string }) => {
    if (seenNames.has(star.name)) return false;
    seenNames.add(star.name);
    const num =
      star.pos === 'GK' && !pool.some((x) => x.player.number === 1)
        ? 1
        : jerseyCounter++;
    pool.push({
      player: {
        id: `natp-${def.id}-star-${pool.length + 1}`,
        name: star.name,
        number: num,
        position: star.pos,
        age: 25,
        nationality: def.code,
        overall2015: star.ovr,
        abilities: makeAbilitiesForRole(star.pos, star.ovr),
        condition: 100,
        morale: 92,
        isStarter: false,
        slotIndex: pool.length,
        traits: star.ovr >= 80 ? ['Pemain Bintang Timnas'] : [],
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
      },
      clubName: star.club,
    });
    return true;
  };

  // 1a. Add up to 2 highest-rated GKs across club database + iconic stars
  const gkCandidates: (
    | { kind: 'CLUB'; item: { p: Player; clubName: string }; ovr: number }
    | { kind: 'ICONIC'; star: { name: string; pos: PositionRole; ovr: number; club: string }; ovr: number }
  )[] = [
    ...allClubPlayers
      .filter((item) => item.p.position === 'GK')
      .map((item) => ({ kind: 'CLUB' as const, item, ovr: item.p.overall2015 })),
    ...iconic
      .filter((star) => star.pos === 'GK')
      .map((star) => ({ kind: 'ICONIC' as const, star, ovr: star.ovr })),
  ].sort((a, b) => b.ovr - a.ovr);

  for (const gk of gkCandidates) {
    if (pool.filter((x) => x.player.position === 'GK').length >= 2) break;
    if (gk.kind === 'CLUB') pushClubItem(gk.item);
    else pushIconicStar(gk.star);
  }

  // Reserve slots so Step 3 is always guaranteed room to add >= 2 natural GKs
  const currentGkCount = pool.filter((x) => x.player.position === 'GK').length;
  const reservedGkSlots = Math.max(0, 2 - currentGkCount);
  const preStep3Cap = 18 - reservedGkSlots;

  // 1b. Merge remaining outfield candidates (club stars + iconic stars) sorted by OVR,
  // and select positional quotas first so fullbacks/CDMs aren't crowded out by strikers/CMs!
  type OutfieldCandidate =
    | { kind: 'CLUB'; item: { p: Player; clubName: string }; pos: PositionRole; ovr: number }
    | { kind: 'ICONIC'; star: { name: string; pos: PositionRole; ovr: number; club: string }; pos: PositionRole; ovr: number };

  const outfieldCandidates: OutfieldCandidate[] = [
    ...allClubPlayers
      .filter((item) => item.p.position !== 'GK')
      .map((item) => ({
        kind: 'CLUB' as const,
        item,
        pos: item.p.position,
        ovr: item.p.overall2015,
      })),
    ...iconic
      .filter((star) => star.pos !== 'GK')
      .map((star) => ({
        kind: 'ICONIC' as const,
        star,
        pos: star.pos,
        ovr: star.ovr,
      })),
  ].sort((a, b) => b.ovr - a.ovr);

  const pushCandidate = (cand: OutfieldCandidate) => {
    if (pool.length >= preStep3Cap) return false;
    return cand.kind === 'CLUB'
      ? pushClubItem(cand.item)
      : pushIconicStar(cand.star);
  };

  // Positional quotas ensure a balanced 18-man squad across LB, RB, CB, CDM, CM, CAM, LW, RW, ST
  const positionalQuotas: { pos: PositionRole; count: number }[] = [
    { pos: 'LB', count: 1 },
    { pos: 'RB', count: 1 },
    { pos: 'CB', count: 3 },
    { pos: 'CDM', count: 1 },
    { pos: 'CM', count: 2 },
    { pos: 'CAM', count: 1 },
    { pos: 'LW', count: 1 },
    { pos: 'RW', count: 1 },
    { pos: 'ST', count: 2 },
  ];

  for (const quota of positionalQuotas) {
    if (pool.length >= preStep3Cap) break;
    let added = pool.filter((x) => x.player.position === quota.pos).length;
    for (const cand of outfieldCandidates) {
      if (added >= quota.count || pool.length >= preStep3Cap) break;
      if (cand.pos !== quota.pos) continue;
      if (pushCandidate(cand)) added++;
    }
  }

  // 2. Fill remaining slots up to preStep3Cap with highest-OVR remaining candidates
  for (const cand of outfieldCandidates) {
    if (pool.length >= preStep3Cap) break;
    pushCandidate(cand);
  }

  // 3. Ensure balanced positional depth (at least 2 GK, 5 DEF, 6 MID, 5 ATT = 18 players)
  // Depth players are calibrated strictly slightly below def.baseOvr so they never inflate team ratings
  const requiredRoles: PositionRole[] = [
    'GK',
    'GK',
    'LB',
    'CB',
    'CB',
    'RB',
    'CB',
    'CDM',
    'CM',
    'CM',
    'CAM',
    'CM',
    'LW',
    'ST',
    'RW',
    'ST',
    'LW',
    'RW',
  ];

  const rng = createSeededRng(
    def.code.split('').reduce((s, ch) => s + ch.charCodeAt(0) * 31, 9001)
  );

  for (const role of requiredRoles) {
    if (pool.length >= 18) break;
    const hasEnoughRole =
      role === 'GK'
        ? pool.filter((x) => x.player.position === 'GK').length >= 2
        : ['LB', 'CB', 'RB'].includes(role)
        ? pool.filter((x) => ['LB', 'CB', 'RB'].includes(x.player.position))
            .length >= 5
        : ['CDM', 'CM', 'CAM'].includes(role)
        ? pool.filter((x) => ['CDM', 'CM', 'CAM'].includes(x.player.position))
            .length >= 6
        : pool.filter((x) => ['LW', 'RW', 'ST'].includes(x.player.position))
            .length >= 5;

    if (!hasEnoughRole) {
      const ovrOffset = Math.floor(rng() * 3) - 3; // -3 .. -1 below baseOvr
      const ovr = Math.max(54, Math.min(84, def.baseOvr + ovrOffset));
      const idxNum = pool.length + 1;
      const pName = `${def.code} ${role} #${idxNum}`;
      pool.push({
        player: {
          id: `natp-${def.id}-gen-${idxNum}`,
          name: pName,
          number: role === 'GK' && !pool.some((x) => x.player.number === 1) ? 1 : idxNum + 1,
          position: role,
          age: 22 + Math.floor(rng() * 8),
          nationality: def.code,
          overall2015: ovr,
          abilities: makeAbilitiesForRole(role, ovr),
          condition: 100,
          morale: 90,
          isStarter: false,
          slotIndex: pool.length,
          traits: [],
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
        },
        clubName: `Liga ${def.name}`,
      });
    }
  }

  // Final pad up to 18 players if still < 18
  const padRoles: PositionRole[] = ['CM', 'CB', 'ST', 'RB', 'LB', 'CAM', 'GK'];
  let padIdx = 0;
  while (pool.length < 18) {
    const role = padRoles[padIdx % padRoles.length];
    padIdx += 1;
    const ovr = Math.max(54, Math.min(83, def.baseOvr - 3 + (padIdx % 2)));
    const idxNum = pool.length + 1;
    pool.push({
      player: {
        id: `natp-${def.id}-pad-${idxNum}`,
        name: `Timnas ${def.code} #${idxNum}`,
        number: idxNum,
        position: role,
        age: 24,
        nationality: def.code,
        overall2015: ovr,
        abilities: makeAbilitiesForRole(role, ovr),
        condition: 100,
        morale: 90,
        isStarter: false,
        slotIndex: pool.length,
        traits: [],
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
      },
      clubName: `Liga ${def.name}`,
    });
  }

  const rawPlayers = pool.slice(0, 18).map((x) => x.player);
  const activeSlots =
    FORMATION_ACTIVE_SLOTS[def.formation] || FORMATION_ACTIVE_SLOTS['4-3-3'];
  const lineup: TacticalLineupMap = {};
  const usedIds = new Set<string>();

  const getLineGroup = (pos: PositionRole): 'GK' | 'DEF' | 'MID' | 'ATT' => {
    if (pos === 'GK') return 'GK';
    if (pos === 'CB' || pos === 'LB' || pos === 'RB') return 'DEF';
    if (pos === 'CDM' || pos === 'CM' || pos === 'CAM') return 'MID';
    return 'ATT';
  };

  // Pass 1a: Assign strict exact natural role matches across ALL active slots first
  // (keeps RW Messi on RAM, LW Di María on LAM, ST Agüero on ST)
  for (const slotId of activeSlots) {
    const targetRole = FM_MASTER_GRID[slotId].role;
    const exactMatch = [...rawPlayers]
      .filter((p) => !usedIds.has(p.id) && p.position === targetRole)
      .sort((a, b) => b.overall2015 - a.overall2015)[0];
    if (exactMatch) {
      lineup[slotId] = exactMatch.id;
      usedIds.add(exactMatch.id);
    }
  }

  // Pass 1b: If an unused star on the bench from the same tactical line is clearly stronger (>= +2.5 effective OVR)
  // than a filled exact starter (e.g. Griezmann 86 ST -> RAM over Thauvin 79 RW, Sneijder 86 CAM -> RCM over Klaassen 80 CM), upgrade
  for (const slotId of activeSlots) {
    const currentId = lineup[slotId];
    if (!currentId) continue;
    const currentPlayer = rawPlayers.find((p) => p.id === currentId);
    if (!currentPlayer) continue;
    const targetRole = FM_MASTER_GRID[slotId].role;
    const targetLine = getLineGroup(targetRole);
    if (targetLine === 'GK' || targetLine === 'DEF') continue;

    const upgrade = [...rawPlayers]
      .filter(
        (p) =>
          !usedIds.has(p.id) &&
          (getLineGroup(p.position) === targetLine ||
            (targetLine === 'ATT' && p.position === 'CAM'))
      )
      .sort((a, b) => {
        const sA = a.overall2015 * getRoleCompatibilityMultiplier(a.position, targetRole);
        const sB = b.overall2015 * getRoleCompatibilityMultiplier(b.position, targetRole);
        return sB - sA;
      })[0];

    if (upgrade) {
      const upgradeEff =
        upgrade.overall2015 *
        getRoleCompatibilityMultiplier(upgrade.position, targetRole);
      if (upgradeEff >= currentPlayer.overall2015 + 2.5) {
        usedIds.delete(currentPlayer.id);
        lineup[slotId] = upgrade.id;
        usedIds.add(upgrade.id);
      }
    }
  }

  // Pass 2: Fill any remaining vacant slots with best line-safe compatible players
  // (e.g. CB/CDM fills missing fullback before ever touching an attacker)
  for (const slotId of activeSlots) {
    if (lineup[slotId]) continue;
    const targetRole = FM_MASTER_GRID[slotId].role;
    const isGkSlot = targetRole === 'GK';
    const targetLine = getLineGroup(targetRole);
    const best = [...rawPlayers]
      .filter((p) => !usedIds.has(p.id))
      .sort((a, b) => {
        const aGkSafe = isGkSlot ? (a.position === 'GK' ? 1 : 0) : a.position !== 'GK' ? 1 : 0;
        const bGkSafe = isGkSlot ? (b.position === 'GK' ? 1 : 0) : b.position !== 'GK' ? 1 : 0;
        if (bGkSafe !== aGkSafe) return bGkSafe - aGkSafe;

        const aLineBonus =
          getLineGroup(a.position) === targetLine
            ? 1.15
            : targetLine === 'DEF' && a.position === 'CDM'
            ? 1.05
            : targetLine === 'MID' && (a.position === 'LW' || a.position === 'RW' || a.position === 'CB')
            ? 1.0
            : targetLine === 'ATT' && a.position === 'CAM'
            ? 1.08
            : 0.78;
        const bLineBonus =
          getLineGroup(b.position) === targetLine
            ? 1.15
            : targetLine === 'DEF' && b.position === 'CDM'
            ? 1.05
            : targetLine === 'MID' && (b.position === 'LW' || b.position === 'RW' || b.position === 'CB')
            ? 1.0
            : targetLine === 'ATT' && b.position === 'CAM'
            ? 1.08
            : 0.78;

        const sA =
          a.overall2015 *
          getRoleCompatibilityMultiplier(a.position, targetRole) *
          aLineBonus;
        const sB =
          b.overall2015 *
          getRoleCompatibilityMultiplier(b.position, targetRole) *
          bLineBonus;
        return sB - sA;
      })[0];
    if (best) {
      lineup[slotId] = best.id;
      usedIds.add(best.id);
    }
  }

  const syncedPlayers = syncPlayersWithLineup(
    rawPlayers,
    lineup,
    def.formation
  );

  const top3 = [...syncedPlayers].sort(
    (a, b) => b.overall2015 - a.overall2015
  );
  const mgrLower = def.managerName.toLowerCase();
  const isPossessionNt =
    def.code === 'ESP' ||
    def.code === 'GER' ||
    def.code === 'ARG' ||
    def.code === 'NED' ||
    def.code === 'IDN' ||
    def.code === 'THA' ||
    def.code === 'JPN' ||
    def.code === 'AUS' ||
    mgrLower.includes('del bosque') ||
    mgrLower.includes('löw') ||
    mgrLower.includes('martino') ||
    mgrLower.includes('postecoglou');
  const isGegenpressNt =
    def.code === 'CHI' ||
    def.code === 'MEX' ||
    def.code === 'USA' ||
    def.code === 'KOR' ||
    def.code === 'ALG' ||
    mgrLower.includes('sampaoli') ||
    mgrLower.includes('herrera') ||
    mgrLower.includes('klinsmann');
  const isPragmaticCounterNt =
    def.code === 'ITA' ||
    def.code === 'POR' ||
    def.code === 'URU' ||
    def.code === 'WAL' ||
    def.code === 'GRE' ||
    def.code === 'IRN' ||
    def.code === 'ISL' ||
    def.code === 'CRC' ||
    def.code === 'EGY' ||
    def.code === 'NGA' ||
    mgrLower.includes('conte') ||
    mgrLower.includes('santos') ||
    mgrLower.includes('tabárez') ||
    mgrLower.includes('coleman') ||
    mgrLower.includes('ranieri') ||
    mgrLower.includes('queiroz');

  const tactics: TeamTactics = {
    formation: def.formation,
    mentality: isGegenpressNt
      ? 'ATTACKING'
      : isPossessionNt && def.baseOvr >= 82
      ? 'ATTACKING'
      : isPragmaticCounterNt && def.baseOvr < 82
      ? 'DEFENSIVE'
      : 'BALANCED',
    passingStyle:
      def.code === 'ESP' ||
      def.code === 'GER' ||
      def.code === 'ARG' ||
      def.code === 'JPN' ||
      def.code === 'IDN' ||
      def.code === 'THA'
        ? 'TIKI_TAKA_SHORT'
        : isPragmaticCounterNt
        ? 'DIRECT_COUNTER'
        : 'MIXED',
    pressing: isGegenpressNt || def.code === 'ESP' || def.code === 'GER'
      ? 'GEGENPRESS'
      : isPragmaticCounterNt && def.baseOvr < 81
      ? 'LOW_BLOCK'
      : 'MID_BLOCK',
    tempo: isGegenpressNt || isPragmaticCounterNt ? 'FAST_INTENSE' : 'STANDARD',
    width:
      def.formation === '3-5-2' || def.formation === '5-3-2'
        ? 'BALANCED'
        : 'WIDE_WINGS',
    defensiveLine:
      isGegenpressNt || def.code === 'ESP' || def.code === 'GER'
        ? 'HIGH_LINE'
        : isPragmaticCounterNt
        ? 'DEEP'
        : 'STANDARD',
    captainId: top3[0]?.id || syncedPlayers[0].id,
    playmakerId:
      syncedPlayers.find((p) => p.position === 'CAM' || p.position === 'CM')
        ?.id || top3[0].id,
    freeKickTakerId: top3[0]?.id || syncedPlayers[0].id,
  };

  const starPlayers = pool
    .slice(0, 8)
    .sort((a, b) => b.player.overall2015 - a.player.overall2015)
    .map((x) => ({
      id: x.player.id,
      name: x.player.name,
      position: x.player.position,
      overall: x.player.overall2015,
      clubName: x.clubName,
    }));

  const strength = calculateTeamStrength(
    nationalTeamToClub({
      id: def.id,
      code: def.code,
      name: def.name,
      primaryColor: def.primaryColor,
      secondaryColor: def.secondaryColor,
      accentColor: def.accentColor,
      overall: def.baseOvr,
      managerName: def.managerName,
      stadium: def.stadium,
      tactics,
      lineup,
      players: syncedPlayers,
    })
  );

  return {
    players: syncedPlayers,
    tactics,
    lineup,
    starPlayers,
    computedOvr: strength.overall,
  };
}

export function nationalTeamToClub(team: {
  id: string;
  code: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
  overall: number;
  managerName?: string;
  stadium?: string;
  tactics?: TeamTactics;
  lineup?: TacticalLineupMap;
  players?: Player[];
}): Club {
  const fallbackTactics: TeamTactics = {
    formation: '4-3-3',
    mentality: 'BALANCED',
    passingStyle: 'MIXED',
    pressing: 'MID_BLOCK',
    tempo: 'STANDARD',
    width: 'BALANCED',
    defensiveLine: 'STANDARD',
    captainId: team.players?.[0]?.id || '',
    playmakerId: team.players?.[0]?.id || '',
    freeKickTakerId: team.players?.[0]?.id || '',
  };

  return {
    id: `nat-${team.id}`,
    name: `Timnas ${team.name}`,
    shortName: team.code,
    leagueId: 'EURO_ELITE',
    country: team.code,
    primaryColor: team.primaryColor,
    secondaryColor: team.secondaryColor,
    accentColor: team.accentColor || '#FACC15',
    stadium: team.stadium || `Stadion Nasional ${team.name}`,
    manager2015: team.managerName || `Pelatih ${team.name}`,
    reputation2015: team.overall,
    budgetMillion: 0,
    inChampionsLeague: false,
    tactics: team.tactics || fallbackTactics,
    lineup: team.lineup || {},
    players: team.players || [],
  };
}

export function getIntlMatchRoundWeek(match: {
  stage: string;
  matchday: number;
}): number {
  if (match.stage === 'QUALIFIER') return Math.max(1, Math.min(3, match.matchday || 1));
  if (match.stage === 'GROUP') return 3 + Math.max(1, Math.min(3, match.matchday || 1));
  if (match.stage === 'QUARTER_FINAL') return 7;
  if (match.stage === 'SEMI_FINAL') return 8;
  return 9;
}

export function intlMatchToFixture(
  match: {
    id: string;
    stage: string;
    matchday: number;
    stageLabel: string;
    homeTeamId: string;
    awayTeamId: string;
    played: boolean;
    homeGoals: number;
    awayGoals: number;
    homeXg?: number;
    awayXg?: number;
    homePossession?: number;
    awayPossession?: number;
    homeShots?: number;
    awayShots?: number;
    homeShotsOnTarget?: number;
    awayShotsOnTarget?: number;
    homePassAccuracy?: number;
    awayPassAccuracy?: number;
    homePassesAttempted?: number;
    homePassesCompleted?: number;
    awayPassesAttempted?: number;
    awayPassesCompleted?: number;
    homeDribbles?: number;
    awayDribbles?: number;
    homeTackles?: number;
    awayTackles?: number;
    homeSaves?: number;
    awaySaves?: number;
    homeOffsides?: number;
    awayOffsides?: number;
    homeBigChances?: number;
    awayBigChances?: number;
    motmPlayerId?: string;
    playerRatings?: Record<string, number>;
    playerStats?: Fixture['playerStats'];
    events?: MatchEvent[];
    scorers?: {
      teamId: string;
      playerId: string;
      playerName: string;
      minute: number;
    }[];
  },
  isKnockout: boolean
): Fixture {
  const homePoss = match.played ? (match.homePossession ?? 50) : 50;
  const awayPoss = match.played ? (match.awayPossession ?? 100 - homePoss) : 50;
  const homeShots = match.played
    ? (match.homeShots ?? Math.max(match.homeGoals + 3, 6))
    : 0;
  const awayShots = match.played
    ? (match.awayShots ?? Math.max(match.awayGoals + 3, 5))
    : 0;
  const homeShotsOT = match.played
    ? (match.homeShotsOnTarget ?? Math.max(match.homeGoals, Math.round(homeShots * 0.45)))
    : 0;
  const awayShotsOT = match.played
    ? (match.awayShotsOnTarget ?? Math.max(match.awayGoals, Math.round(awayShots * 0.45)))
    : 0;
  const homePassAcc = match.played ? (match.homePassAccuracy ?? 80) : 80;
  const awayPassAcc = match.played ? (match.awayPassAccuracy ?? 80) : 80;
  const fallbackEvents: MatchEvent[] =
    match.played && match.events && match.events.length > 0
      ? match.events
      : match.played && match.scorers
      ? match.scorers.map((s) => ({
          minute: s.minute,
          type: 'GOAL' as const,
          teamId: `nat-${s.teamId}`,
          playerId: s.playerId,
          playerName: s.playerName,
          description: `Gol oleh ${s.playerName} (${s.minute}')`,
        }))
      : [];

  return {
    id: match.id,
    calendarWeek: getIntlMatchRoundWeek(match),
    matchday: match.matchday,
    competition:
      match.stage === 'QUALIFIER'
        ? 'INTL_QUALIFIER'
        : isKnockout
        ? 'INTL_KNOCKOUT'
        : 'INTL_GROUP',
    stageLabel: match.stageLabel,
    homeClubId: `nat-${match.homeTeamId}`,
    awayClubId: `nat-${match.awayTeamId}`,
    played: match.played,
    homeGoals: match.homeGoals,
    awayGoals: match.awayGoals,
    homeXg: match.played
      ? (match.homeXg ?? Number((homeShots * 0.11 + homeShotsOT * 0.16).toFixed(2)))
      : 0,
    awayXg: match.played
      ? (match.awayXg ?? Number((awayShots * 0.11 + awayShotsOT * 0.16).toFixed(2)))
      : 0,
    homePossession: homePoss,
    awayPossession: awayPoss,
    homeShots,
    awayShots,
    homeShotsOnTarget: homeShotsOT,
    awayShotsOnTarget: awayShotsOT,
    homePassAccuracy: homePassAcc,
    awayPassAccuracy: awayPassAcc,
    homePassesAttempted: match.played ? match.homePassesAttempted : undefined,
    homePassesCompleted: match.played ? match.homePassesCompleted : undefined,
    awayPassesAttempted: match.played ? match.awayPassesAttempted : undefined,
    awayPassesCompleted: match.played ? match.awayPassesCompleted : undefined,
    homeSaves: match.played
      ? (match.homeSaves ?? Math.max(0, awayShotsOT - match.awayGoals))
      : 0,
    awaySaves: match.played
      ? (match.awaySaves ?? Math.max(0, homeShotsOT - match.homeGoals))
      : 0,
    homeOffsides: match.played ? (match.homeOffsides ?? 0) : 0,
    awayOffsides: match.played ? (match.awayOffsides ?? 0) : 0,
    homeBigChances: match.played
      ? (match.homeBigChances ?? Math.max(1, match.homeGoals))
      : 0,
    awayBigChances: match.played
      ? (match.awayBigChances ?? Math.max(1, match.awayGoals))
      : 0,
    homeDribbles: match.played ? (match.homeDribbles ?? 0) : 0,
    awayDribbles: match.played ? (match.awayDribbles ?? 0) : 0,
    homeTackles: match.played ? (match.homeTackles ?? 0) : 0,
    awayTackles: match.played ? (match.awayTackles ?? 0) : 0,
    events: fallbackEvents,
    motmPlayerId: match.motmPlayerId,
    playerRatings: match.played ? match.playerRatings : undefined,
    playerStats: match.played ? match.playerStats : undefined,
  };
}
