import { Club, Fixture, LeagueId, LiveMatchOverridePayload, MatchEvent } from './types';
import { calculateStandings, simulateMatchFixture, simulatePenaltyShootoutSeries } from './rules';

export type DomesticCupRound = 'PLAY_IN' | 'QF' | 'SF' | 'FINAL' | 'COMPLETED';

export interface DomesticCupMeta {
  cupId: string;
  leagueId: LeagueId;
  name: string;
  shortName: string;
  country: string;
  venueFinal: string;
  accentColor: string;
}

export interface DomesticSuperCupMeta {
  superCupId: string;
  leagueId: LeagueId;
  name: string;
  country: string;
  venue: string;
  accentColor: string;
  defaultHomeClubId: string;
  defaultAwayClubId: string;
  prizeMillion: number;
}

export const DOMESTIC_SUPER_CUP_META: Record<LeagueId, DomesticSuperCupMeta> = {
  LA_LIGA: {
    superCupId: 'supercopa-espana',
    leagueId: 'LA_LIGA',
    name: 'Supercopa de España',
    country: 'Spanyol',
    venue: 'Santiago Bernabéu & Vicente Calderón, Madrid',
    accentColor: '#FACC15',
    defaultHomeClubId: 'atletico',
    defaultAwayClubId: 'realmadrid',
    prizeMillion: 3.5,
  },
  PREMIER_LEAGUE: {
    superCupId: 'fa-community-shield',
    leagueId: 'PREMIER_LEAGUE',
    name: 'FA Community Shield',
    country: 'Inggris',
    venue: 'Wembley Stadium, London',
    accentColor: '#F43F5E',
    defaultHomeClubId: 'mancity',
    defaultAwayClubId: 'arsenal',
    prizeMillion: 3.5,
  },
  SERIE_A: {
    superCupId: 'supercoppa-italiana',
    leagueId: 'SERIE_A',
    name: 'Supercoppa Italiana',
    country: 'Italia',
    venue: 'Jassim Bin Hamad Stadium / Stadio Olimpico',
    accentColor: '#10B981',
    defaultHomeClubId: 'juventus',
    defaultAwayClubId: 'napoli',
    prizeMillion: 3.5,
  },
  BUNDESLIGA: {
    superCupId: 'dfl-supercup',
    leagueId: 'BUNDESLIGA',
    name: 'DFL-Supercup',
    country: 'Jerman',
    venue: 'Signal Iduna Park, Dortmund',
    accentColor: '#F59E0B',
    defaultHomeClubId: 'bayern',
    defaultAwayClubId: 'dortmund',
    prizeMillion: 3.5,
  },
  EURO_ELITE: {
    superCupId: 'trophee-des-champions',
    leagueId: 'EURO_ELITE',
    name: 'Trophée des Champions',
    country: 'Prancis',
    venue: 'Parc des Princes, Paris',
    accentColor: '#38BDF8',
    defaultHomeClubId: 'psg',
    defaultAwayClubId: 'monaco',
    prizeMillion: 3.5,
  },
  PRIMEIRA_LIGA: {
    superCupId: 'supertaca-candido-de-oliveira',
    leagueId: 'PRIMEIRA_LIGA',
    name: 'Supertaça Cândido de Oliveira',
    country: 'Portugal',
    venue: 'Estádio Municipal de Aveiro',
    accentColor: '#059669',
    defaultHomeClubId: 'benfica',
    defaultAwayClubId: 'porto',
    prizeMillion: 3.5,
  },
  EREDIVISIE: {
    superCupId: 'johan-cruijff-schaal',
    leagueId: 'EREDIVISIE',
    name: 'Johan Cruijff Schaal',
    country: 'Belanda',
    venue: 'Amsterdam ArenA, Amsterdam',
    accentColor: '#F97316',
    defaultHomeClubId: 'ajax',
    defaultAwayClubId: 'psv',
    prizeMillion: 3.5,
  },
  SUPER_LIG: {
    superCupId: 'tff-super-kupa',
    leagueId: 'SUPER_LIG',
    name: 'TFF Süper Kupa',
    country: 'Turki',
    venue: 'Manisa 19 Mayıs Stadium',
    accentColor: '#E11D48',
    defaultHomeClubId: 'fenerbahce',
    defaultAwayClubId: 'galatasaray',
    prizeMillion: 3.5,
  },
};

export const UEFA_SUPER_CUP_META = {
  superCupId: 'uefa-supercup',
  name: 'UEFA Super Cup',
  venue: 'Cardiff City Stadium, Wales',
  accentColor: '#38BDF8',
  defaultHomeClubId: 'realmadrid',
  defaultAwayClubId: 'sevilla',
  prizeMillion: 5.0,
};

export interface DomesticSuperCupTie {
  id: string;
  name: string;
  venue: string;
  accentColor: string;
  homeQualificationLabel: string;
  awayQualificationLabel: string;
  prizeMillion: number;
  match: DomesticCupMatch;
  championClubId: string | null;
  isUefaSuperCup?: boolean;
}

export interface PreviousSeasonSuperCupContext {
  previousFixtures?: Fixture[];
  previousDomesticCups?: DomesticCupCompetition[];
}

