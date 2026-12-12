import {
  ALL_NATIONAL_TEAM_DEFINITIONS,
  buildNationalTeamSquad,
  ConfederationId,
  intlMatchToFixture,
  IntlTournamentType,
  nationalTeamToClub,
} from './nationalTeamsEngine';
import {
  calculateStandings,
  calculateTeamStrength,
  createSeededRng,
  evaluateNpcManagerTactics,
  simulateMatchFixture,
  UCL_GROUPS,
} from './rules';
import {
  Club,
  Fixture,
  LeagueId,
  LiveMatchOverridePayload,
  MatchEvent,
  Player,
  StandingRow,
  TacticalLineupMap,
  TeamTactics,
  UclGroupId,
} from './types';

// ==================== 1. AUTOMATIC DRAW NOTIFICATION SYSTEM ====================
export interface AutoDrawPairItem {
  id: string;
  label: string;
  homeClub: Club;
  awayClub: Club;
  InvolvesUser: boolean;
}

export interface AutoDrawGroupItem {
  group: UclGroupId;
  clubs: Club[];
  involvesUser: boolean;
}

export interface AutoDrawNotification {
  id: string;
  stage: 'UCL_GROUP' | 'UCL_R16' | 'UCL_QF' | 'UCL_SF' | 'UCL_FINAL';
  title: string;
  subtitle: string;
  weekNumber: number;
  userHighlightText: string;
  groups?: AutoDrawGroupItem[];
  pairs?: AutoDrawPairItem[];
}

export function buildUclGroupDrawNotification(
  clubs: Club[],
  userClubId: string,
  seasonLabel = '2014/15'
): AutoDrawNotification {
  const groups: AutoDrawGroupItem[] = UCL_GROUPS.map((grp) => {
    const grpClubs = clubs.filter(
      (c) => c.inChampionsLeague && c.uclGroup === grp
    );
    return {
      group: grp,
      clubs: grpClubs,
      involvesUser: grpClubs.some((c) => c.id === userClubId),
    };
  });

  const userGroup = groups.find((g) => g.involvesUser);
  const userClub = clubs.find((c) => c.id === userClubId);
  const opponents = userGroup
    ? userGroup.clubs
        .filter((c) => c.id !== userClubId)
        .map((c) => c.name)
        .join(', ')
    : '';

  return {
    id: `draw-ucl-group-${seasonLabel}-${Date.now()}`,
    stage: 'UCL_GROUP',
    title: `Hasil Undian Otomatis Fase Grup UCL ${seasonLabel}`,
    subtitle:
      'Undian resmi UEFA Champions League (24 Klub · 6 Grup A–F) telah dilakukan secara otomatis.',
    weekNumber: 1,
    userHighlightText: userGroup
      ? `${userClub?.name} tergabung di Grup ${userGroup.group} bersama ${opponents}.`
      : `${userClub?.name} fokus di kompetisi liga domestik musim ini.`,
    groups,
  };
}

export function buildUclKnockoutDrawNotification(
  stage: 'UCL_R16' | 'UCL_QF' | 'UCL_SF' | 'UCL_FINAL',
  clubs: Club[],
  fixtures: Fixture[],
  userClubId: string,
  weekNumber: number
): AutoDrawNotification {
  const stageFixtures = fixtures.filter((f) => f.competition === stage);
  const pairs: AutoDrawPairItem[] = stageFixtures.map((fix) => {
    const homeClub = clubs.find((c) => c.id === fix.homeClubId) || clubs[0];
    const awayClub = clubs.find((c) => c.id === fix.awayClubId) || clubs[1];
    return {
      id: fix.id,
      label: fix.stageLabel,
      homeClub,
      awayClub,
      InvolvesUser:
        fix.homeClubId === userClubId || fix.awayClubId === userClubId,
    };
  });

  const stageNames: Record<
    'UCL_R16' | 'UCL_QF' | 'UCL_SF' | 'UCL_FINAL',
    string
  > = {
    UCL_R16: 'Babak 16 Besar Liga Champions',
    UCL_QF: 'Perempat Final Liga Champions',
    UCL_SF: 'Semifinal Liga Champions',
    UCL_FINAL: 'Final Liga Champions Berlin',
  };

  const userTie = pairs.find((p) => p.InvolvesUser);
  const userHighlightText = userTie
    ? `Laga Klub Anda: ${userTie.homeClub.name} vs ${userTie.awayClub.name} (${userTie.label})`
    : `Bagan ${stageNames[stage]} resmi terbentuk secara otomatis!`;

  return {
    id: `draw-${stage}-w${weekNumber}`,
    stage,
    title: `Pemberitahuan Undian Otomatis: ${stageNames[stage]}`,
    subtitle: `Hasil pengundian resmi ${stageNames[stage]} telah ditetapkan secara otomatis oleh UEFA.`,
    weekNumber,
    userHighlightText,
    pairs,
  };
}

// ==================== 2. BALLON D'OR & END-OF-SEASON GALA AWARDS ====================
export interface BallonDorNominee {
  rank: number;
  player: Player;
  club: Club;
  points: number;
  voteSharePct: number;
  goals: number;
  assists: number;
  avgRating: number;
  motm: number;
  trophies: string[];
}

export interface SeasonAwardSummary {
  seasonLabel: string;
  ballonDorTop10: BallonDorNominee[];
  goldenBoot: {
    player: Player;
    club: Club;
    goals: number;
    assists: number;
    apps: number;
  };
  goldenPlaymaker: {
    player: Player;
    club: Club;
    assists: number;
    goals: number;
    vision: number;
  };
  yashinTrophy: {
    player: Player;
    club: Club;
    cleanSheets: number;
    avgRating: number;
  };
  kopaTrophy: {
    player: Player;
    club: Club;
    age: number;
    goals: number;
    assists: number;
    points: number;
  };
  managerOfTheYear: {
    managerName: string;
    club: Club;
    honors: string[];
  };
  worldXI: {
    role: string;
    player: Player;
    club: Club;
    score: number;
  }[];
  leagueChampions: {
    leagueId: LeagueId;
    club: Club;
    points: number;
    gf: number;
  }[];
  uclChampion: Club | null;
}

export function calculateBallonDorAndSeasonAwards(
  clubs: Club[],
  fixtures: Fixture[],
  seasonLabel = '2014/15'
): SeasonAwardSummary {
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

  // Determine League Champions
  const leagueChampions: {
    leagueId: LeagueId;
    club: Club;
    points: number;
    gf: number;
  }[] = [];
  const leagueChampionClubIds = new Set<string>();

  for (const lid of leagues) {
    const lClubs = clubs.filter((c) => c.leagueId === lid);
    const lFixes = fixtures.filter((f) => f.competition === lid);
    const table = calculateStandings(lClubs, lFixes);
    const topRow = table[0];
    if (topRow) {
      const champClub =
        clubs.find((c) => c.id === topRow.clubId) || lClubs[0];
      leagueChampions.push({
        leagueId: lid,
        club: champClub,
        points: topRow.points,
        gf: topRow.gf,
      });
      leagueChampionClubIds.add(champClub.id);
    }
  }

  // Determine UCL Champion
  const uclFinal = fixtures.find(
    (f) => f.competition === 'UCL_FINAL' && f.played
  );
  let uclChampion: Club | null = null;
  if (uclFinal) {
    const winnerId =
      uclFinal.homeGoals >= uclFinal.awayGoals
        ? uclFinal.homeClubId
        : uclFinal.awayClubId;
    uclChampion = clubs.find((c) => c.id === winnerId) || null;
  }

  // Score every player for Ballon d'Or
  const rawNominees: {
    player: Player;
    club: Club;
    rawScore: number;
    avgRating: number;
    trophies: string[];
  }[] = [];

  for (const club of clubs) {
    const wonLeague = leagueChampionClubIds.has(club.id);
    const wonUcl = uclChampion?.id === club.id;

    for (const player of club.players) {
      const apps = Math.max(1, player.stats.apps);
      const avgRating =
        player.stats.apps > 0
          ? Number((player.stats.ratingSum / apps).toFixed(2))
          : Number((player.overall2015 / 12.2).toFixed(2));

      const trophies: string[] = [];
      if (wonUcl) trophies.push('Juara UCL');
      if (wonLeague) trophies.push('Juara Liga');

      const goalScore = player.stats.goals * 19;
      const assistScore = player.stats.assists * 13;
      const motmScore = player.stats.manOfTheMatch * 16;
      const cleanSheetScore =
        player.position === 'GK'
          ? player.stats.cleanSheets * 14
          : ['CB', 'LB', 'RB'].includes(player.position)
          ? player.stats.cleanSheets * 6
          : 0;
      const ratingScore = (avgRating - 6.5) * 42;
      const ovrBase = (player.overall2015 - 75) * 8.5;
      const trophyBonus = (wonUcl ? 48 : 0) + (wonLeague ? 28 : 0);

      const rawScore = Math.max(
        25,
        Math.round(
          ovrBase +
            goalScore +
            assistScore +
            motmScore +
            cleanSheetScore +
            ratingScore +
            trophyBonus
        )
      );

      rawNominees.push({
        player,
        club,
        rawScore,
        avgRating,
        trophies,
      });
    }
  }

  rawNominees.sort(
    (a, b) =>
      b.rawScore - a.rawScore ||
      b.player.stats.goals - a.player.stats.goals ||
      b.player.overall2015 - a.player.overall2015
  );

  const top10Slice = rawNominees.slice(0, 10);
  const top10TotalScore = Math.max(
    1,
    top10Slice.reduce((acc, item) => acc + item.rawScore, 0)
  );

  const ballonDorTop10: BallonDorNominee[] = top10Slice.map((item, idx) => ({
    rank: idx + 1,
    player: item.player,
    club: item.club,
    points: item.rawScore,
    voteSharePct: Number(((item.rawScore / top10TotalScore) * 100).toFixed(1)),
    goals: item.player.stats.goals,
    assists: item.player.stats.assists,
    avgRating: item.avgRating,
    motm: item.player.stats.manOfTheMatch,
    trophies: item.trophies,
  }));

  // Golden Boot (Top Scorer)
  const sortedByGoals = [...rawNominees].sort(
    (a, b) =>
      b.player.stats.goals - a.player.stats.goals ||
      b.player.stats.assists - a.player.stats.assists ||
      b.player.abilities.shooting - a.player.abilities.shooting
  );
  const gbWinner = sortedByGoals[0];

  // Golden Playmaker (Top Assists)
  const sortedByAssists = [...rawNominees].sort(
    (a, b) =>
      b.player.stats.assists - a.player.stats.assists ||
      b.player.abilities.vision - a.player.abilities.vision ||
      b.player.stats.goals - a.player.stats.goals
  );
  const gpWinner = sortedByAssists[0];

  // Yashin Trophy (Best GK)
  const goalkeepers = rawNominees
    .filter((n) => n.player.position === 'GK')
    .sort(
      (a, b) =>
        b.player.stats.cleanSheets - a.player.stats.cleanSheets ||
        b.rawScore - a.rawScore ||
        b.player.overall2015 - a.player.overall2015
    );
  const gkWinner = goalkeepers[0] || rawNominees[0];

  // Kopa Trophy (Best U-23 Player)
  const u23Players = rawNominees
    .filter((n) => n.player.age <= 23)
    .sort(
      (a, b) =>
        b.rawScore - a.rawScore ||
        b.player.overall2015 - a.player.overall2015
    );
  const kopaWinner = u23Players[0] || rawNominees[0];

  // Manager of the Year
  const bestClub =
    uclChampion || leagueChampions[0]?.club || clubs[0];
  const managerHonors: string[] = [];
  if (uclChampion?.id === bestClub.id) {
    managerHonors.push('Juara UEFA Champions League');
  }
  if (leagueChampionClubIds.has(bestClub.id)) {
    managerHonors.push('Juara Liga Domestik');
  }
  if (managerHonors.length === 0) {
    managerHonors.push('Pelatih Terbaik Eropa');
  }

  // FIFPro World XI (1 GK, 4 DEF, 3 MID, 3 FWD)
  const pickTopByPositions = (roles: string[], count: number) =>
    rawNominees
      .filter((n) => roles.includes(n.player.position))
      .slice(0, count);

  const worldXIList = [
    ...pickTopByPositions(['GK'], 1).map((x) => ({
      role: 'GK',
      player: x.player,
      club: x.club,
      score: x.rawScore,
    })),
    ...pickTopByPositions(['LB', 'CB', 'RB'], 4).map((x) => ({
      role: x.player.position,
      player: x.player,
      club: x.club,
      score: x.rawScore,
    })),
    ...pickTopByPositions(['CDM', 'CM', 'CAM'], 3).map((x) => ({
      role: x.player.position,
      player: x.player,
      club: x.club,
      score: x.rawScore,
    })),
    ...pickTopByPositions(['LW', 'RW', 'ST'], 3).map((x) => ({
      role: x.player.position,
      player: x.player,
      club: x.club,
      score: x.rawScore,
    })),
  ];

  return {
    seasonLabel,
    ballonDorTop10,
    goldenBoot: {
      player: gbWinner.player,
      club: gbWinner.club,
      goals: gbWinner.player.stats.goals,
      assists: gbWinner.player.stats.assists,
      apps: gbWinner.player.stats.apps,
    },
    goldenPlaymaker: {
      player: gpWinner.player,
      club: gpWinner.club,
      assists: gpWinner.player.stats.assists,
      goals: gpWinner.player.stats.goals,
      vision: gpWinner.player.abilities.vision,
    },
    yashinTrophy: {
      player: gkWinner.player,
      club: gkWinner.club,
      cleanSheets: gkWinner.player.stats.cleanSheets,
      avgRating: gkWinner.avgRating,
    },
    kopaTrophy: {
      player: kopaWinner.player,
      club: kopaWinner.club,
      age: kopaWinner.player.age,
      goals: kopaWinner.player.stats.goals,
      assists: kopaWinner.player.stats.assists,
      points: kopaWinner.rawScore,
    },
    managerOfTheYear: {
      managerName: bestClub.manager2015,
      club: bestClub,
      honors: managerHonors,
    },
    worldXI: worldXIList,
    leagueChampions,
    uclChampion,
  };
}