export const DOMESTIC_CUP_META: Record<LeagueId, DomesticCupMeta> = {
  LA_LIGA: {
    cupId: 'copa-del-rey',
    leagueId: 'LA_LIGA',
    name: 'Copa del Rey',
    shortName: 'Copa del Rey',
    country: 'Spanyol',
    venueFinal: 'Camp Nou, Barcelona',
    accentColor: '#FACC15',
  },
  PREMIER_LEAGUE: {
    cupId: 'fa-cup',
    leagueId: 'PREMIER_LEAGUE',
    name: 'The FA Cup',
    shortName: 'FA Cup',
    country: 'Inggris',
    venueFinal: 'Wembley Stadium, London',
    accentColor: '#F43F5E',
  },
  SERIE_A: {
    cupId: 'coppa-italia',
    leagueId: 'SERIE_A',
    name: 'Coppa Italia',
    shortName: 'Coppa Italia',
    country: 'Italia',
    venueFinal: 'Stadio Olimpico, Roma',
    accentColor: '#10B981',
  },
  BUNDESLIGA: {
    cupId: 'dfb-pokal',
    leagueId: 'BUNDESLIGA',
    name: 'DFB-Pokal',
    shortName: 'DFB-Pokal',
    country: 'Jerman',
    venueFinal: 'Olympiastadion, Berlin',
    accentColor: '#F59E0B',
  },
  EURO_ELITE: {
    cupId: 'coupe-de-france',
    leagueId: 'EURO_ELITE',
    name: 'Coupe de France',
    shortName: 'Coupe de France',
    country: 'Prancis',
    venueFinal: 'Stade de France, Saint-Denis',
    accentColor: '#38BDF8',
  },
  PRIMEIRA_LIGA: {
    cupId: 'taca-de-portugal',
    leagueId: 'PRIMEIRA_LIGA',
    name: 'Taça de Portugal',
    shortName: 'Taça de Portugal',
    country: 'Portugal',
    venueFinal: 'Estádio Nacional do Jamor, Oeiras',
    accentColor: '#059669',
  },
  EREDIVISIE: {
    cupId: 'knvb-beker',
    leagueId: 'EREDIVISIE',
    name: 'KNVB Beker',
    shortName: 'KNVB Beker',
    country: 'Belanda',
    venueFinal: 'De Kuip, Rotterdam',
    accentColor: '#F97316',
  },
  SUPER_LIG: {
    cupId: 'turkiye-kupasi',
    leagueId: 'SUPER_LIG',
    name: 'Türkiye Kupası',
    shortName: 'Türkiye Kupası',
    country: 'Turki',
    venueFinal: 'Bursa Atatürk Stadium, Bursa',
    accentColor: '#E11D48',
  },
};

export interface DomesticCupMatch {
  id: string;
  cupId: string;
  leagueId: LeagueId;
  round: Exclude<DomesticCupRound, 'COMPLETED'>;
  roundLabel: string;
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  winnerClubId?: string;
  penaltyNote?: string;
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
  events: MatchEvent[];
}

export interface DomesticCupCompetition {
  cupId: string;
  leagueId: LeagueId;
  name: string;
  country: string;
  venueFinal: string;
  accentColor: string;
  currentRound: DomesticCupRound;
  byeClubIds: string[]; // Top 6 seeded clubs waiting in QF
  matches: DomesticCupMatch[];
  championClubId: string | null;
  superCup?: DomesticSuperCupTie;
  uefaSuperCup?: DomesticSuperCupTie;
}

export function isSuperCupMatch(match: DomesticCupMatch): boolean {
  return match.id.includes('-supercup-');
}

export function getDomesticCupRoundLabel(round: DomesticCupRound): string {
  switch (round) {
    case 'PLAY_IN':
      return 'Babak Penyisihan';
    case 'QF':
      return 'Perempat Final';
    case 'SF':
      return 'Semifinal';
    case 'FINAL':
      return 'Grand Final';
    case 'COMPLETED':
      return 'Selesai';
  }
}

function seededShuffle<T>(items: T[], seed: number): T[] {
  const arr = [...items];
  let s = Math.abs(seed) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 48271) % 2147483647;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function buildDomesticSuperCupTie(
  leagueId: LeagueId,
  cupId: string,
  leagueClubs: Club[],
  previousSeasonContext?: PreviousSeasonSuperCupContext
): DomesticSuperCupTie | undefined {
  if (leagueClubs.length < 2) return undefined;
  const scMeta = DOMESTIC_SUPER_CUP_META[leagueId];

  let homeClubId = '';
  let awayClubId = '';
  let homeQualificationLabel = 'Juara Liga';
  let awayQualificationLabel = 'Juara Piala Domestik';

  const prevFixtures = previousSeasonContext?.previousFixtures;
  const prevCups = previousSeasonContext?.previousDomesticCups;

  if (prevFixtures && prevFixtures.length > 0) {
    const leagueFixtures = prevFixtures.filter(
      (f) => f.competition === leagueId
    );
    const standings = calculateStandings(leagueClubs, leagueFixtures);
    const leagueChampId = standings[0]?.clubId || leagueClubs[0].id;
    const leagueRunnerUpId =
      standings.find((row) => row.clubId !== leagueChampId)?.clubId ||
      leagueClubs.find((c) => c.id !== leagueChampId)?.id ||
      leagueClubs[1].id;

    const prevCup = prevCups?.find((c) => c.leagueId === leagueId);
    const cupChampId = prevCup?.championClubId;

    homeClubId = leagueChampId;
    homeQualificationLabel = 'Juara Liga';

    if (
      cupChampId &&
      cupChampId !== leagueChampId &&
      leagueClubs.some((c) => c.id === cupChampId)
    ) {
      awayClubId = cupChampId;
      awayQualificationLabel = `Juara ${DOMESTIC_CUP_META[leagueId].shortName}`;
    } else {
      awayClubId = leagueRunnerUpId;
      awayQualificationLabel =
        cupChampId === leagueChampId
          ? 'Runner-Up Liga (Double Winner)'
          : 'Runner-Up Liga';
    }
  } else {
    const defaultHome = leagueClubs.find((c) => c.id === scMeta.defaultHomeClubId);
    const defaultAway = leagueClubs.find(
      (c) => c.id === scMeta.defaultAwayClubId && c.id !== defaultHome?.id
    );
    homeClubId = defaultHome?.id || leagueClubs[0].id;
    awayClubId =
      defaultAway?.id ||
      leagueClubs.find((c) => c.id !== homeClubId)?.id ||
      leagueClubs[1].id;
    homeQualificationLabel = 'Juara Liga';
    awayQualificationLabel = `Juara ${DOMESTIC_CUP_META[leagueId].shortName}`;
  }

  return {
    id: scMeta.superCupId,
    name: scMeta.name,
    venue: scMeta.venue,
    accentColor: scMeta.accentColor,
    homeQualificationLabel,
    awayQualificationLabel,
    prizeMillion: scMeta.prizeMillion,
    championClubId: null,
    match: {
      id: `${scMeta.superCupId}-supercup-final`,
      cupId,
      leagueId,
      round: 'FINAL',
      roundLabel: `${scMeta.name} · Piala Super`,
      homeClubId,
      awayClubId,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    },
  };
}

function buildUefaSuperCupTie(
  clubs: Club[],
  hostCupId: string,
  hostLeagueId: LeagueId,
  previousSeasonContext?: PreviousSeasonSuperCupContext
): DomesticSuperCupTie | undefined {
  if (clubs.length < 2) return undefined;
  const sortedClubs = [...clubs].sort(
    (a, b) => b.reputation2015 - a.reputation2015
  );

  let homeClubId = '';
  let awayClubId = '';
  let homeQualificationLabel = 'Juara UEFA Champions League';
  let awayQualificationLabel = 'Juara Kompetisi Eropa';

  const prevFixtures = previousSeasonContext?.previousFixtures;
  const prevCups = previousSeasonContext?.previousDomesticCups;

  if (prevFixtures && prevFixtures.length > 0) {
    const uclFinal = prevFixtures.find(
      (f) => f.competition === 'UCL_FINAL' && f.played
    );
    let uclWinnerId = '';
    let uclRunnerUpId = '';
    if (uclFinal) {
      if (uclFinal.homeGoals >= uclFinal.awayGoals) {
        uclWinnerId = uclFinal.homeClubId;
        uclRunnerUpId = uclFinal.awayClubId;
      } else {
        uclWinnerId = uclFinal.awayClubId;
        uclRunnerUpId = uclFinal.homeClubId;
      }
    }

    homeClubId =
      clubs.find((c) => c.id === uclWinnerId)?.id || sortedClubs[0].id;

    // Pick best domestic cup champion from across Europe (excluding the UCL winner) as continental challenger
    const cupWinners = (prevCups || [])
      .map((c) => c.championClubId)
      .filter((cid): cid is string => Boolean(cid) && cid !== homeClubId)
      .map((cid) => clubs.find((c) => c.id === cid))
      .filter((c): c is Club => Boolean(c))
      .sort((a, b) => b.reputation2015 - a.reputation2015);

    if (cupWinners.length > 0) {
      awayClubId = cupWinners[0].id;
      awayQualificationLabel = 'Juara Piala Eropa / Domestik Terbaik';
    } else if (
      uclRunnerUpId &&
      uclRunnerUpId !== homeClubId &&
      clubs.some((c) => c.id === uclRunnerUpId)
    ) {
      awayClubId = uclRunnerUpId;
      awayQualificationLabel = 'Finalis Kompetisi Eropa';
    } else {
      awayClubId =
        sortedClubs.find((c) => c.id !== homeClubId)?.id || sortedClubs[1].id;
    }
  } else {
    const defaultHome = clubs.find(
      (c) => c.id === UEFA_SUPER_CUP_META.defaultHomeClubId
    );
    const defaultAway = clubs.find(
      (c) =>
        c.id === UEFA_SUPER_CUP_META.defaultAwayClubId &&
        c.id !== defaultHome?.id
    );
    homeClubId = defaultHome?.id || sortedClubs[0].id;
    awayClubId =
      defaultAway?.id ||
      sortedClubs.find((c) => c.id !== homeClubId)?.id ||
      sortedClubs[1].id;
  }

  return {
    id: UEFA_SUPER_CUP_META.superCupId,
    name: UEFA_SUPER_CUP_META.name,
    venue: UEFA_SUPER_CUP_META.venue,
    accentColor: UEFA_SUPER_CUP_META.accentColor,
    homeQualificationLabel,
    awayQualificationLabel,
    prizeMillion: UEFA_SUPER_CUP_META.prizeMillion,
    championClubId: null,
    isUefaSuperCup: true,
    match: {
      id: `${UEFA_SUPER_CUP_META.superCupId}-supercup-final`,
      cupId: hostCupId,
      leagueId: hostLeagueId,
      round: 'FINAL',
      roundLabel: 'UEFA Super Cup · Piala Super Eropa',
      homeClubId,
      awayClubId,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    },
  };
}