// ==================== 3. ALL-TIME GOALS (CLUB & WORLD) + COMPLETE RECORDS ====================

export interface HistoricalBallonDorRecord {
  year: string;
  winnerName: string;
  clubName: string;
  nationality: string;
  goals: number;
  assists: number;
  isLiveSeason?: boolean;
}

export const HISTORICAL_BALLON_DOR_WINNERS: HistoricalBallonDorRecord[] = [
  {
    year: '2014',
    winnerName: 'Cristiano Ronaldo',
    clubName: 'Real Madrid CF',
    nationality: 'POR',
    goals: 61,
    assists: 22,
  },
  {
    year: '2013',
    winnerName: 'Cristiano Ronaldo',
    clubName: 'Real Madrid CF',
    nationality: 'POR',
    goals: 69,
    assists: 17,
  },
  {
    year: '2012',
    winnerName: 'Lionel Messi',
    clubName: 'FC Barcelona',
    nationality: 'ARG',
    goals: 91,
    assists: 24,
  },
  {
    year: '2011',
    winnerName: 'Lionel Messi',
    clubName: 'FC Barcelona',
    nationality: 'ARG',
    goals: 59,
    assists: 36,
  },
  {
    year: '2010',
    winnerName: 'Lionel Messi',
    clubName: 'FC Barcelona',
    nationality: 'ARG',
    goals: 60,
    assists: 17,
  },
  {
    year: '2009',
    winnerName: 'Lionel Messi',
    clubName: 'FC Barcelona',
    nationality: 'ARG',
    goals: 47,
    assists: 14,
  },
  {
    year: '2008',
    winnerName: 'Cristiano Ronaldo',
    clubName: 'Manchester United',
    nationality: 'POR',
    goals: 42,
    assists: 8,
  },
];

// Authentic Career Goals & Club Goals baseline up to early 2014/15 for iconic stars
const ICONIC_CAREER_GOALS_BASELINE: Record<
  string,
  { worldGoals: number; clubGoals: number; worldAssists: number }
> = {
  'Cristiano Ronaldo': { worldGoals: 463, clubGoals: 288, worldAssists: 162 },
  'Lionel Messi': { worldGoals: 432, clubGoals: 388, worldAssists: 174 },
  'Zlatan Ibrahimović': { worldGoals: 392, clubGoals: 106, worldAssists: 142 },
  "Samuel Eto'o": { worldGoals: 364, clubGoals: 32, worldAssists: 108 },
  'Didier Drogba': { worldGoals: 312, clubGoals: 164, worldAssists: 96 },
  'Miroslav Klose': { worldGoals: 304, clubGoals: 54, worldAssists: 92 },
  'Wayne Rooney': { worldGoals: 298, clubGoals: 230, worldAssists: 138 },
  'Robin van Persie': { worldGoals: 274, clubGoals: 58, worldAssists: 98 },
  'Francesco Totti': { worldGoals: 296, clubGoals: 296, worldAssists: 154 },
  'Antonio Di Natale': { worldGoals: 272, clubGoals: 206, worldAssists: 78 },
  'Luca Toni': { worldGoals: 285, clubGoals: 48, worldAssists: 64 },
  'Luis Suárez': { worldGoals: 268, clubGoals: 25, worldAssists: 128 },
  'Sergio Agüero': { worldGoals: 242, clubGoals: 102, worldAssists: 76 },
  'Robert Lewandowski': { worldGoals: 226, clubGoals: 25, worldAssists: 68 },
  'Karim Benzema': { worldGoals: 218, clubGoals: 133, worldAssists: 98 },
  'Edinson Cavani': { worldGoals: 234, clubGoals: 56, worldAssists: 52 },
  'Fernando Torres': { worldGoals: 224, clubGoals: 94, worldAssists: 62 },
  'Arjen Robben': { worldGoals: 204, clubGoals: 105, worldAssists: 126 },
  'Franck Ribéry': { worldGoals: 172, clubGoals: 104, worldAssists: 152 },
  'Thomas Müller': { worldGoals: 168, clubGoals: 120, worldAssists: 106 },
  'Neymar Jr': { worldGoals: 219, clubGoals: 54, worldAssists: 104 },
  'Gareth Bale': { worldGoals: 146, clubGoals: 39, worldAssists: 88 },
  'Carlos Tevez': { worldGoals: 238, clubGoals: 50, worldAssists: 86 },
  'Gonzalo Higuaín': { worldGoals: 212, clubGoals: 53, worldAssists: 66 },
  'Diego Costa': { worldGoals: 158, clubGoals: 21, worldAssists: 44 },
  'Steven Gerrard': { worldGoals: 186, clubGoals: 186, worldAssists: 145 },
  'Frank Lampard': { worldGoals: 258, clubGoals: 8, worldAssists: 132 },
  'Xavi Hernández': { worldGoals: 85, clubGoals: 85, worldAssists: 184 },
  'Andrés Iniesta': { worldGoals: 62, clubGoals: 53, worldAssists: 136 },
};

export function getHistoricalPlayerCareerBase(player: Player): {
  worldGoals: number;
  clubGoals: number;
  worldAssists: number;
} {
  const iconic = ICONIC_CAREER_GOALS_BASELINE[player.name];
  if (iconic) return iconic;

  const yearsActive = Math.max(1, player.age - 18);
  const posGoalFactor =
    player.position === 'ST'
      ? 0.42
      : player.position === 'LW' || player.position === 'RW'
      ? 0.27
      : player.position === 'CAM'
      ? 0.21
      : player.position === 'CM'
      ? 0.11
      : player.position === 'CDM'
      ? 0.06
      : player.position === 'GK'
      ? 0
      : 0.05;

  const posAssistFactor =
    player.position === 'CAM'
      ? 0.32
      : player.position === 'LW' || player.position === 'RW'
      ? 0.26
      : player.position === 'CM'
      ? 0.22
      : player.position === 'ST'
      ? 0.16
      : player.position === 'GK'
      ? 0.01
      : 0.09;

  const skillBonus = Math.max(0.5, (player.overall2015 - 65) / 22);
  const worldGoals = Math.round(yearsActive * 34 * posGoalFactor * skillBonus);
  const clubGoals = Math.max(
    0,
    Math.round(worldGoals * (player.age >= 27 ? 0.56 : 0.72))
  );
  const worldAssists = Math.round(
    yearsActive * 32 * posAssistFactor * skillBonus
  );

  return { worldGoals, clubGoals, worldAssists };
}

export interface CareerHistoryArchive {
  seasonsCompleted: number;
  currentSeasonYear: number; // starts at 2014 -> "2014/15"
  archivedPlayerGoals: Record<string, number>;
  archivedPlayerClubGoals: Record<string, number>;
  archivedPlayerAssists: Record<string, number>;
  archivedPlayerApps: Record<string, number>;
  archivedPlayerCleanSheets: Record<string, number>;
  archivedPlayerMotm: Record<string, number>;
  worldCupPlayerGoals: Record<string, number>;
  clubLeagueTitles: Record<string, number>;
  clubUclTitles: Record<string, number>;
  pastBallonDorWinners: HistoricalBallonDorRecord[];
}

export function createInitialCareerArchive(): CareerHistoryArchive {
  return {
    seasonsCompleted: 0,
    currentSeasonYear: 2014,
    archivedPlayerGoals: {},
    archivedPlayerClubGoals: {},
    archivedPlayerAssists: {},
    archivedPlayerApps: {},
    archivedPlayerCleanSheets: {},
    archivedPlayerMotm: {},
    worldCupPlayerGoals: {},
    clubLeagueTitles: {
      realmadrid: 32,
      barcelona: 22,
      atletico: 10,
      manutd: 20,
      liverpool: 18,
      arsenal: 13,
      chelsea: 4,
      mancity: 4,
      juventus: 30,
      milan: 18,
      inter: 18,
      bayern: 24,
      dortmund: 8,
      psg: 4,
      porto: 27,
      benfica: 33,
      ajax: 33,
    },
    clubUclTitles: {
      realmadrid: 10,
      milan: 7,
      bayern: 5,
      liverpool: 5,
      barcelona: 4,
      ajax: 4,
      inter: 3,
      manutd: 3,
      juventus: 2,
      benfica: 2,
      porto: 2,
      dortmund: 1,
      chelsea: 1,
      marseille: 1,
      psv: 1,
    },
    pastBallonDorWinners: [...HISTORICAL_BALLON_DOR_WINNERS],
  };
}