export function createInitialDomesticCups(
  clubs: Club[],
  seed = 20140915,
  previousSeasonContext?: PreviousSeasonSuperCupContext
): DomesticCupCompetition[] {
  const leagues: LeagueId[] = [
    'LA_LIGA',
    'PREMIER_LEAGUE',
    'SERIE_A',
    'BUNDESLIGA',
    'EURO_ELITE',
    'PRIMEIRA_LIGA',
    'EREDIVISIE',
    'SUPER_LIG',
  ];

  return leagues.map((leagueId, idx) => {
    const meta = DOMESTIC_CUP_META[leagueId];
    const leagueClubs = clubs
      .filter((c) => c.leagueId === leagueId)
      .sort((a, b) => b.reputation2015 - a.reputation2015);

    const top6 = leagueClubs.slice(0, 6).map((c) => c.id);
    const playInPool = seededShuffle(leagueClubs.slice(6, 10), seed + idx * 97);

    const matches: DomesticCupMatch[] = [];
    if (playInPool.length >= 4) {
      matches.push(
        {
          id: `${meta.cupId}-pi-1`,
          cupId: meta.cupId,
          leagueId,
          round: 'PLAY_IN',
          roundLabel: 'Babak Penyisihan',
          homeClubId: playInPool[0].id,
          awayClubId: playInPool[3].id,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
        },
        {
          id: `${meta.cupId}-pi-2`,
          cupId: meta.cupId,
          leagueId,
          round: 'PLAY_IN',
          roundLabel: 'Babak Penyisihan',
          homeClubId: playInPool[1].id,
          awayClubId: playInPool[2].id,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
        }
      );
    }

    const superCup = buildDomesticSuperCupTie(
      leagueId,
      meta.cupId,
      leagueClubs,
      previousSeasonContext
    );

    const uefaSuperCup =
      idx === 0
        ? buildUefaSuperCupTie(
            clubs,
            meta.cupId,
            leagueId,
            previousSeasonContext
          )
        : undefined;

    return {
      cupId: meta.cupId,
      leagueId,
      name: meta.name,
      country: meta.country,
      venueFinal: meta.venueFinal,
      accentColor: meta.accentColor,
      currentRound: 'PLAY_IN',
      byeClubIds: top6,
      matches,
      championClubId: null,
      superCup,
      uefaSuperCup,
    };
  });
}

export function findUserActiveDomesticCupMatch(
  cups: DomesticCupCompetition[],
  userClubId: string
): { cup: DomesticCupCompetition; match: DomesticCupMatch } | null {
  // 1. Check UEFA Super Cup curtain-raiser (Week 1)
  for (const cup of cups) {
    const uefaMatch = cup.uefaSuperCup?.match;
    if (
      uefaMatch &&
      !uefaMatch.played &&
      (uefaMatch.homeClubId === userClubId || uefaMatch.awayClubId === userClubId)
    ) {
      return { cup, match: uefaMatch };
    }
  }

  // 2. Check Domestic Super Cup curtain-raiser (Week 1)
  for (const cup of cups) {
    const scMatch = cup.superCup?.match;
    if (
      scMatch &&
      !scMatch.played &&
      (scMatch.homeClubId === userClubId || scMatch.awayClubId === userClubId)
    ) {
      return { cup, match: scMatch };
    }
  }

  // 3. Check Main Domestic Cup Knockout Rounds
  for (const cup of cups) {
    if (cup.currentRound === 'COMPLETED') continue;
    const match = cup.matches.find(
      (m) =>
        m.round === cup.currentRound &&
        !m.played &&
        (m.homeClubId === userClubId || m.awayClubId === userClubId)
    );
    if (match) {
      return { cup, match };
    }
  }
  return null;
}

export function cupMatchToFixture(
  match: DomesticCupMatch,
  cup: DomesticCupCompetition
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

  const isSuper = isSuperCupMatch(match);
  const roundWeek = isSuper
    ? 1
    : match.round === 'PLAY_IN'
      ? 1
      : match.round === 'QF'
        ? 2
        : match.round === 'SF'
          ? 3
          : 4;

  return {
    id: match.id,
    calendarWeek: roundWeek,
    matchday: roundWeek,
    competition: 'DOMESTIC_CUP',
    stageLabel: isSuper ? match.roundLabel : `${cup.name} · ${match.roundLabel}`,
    homeClubId: match.homeClubId,
    awayClubId: match.awayClubId,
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
    homePassAccuracy: match.played ? (match.homePassAccuracy ?? 82) : 82,
    awayPassAccuracy: match.played ? (match.awayPassAccuracy ?? 82) : 82,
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
    events: match.events || [],
    motmPlayerId: match.motmPlayerId,
  };
}

function resolveKnockoutMatchResult(
  match: DomesticCupMatch,
  cup: DomesticCupCompetition,
  clubs: Club[],
  seed: number,
  liveOverride?: LiveMatchOverridePayload & { matchId: string }
): DomesticCupMatch {
  if (match.played) return match;

  const homeClub = clubs.find((c) => c.id === match.homeClubId);
  const awayClub = clubs.find((c) => c.id === match.awayClubId);

  if (liveOverride && liveOverride.matchId === match.id) {
    let h = liveOverride.homeGoals;
    let a = liveOverride.awayGoals;
    let penNote: string | undefined;
    if (h === a && homeClub && awayClub) {
      let s = Math.abs(seed || 101) % 2147483647;
      if (s === 0) s = 101;
      const rng = () => {
        s = (s * 48271) % 2147483647;
        return (s - 1) / 2147483646;
      };
      const penSeries = simulatePenaltyShootoutSeries(homeClub, awayClub, rng);
      if (penSeries.winner === 'HOME') {
        h += 1;
      } else {
        a += 1;
      }
      penNote = penSeries.summaryNote;
    } else if (h === a) {
      h += 1;
      penNote = 'Menang Adu Penalti (5-4)';
    }
    const sim =
      homeClub && awayClub
        ? simulateMatchFixture(
            cupMatchToFixture(match, cup),
            homeClub,
            awayClub,
            seed,
            { ...liveOverride, homeGoals: h, awayGoals: a }
          )
        : null;
    const fx = sim?.updatedFixture;
    return {
      ...match,
      played: true,
      homeGoals: h,
      awayGoals: a,
      winnerClubId: h > a ? match.homeClubId : match.awayClubId,
      penaltyNote: penNote,
      homeXg: fx?.homeXg ?? liveOverride.homeXg,
      awayXg: fx?.awayXg ?? liveOverride.awayXg,
      homePossession: fx?.homePossession ?? liveOverride.homePossession ?? 50,
      awayPossession: fx?.awayPossession ?? (100 - (liveOverride.homePossession ?? 50)),
      homeShots: fx?.homeShots ?? liveOverride.homeShots,
      awayShots: fx?.awayShots ?? liveOverride.awayShots,
      homeShotsOnTarget: fx?.homeShotsOnTarget ?? liveOverride.homeShotsOnTarget,
      awayShotsOnTarget: fx?.awayShotsOnTarget ?? liveOverride.awayShotsOnTarget,
      homePassAccuracy: fx?.homePassAccuracy ?? liveOverride.homePassAccuracy,
      awayPassAccuracy: fx?.awayPassAccuracy ?? liveOverride.awayPassAccuracy,
      homePassesAttempted: fx?.homePassesAttempted ?? liveOverride.homePassesAttempted,
      homePassesCompleted: fx?.homePassesCompleted ?? liveOverride.homePassesCompleted,
      awayPassesAttempted: fx?.awayPassesAttempted ?? liveOverride.awayPassesAttempted,
      awayPassesCompleted: fx?.awayPassesCompleted ?? liveOverride.awayPassesCompleted,
      homeDribbles: fx?.homeDribbles ?? liveOverride.homeDribbles,
      awayDribbles: fx?.awayDribbles ?? liveOverride.awayDribbles,
      homeTackles: fx?.homeTackles ?? liveOverride.homeTackles,
      awayTackles: fx?.awayTackles ?? liveOverride.awayTackles,
      homeSaves: fx?.homeSaves ?? liveOverride.homeSaves,
      awaySaves: fx?.awaySaves ?? liveOverride.awaySaves,
      homeOffsides: fx?.homeOffsides ?? liveOverride.homeOffsides,
      awayOffsides: fx?.awayOffsides ?? liveOverride.awayOffsides,
      homeBigChances: fx?.homeBigChances ?? liveOverride.homeBigChances,
      awayBigChances: fx?.awayBigChances ?? liveOverride.awayBigChances,
      motmPlayerId: fx?.motmPlayerId,
      events: liveOverride.events,
    };
  }

  if (!homeClub || !awayClub) return match;

  const fx = cupMatchToFixture(match, cup);
  const sim = simulateMatchFixture(fx, homeClub, awayClub, seed);
  let hGoals = sim.updatedFixture.homeGoals;
  let aGoals = sim.updatedFixture.awayGoals;
  let penNote: string | undefined;

  if (
    hGoals !== aGoals &&
    sim.updatedFixture.events.some(
      (e) => e.type === 'GOAL' && e.minute >= 91
    )
  ) {
    penNote = 'Menang di Extra Time (AET)';
  } else if (hGoals === aGoals) {
    let s = Math.abs(seed || 203) % 2147483647;
    if (s === 0) s = 203;
    const rng = () => {
      s = (s * 48271) % 2147483647;
      return (s - 1) / 2147483646;
    };
    const penSeries = simulatePenaltyShootoutSeries(homeClub, awayClub, rng);
    if (penSeries.winner === 'HOME') {
      hGoals += 1;
    } else {
      aGoals += 1;
    }
    penNote = penSeries.summaryNote;
  }

  return {
    ...match,
    played: true,
    homeGoals: hGoals,
    awayGoals: aGoals,
    winnerClubId: hGoals > aGoals ? match.homeClubId : match.awayClubId,
    penaltyNote: penNote,
    homeXg: sim.updatedFixture.homeXg,
    awayXg: sim.updatedFixture.awayXg,
    homePossession: sim.updatedFixture.homePossession,
    awayPossession: sim.updatedFixture.awayPossession,
    homeShots: sim.updatedFixture.homeShots,
    awayShots: sim.updatedFixture.awayShots,
    homeShotsOnTarget: sim.updatedFixture.homeShotsOnTarget,
    awayShotsOnTarget: sim.updatedFixture.awayShotsOnTarget,
    homePassAccuracy: sim.updatedFixture.homePassAccuracy,
    awayPassAccuracy: sim.updatedFixture.awayPassAccuracy,
    homePassesAttempted: sim.updatedFixture.homePassesAttempted,
    homePassesCompleted: sim.updatedFixture.homePassesCompleted,
    awayPassesAttempted: sim.updatedFixture.awayPassesAttempted,
    awayPassesCompleted: sim.updatedFixture.awayPassesCompleted,
    homeDribbles: sim.updatedFixture.homeDribbles,
    awayDribbles: sim.updatedFixture.awayDribbles,
    homeTackles: sim.updatedFixture.homeTackles,
    awayTackles: sim.updatedFixture.awayTackles,
    homeSaves: sim.updatedFixture.homeSaves,
    awaySaves: sim.updatedFixture.awaySaves,
    homeOffsides: sim.updatedFixture.homeOffsides,
    awayOffsides: sim.updatedFixture.awayOffsides,
    homeBigChances: sim.updatedFixture.homeBigChances,
    awayBigChances: sim.updatedFixture.awayBigChances,
    motmPlayerId: sim.updatedFixture.motmPlayerId,
    events: sim.updatedFixture.events,
  };
}