export function formatSeasonLabel(startYear: number): string {
  const nextShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}/${nextShort}`;
}

export function archiveCompletedSeason(
  archive: CareerHistoryArchive,
  clubs: Club[],
  fixtures: Fixture[]
): CareerHistoryArchive {
  const seasonLabel = formatSeasonLabel(archive.currentSeasonYear);
  const awards = calculateBallonDorAndSeasonAwards(
    clubs,
    fixtures,
    seasonLabel
  );

  const nextGoals = { ...archive.archivedPlayerGoals };
  const nextClubGoals = { ...archive.archivedPlayerClubGoals };
  const nextAssists = { ...archive.archivedPlayerAssists };
  const nextApps = { ...archive.archivedPlayerApps };
  const nextCleanSheets = { ...archive.archivedPlayerCleanSheets };
  const nextMotm = { ...archive.archivedPlayerMotm };

  for (const club of clubs) {
    for (const p of club.players) {
      nextGoals[p.id] = (nextGoals[p.id] || 0) + p.stats.goals;
      nextClubGoals[p.id] = (nextClubGoals[p.id] || 0) + p.stats.goals;
      nextAssists[p.id] = (nextAssists[p.id] || 0) + p.stats.assists;
      nextApps[p.id] = (nextApps[p.id] || 0) + p.stats.apps;
      nextCleanSheets[p.id] =
        (nextCleanSheets[p.id] || 0) + p.stats.cleanSheets;
      nextMotm[p.id] = (nextMotm[p.id] || 0) + p.stats.manOfTheMatch;
    }
  }

  const nextLeagueTitles = { ...archive.clubLeagueTitles };
  for (const lc of awards.leagueChampions) {
    nextLeagueTitles[lc.club.id] = (nextLeagueTitles[lc.club.id] || 0) + 1;
  }

  const nextUclTitles = { ...archive.clubUclTitles };
  if (awards.uclChampion) {
    nextUclTitles[awards.uclChampion.id] =
      (nextUclTitles[awards.uclChampion.id] || 0) + 1;
  }

  const topWinner = awards.ballonDorTop10[0];
  const nextBallonDor: HistoricalBallonDorRecord[] = topWinner
    ? [
        {
          year: seasonLabel,
          winnerName: topWinner.player.name,
          clubName: topWinner.club.name,
          nationality: topWinner.player.nationality,
          goals: topWinner.goals,
          assists: topWinner.assists,
          isLiveSeason: true,
        },
        ...archive.pastBallonDorWinners,
      ]
    : archive.pastBallonDorWinners;

  return {
    seasonsCompleted: archive.seasonsCompleted + 1,
    currentSeasonYear: archive.currentSeasonYear + 1,
    archivedPlayerGoals: nextGoals,
    archivedPlayerClubGoals: nextClubGoals,
    archivedPlayerAssists: nextAssists,
    archivedPlayerApps: nextApps,
    archivedPlayerCleanSheets: nextCleanSheets,
    archivedPlayerMotm: nextMotm,
    worldCupPlayerGoals: { ...archive.worldCupPlayerGoals },
    clubLeagueTitles: nextLeagueTitles,
    clubUclTitles: nextUclTitles,
    pastBallonDorWinners: nextBallonDor,
  };
}

export interface AllTimePlayerGoalRow {
  rank: number;
  player: Player;
  club: Club;
  historicalGoals: number;
  careerClubGameGoals: number;
  worldCupGoals: number;
  totalAllTimeGoals: number;
  totalAllTimeAssists: number;
}

export interface ClubAllTimeSummaryRow {
  club: Club;
  allTimeClubGoals: number;
  currentSeasonGoals: number;
  leagueTitles: number;
  uclTitles: number;
  topScorer: {
    player: Player;
    historicalClubGoals: number;
    gameClubGoals: number;
    totalClubGoals: number;
  };
  topScorersList: {
    rank: number;
    player: Player;
    historicalClubGoals: number;
    gameClubGoals: number;
    totalClubGoals: number;
    totalAssists: number;
  }[];
}

export interface CompleteFootballRecords {
  worldAllTimeScorers: AllTimePlayerGoalRow[];
  clubAllTimeSummaries: ClubAllTimeSummaryRow[];
  biggestWinFixtures: {
    fixture: Fixture;
    homeClub: Club;
    awayClub: Club;
    goalDiff: number;
  }[];
  highestScoringFixtures: {
    fixture: Fixture;
    homeClub: Club;
    awayClub: Club;
    totalGoals: number;
  }[];
  allTimeCleanSheetKeepers: {
    player: Player;
    club: Club;
    totalCleanSheets: number;
  }[];
  allTimeMotmLeaders: {
    player: Player;
    club: Club;
    totalMotm: number;
  }[];
}

export function buildAllTimeRecords(
  clubs: Club[],
  fixtures: Fixture[],
  archive: CareerHistoryArchive
): CompleteFootballRecords {
  const worldRows: Omit<AllTimePlayerGoalRow, 'rank'>[] = [];
  const clubSummaries: ClubAllTimeSummaryRow[] = [];

  for (const club of clubs) {
    let clubSeasonGoals = 0;
    const clubScorersRaw: {
      player: Player;
      historicalClubGoals: number;
      gameClubGoals: number;
      totalClubGoals: number;
      totalAssists: number;
    }[] = [];

    for (const player of club.players) {
      const base = getHistoricalPlayerCareerBase(player);
      const archivedGoals = archive.archivedPlayerGoals[player.id] || 0;
      const archivedClubGoals =
        archive.archivedPlayerClubGoals[player.id] || 0;
      const archivedAssists = archive.archivedPlayerAssists[player.id] || 0;
      const wcGoals = archive.worldCupPlayerGoals[player.id] || 0;

      const careerClubGameGoals = archivedClubGoals + player.stats.goals;
      const totalAllTimeGoals =
        base.worldGoals + archivedGoals + player.stats.goals + wcGoals;
      const totalAllTimeAssists =
        base.worldAssists + archivedAssists + player.stats.assists;

      clubSeasonGoals += player.stats.goals;

      worldRows.push({
        player,
        club,
        historicalGoals: base.worldGoals,
        careerClubGameGoals,
        worldCupGoals: wcGoals,
        totalAllTimeGoals,
        totalAllTimeAssists,
      });

      clubScorersRaw.push({
        player,
        historicalClubGoals: base.clubGoals,
        gameClubGoals: careerClubGameGoals,
        totalClubGoals: base.clubGoals + careerClubGameGoals,
        totalAssists:
          Math.round(base.worldAssists * 0.65) +
          archivedAssists +
          player.stats.assists,
      });
    }

    clubScorersRaw.sort(
      (a, b) =>
        b.totalClubGoals - a.totalClubGoals ||
        b.gameClubGoals - a.gameClubGoals ||
        b.player.overall2015 - a.player.overall2015
    );

    const historicalClubBaseGoals =
      club.reputation2015 * 52 +
      clubScorersRaw.reduce((s, r) => s + r.totalClubGoals, 0);

    clubSummaries.push({
      club,
      allTimeClubGoals: historicalClubBaseGoals,
      currentSeasonGoals: clubSeasonGoals,
      leagueTitles: archive.clubLeagueTitles[club.id] || 0,
      uclTitles: archive.clubUclTitles[club.id] || 0,
      topScorer: clubScorersRaw[0],
      topScorersList: clubScorersRaw.map((item, idx) => ({
        rank: idx + 1,
        ...item,
      })),
    });
  }

  worldRows.sort(
    (a, b) =>
      b.totalAllTimeGoals - a.totalAllTimeGoals ||
      b.careerClubGameGoals - a.careerClubGameGoals ||
      b.player.overall2015 - a.player.overall2015
  );

  const worldAllTimeScorers: AllTimePlayerGoalRow[] = worldRows.map(
    (r, idx) => ({
      rank: idx + 1,
      ...r,
    })
  );

  clubSummaries.sort(
    (a, b) =>
      b.allTimeClubGoals - a.allTimeClubGoals ||
      b.club.reputation2015 - a.club.reputation2015
  );

  const playedFixtures = fixtures.filter((f) => f.played);
  const biggestWinFixtures = playedFixtures
    .map((f) => ({
      fixture: f,
      homeClub: clubs.find((c) => c.id === f.homeClubId) || clubs[0],
      awayClub: clubs.find((c) => c.id === f.awayClubId) || clubs[1],
      goalDiff: Math.abs(f.homeGoals - f.awayGoals),
    }))
    .sort(
      (a, b) =>
        b.goalDiff - a.goalDiff ||
        b.fixture.homeGoals +
          b.fixture.awayGoals -
          (a.fixture.homeGoals + a.fixture.awayGoals)
    )
    .slice(0, 8);

  const highestScoringFixtures = playedFixtures
    .map((f) => ({
      fixture: f,
      homeClub: clubs.find((c) => c.id === f.homeClubId) || clubs[0],
      awayClub: clubs.find((c) => c.id === f.awayClubId) || clubs[1],
      totalGoals: f.homeGoals + f.awayGoals,
    }))
    .sort((a, b) => b.totalGoals - a.totalGoals)
    .slice(0, 8);

  const allTimeCleanSheetKeepers = clubs
    .flatMap((club) =>
      club.players
        .filter((p) => p.position === 'GK')
        .map((player) => {
          const histCleanSheets = Math.round(
            Math.max(1, player.age - 19) *
              14 *
              ((player.overall2015 - 60) / 25)
          );
          const gameCs =
            (archive.archivedPlayerCleanSheets[player.id] || 0) +
            player.stats.cleanSheets;
          return {
            player,
            club,
            totalCleanSheets: histCleanSheets + gameCs,
          };
        })
    )
    .sort((a, b) => b.totalCleanSheets - a.totalCleanSheets)
    .slice(0, 12);

  const allTimeMotmLeaders = clubs
    .flatMap((club) =>
      club.players.map((player) => {
        const histMotm =
          player.name === 'Lionel Messi'
            ? 196
            : player.name === 'Cristiano Ronaldo'
            ? 178
            : player.name === 'Zlatan Ibrahimović'
            ? 118
            : player.name === 'Arjen Robben'
            ? 94
            : Math.round(
                Math.max(1, player.age - 19) *
                  4.5 *
                  Math.max(0.4, (player.overall2015 - 70) / 18)
              );
        const gameMotm =
          (archive.archivedPlayerMotm[player.id] || 0) +
          player.stats.manOfTheMatch;
        return {
          player,
          club,
          totalMotm: histMotm + gameMotm,
        };
      })
    )
    .sort((a, b) => b.totalMotm - a.totalMotm)
    .slice(0, 12);

  return {
    worldAllTimeScorers,
    clubAllTimeSummaries: clubSummaries,
    biggestWinFixtures,
    highestScoringFixtures,
    allTimeCleanSheetKeepers,
    allTimeMotmLeaders,
  };
}

// ==================== 4. COMPLETE INTERNATIONAL & WORLD CUP TOURNAMENT ENGINE (48 NATIONS) ====================
export type WorldCupGroupId = 'A' | 'B' | 'C' | 'D';
export type QualGroupId = 'Q1' | 'Q2' | 'Q3' | 'Q4' | 'Q5' | 'Q6' | 'Q7' | 'Q8';
export type WorldCupStage =
  | 'QUAL_MD1'
  | 'QUAL_MD2'
  | 'QUAL_MD3'
  | 'GROUP_MD1'
  | 'GROUP_MD2'
  | 'GROUP_MD3'
  | 'QUARTER_FINAL'
  | 'SEMI_FINAL'
  | 'FINAL'
  | 'COMPLETED';

export interface NationalTeam {
  id: string;
  code: string;
  name: string;
  confederation: ConfederationId;
  isAff?: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  worldTitles: number;
  overall: number;
  managerName: string;
  stadium: string;
  qualGroup?: QualGroupId;
  qualifiedForFinals?: boolean;
  group?: WorldCupGroupId;
  tactics: TeamTactics;
  lineup: TacticalLineupMap;
  players: Player[];
  starPlayers: {
    id: string;
    name: string;
    position: string;
    overall: number;
    clubName: string;
  }[];
}

export interface WorldCupMatch {
  id: string;
  stage:
    | 'QUALIFIER'
    | 'GROUP'
    | 'QUARTER_FINAL'
    | 'SEMI_FINAL'
    | 'THIRD_PLACE'
    | 'FINAL';
  qualGroup?: QualGroupId;
  group?: WorldCupGroupId;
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
  playerStats?: LiveMatchOverridePayload['playerStats'];
  scorers: {
    teamId: string;
    playerId: string;
    playerName: string;
    minute: number;
  }[];
  events?: MatchEvent[];
}

export interface WorldCupStandingRow {
  teamId: string;
  teamName: string;
  code: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export interface WorldCupState {
  editionLabel: string;
  tournamentType: IntlTournamentType;
  userTeamId: string;
  currentStage: WorldCupStage;
  activeGroups: WorldCupGroupId[];
  activeQualGroups: QualGroupId[];
  teams: NationalTeam[];
  matches: WorldCupMatch[];
  topScorers: Record<
    string,
    {
      playerId: string;
      playerName: string;
      teamCode: string;
      teamName: string;
      goals: number;
    }
  >;
  drawNotification: string | null;
  championTeamId: string | null;
  runnerUpTeamId: string | null;
  thirdPlaceTeamId: string | null;
  pastWorldCupWinners: {
    year: string;
    tournament?: string;
    champion: string;
    runnerUp: string;
    score: string;
  }[];
}

export const HISTORICAL_WORLD_CUP_WINNERS: {
  year: string;
  tournament?: string;
  champion: string;
  runnerUp: string;
  score: string;
}[] = [
  { year: '2014', tournament: 'Piala Dunia', champion: 'Jerman', runnerUp: 'Argentina', score: '1 - 0' },
  { year: '2015', tournament: 'Copa América', champion: 'Cile', runnerUp: 'Argentina', score: '0 - 0 (4-1p)' },
  { year: '2015', tournament: 'Piala Asia AFC', champion: 'Australia', runnerUp: 'Korea Selatan', score: '2 - 1' },
  { year: '2014', tournament: 'Piala AFF', champion: 'Thailand', runnerUp: 'Malaysia', score: '4 - 3' },
  { year: '2012', tournament: 'UEFA Euro', champion: 'Spanyol', runnerUp: 'Italia', score: '4 - 0' },
  { year: '2010', tournament: 'Piala Dunia', champion: 'Spanyol', runnerUp: 'Belanda', score: '1 - 0' },
  { year: '2006', tournament: 'Piala Dunia', champion: 'Italia', runnerUp: 'Prancis', score: '1 - 1 (5-3p)' },
  { year: '2002', tournament: 'Piala Dunia', champion: 'Brasil', runnerUp: 'Jerman', score: '2 - 0' },
];

const QUAL_GROUPS_8: QualGroupId[] = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8'];

function shuffleArray<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function assignTeamsIntoGroups(
  participatingTeams: NationalTeam[],
  groupIds: WorldCupGroupId[],
  rng: () => number
): { updated: Map<string, WorldCupGroupId>; matches: WorldCupMatch[] } {
  const sorted = [...participatingTeams].sort((a, b) => b.overall - a.overall);
  const groupCount = groupIds.length;
  const assigned = new Map<string, WorldCupGroupId>();

  for (let potIdx = 0; potIdx * groupCount < sorted.length; potIdx++) {
    const potSlice = sorted.slice(potIdx * groupCount, (potIdx + 1) * groupCount);
    const shuffledGroups = shuffleArray(groupIds.slice(0, potSlice.length), rng);
    potSlice.forEach((team, idx) => {
      assigned.set(team.id, shuffledGroups[idx]);
    });
  }

  const matches: WorldCupMatch[] = [];
  for (const grp of groupIds) {
    const gTeams = participatingTeams.filter((t) => assigned.get(t.id) === grp);
    if (gTeams.length >= 4) {
      const mdPairs: [number, number][][] = [
        [
          [0, 1],
          [2, 3],
        ],
        [
          [0, 2],
          [1, 3],
        ],
        [
          [3, 0],
          [1, 2],
        ],
      ];
      mdPairs.forEach((pairs, rIdx) => {
        const md = rIdx + 1;
        pairs.forEach(([hIdx, aIdx], mIdx) => {
          matches.push({
            id: `INTL-G${grp}-MD${md}-M${mIdx + 1}`,
            stage: 'GROUP',
            group: grp,
            matchday: md,
            stageLabel: `Grup ${grp} · Matchday ${md}`,
            homeTeamId: gTeams[hIdx].id,
            awayTeamId: gTeams[aIdx].id,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          });
        });
      });
    }
  }

  return { updated: assigned, matches };
}

function buildQualificationZoneMatches(
  teams: NationalTeam[],
  rng: () => number
): {
  qualGroupById: Map<string, QualGroupId>;
  matches: WorldCupMatch[];
} {
  // Organize 48 nations into 8 balanced regional Qualification Zones (6 teams each)
  const uefa = teams.filter((t) => t.confederation === 'UEFA');
  const conmebol = teams.filter((t) => t.confederation === 'CONMEBOL');
  const afc = teams.filter((t) => t.confederation === 'AFC');
  const caf = teams.filter((t) => t.confederation === 'CAF');
  const concacaf = teams.filter((t) => t.confederation === 'CONCACAF');

  const zones: { qid: QualGroupId; label: string; list: NationalTeam[] }[] = [
    { qid: 'Q1', label: 'Zona UEFA 1', list: uefa.slice(0, 6) },
    { qid: 'Q2', label: 'Zona UEFA 2', list: uefa.slice(6, 12) },
    { qid: 'Q3', label: 'Zona UEFA / Afrika', list: [...uefa.slice(12, 16), ...caf.slice(0, 2)] },
    { qid: 'Q4', label: 'Zona CONMEBOL 1', list: [...conmebol.slice(0, 5), ...concacaf.slice(0, 1)] },
    { qid: 'Q5', label: 'Zona CONMEBOL 2', list: [...conmebol.slice(5, 10), ...concacaf.slice(1, 2)] },
    { qid: 'Q6', label: 'Zona AFC / Asia 1', list: afc.slice(0, 6) },
    { qid: 'Q7', label: 'Zona AFC / ASEAN 2', list: afc.slice(6, 12) },
    { qid: 'Q8', label: 'Zona CAF / CONCACAF', list: [...caf.slice(2, 6), ...concacaf.slice(2, 4)] },
  ];

  const qualGroupById = new Map<string, QualGroupId>();
  const matches: WorldCupMatch[] = [];

  for (const zone of zones) {
    const zTeams = shuffleArray(zone.list, rng);
    zTeams.forEach((t) => qualGroupById.set(t.id, zone.qid));
    if (zTeams.length >= 6) {
      // 3 crisp Qualification Matchdays (every team plays 3 seeded matches)
      const mdPairs: [number, number][][] = [
        [
          [0, 5],
          [1, 4],
          [2, 3],
        ],
        [
          [0, 3],
          [1, 5],
          [2, 4],
        ],
        [
          [0, 1],
          [2, 5],
          [3, 4],
        ],
      ];
      mdPairs.forEach((pairs, rIdx) => {
        const md = rIdx + 1;
        pairs.forEach(([hIdx, aIdx], mIdx) => {
          matches.push({
            id: `WC-QUAL-${zone.qid}-MD${md}-M${mIdx + 1}`,
            stage: 'QUALIFIER',
            qualGroup: zone.qid,
            matchday: md,
            stageLabel: `Kualifikasi ${zone.label} · MD ${md}`,
            homeTeamId: zTeams[hIdx].id,
            awayTeamId: zTeams[aIdx].id,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          });
        });
      });
    }
  }

  return { qualGroupById, matches };
}

export function getQualZoneLabel(qid: QualGroupId): string {
  const labels: Record<QualGroupId, string> = {
    Q1: 'Kualifikasi Zona UEFA 1',
    Q2: 'Kualifikasi Zona UEFA 2',
    Q3: 'Kualifikasi Zona UEFA / CAF',
    Q4: 'Kualifikasi Zona CONMEBOL 1',
    Q5: 'Kualifikasi Zona CONMEBOL 2',
    Q6: 'Kualifikasi Zona AFC / Asia Timur',
    Q7: 'Kualifikasi Zona AFC / Asia Tenggara',
    Q8: 'Kualifikasi Zona CAF / CONCACAF',
  };
  return labels[qid];
}

// ==================== 4B. OFFICIAL REAL-WORLD TOURNAMENT BRANDING, CALENDAR WINDOWS & CAREER CYCLE ====================
export interface IntlStageScheduleWindow {
  stageKey: WorldCupStage;
  windowCode: string;
  dateRangeLabel: string;
  phaseTitle: string;
  description: string;
}

export interface IntlTournamentBrandMeta {
  id: IntlTournamentType;
  officialBrandName: string;
  shortBrand: string;
  governingBody: 'FIFA' | 'UEFA' | 'CONMEBOL' | 'AFC' | 'CAF' | 'AFF';
  governingBodyFull: string;
  officialTrophyName: string;
  hostEditionLabel: string;
  calendarSeasonWindow: string;
  participantSummary: string;
  qualificationAndKnockoutRules: string;
  accentHex: string;
  scheduleWindows: IntlStageScheduleWindow[];
}

export const INTL_TOURNAMENT_BRAND_REGISTRY: Record<
  IntlTournamentType,
  IntlTournamentBrandMeta
> = {
  WORLD_CUP_FULL: {
    id: 'WORLD_CUP_FULL',
    officialBrandName: 'FIFA World Cup™ (Kualifikasi Konfederasi → Putaran Final)',
    shortBrand: 'FIFA World Cup™',
    governingBody: 'FIFA',
    governingBodyFull: 'Fédération Internationale de Football Association (FIFA)',
    officialTrophyName: 'FIFA World Cup™ Official Gold Trophy',
    hostEditionLabel: '8 Zona Konfederasi Dunia → Putaran Final Piala Dunia FIFA',
    calendarSeasonWindow: 'Jendela Kualifikasi FIFA (Sep–Nov) → Putaran Final (14 Juni – 15 Juli)',
    participantSummary: '48 Timnas Dunia (8 Zona Kualifikasi × 6 Negara → 16 Negara Putaran Final)',
    qualificationAndKnockoutRules:
      'Top 2 tiap Zona Kualifikasi (Q1–Q8) lolos ke Undian 16 Besar Putaran Final (Grup A–D). Juara & Runner-up Grup melaju ke Perempat Final → Semifinal → Perebutan Juara 3 & Grand Final.',
    accentHex: '#FACC15',
    scheduleWindows: [
      {
        stageKey: 'QUAL_MD1',
        windowCode: 'FIFA WINDOW I',
        dateRangeLabel: '4 – 9 September',
        phaseTitle: 'Kualifikasi Piala Dunia FIFA · Matchday 1',
        description: 'Pembukaan kualifikasi 8 zona konfederasi (UEFA, CONMEBOL, AFC, CAF, CONCACAF).',
      },
      {
        stageKey: 'QUAL_MD2',
        windowCode: 'FIFA WINDOW II',
        dateRangeLabel: '9 – 14 Oktober',
        phaseTitle: 'Kualifikasi Piala Dunia FIFA · Matchday 2',
        description: 'Pekan kedua kualifikasi zona konfederasi perebutan posisi 2 besar.',
      },
      {
        stageKey: 'QUAL_MD3',
        windowCode: 'FIFA WINDOW III',
        dateRangeLabel: '13 – 18 November',
        phaseTitle: 'Kualifikasi Piala Dunia FIFA · Matchday 3 (Penentuan)',
        description: 'Laga penentuan 16 tiket lolos resmi menuju Undian Fase Grup Putaran Final.',
      },
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'PUTARAN FINAL MD 1',
        dateRangeLabel: '14 – 17 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 1',
        description: 'Upacara pembukaan & laga perdana Grup A, B, C, dan D Putaran Final.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'PUTARAN FINAL MD 2',
        dateRangeLabel: '19 – 22 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 2',
        description: 'Matchday kedua penyisihan grup Putaran Final Piala Dunia FIFA.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'PUTARAN FINAL MD 3',
        dateRangeLabel: '24 – 27 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 3 (Penentuan)',
        description: 'Laga serentak penentuan Juara & Runner-up Grup A–D ke Babak 8 Besar.',
      },
      {
        stageKey: 'QUARTER_FINAL',
        windowCode: '8 BESAR',
        dateRangeLabel: '30 Juni – 2 Juli',
        phaseTitle: 'Perempat Final Piala Dunia FIFA (Quarter-Finals)',
        description: 'Sistem gugur tunggal (Extra Time & Adu Penalti jika seri).',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'SEMIFINAL',
        dateRangeLabel: '6 – 7 Juli',
        phaseTitle: 'Semifinal Piala Dunia FIFA (4 Besar Dunia)',
        description: 'Perebutan dua tiket menuju Grand Final Piala Dunia FIFA.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'GRAND FINAL',
        dateRangeLabel: '14 – 15 Juli',
        phaseTitle: 'Play-off Tempat Ketiga & Grand Final Piala Dunia FIFA™',
        description: 'Partai puncak perebutan Trofi Emas Piala Dunia FIFA.',
      },
    ],
  },
  WORLD_CUP_FINALS: {
    id: 'WORLD_CUP_FINALS',
    officialBrandName: 'FIFA World Cup™ Finals (Putaran Final 16 Besar)',
    shortBrand: 'FIFA World Cup™ Finals',
    governingBody: 'FIFA',
    governingBodyFull: 'Fédération Internationale de Football Association (FIFA)',
    officialTrophyName: 'FIFA World Cup™ Official Gold Trophy',
    hostEditionLabel: 'Putaran Final Piala Dunia FIFA (16 Negara)',
    calendarSeasonWindow: 'Musim Panas · 14 Juni – 15 Juli',
    participantSummary: '16 Timnas Putaran Final (Grup A–D)',
    qualificationAndKnockoutRules:
      '4 Grup (A–D) berisi 16 negara unggulan. Top 2 tiap grup lolos ke Perempat Final → Semifinal → Final.',
    accentHex: '#FACC15',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'FASE GRUP MD 1',
        dateRangeLabel: '14 – 17 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 1',
        description: 'Pembukaan Putaran Final Grup A–D.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'FASE GRUP MD 2',
        dateRangeLabel: '19 – 22 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 2',
        description: 'Laga kedua Fase Grup A–D.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'FASE GRUP MD 3',
        dateRangeLabel: '24 – 27 Juni',
        phaseTitle: 'Fase Grup Piala Dunia FIFA · Matchday 3',
        description: 'Penentuan 8 tim lolos Perempat Final.',
      },
      {
        stageKey: 'QUARTER_FINAL',
        windowCode: '8 BESAR',
        dateRangeLabel: '30 Juni – 2 Juli',
        phaseTitle: 'Perempat Final Piala Dunia FIFA',
        description: 'Babak 8 Besar sistem gugur.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'SEMIFINAL',
        dateRangeLabel: '6 – 7 Juli',
        phaseTitle: 'Semifinal Piala Dunia FIFA',
        description: 'Babak 4 Besar Dunia.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'GRAND FINAL',
        dateRangeLabel: '14 – 15 Juli',
        phaseTitle: 'Perebutan Tempat Ketiga & Grand Final Piala Dunia FIFA™',
        description: 'Penobatan Juara Dunia FIFA.',
      },
    ],
  },
  EURO_CUP: {
    id: 'EURO_CUP',
    officialBrandName: 'UEFA EURO™ European Football Championship',
    shortBrand: 'UEFA EURO™',
    governingBody: 'UEFA',
    governingBodyFull: 'Union of European Football Associations (UEFA)',
    officialTrophyName: 'Henri Delaunay Cup (Trofi Resmi UEFA EURO)',
    hostEditionLabel: 'Prancis (Stade de France, Paris & Marseille)',
    calendarSeasonWindow: 'Kalender Musim Panas UEFA · 10 Juni – 10 Juli',
    participantSummary: '16 Timnas Elite Konfederasi UEFA (Grup A, B, C, D)',
    qualificationAndKnockoutRules:
      '16 Timnas Eropa terbagi dalam 4 Grup (A–D). Juara & Runner-up tiap grup lolos ke Perempat Final (8 Besar) → Semifinal → Grand Final UEFA EURO.',
    accentHex: '#38BDF8',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'EURO MD 1',
        dateRangeLabel: '10 – 14 Juni',
        phaseTitle: 'Fase Grup UEFA EURO™ · Matchday 1',
        description: 'Kick-off pembukaan UEFA EURO di Stade de France.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'EURO MD 2',
        dateRangeLabel: '15 – 18 Juni',
        phaseTitle: 'Fase Grup UEFA EURO™ · Matchday 2',
        description: 'Pertandingan kedua Grup A–D kejuaraan Eropa.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'EURO MD 3',
        dateRangeLabel: '19 – 22 Juni',
        phaseTitle: 'Fase Grup UEFA EURO™ · Matchday 3 (Penentuan)',
        description: 'Penentuan Top 2 tiap grup menuju Perempat Final UEFA EURO.',
      },
      {
        stageKey: 'QUARTER_FINAL',
        windowCode: 'EURO QF',
        dateRangeLabel: '30 Juni – 3 Juli',
        phaseTitle: 'Perempat Final UEFA EURO™ (8 Besar Eropa)',
        description: 'Duel 8 raksasa Eropa sistem gugur.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'EURO SF',
        dateRangeLabel: '6 – 7 Juli',
        phaseTitle: 'Semifinal UEFA EURO™ (Lyon & Marseille)',
        description: 'Empat tim terbaik Eropa memperebutkan tiket ke Paris.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'EURO FINAL',
        dateRangeLabel: '10 Juli',
        phaseTitle: 'Grand Final UEFA EURO™ (Stade de France, Saint-Denis)',
        description: 'Perebutan Trofi Henri Delaunay Juara Eropa.',
      },
    ],
  },
  COPA_AMERICA: {
    id: 'COPA_AMERICA',
    officialBrandName: 'CONMEBOL Copa América™',
    shortBrand: 'CONMEBOL Copa América™',
    governingBody: 'CONMEBOL',
    governingBodyFull: 'Confederación Sudamericana de Fútbol (CONMEBOL)',
    officialTrophyName: 'Trofeo CONMEBOL Copa América',
    hostEditionLabel: 'Chile & Amerika Selatan (Estadio Nacional Santiago)',
    calendarSeasonWindow: 'Kalender Musim Panas CONMEBOL · 11 Juni – 4 Juli',
    participantSummary: '12 Timnas (10 Negara CONMEBOL + 2 Timnas Tamu CONCACAF)',
    qualificationAndKnockoutRules:
      '12 Timnas terbagi dalam 3 Grup (A, B, C). Top 2 tiap grup + 2 Peringkat ke-3 Terbaik lolos ke Perempat Final (8 Besar) → Semifinal → Perebutan Juara 3 & Grand Final.',
    accentHex: '#F59E0B',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'COPA MD 1',
        dateRangeLabel: '11 – 14 Juni',
        phaseTitle: 'Fase Grup CONMEBOL Copa América™ · Matchday 1',
        description: 'Laga pembuka Grup A, B, dan C Amerika Selatan.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'COPA MD 2',
        dateRangeLabel: '15 – 18 Juni',
        phaseTitle: 'Fase Grup CONMEBOL Copa América™ · Matchday 2',
        description: 'Pekan kedua penyisihan grup Copa América.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'COPA MD 3',
        dateRangeLabel: '19 – 21 Juni',
        phaseTitle: 'Fase Grup CONMEBOL Copa América™ · Matchday 3',
        description: 'Penentuan Top 2 grup + 2 Peringkat 3 Terbaik ke 8 Besar.',
      },
      {
        stageKey: 'QUARTER_FINAL',
        windowCode: 'CUARTOS DE FINAL',
        dateRangeLabel: '24 – 27 Juni',
        phaseTitle: 'Perempat Final CONMEBOL Copa América™ (8 Besar)',
        description: 'Fase gugur 8 negara terbaik Amerika Selatan.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'SEMIFINALES',
        dateRangeLabel: '29 – 30 Juni',
        phaseTitle: 'Semifinal CONMEBOL Copa América™',
        description: 'Perebutan tiket menuju partai puncak di Santiago.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'GRAN FINAL',
        dateRangeLabel: '3 – 4 Juli',
        phaseTitle: 'Perebutan Tempat Ketiga & Grand Final Copa América™',
        description: 'Partai puncak kejuaraan tertua di dunia.',
      },
    ],
  },
  ASIAN_CUP: {
    id: 'ASIAN_CUP',
    officialBrandName: 'AFC Asian Cup™ (Piala Asia Resmi AFC)',
    shortBrand: 'AFC Asian Cup™',
    governingBody: 'AFC',
    governingBodyFull: 'Asian Football Confederation (AFC)',
    officialTrophyName: 'AFC Asian Cup™ Silver Lotus Trophy',
    hostEditionLabel: 'Australia (Stadium Australia Sydney & Melbourne)',
    calendarSeasonWindow: 'Kalender Konfederasi AFC · 9 – 31 Januari',
    participantSummary: '12 Timnas Terbaik Konfederasi AFC (Asia Timur, Barat & ASEAN)',
    qualificationAndKnockoutRules:
      '12 Timnas Asia terbagi dalam 3 Grup (A, B, C). Top 2 tiap grup + 2 Peringkat ke-3 Terbaik melaju ke Perempat Final (8 Besar) → Semifinal → Grand Final Piala Asia.',
    accentHex: '#10B981',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'AFC MD 1',
        dateRangeLabel: '9 – 12 Januari',
        phaseTitle: 'Fase Grup AFC Asian Cup™ · Matchday 1',
        description: 'Pembukaan Piala Asia AFC Grup A, B, dan C.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'AFC MD 2',
        dateRangeLabel: '13 – 16 Januari',
        phaseTitle: 'Fase Grup AFC Asian Cup™ · Matchday 2',
        description: 'Laga kedua penyisihan grup Piala Asia AFC.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'AFC MD 3',
        dateRangeLabel: '17 – 20 Januari',
        phaseTitle: 'Fase Grup AFC Asian Cup™ · Matchday 3',
        description: 'Penentuan 8 negara Asia yang lolos ke Perempat Final.',
      },
      {
        stageKey: 'QUARTER_FINAL',
        windowCode: 'AFC 8 BESAR',
        dateRangeLabel: '22 – 23 Januari',
        phaseTitle: 'Perempat Final AFC Asian Cup™',
        description: 'Babak 8 Besar sistem gugur kejuaraan Asia.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'AFC SEMIFINAL',
        dateRangeLabel: '26 – 27 Januari',
        phaseTitle: 'Semifinal AFC Asian Cup™',
        description: 'Empat raksasa Asia memperebutkan kursi Grand Final.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'AFC FINAL',
        dateRangeLabel: '30 – 31 Januari',
        phaseTitle: 'Perebutan Tempat Ketiga & Grand Final AFC Asian Cup™',
        description: 'Partai puncak penobatan Raja Sepak Bola Asia.',
      },
    ],
  },
  AFCON: {
    id: 'AFCON',
    officialBrandName: 'TotalEnergies CAF Africa Cup of Nations™ (AFCON & Gold Cup)',
    shortBrand: 'CAF AFCON™',
    governingBody: 'CAF',
    governingBodyFull: 'Confédération Africaine de Football (CAF) & CONCACAF',
    officialTrophyName: 'CAF Africa Cup of Nations Golden Globe Trophy',
    hostEditionLabel: 'Abidjan, Kairo & Mexico City',
    calendarSeasonWindow: 'Kalender Konfederasi CAF · 17 Januari – 8 Februari',
    participantSummary: '8 Timnas Terbaik Konfederasi CAF & CONCACAF (Grup A & B)',
    qualificationAndKnockoutRules:
      '8 Timnas terbagi dalam 2 Grup (A & B). Juara dan Runner-up masing-masing grup langsung melaju ke Semifinal (4 Besar) → Perebutan Tempat Ketiga & Grand Final.',
    accentHex: '#F97316',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'AFCON MD 1',
        dateRangeLabel: '17 – 19 Januari',
        phaseTitle: 'Fase Grup CAF AFCON™ · Matchday 1',
        description: 'Kick-off penyisihan Grup A dan Grup B.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'AFCON MD 2',
        dateRangeLabel: '21 – 23 Januari',
        phaseTitle: 'Fase Grup CAF AFCON™ · Matchday 2',
        description: 'Laga kedua perebutan tiket Semifinal.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'AFCON MD 3',
        dateRangeLabel: '25 – 27 Januari',
        phaseTitle: 'Fase Grup CAF AFCON™ · Matchday 3 (Penentuan)',
        description: 'Penentuan Juara & Runner-up Grup A–B ke Semifinal.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'AFCON SEMIFINAL',
        dateRangeLabel: '4 – 5 Februari',
        phaseTitle: 'Semifinal CAF AFCON™ (Juara A vs Runner-up B)',
        description: 'Babak 4 Besar sistem gugur.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'AFCON FINAL',
        dateRangeLabel: '7 – 8 Februari',
        phaseTitle: 'Perebutan Tempat Ketiga & Grand Final CAF AFCON™',
        description: 'Partai puncak kejuaraan Afrika & Amerika Utara.',
      },
    ],
  },
  AFF_CUP: {
    id: 'AFF_CUP',
    officialBrandName: 'AFF Mitsubishi Electric Cup™ (ASEAN Championship)',
    shortBrand: 'AFF Championship™',
    governingBody: 'AFF',
    governingBodyFull: 'ASEAN Football Federation (AFF)',
    officialTrophyName: 'ASEAN Football Championship Official Trophy',
    hostEditionLabel: 'Asia Tenggara (Gelora Bung Karno, Bukit Jalil, Rajamangala, My Dinh)',
    calendarSeasonWindow: 'Kalender Resmi AFF · 22 November – 20 Desember',
    participantSummary: '8 Timnas Asia Tenggara / ASEAN (Grup A & Grup B)',
    qualificationAndKnockoutRules:
      '8 Timnas ASEAN terbagi dalam Grup A & Grup B. Juara dan Runner-up tiap grup lolos ke Semifinal (4 Besar) → Perebutan Tempat Ketiga & Grand Final Piala AFF.',
    accentHex: '#EF4444',
    scheduleWindows: [
      {
        stageKey: 'GROUP_MD1',
        windowCode: 'AFF MD 1',
        dateRangeLabel: '22 – 24 November',
        phaseTitle: 'Fase Grup Piala AFF™ · Matchday 1',
        description: 'Pembukaan Grup A & Grup B Asia Tenggara.',
      },
      {
        stageKey: 'GROUP_MD2',
        windowCode: 'AFF MD 2',
        dateRangeLabel: '26 – 28 November',
        phaseTitle: 'Fase Grup Piala AFF™ · Matchday 2',
        description: 'Duel klasik rivalitas Asia Tenggara Matchday 2.',
      },
      {
        stageKey: 'GROUP_MD3',
        windowCode: 'AFF MD 3',
        dateRangeLabel: '1 – 3 Desember',
        phaseTitle: 'Fase Grup Piala AFF™ · Matchday 3 (Penentuan)',
        description: 'Laga penentuan 4 negara ASEAN yang lolos ke Semifinal.',
      },
      {
        stageKey: 'SEMI_FINAL',
        windowCode: 'AFF SEMIFINAL',
        dateRangeLabel: '10 – 12 Desember',
        phaseTitle: 'Semifinal Piala AFF™ (4 Besar ASEAN)',
        description: 'Juara Grup A vs Runner-up Grup B & Juara Grup B vs Runner-up Grup A.',
      },
      {
        stageKey: 'FINAL',
        windowCode: 'AFF FINAL',
        dateRangeLabel: '19 – 20 Desember',
        phaseTitle: 'Grand Final & Perebutan Juara 3 Piala AFF™',
        description: 'Penobatan Raja Sepak Bola Asia Tenggara.',
      },
    ],
  },
};

export function getRealWorldStageScheduleInfo(
  tournamentType: IntlTournamentType,
  stage: WorldCupStage
): IntlStageScheduleWindow {
  const brand =
    INTL_TOURNAMENT_BRAND_REGISTRY[tournamentType] ||
    INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL;
  const found = brand.scheduleWindows.find((w) => w.stageKey === stage);
  if (found) return found;
  if (stage === 'COMPLETED') {
    return {
      stageKey: 'COMPLETED',
      windowCode: 'RESMI TUNTAS',
      dateRangeLabel: 'Akhir Turnamen',
      phaseTitle: `Turnamen ${brand.shortBrand} Selesai`,
      description: `Trofi ${brand.officialTrophyName} telah diserahkan kepada sang juara.`,
    };
  }
  return brand.scheduleWindows[0];
}

export function getMatchRealWorldDateBadge(
  tournamentType: IntlTournamentType,
  match: Pick<WorldCupMatch, 'stage' | 'matchday'>
): string {
  const stageKey: WorldCupStage =
    match.stage === 'QUALIFIER'
      ? match.matchday === 1
        ? 'QUAL_MD1'
        : match.matchday === 2
          ? 'QUAL_MD2'
          : 'QUAL_MD3'
      : match.stage === 'GROUP'
        ? match.matchday === 1
          ? 'GROUP_MD1'
          : match.matchday === 2
            ? 'GROUP_MD2'
            : 'GROUP_MD3'
        : match.stage === 'QUARTER_FINAL'
          ? 'QUARTER_FINAL'
          : match.stage === 'SEMI_FINAL'
            ? 'SEMI_FINAL'
            : 'FINAL';

  const info = getRealWorldStageScheduleInfo(tournamentType, stageKey);
  return `${info.windowCode} · ${info.dateRangeLabel}`;
}

export interface CareerCycleStep {
  stepNumber: number;
  tournamentType: IntlTournamentType;
  brandTitle: string;
  governingBody: string;
  calendarWindow: string;
  isCurrent: boolean;
  roleLabel: string;
}

export function getRecommendedContinentalTournamentForTeam(
  team: Pick<NationalTeam, 'confederation' | 'isAff'>
): IntlTournamentType {
  if (team.confederation === 'UEFA') return 'EURO_CUP';
  if (team.confederation === 'CONMEBOL') return 'COPA_AMERICA';
  if (team.confederation === 'AFC') {
    return team.isAff ? 'AFF_CUP' : 'ASIAN_CUP';
  }
  return 'AFCON';
}

export function getCareerCycleRoadmapForTeam(
  team: Pick<NationalTeam, 'confederation' | 'isAff' | 'name'>,
  activeTournamentType: IntlTournamentType
): CareerCycleStep[] {
  if (team.confederation === 'AFC' && team.isAff) {
    // 4-step authentic ASEAN -> Asia -> World Cup cycle
    const steps: {
      type: IntlTournamentType;
      roleLabel: string;
    }[] = [
      { type: 'AFF_CUP', roleLabel: 'Kejuaraan Regional ASEAN' },
      { type: 'ASIAN_CUP', roleLabel: 'Kejuaraan Kontinental Asia' },
      { type: 'WORLD_CUP_FULL', roleLabel: 'Kualifikasi → Putaran Final Piala Dunia' },
    ];
    return steps.map((s, idx) => {
      const meta = INTL_TOURNAMENT_BRAND_REGISTRY[s.type];
      return {
        stepNumber: idx + 1,
        tournamentType: s.type,
        brandTitle: meta.shortBrand,
        governingBody: meta.governingBody,
        calendarWindow: meta.calendarSeasonWindow,
        isCurrent:
          activeTournamentType === s.type ||
          (s.type === 'WORLD_CUP_FULL' &&
            activeTournamentType === 'WORLD_CUP_FINALS'),
        roleLabel: s.roleLabel,
      };
    });
  }

  const continentalType = getRecommendedContinentalTournamentForTeam(team);
  const contMeta = INTL_TOURNAMENT_BRAND_REGISTRY[continentalType];
  const wcFullMeta = INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL;
  const wcFinalsMeta = INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FINALS;

  return [
    {
      stepNumber: 1,
      tournamentType: continentalType,
      brandTitle: contMeta.shortBrand,
      governingBody: contMeta.governingBody,
      calendarWindow: contMeta.calendarSeasonWindow,
      isCurrent: activeTournamentType === continentalType,
      roleLabel: `Turnamen Kontinental (${contMeta.governingBody})`,
    },
    {
      stepNumber: 2,
      tournamentType: 'WORLD_CUP_FULL',
      brandTitle: 'Kualifikasi → Piala Dunia FIFA™',
      governingBody: wcFullMeta.governingBody,
      calendarWindow: 'Sep–Nov (Kualifikasi) → Jun–Jul (Putaran Final)',
      isCurrent: activeTournamentType === 'WORLD_CUP_FULL',
      roleLabel: 'Kualifikasi Zona → Putaran Final FIFA',
    },
    {
      stepNumber: 3,
      tournamentType: 'WORLD_CUP_FINALS',
      brandTitle: wcFinalsMeta.shortBrand,
      governingBody: wcFinalsMeta.governingBody,
      calendarWindow: wcFinalsMeta.calendarSeasonWindow,
      isCurrent: activeTournamentType === 'WORLD_CUP_FINALS',
      roleLabel: 'Putaran Final Langsung 16 Negara',
    },
  ];
}

export function getNextCareerCycleTournament(
  currentType: IntlTournamentType,
  userTeam: Pick<NationalTeam, 'confederation' | 'isAff' | 'name'>
): {
  nextType: IntlTournamentType;
  nextBrandName: string;
  cycleTransitionLabel: string;
  description: string;
} {
  if (userTeam.confederation === 'AFC' && userTeam.isAff) {
    if (currentType === 'AFF_CUP') {
      const meta = INTL_TOURNAMENT_BRAND_REGISTRY.ASIAN_CUP;
      return {
        nextType: 'ASIAN_CUP',
        nextBrandName: meta.officialBrandName,
        cycleTransitionLabel: 'Tahap Berikutnya: AFC Asian Cup™ (Piala Asia)',
        description: `Usai berlaga di Piala AFF ASEAN, bawa Timnas ${userTeam.name} naik level ke panggung kontinental AFC Asian Cup™!`,
      };
    }
    if (currentType === 'ASIAN_CUP') {
      const meta = INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL;
      return {
        nextType: 'WORLD_CUP_FULL',
        nextBrandName: meta.officialBrandName,
        cycleTransitionLabel: 'Tahap Berikutnya: Kualifikasi → Piala Dunia FIFA™',
        description: `Saatnya berjuang dari Kualifikasi Zona AFC menuju Putaran Final Piala Dunia FIFA™ bersama Timnas ${userTeam.name}!`,
      };
    }
  }

  const continentalType = getRecommendedContinentalTournamentForTeam(userTeam);
  if (currentType === 'WORLD_CUP_FULL' || currentType === 'WORLD_CUP_FINALS') {
    const meta = INTL_TOURNAMENT_BRAND_REGISTRY[continentalType];
    return {
      nextType: continentalType,
      nextBrandName: meta.officialBrandName,
      cycleTransitionLabel: `Siklus Kontinental Berikutnya: ${meta.shortBrand}`,
      description: `Siklus Piala Dunia FIFA tuntas! Lanjutkan karier internasional Timnas ${userTeam.name} di kejuaraan resmi konfederasi ${meta.governingBody} (${meta.shortBrand}).`,
    };
  }

  const wcMeta = INTL_TOURNAMENT_BRAND_REGISTRY.WORLD_CUP_FULL;
  return {
    nextType: 'WORLD_CUP_FULL',
    nextBrandName: wcMeta.officialBrandName,
    cycleTransitionLabel: 'Siklus Berikutnya: Kualifikasi → Piala Dunia FIFA™',
    description: `Turnamen kontinental telah selesai! Lanjutkan perjalanan Timnas ${userTeam.name} dari Babak Kualifikasi Konfederasi menuju Putaran Final Piala Dunia FIFA™.`,
  };
}

export function getCareerWeekRealCalendarLabel(
  week: number,
  seasonStartYear = 2014
): {
  monthYearLabel: string;
  calendarPhaseTag: string;
  isFifaWindow: boolean;
} {
  const nextYear = seasonStartYear + 1;
  const clamped = Math.max(1, Math.min(20, week));
  const table: Record<
    number,
    { month: string; useNextYear: boolean; tag: string; fifa: boolean }
  > = {
    1: { month: '16 Agustus', useNextYear: false, tag: 'Kick-Off Liga Domestik', fifa: false },
    2: { month: '30 Agustus', useNextYear: false, tag: 'Deadline Bursa Transfer Musim Panas', fifa: false },
    3: { month: '13 September', useNextYear: false, tag: 'Jendela Kualifikasi FIFA I & Grup UCL MD 1', fifa: true },
    4: { month: '27 September', useNextYear: false, tag: 'Pekan Liga & Kompetisi Domestik', fifa: false },
    5: { month: '11 Oktober', useNextYear: false, tag: 'Jendela Kualifikasi FIFA II & Grup UCL MD 2', fifa: true },
    6: { month: '25 Oktober', useNextYear: false, tag: 'Grup UEFA Champions League MD 3', fifa: false },
    7: { month: '8 November', useNextYear: false, tag: 'Grup UEFA Champions League MD 4', fifa: false },
    8: { month: '22 November', useNextYear: false, tag: 'Jendela Kualifikasi FIFA III & Grup UCL MD 5', fifa: true },
    9: { month: '13 Desember', useNextYear: false, tag: 'Penentuan Fase Grup UCL MD 6', fifa: false },
    10: { month: '26 Desember', useNextYear: false, tag: 'Paruh Musim & Boxing Day', fifa: false },
    11: { month: '10 Januari', useNextYear: true, tag: 'Bursa Transfer Musim Dingin & Babak 16 Besar Piala', fifa: false },
    12: { month: '24 Januari', useNextYear: true, tag: 'Jendela Turnamen AFC Asian Cup / AFCON', fifa: true },
    13: { month: '14 Februari', useNextYear: true, tag: 'Babak 16 Besar UEFA Champions League', fifa: false },
    14: { month: '28 Februari', useNextYear: true, tag: 'Perempat Final Piala Domestik', fifa: false },
    15: { month: '14 Maret', useNextYear: true, tag: 'Perempat Final UEFA Champions League', fifa: false },
    16: { month: '28 Maret', useNextYear: true, tag: 'Jendela Internasional FIFA Musim Semi', fifa: true },
    17: { month: '11 April', useNextYear: true, tag: 'Semifinal Piala Domestik & Perebutan Gelar', fifa: false },
    18: { month: '25 April', useNextYear: true, tag: 'Semifinal UEFA Champions League', fifa: false },
    19: { month: '16 Mei', useNextYear: true, tag: 'Final Piala Domestik & Pekan Krusial Liga', fifa: false },
    20: { month: '30 Mei', useNextYear: true, tag: 'Grand Final UCL & Penutupan Musim', fifa: false },
  };
  const row = table[clamped] || table[20];
  return {
    monthYearLabel: `${row.month} ${row.useNextYear ? nextYear : seasonStartYear}`,
    calendarPhaseTag: row.tag,
    isFifaWindow: row.fifa,
  };
}

export function getSeasonSummerTournamentForYear(seasonStartYear: number): {
  summerYear: number;
  primaryTournament: IntlTournamentType;
  secondaryTournament: IntlTournamentType;
  headline: string;
  calendarWindow: string;
  description: string;
} {
  const summerYear = seasonStartYear + 1;
  const cycleMod = ((summerYear - 2015) % 4 + 4) % 4;

  if (cycleMod === 0) {
    // 2015, 2019, 2023...
    return {
      summerYear,
      primaryTournament: 'COPA_AMERICA',
      secondaryTournament: 'ASIAN_CUP',
      headline: `CONMEBOL Copa América™ ${summerYear} & AFC Asian Cup™ ${summerYear}`,
      calendarWindow: `Juni – Juli ${summerYear}`,
      description:
        'Agenda resmi kalender FIFA tahun ganjil pasca-Piala Dunia: Kejuaraan Amerika Selatan (Copa América) & Piala Asia AFC.',
    };
  }
  if (cycleMod === 1) {
    // 2016, 2020, 2024...
    return {
      summerYear,
      primaryTournament: 'EURO_CUP',
      secondaryTournament: 'AFF_CUP',
      headline: `UEFA EURO™ ${summerYear} & AFF Mitsubishi Electric Cup™ ${summerYear}`,
      calendarWindow: `10 Juni – 10 Juli ${summerYear}`,
      description:
        'Agenda akbar tahun genap Eropa & Asia Tenggara: Pesta sepak bola 16 Negara UEFA EURO serta Kejuaraan ASEAN Piala AFF.',
    };
  }
  if (cycleMod === 2) {
    // 2017, 2021, 2025...
    return {
      summerYear,
      primaryTournament: 'WORLD_CUP_FULL',
      secondaryTournament: 'AFCON',
      headline: `Kualifikasi Piala Dunia FIFA™ Zona Konfederasi (${summerYear})`,
      calendarWindow: `Jendela Internasional FIFA ${summerYear}`,
      description:
        'Tahun krusial Kualifikasi Piala Dunia FIFA™ (48 Negara di 8 Zona Konfederasi memperebutkan 16 tiket Putaran Final).',
    };
  }
  // cycleMod === 3 -> 2018, 2022, 2026...
  return {
    summerYear,
    primaryTournament: 'WORLD_CUP_FULL',
    secondaryTournament: 'WORLD_CUP_FINALS',
    headline: `Putaran Final Piala Dunia FIFA™ ${summerYear}`,
    calendarWindow: `14 Juni – 15 Juli ${summerYear}`,
    description:
      'Puncak siklus 4 tahunan sepak bola dunia: Putaran Final Piala Dunia FIFA™!',
  };
}

export function createInitialWorldCup(
  clubs: Club[],
  seed = 20140713,
  requestedUserTeamId = 'idn',
  tournamentType: IntlTournamentType = 'WORLD_CUP_FULL'
): WorldCupState {
  const rng = createSeededRng(seed);

  // Build all 48 full National Teams with genuine club stars + authentic regional rosters
  const baseTeams: NationalTeam[] = ALL_NATIONAL_TEAM_DEFINITIONS.map((def) => {
    const built = buildNationalTeamSquad(def, clubs);
    return {
      id: def.id,
      code: def.code,
      name: def.name,
      confederation: def.confederation,
      isAff: def.isAff,
      primaryColor: def.primaryColor,
      secondaryColor: def.secondaryColor,
      accentColor: def.accentColor,
      worldTitles: def.worldTitles,
      overall: built.computedOvr,
      managerName: def.managerName,
      stadium: def.stadium,
      tactics: built.tactics,
      lineup: built.lineup,
      players: built.players,
      starPlayers: built.starPlayers,
    };
  });

  // Determine tournament participants & default user team if needed
  let participantIds = new Set<string>();
  let activeGroups: WorldCupGroupId[] = ['A', 'B', 'C', 'D'];
  let activeQualGroups: QualGroupId[] = [];
  let matches: WorldCupMatch[] = [];
  let currentStage: WorldCupStage = 'GROUP_MD1';
  let editionLabel = 'Piala Dunia FIFA';

  if (tournamentType === 'AFF_CUP') {
    editionLabel = 'Piala AFF (ASEAN Championship)';
    const affTeams = baseTeams.filter((t) => t.isAff);
    affTeams.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B'];
    const grpSetup = assignTeamsIntoGroups(affTeams, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else if (tournamentType === 'COPA_AMERICA') {
    editionLabel = 'Copa América CONMEBOL';
    const copaTeams = [
      ...baseTeams.filter((t) => t.confederation === 'CONMEBOL'),
      ...baseTeams.filter((t) => t.id === 'mex' || t.id === 'usa'),
    ];
    copaTeams.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B', 'C'];
    const grpSetup = assignTeamsIntoGroups(copaTeams, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else if (tournamentType === 'EURO_CUP') {
    editionLabel = 'UEFA Euro Championship';
    const euroTeams = baseTeams.filter((t) => t.confederation === 'UEFA');
    euroTeams.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B', 'C', 'D'];
    const grpSetup = assignTeamsIntoGroups(euroTeams, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else if (tournamentType === 'ASIAN_CUP') {
    editionLabel = 'Piala Asia AFC';
    const afcTeams = baseTeams.filter((t) => t.confederation === 'AFC');
    afcTeams.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B', 'C'];
    const grpSetup = assignTeamsIntoGroups(afcTeams, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else if (tournamentType === 'AFCON') {
    editionLabel = 'CAF AFCON & CONCACAF Nations';
    const afconTeams = [
      ...baseTeams.filter((t) => t.confederation === 'CAF'),
      ...baseTeams.filter((t) => t.id === 'mex' || t.id === 'usa'),
    ];
    afconTeams.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B'];
    const grpSetup = assignTeamsIntoGroups(afconTeams, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else if (tournamentType === 'WORLD_CUP_FINALS') {
    editionLabel = 'Putaran Final Piala Dunia FIFA';
    const normReqId = (requestedUserTeamId || 'idn').toLowerCase();
    const top16 = [...baseTeams]
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 16);
    const reqTeam = baseTeams.find((t) => t.id === normReqId);
    if (reqTeam && !top16.some((t) => t.id === reqTeam.id)) {
      top16[top16.length - 1] = reqTeam;
    }
    top16.forEach((t) => participantIds.add(t.id));
    activeGroups = ['A', 'B', 'C', 'D'];
    const grpSetup = assignTeamsIntoGroups(top16, activeGroups, rng);
    baseTeams.forEach((t) => {
      const g = grpSetup.updated.get(t.id);
      if (g) {
        t.group = g;
        t.qualifiedForFinals = true;
      }
    });
    matches = grpSetup.matches;
  } else {
    // WORLD_CUP_FULL: Kualifikasi 48 Negara -> Putaran Final 16 Negara
    editionLabel = 'Kualifikasi → Piala Dunia FIFA';
    baseTeams.forEach((t) => participantIds.add(t.id));
    activeQualGroups = [...QUAL_GROUPS_8];
    activeGroups = ['A', 'B', 'C', 'D'];
    currentStage = 'QUAL_MD1';
    const qualSetup = buildQualificationZoneMatches(baseTeams, rng);
    baseTeams.forEach((t) => {
      t.qualGroup = qualSetup.qualGroupById.get(t.id);
      t.qualifiedForFinals = false;
    });
    matches = qualSetup.matches;
  }

  // Pick valid userTeamId inside tournament if requested country isn't part of this regional cup
  const normRequestedId = (requestedUserTeamId || 'idn').toLowerCase();
  let userTeam =
    baseTeams.find(
      (t) => t.id === normRequestedId && participantIds.has(t.id)
    ) ||
    baseTeams.find((t) => participantIds.has(t.id)) ||
    baseTeams[0];

  const drawNotification =
    tournamentType === 'WORLD_CUP_FULL'
      ? `🌍 Babak Kualifikasi Piala Dunia Dimulai (48 Negara)! Timnas ${userTeam.name} berada di Zona ${userTeam.qualGroup} — Top 2 lolos ke Putaran Final!`
      : `🎱 Undian Otomatis ${editionLabel} Selesai! Timnas ${userTeam.name} berada di Grup ${userTeam.group}.`;

  return {
    editionLabel,
    tournamentType,
    userTeamId: userTeam.id,
    currentStage,
    activeGroups,
    activeQualGroups,
    teams: baseTeams,
    matches,
    topScorers: {},
    drawNotification,
    championTeamId: null,
    runnerUpTeamId: null,
    thirdPlaceTeamId: null,
    pastWorldCupWinners: [...HISTORICAL_WORLD_CUP_WINNERS],
  };
}

export function calculateWorldCupGroupStandings(
  teams: NationalTeam[],
  matches: WorldCupMatch[],
  group: WorldCupGroupId
): WorldCupStandingRow[] {
  const groupTeams = teams.filter((t) => t.group === group);
  return computeTableRows(
    groupTeams,
    matches.filter((m) => m.stage === 'GROUP' && m.group === group && m.played)
  );
}

export function calculateWorldCupQualStandings(
  teams: NationalTeam[],
  matches: WorldCupMatch[],
  qualGroup: QualGroupId
): WorldCupStandingRow[] {
  const qTeams = teams.filter((t) => t.qualGroup === qualGroup);
  return computeTableRows(
    qTeams,
    matches.filter(
      (m) => m.stage === 'QUALIFIER' && m.qualGroup === qualGroup && m.played
    )
  );
}

function computeTableRows(
  groupTeams: NationalTeam[],
  playedMatches: WorldCupMatch[]
): WorldCupStandingRow[] {
  const map = new Map<string, WorldCupStandingRow>();

  for (const t of groupTeams) {
    map.set(t.id, {
      teamId: t.id,
      teamName: t.name,
      code: t.code,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    });
  }

  for (const m of playedMatches) {
    const h = map.get(m.homeTeamId);
    const a = map.get(m.awayTeamId);
    if (!h || !a) continue;

    h.played += 1;
    a.played += 1;
    h.gf += m.homeGoals;
    h.ga += m.awayGoals;
    h.gd = h.gf - h.ga;

    a.gf += m.awayGoals;
    a.ga += m.homeGoals;
    a.gd = a.gf - a.ga;

    if (m.homeGoals > m.awayGoals) {
      h.won += 1;
      h.points += 3;
      a.lost += 1;
    } else if (m.homeGoals < m.awayGoals) {
      a.won += 1;
      a.points += 3;
      h.lost += 1;
    } else {
      h.drawn += 1;
      a.drawn += 1;
      h.points += 1;
      a.points += 1;
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.teamName.localeCompare(b.teamName);
  });
}

function simulateSingleWorldCupMatch(
  match: WorldCupMatch,
  homeTeam: NationalTeam,
  awayTeam: NationalTeam,
  rng: () => number,
  isKnockout: boolean,
  userTeamId?: string,
  liveOverride?: LiveMatchOverridePayload
): {
  updatedMatch: WorldCupMatch;
  updatedHomePlayers: Player[];
  updatedAwayPlayers: Player[];
} {
  const baseHClub = nationalTeamToClub(homeTeam);
  const baseAClub = nationalTeamToClub(awayTeam);
  const proxyFixture = intlMatchToFixture(match, isKnockout);
  const simSeed = Math.floor(rng() * 1_000_000_000) + 17;

  const sim = simulateMatchFixture(
    proxyFixture,
    baseHClub,
    baseAClub,
    simSeed,
    liveOverride,
    userTeamId ? `nat-${userTeamId}` : undefined
  );

  const fx = sim.updatedFixture;
  const scorers: WorldCupMatch['scorers'] = fx.events
    .filter((ev) => ev.type === 'GOAL')
    .map((ev) => ({
      teamId: ev.teamId.replace(/^nat-/, ''),
      playerId: ev.playerId,
      playerName: ev.playerName,
      minute: ev.minute,
    }))
    .sort((a, b) => a.minute - b.minute);

  return {
    updatedMatch: {
      ...match,
      played: true,
      homeGoals: fx.homeGoals,
      awayGoals: fx.awayGoals,
      homeXg: fx.homeXg,
      awayXg: fx.awayXg,
      homePossession: fx.homePossession,
      awayPossession: fx.awayPossession,
      homeShots: fx.homeShots,
      awayShots: fx.awayShots,
      homeShotsOnTarget: fx.homeShotsOnTarget,
      awayShotsOnTarget: fx.awayShotsOnTarget,
      homePassAccuracy: fx.homePassAccuracy,
      awayPassAccuracy: fx.awayPassAccuracy,
      homePassesAttempted: fx.homePassesAttempted,
      homePassesCompleted: fx.homePassesCompleted,
      awayPassesAttempted: fx.awayPassesAttempted,
      awayPassesCompleted: fx.awayPassesCompleted,
      homeDribbles: fx.homeDribbles,
      awayDribbles: fx.awayDribbles,
      homeTackles: fx.homeTackles,
      awayTackles: fx.awayTackles,
      homeSaves: fx.homeSaves,
      awaySaves: fx.awaySaves,
      homeOffsides: fx.homeOffsides,
      awayOffsides: fx.awayOffsides,
      homeBigChances: fx.homeBigChances,
      awayBigChances: fx.awayBigChances,
      motmPlayerId: fx.motmPlayerId,
      playerRatings: fx.playerRatings,
      playerStats: fx.playerStats,
      scorers,
      events: fx.events,
    },
    updatedHomePlayers: sim.updatedHomePlayers,
    updatedAwayPlayers: sim.updatedAwayPlayers,
  };
}

export function findUserActiveWorldCupMatch(
  state: WorldCupState
): WorldCupMatch | null {
  const stage = state.currentStage;
  if (stage === 'COMPLETED') return null;

  const isMatchInCurrentStage = (m: WorldCupMatch): boolean => {
    if (stage === 'QUAL_MD1') return m.stage === 'QUALIFIER' && m.matchday === 1;
    if (stage === 'QUAL_MD2') return m.stage === 'QUALIFIER' && m.matchday === 2;
    if (stage === 'QUAL_MD3') return m.stage === 'QUALIFIER' && m.matchday === 3;
    if (stage === 'GROUP_MD1') return m.stage === 'GROUP' && m.matchday === 1;
    if (stage === 'GROUP_MD2') return m.stage === 'GROUP' && m.matchday === 2;
    if (stage === 'GROUP_MD3') return m.stage === 'GROUP' && m.matchday === 3;
    if (stage === 'QUARTER_FINAL') return m.stage === 'QUARTER_FINAL';
    if (stage === 'SEMI_FINAL') return m.stage === 'SEMI_FINAL';
    if (stage === 'FINAL') return m.stage === 'FINAL' || m.stage === 'THIRD_PLACE';
    return false;
  };

  return (
    state.matches.find(
      (m) =>
        isMatchInCurrentStage(m) &&
        (m.homeTeamId === state.userTeamId || m.awayTeamId === state.userTeamId)
    ) || null
  );
}

function resolveKnockoutMatchResult(m: WorldCupMatch): {
  winnerId: string;
  loserId: string;
} {
  const penEvent = [...(m.events || [])]
    .reverse()
    .find((ev) => ev.description?.includes('ADU PENALTI!'));
  if (penEvent) {
    const penTeamId = penEvent.teamId.replace(/^nat-/, '');
    if (penTeamId === m.awayTeamId) {
      return { winnerId: m.awayTeamId, loserId: m.homeTeamId };
    }
    if (penTeamId === m.homeTeamId) {
      return { winnerId: m.homeTeamId, loserId: m.awayTeamId };
    }
  }
  if (m.homeGoals > m.awayGoals) {
    return { winnerId: m.homeTeamId, loserId: m.awayTeamId };
  }
  if (m.awayGoals > m.homeGoals) {
    return { winnerId: m.awayTeamId, loserId: m.homeTeamId };
  }
  return { winnerId: m.homeTeamId, loserId: m.awayTeamId };
}

export function simulateNextWorldCupStage(
  state: WorldCupState,
  seed = Date.now(),
  liveOverride?: LiveMatchOverridePayload
): {
  nextState: WorldCupState;
  newlyScoredByPlayerId: Record<string, number>;
} {
  if (state.currentStage === 'COMPLETED') {
    return { nextState: state, newlyScoredByPlayerId: {} };
  }

  const rng = createSeededRng(seed);
  let nextTeams = state.teams.map((t) => ({
    ...t,
    players: t.players.map((p) => ({ ...p, stats: { ...p.stats } })),
  }));
  let nextMatches = [...state.matches];
  const nextTopScorers = { ...state.topScorers };
  const newlyScoredByPlayerId: Record<string, number> = {};
  const userStageMatch = findUserActiveWorldCupMatch(state);

  const recordScorers = (playedMatch: WorldCupMatch) => {
    for (const sc of playedMatch.scorers) {
      const team = nextTeams.find((t) => t.id === sc.teamId);
      const existing = nextTopScorers[sc.playerId];
      nextTopScorers[sc.playerId] = {
        playerId: sc.playerId,
        playerName: sc.playerName,
        teamCode: team?.code || 'FIFA',
        teamName: team?.name || 'Timnas',
        goals: (existing?.goals || 0) + 1,
      };
      newlyScoredByPlayerId[sc.playerId] =
        (newlyScoredByPlayerId[sc.playerId] || 0) + 1;
    }
  };

  const applyMatchSim = (m: WorldCupMatch, isKnockout: boolean): WorldCupMatch => {
    const hTeam = nextTeams.find((t) => t.id === m.homeTeamId)!;
    const aTeam = nextTeams.find((t) => t.id === m.awayTeamId)!;

    let overrideForMatch: LiveMatchOverridePayload | undefined;
    if (liveOverride && userStageMatch && m.id === userStageMatch.id) {
      let hGoals = liveOverride.homeGoals;
      let aGoals = liveOverride.awayGoals;
      if (isKnockout && hGoals === aGoals) {
        const penEvent = [...liveOverride.events]
          .reverse()
          .find((ev) => ev.description?.includes('ADU PENALTI!'));
        const penTeamId = penEvent?.teamId?.replace(/^nat-/, '');
        if (penTeamId === m.awayTeamId) {
          aGoals += 1;
        } else {
          hGoals += 1;
        }
      }
      overrideForMatch = {
        ...liveOverride,
        homeGoals: hGoals,
        awayGoals: aGoals,
        events: liveOverride.events.map((ev) => ({
          minute: ev.minute,
          type: (ev.type as MatchEvent['type']) || 'GOAL',
          teamId: ev.teamId,
          playerId: ev.playerId,
          playerName: ev.playerName,
          secondaryPlayerId: ev.secondaryPlayerId,
          secondaryPlayerName: ev.secondaryPlayerName,
          description: ev.description || `${ev.playerName} (${ev.minute}')`,
        })),
      };
    }

    const simRes = simulateSingleWorldCupMatch(
      m,
      hTeam,
      aTeam,
      rng,
      isKnockout,
      state.userTeamId,
      overrideForMatch
    );

    const recoverTournamentSquad = (players: Player[]): Player[] =>
      players.map((p) => ({
        ...p,
        condition: Math.min(100, Math.round(p.condition + 12)),
      }));

    nextTeams = nextTeams.map((t) => {
      if (t.id === m.homeTeamId) {
        return { ...t, players: recoverTournamentSquad(simRes.updatedHomePlayers) };
      }
      if (t.id === m.awayTeamId) {
        return { ...t, players: recoverTournamentSquad(simRes.updatedAwayPlayers) };
      }
      return t;
    });
    recordScorers(simRes.updatedMatch);
    return simRes.updatedMatch;
  };

  let nextStage: WorldCupStage = state.currentStage;
  let drawNotification: string | null = null;
  let championTeamId = state.championTeamId;
  let runnerUpTeamId = state.runnerUpTeamId;
  let thirdPlaceTeamId = state.thirdPlaceTeamId;
  let pastWinners = [...state.pastWorldCupWinners];

  // ===== A. QUALIFICATION MATCHDAYS (QUAL_MD1 -> QUAL_MD2 -> QUAL_MD3 -> WORLD CUP FINALS DRAW) =====
  if (
    state.currentStage === 'QUAL_MD1' ||
    state.currentStage === 'QUAL_MD2' ||
    state.currentStage === 'QUAL_MD3'
  ) {
    const targetMd =
      state.currentStage === 'QUAL_MD1'
        ? 1
        : state.currentStage === 'QUAL_MD2'
        ? 2
        : 3;

    nextMatches = nextMatches.map((m) => {
      if (m.stage === 'QUALIFIER' && m.matchday === targetMd && !m.played) {
        return applyMatchSim(m, false);
      }
      return m;
    });

    if (targetMd === 1) {
      nextStage = 'QUAL_MD2';
      drawNotification =
        '🌍 Kualifikasi Matchday 1 selesai! Lanjut ke Matchday 2 Zona Kualifikasi.';
    } else if (targetMd === 2) {
      nextStage = 'QUAL_MD3';
      drawNotification =
        '🌍 Kualifikasi Matchday 2 selesai! Laga hidup-mati penentuan tiket Piala Dunia menanti di Matchday 3.';
    } else {
      // Qualification finished! Top 2 from each of 8 Qual Zones (16 Teams) qualify for Putaran Final Grup A-D
      const qualifiedIds = new Set<string>();
      for (const qid of QUAL_GROUPS_8) {
        const rows = calculateWorldCupQualStandings(nextTeams, nextMatches, qid);
        rows.slice(0, 2).forEach((r) => qualifiedIds.add(r.teamId));
      }

      const qualifiedTeams = nextTeams.filter((t) => qualifiedIds.has(t.id));
      const finalsDraw = assignTeamsIntoGroups(
        qualifiedTeams,
        ['A', 'B', 'C', 'D'],
        rng
      );

      nextTeams = nextTeams.map((t) => ({
        ...t,
        qualifiedForFinals: qualifiedIds.has(t.id),
        group: finalsDraw.updated.get(t.id),
      }));
      nextMatches = [...nextMatches, ...finalsDraw.matches];
      nextStage = 'GROUP_MD1';

      const userQualified = qualifiedIds.has(state.userTeamId);
      const userTeam = nextTeams.find((t) => t.id === state.userTeamId);
      drawNotification = userQualified
        ? `🎉 SELAMAT! Timnas ${userTeam?.name} LOLOS Kualifikasi & tergabung di Grup ${userTeam?.group} Putaran Final Piala Dunia!`
        : `🎱 Kualifikasi Tuntas! 16 Negara terbaik telah diundi ke Grup A–D Putaran Final Piala Dunia.`;
    }
  }
  // ===== B. GROUP STAGE (2, 3, or 4 GROUPS) =====
  else if (
    state.currentStage === 'GROUP_MD1' ||
    state.currentStage === 'GROUP_MD2' ||
    state.currentStage === 'GROUP_MD3'
  ) {
    const targetMd =
      state.currentStage === 'GROUP_MD1'
        ? 1
        : state.currentStage === 'GROUP_MD2'
        ? 2
        : 3;

    nextMatches = nextMatches.map((m) => {
      if (m.stage === 'GROUP' && m.matchday === targetMd && !m.played) {
        return applyMatchSim(m, false);
      }
      return m;
    });

    if (targetMd === 1) {
      nextStage = 'GROUP_MD2';
      drawNotification =
        '⚽ Matchday 1 Fase Grup selesai! Siap menuju Matchday 2.';
    } else if (targetMd === 2) {
      nextStage = 'GROUP_MD3';
      drawNotification =
        '⚽ Matchday 2 Fase Grup selesai! Laga penentuan lolos fase gugur menanti di Matchday 3.';
    } else {
      const grpList = state.activeGroups;
      const groupTables = grpList.map((grp) =>
        calculateWorldCupGroupStandings(nextTeams, nextMatches, grp)
      );

      if (grpList.length === 2) {
        // 2-Group format (AFF Cup / AFCON): Straight to Semi-Finals!
        const [stA, stB] = groupTables;
        nextMatches.push(
          {
            id: 'INTL-SF-1',
            stage: 'SEMI_FINAL',
            matchday: 5,
            stageLabel: 'Semifinal 1 (Juara Grup A vs Runner-up Grup B)',
            homeTeamId: stA[0].teamId,
            awayTeamId: stB[1].teamId,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          },
          {
            id: 'INTL-SF-2',
            stage: 'SEMI_FINAL',
            matchday: 5,
            stageLabel: 'Semifinal 2 (Juara Grup B vs Runner-up Grup A)',
            homeTeamId: stB[0].teamId,
            awayTeamId: stA[1].teamId,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          }
        );
        nextStage = 'SEMI_FINAL';
        drawNotification = `🎱 Fase Grup ${state.editionLabel} tuntas! Semifinal resmi terbentuk!`;
      } else if (grpList.length === 3) {
        // 3-Group format (Copa América / AFC Asian Cup): Top 2 per group + Best 2 third-place teams = 8 QF teams!
        const thirdPlaced = groupTables
          .map((rows) => rows[2])
          .filter(Boolean)
          .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
        const bestThird1 = thirdPlaced[0];
        const bestThird2 = thirdPlaced[1];
        const [stA, stB, stC] = groupTables;
        const qfPairs: [string, string, string][] = [
          [stA[0].teamId, bestThird2.teamId, 'Perempat Final 1'],
          [stB[0].teamId, bestThird1.teamId, 'Perempat Final 2'],
          [stC[0].teamId, stA[1].teamId, 'Perempat Final 3'],
          [stB[1].teamId, stC[1].teamId, 'Perempat Final 4'],
        ];
        qfPairs.forEach(([hId, aId, label], idx) => {
          nextMatches.push({
            id: `INTL-QF-${idx + 1}`,
            stage: 'QUARTER_FINAL',
            matchday: 4,
            stageLabel: label,
            homeTeamId: hId,
            awayTeamId: aId,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          });
        });
        nextStage = 'QUARTER_FINAL';
        drawNotification = `🎱 Bagan 8 Besar ${state.editionLabel} resmi terbentuk!`;
      } else {
        // 4-Group format (World Cup / Euro): Top 2 per group -> 8 QF teams!
        const [stA, stB, stC, stD] = groupTables;
        const qfPairs: [string, string, string][] = [
          [stA[0].teamId, stB[1].teamId, 'Perempat Final 1 (Juara A vs Runner-up B)'],
          [stC[0].teamId, stD[1].teamId, 'Perempat Final 2 (Juara C vs Runner-up D)'],
          [stB[0].teamId, stA[1].teamId, 'Perempat Final 3 (Juara B vs Runner-up A)'],
          [stD[0].teamId, stC[1].teamId, 'Perempat Final 4 (Juara D vs Runner-up C)'],
        ];
        qfPairs.forEach(([hId, aId, label], idx) => {
          nextMatches.push({
            id: `WC-QF-${idx + 1}`,
            stage: 'QUARTER_FINAL',
            matchday: 4,
            stageLabel: label,
            homeTeamId: hId,
            awayTeamId: aId,
            played: false,
            homeGoals: 0,
            awayGoals: 0,
            scorers: [],
          });
        });
        nextStage = 'QUARTER_FINAL';
        drawNotification = `🎱 Pemberitahuan Undian Otomatis: Bagan 8 Besar ${state.editionLabel} resmi terbentuk!`;
      }
    }
  }
  // ===== C. QUARTER FINAL =====
  else if (state.currentStage === 'QUARTER_FINAL') {
    nextMatches = nextMatches.map((m) => {
      if (m.stage === 'QUARTER_FINAL' && !m.played) {
        return applyMatchSim(m, true);
      }
      return m;
    });

    const qfPlayed = nextMatches.filter((m) => m.stage === 'QUARTER_FINAL');
    const qfWinners = qfPlayed.map((m) => resolveKnockoutMatchResult(m).winnerId);

    if (qfWinners.length === 4) {
      nextMatches.push(
        {
          id: 'WC-SF-1',
          stage: 'SEMI_FINAL',
          matchday: 5,
          stageLabel: `Semifinal 1 ${state.editionLabel}`,
          homeTeamId: qfWinners[0],
          awayTeamId: qfWinners[1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          scorers: [],
        },
        {
          id: 'WC-SF-2',
          stage: 'SEMI_FINAL',
          matchday: 5,
          stageLabel: `Semifinal 2 ${state.editionLabel}`,
          homeTeamId: qfWinners[2],
          awayTeamId: qfWinners[3],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          scorers: [],
        }
      );
    }

    nextStage = 'SEMI_FINAL';
    drawNotification = `🎱 Empat negara terbaik resmi melaju ke Semifinal ${state.editionLabel}!`;
  }
  // ===== D. SEMI FINAL =====
  else if (state.currentStage === 'SEMI_FINAL') {
    nextMatches = nextMatches.map((m) => {
      if (m.stage === 'SEMI_FINAL' && !m.played) {
        return applyMatchSim(m, true);
      }
      return m;
    });

    const sfPlayed = nextMatches.filter((m) => m.stage === 'SEMI_FINAL');
    const sfResults = sfPlayed.map((m) => resolveKnockoutMatchResult(m));
    const sfWinners = sfResults.map((r) => r.winnerId);
    const sfLosers = sfResults.map((r) => r.loserId);

    if (sfWinners.length === 2 && sfLosers.length === 2) {
      nextMatches.push(
        {
          id: 'WC-3RD',
          stage: 'THIRD_PLACE',
          matchday: 6,
          stageLabel: `Perebutan Tempat Ketiga ${state.editionLabel}`,
          homeTeamId: sfLosers[0],
          awayTeamId: sfLosers[1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          scorers: [],
        },
        {
          id: 'WC-FINAL',
          stage: 'FINAL',
          matchday: 6,
          stageLabel: `Grand Final ${state.editionLabel}`,
          homeTeamId: sfWinners[0],
          awayTeamId: sfWinners[1],
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          scorers: [],
        }
      );
    }

    nextStage = 'FINAL';
    const fHome = nextTeams.find((t) => t.id === sfWinners[0])?.name || '';
    const fAway = nextTeams.find((t) => t.id === sfWinners[1])?.name || '';
    drawNotification = `🏆 Partai Puncak Final ${state.editionLabel} Resmi Terbentuk: ${fHome} vs ${fAway}!`;
  }
  // ===== E. GRAND FINAL & 3RD PLACE =====
  else if (state.currentStage === 'FINAL') {
    nextMatches = nextMatches.map((m) => {
      if ((m.stage === 'FINAL' || m.stage === 'THIRD_PLACE') && !m.played) {
        return applyMatchSim(m, true);
      }
      return m;
    });

    const finalMatch = nextMatches.find((m) => m.stage === 'FINAL');
    const thirdMatch = nextMatches.find((m) => m.stage === 'THIRD_PLACE');

    if (finalMatch) {
      const finalRes = resolveKnockoutMatchResult(finalMatch);
      championTeamId = finalRes.winnerId;
      runnerUpTeamId = finalRes.loserId;
    }
    if (thirdMatch) {
      thirdPlaceTeamId = resolveKnockoutMatchResult(thirdMatch).winnerId;
    }

    const champTeam = nextTeams.find((t) => t.id === championTeamId);
    const runnerTeam = nextTeams.find((t) => t.id === runnerUpTeamId);

    if (champTeam && runnerTeam && finalMatch) {
      pastWinners = [
        {
          year: 'Edisi Baru',
          tournament: state.editionLabel,
          champion: champTeam.name,
          runnerUp: runnerTeam.name,
          score: `${finalMatch.homeGoals} - ${finalMatch.awayGoals}`,
        },
        ...pastWinners,
      ];
      drawNotification = `👑 ${champTeam.name} Resmi Menjuarai ${state.editionLabel} usai menaklukkan ${runnerTeam.name} (${finalMatch.homeGoals}-${finalMatch.awayGoals})!`;
    }

    nextStage = 'COMPLETED';
  }

  return {
    nextState: {
      ...state,
      currentStage: nextStage,
      teams: nextTeams,
      matches: nextMatches,
      topScorers: nextTopScorers,
      drawNotification,
      championTeamId,
      runnerUpTeamId,
      thirdPlaceTeamId,
      pastWorldCupWinners: pastWinners,
    },
    newlyScoredByPlayerId,
  };
}