export function simulateNextDomesticCupRound(
  cups: DomesticCupCompetition[],
  clubs: Club[],
  seed = 201501,
  liveOverride?: LiveMatchOverridePayload & { matchId: string },
  targetCupId?: string
): DomesticCupCompetition[] {
  return cups.map((cup, cIdx) => {
    if (targetCupId && cup.cupId !== targetCupId) return cup;
    if (cup.currentRound === 'COMPLETED') return cup;

    const roundNow = cup.currentRound;
    const updatedMatches = cup.matches.map((m, mIdx) => {
      if (m.round !== roundNow || m.played) return m;
      return resolveKnockoutMatchResult(
        m,
        cup,
        clubs,
        seed + cIdx * 313 + mIdx * 41,
        liveOverride
      );
    });

    const roundMatches = updatedMatches.filter((m) => m.round === roundNow);
    const winners = roundMatches
      .map((m) => m.winnerClubId)
      .filter((id): id is string => Boolean(id));

    if (roundNow === 'PLAY_IN') {
      const qfEntrants = seededShuffle(
        [...cup.byeClubIds, ...winners],
        seed + cIdx * 17
      );
      const qfMatches: DomesticCupMatch[] = [];
      for (let i = 0; i + 1 < qfEntrants.length && i < 8; i += 2) {
        qfMatches.push({
          id: `${cup.cupId}-qf-${i / 2 + 1}`,
          cupId: cup.cupId,
          leagueId: cup.leagueId,
          round: 'QF',
          roundLabel: 'Perempat Final',
          homeClubId: qfEntrants[i],
          awayClubId: qfEntrants[i + 1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
        });
      }
      return {
        ...cup,
        currentRound: 'QF',
        matches: [...updatedMatches, ...qfMatches],
      };
    }

    if (roundNow === 'QF') {
      const sfMatches: DomesticCupMatch[] = [];
      for (let i = 0; i + 1 < winners.length; i += 2) {
        sfMatches.push({
          id: `${cup.cupId}-sf-${i / 2 + 1}`,
          cupId: cup.cupId,
          leagueId: cup.leagueId,
          round: 'SF',
          roundLabel: 'Semifinal',
          homeClubId: winners[i],
          awayClubId: winners[i + 1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
        });
      }
      return {
        ...cup,
        currentRound: 'SF',
        matches: [...updatedMatches, ...sfMatches],
      };
    }

    if (roundNow === 'SF') {
      const finalMatches: DomesticCupMatch[] =
        winners.length >= 2
          ? [
              {
                id: `${cup.cupId}-final`,
                cupId: cup.cupId,
                leagueId: cup.leagueId,
                round: 'FINAL',
                roundLabel: 'Grand Final',
                homeClubId: winners[0],
                awayClubId: winners[1],
                played: false,
                homeGoals: 0,
                awayGoals: 0,
                events: [],
              },
            ]
          : [];
      return {
        ...cup,
        currentRound: 'FINAL',
        matches: [...updatedMatches, ...finalMatches],
      };
    }

    // FINAL completed
    const championClubId = winners[0] || null;
    return {
      ...cup,
      currentRound: 'COMPLETED',
      matches: updatedMatches,
      championClubId,
    };
  });
}

export function getDomesticCupRoundWeekMilestone(
  round: Exclude<DomesticCupRound, 'COMPLETED'>,
  match?: DomesticCupMatch
): number {
  if (match && isSuperCupMatch(match)) {
    return 1;
  }
  switch (round) {
    case 'PLAY_IN':
      return 2;
    case 'QF':
      return 8;
    case 'SF':
      return 14;
    case 'FINAL':
      return 19;
  }
}

export function isDomesticCupRoundPlayableAtWeek(
  round: Exclude<DomesticCupRound, 'COMPLETED'>,
  currentSeasonWeek: number,
  match?: DomesticCupMatch
): boolean {
  if (match && isSuperCupMatch(match)) {
    return currentSeasonWeek >= 1;
  }
  switch (round) {
    case 'PLAY_IN':
      return currentSeasonWeek >= 1;
    case 'QF':
      return currentSeasonWeek >= 8;
    case 'SF':
      return currentSeasonWeek >= 14;
    case 'FINAL':
      return currentSeasonWeek >= 19;
  }
}

/**
 * Advances Domestic Cups realistically alongside the 20-week season calendar.
 * - Top-6 BYE clubs never need a manual "Simulasi Babak Penyisihan" button: PLAY_IN
 *   auto-resolves at Week 2 (or Week 4 if the user's club is playing in PLAY_IN).
 * - Foreign cups and eliminated user cups advance automatically on milestone weeks
 *   (Week 2 -> QF, Week 8 -> SF, Week 14 -> Final, Week 19 -> Champion).
 * - User's active tie stays playable in 2D until its deadline window (QF: W10, SF: W16, Final: W20).
 */
export function syncDomesticCupsWithSeasonWeek(
  cups: DomesticCupCompetition[],
  clubs: Club[],
  completedWeek: number,
  userClubId: string,
  seed = 201501
): DomesticCupCompetition[] {
  return syncDomesticCupsAndClubsWithSeasonWeek(
    cups,
    clubs,
    completedWeek,
    userClubId,
    seed
  ).cups;
}

function applySingleCupMatchToClubs(
  m: DomesticCupMatch,
  cup: DomesticCupCompetition,
  clubs: Club[],
  seed: number,
  liveOverride?: LiveMatchOverridePayload & { matchId: string },
  userClubId?: string,
  winnerPrizeMillion = 0
): Club[] {
  const hClub = clubs.find((c) => c.id === m.homeClubId);
  const aClub = clubs.find((c) => c.id === m.awayClubId);
  if (!hClub || !aClub) return clubs;

  const fx = cupMatchToFixture({ ...m, played: false }, cup);
  const overridePayload: LiveMatchOverridePayload =
    liveOverride && liveOverride.matchId === m.id
      ? {
          ...liveOverride,
          homeGoals: m.homeGoals,
          awayGoals: m.awayGoals,
          events: m.events,
          homePossession: liveOverride.homePossession ?? m.homePossession ?? 50,
          homeShots: liveOverride.homeShots ?? m.homeShots ?? Math.max(m.homeGoals + 2, 4),
          awayShots: liveOverride.awayShots ?? m.awayShots ?? Math.max(m.awayGoals + 2, 4),
          homeShotsOnTarget:
            liveOverride.homeShotsOnTarget ?? m.homeShotsOnTarget ?? Math.max(m.homeGoals + 1, 2),
          awayShotsOnTarget:
            liveOverride.awayShotsOnTarget ?? m.awayShotsOnTarget ?? Math.max(m.awayGoals + 1, 2),
          homeDribbles: liveOverride.homeDribbles ?? m.homeDribbles ?? 6,
          awayDribbles: liveOverride.awayDribbles ?? m.awayDribbles ?? 6,
          homeTackles: liveOverride.homeTackles ?? m.homeTackles ?? 8,
          awayTackles: liveOverride.awayTackles ?? m.awayTackles ?? 8,
        }
      : {
          homeGoals: m.homeGoals,
          awayGoals: m.awayGoals,
          events: m.events,
          homePossession: m.homePossession ?? 50,
          homeShots: m.homeShots ?? Math.max(m.homeGoals + 3, 5),
          awayShots: m.awayShots ?? Math.max(m.awayGoals + 3, 5),
          homeShotsOnTarget: m.homeShotsOnTarget ?? Math.max(m.homeGoals + 1, 2),
          awayShotsOnTarget: m.awayShotsOnTarget ?? Math.max(m.awayGoals + 1, 2),
          homePassAccuracy: m.homePassAccuracy,
          awayPassAccuracy: m.awayPassAccuracy,
          homePassesAttempted: m.homePassesAttempted,
          homePassesCompleted: m.homePassesCompleted,
          awayPassesAttempted: m.awayPassesAttempted,
          awayPassesCompleted: m.awayPassesCompleted,
          homeDribbles: m.homeDribbles ?? 6,
          awayDribbles: m.awayDribbles ?? 6,
          homeTackles: m.homeTackles ?? 8,
          awayTackles: m.awayTackles ?? 8,
          homeSaves: m.homeSaves,
          awaySaves: m.awaySaves,
          homeOffsides: m.homeOffsides,
          awayOffsides: m.awayOffsides,
          homeBigChances: m.homeBigChances,
          awayBigChances: m.awayBigChances,
        };

  const res = simulateMatchFixture(
    fx,
    hClub,
    aClub,
    seed,
    overridePayload,
    userClubId
  );

  return clubs.map((c) => {
    let updatedClub = c;
    if (c.id === hClub.id) {
      updatedClub = { ...updatedClub, players: res.updatedHomePlayers };
    } else if (c.id === aClub.id) {
      updatedClub = { ...updatedClub, players: res.updatedAwayPlayers };
    }
    if (winnerPrizeMillion > 0 && m.winnerClubId && c.id === m.winnerClubId) {
      updatedClub = {
        ...updatedClub,
        budgetMillion: Number((updatedClub.budgetMillion + winnerPrizeMillion).toFixed(1)),
      };
    }
    return updatedClub;
  });
}

function applyCupRoundMatchesToClubs(
  beforeCup: DomesticCupCompetition,
  afterCup: DomesticCupCompetition,
  clubs: Club[],
  seed: number,
  liveOverride?: LiveMatchOverridePayload & { matchId: string },
  userClubId?: string
): Club[] {
  let nextClubs = clubs;
  const newlyPlayed = afterCup.matches.filter((m) => {
    if (!m.played) return false;
    const prev = beforeCup.matches.find((pm) => pm.id === m.id);
    return !prev || !prev.played;
  });

  newlyPlayed.forEach((m, idx) => {
    nextClubs = applySingleCupMatchToClubs(
      m,
      afterCup,
      nextClubs,
      seed + idx * 53,
      liveOverride,
      userClubId,
      0
    );
  });

  return nextClubs;
}

export function resolveLiveDomesticCupMatchWithClubs(
  cups: DomesticCupCompetition[],
  clubs: Club[],
  targetCupId: string,
  seed: number,
  userClubId: string,
  liveOverride?: LiveMatchOverridePayload & { matchId: string }
): { cups: DomesticCupCompetition[]; clubs: Club[] } {
  // Check if liveOverride targets a UEFA Super Cup or Domestic Super Cup match
  if (liveOverride?.matchId) {
    let resolvedSuperCup = false;
    let nextClubs = clubs;
    const nextCups = cups.map((cup, idx) => {
      if (
        cup.uefaSuperCup &&
        !cup.uefaSuperCup.match.played &&
        cup.uefaSuperCup.match.id === liveOverride.matchId
      ) {
        resolvedSuperCup = true;
        const resolvedMatch = resolveKnockoutMatchResult(
          cup.uefaSuperCup.match,
          cup,
          nextClubs,
          seed + idx * 131 + 19,
          liveOverride
        );
        nextClubs = applySingleCupMatchToClubs(
          resolvedMatch,
          cup,
          nextClubs,
          seed + idx * 131 + 19,
          liveOverride,
          userClubId,
          cup.uefaSuperCup.prizeMillion
        );
        return {
          ...cup,
          uefaSuperCup: {
            ...cup.uefaSuperCup,
            match: resolvedMatch,
            championClubId: resolvedMatch.winnerClubId || null,
          },
        };
      }

      if (
        cup.superCup &&
        !cup.superCup.match.played &&
        cup.superCup.match.id === liveOverride.matchId
      ) {
        resolvedSuperCup = true;
        const resolvedMatch = resolveKnockoutMatchResult(
          cup.superCup.match,
          cup,
          nextClubs,
          seed + idx * 131 + 37,
          liveOverride
        );
        nextClubs = applySingleCupMatchToClubs(
          resolvedMatch,
          cup,
          nextClubs,
          seed + idx * 131 + 37,
          liveOverride,
          userClubId,
          cup.superCup.prizeMillion
        );
        return {
          ...cup,
          superCup: {
            ...cup.superCup,
            match: resolvedMatch,
            championClubId: resolvedMatch.winnerClubId || null,
          },
        };
      }

      return cup;
    });

    if (resolvedSuperCup) {
      return { cups: nextCups, clubs: nextClubs };
    }
  }

  const beforeCup = cups.find((c) => c.cupId === targetCupId);
  const nextCups = simulateNextDomesticCupRound(
    cups,
    clubs,
    seed,
    liveOverride,
    targetCupId
  );
  const afterCup = nextCups.find((c) => c.cupId === targetCupId);
  if (!beforeCup || !afterCup) {
    return { cups: nextCups, clubs };
  }
  const nextClubs = applyCupRoundMatchesToClubs(
    beforeCup,
    afterCup,
    clubs,
    seed,
    liveOverride,
    userClubId
  );
  return { cups: nextCups, clubs: nextClubs };
}

export function syncDomesticCupsAndClubsWithSeasonWeek(
  cups: DomesticCupCompetition[],
  clubs: Club[],
  completedWeek: number,
  userClubId: string,
  seed = 201501
): { cups: DomesticCupCompetition[]; clubs: Club[] } {
  let workingCups = cups;
  let workingClubs = clubs;

  // 1. Auto-resolve UEFA Super Cup & 8 Domestic Super Cups (NPC at Week 1; User grace until Week 2)
  workingCups = workingCups.map((cup, idx) => {
    let nextCup = cup;

    if (nextCup.uefaSuperCup && !nextCup.uefaSuperCup.match.played) {
      const m = nextCup.uefaSuperCup.match;
      const involvesUser =
        m.homeClubId === userClubId || m.awayClubId === userClubId;
      const triggerWeek = involvesUser ? 2 : 1;
      if (completedWeek >= triggerWeek) {
        const resolvedMatch = resolveKnockoutMatchResult(
          m,
          nextCup,
          workingClubs,
          seed + completedWeek * 73 + idx * 19 + 7
        );
        workingClubs = applySingleCupMatchToClubs(
          resolvedMatch,
          nextCup,
          workingClubs,
          seed + completedWeek * 73 + idx * 19 + 7,
          undefined,
          userClubId,
          nextCup.uefaSuperCup.prizeMillion
        );
        nextCup = {
          ...nextCup,
          uefaSuperCup: {
            ...nextCup.uefaSuperCup,
            match: resolvedMatch,
            championClubId: resolvedMatch.winnerClubId || null,
          },
        };
      }
    }

    if (nextCup.superCup && !nextCup.superCup.match.played) {
      const m = nextCup.superCup.match;
      const involvesUser =
        m.homeClubId === userClubId || m.awayClubId === userClubId;
      const triggerWeek = involvesUser ? 2 : 1;
      if (completedWeek >= triggerWeek) {
        const resolvedMatch = resolveKnockoutMatchResult(
          m,
          nextCup,
          workingClubs,
          seed + completedWeek * 89 + idx * 23 + 11
        );
        workingClubs = applySingleCupMatchToClubs(
          resolvedMatch,
          nextCup,
          workingClubs,
          seed + completedWeek * 89 + idx * 23 + 11,
          undefined,
          userClubId,
          nextCup.superCup.prizeMillion
        );
        nextCup = {
          ...nextCup,
          superCup: {
            ...nextCup.superCup,
            match: resolvedMatch,
            championClubId: resolvedMatch.winnerClubId || null,
          },
        };
      }
    }

    return nextCup;
  });

  const roundDeadlines: {
    round: Exclude<DomesticCupRound, 'COMPLETED'>;
    defaultWeek: number;
    userGraceWeek: number;
  }[] = [
    { round: 'PLAY_IN', defaultWeek: 2, userGraceWeek: 4 },
    { round: 'QF', defaultWeek: 8, userGraceWeek: 10 },
    { round: 'SF', defaultWeek: 14, userGraceWeek: 16 },
    { round: 'FINAL', defaultWeek: 19, userGraceWeek: 20 },
  ];

  for (const step of roundDeadlines) {
    workingCups = workingCups.map((cup, idx) => {
      if (cup.currentRound !== step.round) return cup;
      const userHasUnplayedMatch = cup.matches.some(
        (m) =>
          m.round === step.round &&
          !m.played &&
          (m.homeClubId === userClubId || m.awayClubId === userClubId)
      );
      const triggerWeek = userHasUnplayedMatch
        ? step.userGraceWeek
        : step.defaultWeek;
      if (completedWeek < triggerWeek) return cup;

      const updatedCup = simulateNextDomesticCupRound(
        [cup],
        workingClubs,
        seed + completedWeek * 97 + idx * 31,
        undefined,
        cup.cupId
      )[0];
      workingClubs = applyCupRoundMatchesToClubs(
        cup,
        updatedCup,
        workingClubs,
        seed + completedWeek * 97 + idx * 31,
        undefined,
        userClubId
      );
      return updatedCup;
    });
  }

  return { cups: workingCups, clubs: workingClubs };
}

