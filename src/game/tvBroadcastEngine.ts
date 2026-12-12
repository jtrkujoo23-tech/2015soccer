import {
  calculateStandings,
  getManagerIndividualProfile,
  ManagerIndividualProfile,
} from './rules';
import {
  Club,
  Fixture,
  LeagueId,
  SeasonCalendarWeek,
  StandingRow,
  TransferLogEntry,
} from './types';

export type TvBroadcastTopic =
  | 'WEEK_REVIEW'
  | 'TACTICS_DEBATE'
  | 'EUROPE_UCL'
  | 'AWARDS_RECORDS';

export type TvSpeakerId = 'HOST' | 'PUNDIT_TAKTIK' | 'PUNDIT_PRAGMATIS';

export type TvBoardMode =
  | 'HEADLINES'
  | 'MATCH_STATS'
  | 'TACTICS_CLASH'
  | 'STANDINGS'
  | 'NEXT_FIXTURE';

export interface TvDialogueLine {
  speaker: TvSpeakerId;
  speakerName: string;
  text: string;
  emotion: 'CALM' | 'EXCITED' | 'ANALYTICAL' | 'DEBATE';
}

export interface TvBroadcastSegment {
  id: string;
  index: number;
  title: string;
  boardMode: TvBoardMode;
  primaryPundit: 'PUNDIT_TAKTIK' | 'PUNDIT_PRAGMATIS';
  lines: TvDialogueLine[];
  keySummary: string;
}

export interface TvBroadcastEpisode {
  id: string;
  topic: TvBroadcastTopic;
  headline: string;
  tickerItems: string[];
  segments: TvBroadcastSegment[];
  continuitySummary: string;
  source: 'gemini' | 'deterministic';
  generatedAt: string;
}

export interface TvHeadlineMatch {
  fixtureId: string;
  competition: string;
  stageLabel: string;
  homeName: string;
  homeShort: string;
  homeColor: string;
  awayName: string;
  awayShort: string;
  awayColor: string;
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
  goalSummary: string;
  motmName?: string;
}

export interface TvTacticalSnapshot {
  clubName: string;
  shortName: string;
  primaryColor: string;
  managerName: string;
  styleTitle: string;
  keyTrait: string;
  formation: string;
  mentality: string;
  passingStyle: string;
  pressing: string;
  tempo: string;
  width: string;
  defensiveLine: string;
  stubbornness: number;
}

export interface TvBroadcastDossier {
  seasonLabel: string;
  weekNumber: number;
  totalWeeks: number;
  weekLabel: string;
  userClubId: string;
  userClubName: string;
  userClubShort: string;
  userClubColor: string;
  userLeagueName: string;
  userRank: number;
  userPoints: number;
  userForm: string;
  userMatch: TvHeadlineMatch | null;
  upcomingMatch: {
    competition: string;
    homeName: string;
    homeShort: string;
    homeColor: string;
    awayName: string;
    awayShort: string;
    awayColor: string;
    opponentManagerName: string;
    opponentStyleTitle: string;
  } | null;
  headlineMatches: TvHeadlineMatch[];
  topStandings: Array<{
    rank: number;
    clubId: string;
    clubName: string;
    shortName: string;
    played: number;
    won: number;
    gd: number;
    points: number;
    primaryColor: string;
  }>;
  topScorers: Array<{
    playerName: string;
    clubShort: string;
    goals: number;
    assists: number;
  }>;
  userTactics: TvTacticalSnapshot;
  rivalTactics: TvTacticalSnapshot;
  userBudgetMillion: number;
  recentTransfers: Array<{
    playerName: string;
    fromClubShort: string;
    toClubShort: string;
    feeMillion: number;
    initiatedBy: TransferLogEntry['initiatedBy'];
    weekNumber: number;
  }>;
  uclNote: string;
  previousEpisodeSummary?: string;
}

export const TV_SPEAKER_PROFILES: Record<
  TvSpeakerId,
  { name: string; roleTitle: string; voiceName: string; stylePrompt: string }
> = {
  HOST: {
    name: 'Bung Hadi',
    roleTitle: 'Host & Moderator Studio',
    voiceName: 'Charon',
    stylePrompt:
      'Authoritative, articulate Indonesian football TV studio host, clear pacing and broadcast warmth',
  },
  PUNDIT_TAKTIK: {
    name: 'Coach Raka',
    roleTitle: 'Analis Taktik & Data xG',
    voiceName: 'Puck',
    stylePrompt:
      'Sharp, analytical Indonesian tactical football pundit, insightful and expressive when explaining formations and xG',
  },
  PUNDIT_PRAGMATIS: {
    name: 'Bang Marco',
    roleTitle: 'Pengamat Sepak Bola & Eks Pemain',
    voiceName: 'Fenrir',
    stylePrompt:
      'Passionate, candid, fiery former player pundit who debates mentality, clinical finishing, and big-match grit',
  },
};

const LEAGUE_LABELS: Record<LeagueId, string> = {
  LA_LIGA: 'La Liga BBVA',
  PREMIER_LEAGUE: 'Barclays Premier League',
  SERIE_A: 'Serie A TIM',
  BUNDESLIGA: 'Bundesliga',
  EURO_ELITE: 'Ligue 1 Prancis',
  PRIMEIRA_LIGA: 'Primeira Liga Portugal',
  EREDIVISIE: 'Eredivisie Belanda',
  SUPER_LIG: 'Süper Lig Turki',
};

function formatFixtureSummary(
  f: Fixture,
  clubsMap: Map<string, Club>
): TvHeadlineMatch | null {
  const home = clubsMap.get(f.homeClubId);
  const away = clubsMap.get(f.awayClubId);
  if (!home || !away) return null;

  const goals = f.events
    .filter((e) => e.type === 'GOAL' || e.type === 'OWN_GOAL')
    .slice(0, 6)
    .map((e) => `${e.playerName.split(' ').slice(-1)[0]} ${e.minute}'`)
    .join(', ');

  let motmName: string | undefined;
  if (f.motmPlayerId) {
    const p =
      home.players.find((pl) => pl.id === f.motmPlayerId) ||
      away.players.find((pl) => pl.id === f.motmPlayerId);
    motmName = p?.name;
  }

  return {
    fixtureId: f.id,
    competition: f.stageLabel || String(f.competition),
    stageLabel: f.stageLabel,
    homeName: home.name,
    homeShort: home.shortName,
    homeColor: home.primaryColor,
    awayName: away.name,
    awayShort: away.shortName,
    awayColor: away.primaryColor,
    homeGoals: f.homeGoals,
    awayGoals: f.awayGoals,
    homeXg: Number((f.homeXg || 0).toFixed(2)),
    awayXg: Number((f.awayXg || 0).toFixed(2)),
    homePossession: f.homePossession || 50,
    awayPossession: f.awayPossession || 50,
    homeShots: f.homeShots || 0,
    awayShots: f.awayShots || 0,
    homeShotsOnTarget: f.homeShotsOnTarget || 0,
    awayShotsOnTarget: f.awayShotsOnTarget || 0,
    goalSummary: goals || 'Duel ketat lini tengah',
    motmName,
  };
}

function toTacticalSnapshot(
  club: Club,
  profile: ManagerIndividualProfile
): TvTacticalSnapshot {
  return {
    clubName: club.name,
    shortName: club.shortName,
    primaryColor: club.primaryColor,
    managerName: club.manager2015,
    styleTitle: profile.styleTitle,
    keyTrait: profile.keyTrait,
    formation: club.tactics.formation,
    mentality: club.tactics.mentality,
    passingStyle: club.tactics.passingStyle,
    pressing: club.tactics.pressing,
    tempo: club.tactics.tempo,
    width: club.tactics.width,
    defensiveLine: club.tactics.defensiveLine,
    stubbornness: profile.stubbornness,
  };
}

export function buildTvBroadcastDossier(params: {
  clubs: Club[];
  fixtures: Fixture[];
  calendar: SeasonCalendarWeek[];
  currentWeekIdx: number;
  userClubId: string;
  seasonLabel: string;
  previousEpisodeSummary?: string;
  transferLog?: TransferLogEntry[];
}): TvBroadcastDossier {
  const {
    clubs,
    fixtures,
    calendar,
    currentWeekIdx,
    userClubId,
    seasonLabel,
    previousEpisodeSummary,
    transferLog = [],
  } = params;

  const clubsMap = new Map(clubs.map((c) => [c.id, c]));
  const userClub = clubsMap.get(userClubId) || clubs[0];
  const activeWeekObj =
    calendar[Math.max(0, Math.min(calendar.length - 1, currentWeekIdx))] ||
    calendar[0];

  const leagueClubs = clubs.filter((c) => c.leagueId === userClub.leagueId);
  const leagueFixtures = fixtures.filter(
    (f) => f.competition === userClub.leagueId
  );
  const standings: StandingRow[] = calculateStandings(
    leagueClubs,
    leagueFixtures
  );
  const userStandingIdx = standings.findIndex((r) => r.clubId === userClub.id);
  const userStanding =
    userStandingIdx >= 0 ? standings[userStandingIdx] : standings[0];

  const playedFixtures = fixtures
    .filter((f) => f.played)
    .sort((a, b) => b.calendarWeek - a.calendarWeek);

  const userPlayedMatches = playedFixtures.filter(
    (f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id
  );
  const latestUserFixture = userPlayedMatches[0] || null;
  const userMatch = latestUserFixture
    ? formatFixtureSummary(latestUserFixture, clubsMap)
    : null;

  const upcomingUserFixture =
    fixtures
      .filter(
        (f) =>
          !f.played &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
      )
      .sort((a, b) => a.calendarWeek - b.calendarWeek)[0] || null;

  const latestCompletedWeek = playedFixtures[0]?.calendarWeek || 1;
  const weekPlayedList = playedFixtures.filter(
    (f) => f.calendarWeek === latestCompletedWeek
  );
  const headlineMatches = weekPlayedList
    .slice()
    .sort(
      (a, b) =>
        b.homeGoals + b.awayGoals + Math.abs(b.homeXg - b.awayXg) -
        (a.homeGoals + a.awayGoals + Math.abs(a.homeXg - a.awayXg))
    )
    .slice(0, 4)
    .map((f) => formatFixtureSummary(f, clubsMap))
    .filter((m): m is TvHeadlineMatch => m !== null);

  // Pick rival club from latest user match, upcoming match, or league leader
  let rivalClubId: string | undefined;
  if (latestUserFixture) {
    rivalClubId =
      latestUserFixture.homeClubId === userClub.id
        ? latestUserFixture.awayClubId
        : latestUserFixture.homeClubId;
  } else if (upcomingUserFixture) {
    rivalClubId =
      upcomingUserFixture.homeClubId === userClub.id
        ? upcomingUserFixture.awayClubId
        : upcomingUserFixture.homeClubId;
  } else {
    rivalClubId =
      standings.find((r) => r.clubId !== userClub.id)?.clubId || clubs[1]?.id;
  }
  const rivalClub = (rivalClubId && clubsMap.get(rivalClubId)) || clubs[1] || userClub;

  const upcomingHome = upcomingUserFixture
    ? clubsMap.get(upcomingUserFixture.homeClubId)
    : null;
  const upcomingAway = upcomingUserFixture
    ? clubsMap.get(upcomingUserFixture.awayClubId)
    : null;
  const upcomingOpp =
    upcomingHome && upcomingAway
      ? upcomingHome.id === userClub.id
        ? upcomingAway
        : upcomingHome
      : rivalClub;
  const upcomingOppProfile = getManagerIndividualProfile(upcomingOpp);

  const allPlayers = clubs.flatMap((c) =>
    c.players.map((p) => ({ player: p, club: c }))
  );
  allPlayers.sort(
    (a, b) =>
      b.player.stats.goals - a.player.stats.goals ||
      b.player.stats.assists - a.player.stats.assists ||
      b.player.overall2015 - a.player.overall2015
  );
  const topScorers = allPlayers.slice(0, 4).map((item) => ({
    playerName: item.player.name,
    clubShort: item.club.shortName,
    goals: item.player.stats.goals,
    assists: item.player.stats.assists,
  }));

  const uclPlayedCount = fixtures.filter(
    (f) => String(f.competition).startsWith('UCL') && f.played
  ).length;
  const uclNote = userClub.inChampionsLeague
    ? `${userClub.name} bersaing di Liga Champions (Grup ${userClub.uclGroup || 'Utama'}) dengan ${uclPlayedCount} laga Eropa telah digelar.`
    : `${userClub.name} fokus penuh mengamankan zona Liga Champions dari klasemen ${LEAGUE_LABELS[userClub.leagueId]}.`;

  const prioritizedTransfers = transferLog
    .slice()
    .sort((a, b) => {
      const aUser =
        a.fromClubId === userClub.id || a.toClubId === userClub.id ? 1 : 0;
      const bUser =
        b.fromClubId === userClub.id || b.toClubId === userClub.id ? 1 : 0;
      if (bUser !== aUser) return bUser - aUser;
      return b.week - a.week || b.feeMillion - a.feeMillion;
    })
    .slice(0, 4)
    .map((tr) => ({
      playerName: tr.playerName,
      fromClubShort: tr.fromClubShort,
      toClubShort: tr.toClubShort,
      feeMillion: tr.feeMillion,
      initiatedBy: tr.initiatedBy,
      weekNumber: tr.week,
    }));

  return {
    seasonLabel,
    weekNumber: activeWeekObj?.week || 1,
    totalWeeks: calendar.length || 20,
    weekLabel: activeWeekObj?.label || `Pekan ${currentWeekIdx + 1}`,
    userClubId: userClub.id,
    userClubName: userClub.name,
    userClubShort: userClub.shortName,
    userClubColor: userClub.primaryColor,
    userLeagueName: LEAGUE_LABELS[userClub.leagueId],
    userRank: userStandingIdx >= 0 ? userStandingIdx + 1 : 1,
    userPoints: userStanding?.points || 0,
    userForm: userStanding?.form?.join('-') || 'Belum main',
    userMatch,
    upcomingMatch:
      upcomingUserFixture && upcomingHome && upcomingAway
        ? {
            competition: upcomingUserFixture.stageLabel,
            homeName: upcomingHome.name,
            homeShort: upcomingHome.shortName,
            homeColor: upcomingHome.primaryColor,
            awayName: upcomingAway.name,
            awayShort: upcomingAway.shortName,
            awayColor: upcomingAway.primaryColor,
            opponentManagerName: upcomingOpp.manager2015,
            opponentStyleTitle: upcomingOppProfile.styleTitle,
          }
        : null,
    headlineMatches,
    topStandings: standings.slice(0, 6).map((row, idx) => ({
      rank: idx + 1,
      clubId: row.clubId,
      clubName: row.clubName,
      shortName: row.shortName,
      played: row.played,
      won: row.won,
      gd: row.gd,
      points: row.points,
      primaryColor: row.primaryColor,
    })),
    topScorers,
    userTactics: toTacticalSnapshot(
      userClub,
      getManagerIndividualProfile(userClub)
    ),
    rivalTactics: toTacticalSnapshot(
      rivalClub,
      getManagerIndividualProfile(rivalClub)
    ),
    userBudgetMillion: Number((userClub.budgetMillion || 0).toFixed(1)),
    recentTransfers: prioritizedTransfers,
    uclNote,
    previousEpisodeSummary,
  };
}

const TACTIC_SPOKEN_LABELS: Record<string, string> = {
  ALL_OUT_ATTACK: 'menyerang total',
  ATTACKING: 'menyerang',
  BALANCED: 'seimbang',
  DEFENSIVE: 'bertahan',
  TIKI_TAKA_SHORT: 'tiki-taka umpan pendek',
  DIRECT_COUNTER: 'serangan balik cepat',
  MIXED: 'umpan kombinasi',
  GEGENPRESS: 'gegenpressing ketat',
  MID_BLOCK: 'blok tengah',
  LOW_BLOCK: 'blok pertahanan rendah',
  FAST_INTENSE: 'tempo tinggi penuh intensitas',
  STANDARD: 'tempo standar',
  SLOW_CONTROL: 'tempo lambat terkontrol',
  WIDE_WINGS: 'lebar memaksimalkan sayap',
  NARROW_CENTRAL: 'rapat mengunci area tengah',
  HIGH_LINE: 'garis pertahanan tinggi',
  DEEP: 'garis pertahanan dalam',
};

function humanizeTacticToken(token: string): string {
  const key = String(token || '').trim().toUpperCase();
  return TACTIC_SPOKEN_LABELS[key] || token.toLowerCase().replace(/_/g, ' ');
}

const DIGIT_WORDS_ID: Record<string, string> = {
  '0': 'nol',
  '1': 'satu',
  '2': 'dua',
  '3': 'tiga',
  '4': 'empat',
  '5': 'lima',
  '6': 'enam',
  '7': 'tujuh',
  '8': 'delapan',
  '9': 'sembilan',
};

export function normalizeTextForIndonesianSpeech(text: string): string {
  let out = String(text || '').replace(/[*`~]/g, '').trim();
  if (!out) return '';

  // Replace raw snake_case tactical constants with natural Indonesian phrases
  for (const [token, label] of Object.entries(TACTIC_SPOKEN_LABELS)) {
    out = out.replace(new RegExp(`\\b${token}\\b`, 'gi'), label);
  }
  out = out.replace(/_/g, ' ');

  // Punctuation & broadcast separators
  out = out.replace(/\s*·\s*/g, ', ');

  // Match minutes such as 90' or 65' without duplicating the word "menit"
  out = out
    .replace(/\bmenit\s+(\d{1,3})'/gi, 'menit $1')
    .replace(/\b(\d{1,3})'/g, 'menit $1');

  // Ordinal rankings such as #1 -> peringkat 1 without duplicating "peringkat"
  out = out
    .replace(/\bperingkat\s+#(\d+)/gi, 'peringkat $1')
    .replace(/#(\d+)/g, 'peringkat $1');

  // Hyphenated Indonesian prefix ke-70 -> ke 70 before score rules
  out = out.replace(/\bke-(\d+)\b/gi, 'ke $1');

  // Formations (3 or 4 digit groups separated by hyphen, e.g. 4-3-3 or 4-2-3-1)
  out = out.replace(/\b(\d)-(\d)-(\d)(?:-(\d))?\b/g, (_m, a, b, c, d) => {
    const parts = [a, b, c, d].filter(Boolean).map((n) => DIGIT_WORDS_ID[n] || n);
    return parts.join(' ');
  });

  // Two-number football scores like 2-1 -> 2 lawan 1
  out = out.replace(/\b(\d{1,2})-(\d{1,2})\b/g, '$1 lawan $2');

  // Decimals like 1.85 -> 1 koma 85
  out = out.replace(/(\d+)\.(\d+)/g, '$1 koma $2');

  // Percentages
  out = out.replace(/(\d+)\s*%/g, '$1 persen');

  // Common football abbreviations & acronyms
  out = out
    .replace(/\bxG\b/gi, 'expected goals')
    .replace(/\bUCL\b/g, 'Liga Champions')
    .replace(/\bMOTM\b/gi, 'pemain terbaik laga')
    .replace(/\bMD\s*(\d+)\b/gi, 'pekan $1')
    .replace(/\bPts\b/gi, 'poin')
    .replace(/\bvs\.?\b/gi, 'lawan')
    .replace(/\bBallon d['’]Or\b/gi, 'Ballon dor');

  // Collapse excess whitespace cleanly
  out = out.replace(/\s{2,}/g, ' ').trim();
  return out;
}

export function buildManagerQaSegment(
  dossier: TvBroadcastDossier,
  managerQuestion: string,
  segmentIndex = 5
): TvBroadcastSegment {
  const q = managerQuestion.trim();
  const um = dossier.userMatch;
  const xGText = um
    ? `catatan expected goals ${um.homeShort} ${um.homeXg.toFixed(2)} berbanding ${um.awayXg.toFixed(2)} milik ${um.awayShort}`
    : `skema ${dossier.userTactics.formation} dengan gaya ${humanizeTacticToken(dossier.userTactics.mentality)}`;

  return {
    id: `seg-qa-${Date.now()}`,
    index: segmentIndex,
    title: 'Interaktif Ruang Ganti: Menjawab Pertanyaan Manajer',
    boardMode: 'TACTICS_CLASH',
    primaryPundit: 'PUNDIT_TAKTIK',
    lines: [
      {
        speaker: 'HOST',
        speakerName: TV_SPEAKER_PROFILES.HOST.name,
        text: `Pemirsa, baru saja masuk pertanyaan langsung dari manajer ${dossier.userClubName}: "${q}". Coach Raka, kalau Anda di pinggir lapangan, bagaimana menyikapi hal ini?`,
        emotion: 'EXCITED',
      },
      {
        speaker: 'PUNDIT_TAKTIK',
        speakerName: TV_SPEAKER_PROFILES.PUNDIT_TAKTIK.name,
        text: `Wah, pertanyaan yang sangat tepat, Bung Hadi. Kalau kita bedah ${xGText}, kunci ${dossier.userClubName} ada pada keseimbangan ${humanizeTacticToken(dossier.userTactics.tempo)} dan pola ${humanizeTacticToken(dossier.userTactics.pressing)} supaya tidak kecolongan celah antar-lini oleh tim asuhan ${dossier.rivalTactics.managerName}.`,
        emotion: 'ANALYTICAL',
      },
      {
        speaker: 'HOST',
        speakerName: TV_SPEAKER_PROFILES.HOST.name,
        text: `Masukan yang lugas sekali untuk persiapan ${dossier.userClubShort} menatap laga berikutnya dari peringkat #${dossier.userRank}.`,
        emotion: 'CALM',
      },
    ],
    keySummary: `Jawaban studio atas pertanyaan manajer tentang ${q.slice(0, 60)}.`,
  };
}

export function buildDeterministicBroadcastEpisode(
  dossier: TvBroadcastDossier,
  topic: TvBroadcastTopic,
  managerQuestion?: string
): TvBroadcastEpisode {
  const um = dossier.userMatch;
  const topHeadline = dossier.headlineMatches[0];
  const leader = dossier.topStandings[0];
  const topScorer = dossier.topScorers[0];

  const continuityLead = dossier.previousEpisodeSummary
    ? `Menyambung obrolan kita pada siaran sebelumnya tentang ${dossier.previousEpisodeSummary}, `
    : '';

  const seg1Lines: TvDialogueLine[] = [
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: `Selamat malam pemirsa, jumpa lagi di Europa Tactica Sports TV edisi ${dossier.weekLabel} musim ${dossier.seasonLabel}! ${continuityLead}pekan ini persaingan di ${dossier.userLeagueName} terasa makin panas.`,
      emotion: 'EXCITED',
    },
    {
      speaker: 'PUNDIT_TAKTIK',
      speakerName: TV_SPEAKER_PROFILES.PUNDIT_TAKTIK.name,
      text: topHeadline
        ? `Betul banget, Bung Hadi. Salah satu laga yang paling menyita perhatian tentu pertemuan ${topHeadline.homeName} melawan ${topHeadline.awayName} yang berakhir ${topHeadline.homeGoals}-${topHeadline.awayGoals}. Dari sisi taktik, intensitas serangan mereka benar-benar mengubah momentum papan atas.`
        : `Betul, Bung Hadi. Klub-klub unggulan langsung tancap gas menata komposisi terbaik demi mencuri start di klasemen sejak pekan pembuka.`,
      emotion: 'ANALYTICAL',
    },
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: `Nah, sorotan utama kita tentu mengarah ke ${dossier.userClubName} yang sekarang bertengger di peringkat #${dossier.userRank} dengan koleksi ${dossier.userPoints} poin.`,
      emotion: 'CALM',
    },
  ];

  const xgGap = um ? um.homeXg - um.awayXg : 0;
  const seg2Lines: TvDialogueLine[] = um
    ? [
        {
          speaker: 'HOST',
          speakerName: TV_SPEAKER_PROFILES.HOST.name,
          text: `Mari kita lihat layar statistik duel ${um.homeName} kontra ${um.awayName}, skor akhir ${um.homeGoals}-${um.awayGoals}. Coach Raka, apa cerita sesungguhnya di balik angka xG ${um.homeXg.toFixed(2)} lawan ${um.awayXg.toFixed(2)} ini?`,
          emotion: 'ANALYTICAL',
        },
        {
          speaker: 'PUNDIT_TAKTIK',
          speakerName: TV_SPEAKER_PROFILES.PUNDIT_TAKTIK.name,
          text:
            Math.abs(xgGap) > 0.65
              ? `Kelihatan jelas dominasinya lewat penguasaan bola ${um.homePossession}% vs ${um.awayPossession}% serta ${um.homeShotsOnTarget} berbanding ${um.awayShotsOnTarget} tembakan tepat sasaran. Momen penting dari ${um.goalSummary} jadi pembeda kualitas penyelesaian akhir.`
              : `Ini duel taktik yang sangat ketat, Bung Hadi! Kedua tim melepaskan total ${um.homeShots + um.awayShots} percobaan tembakan dengan penguasaan bola ${um.homePossession}% berbanding ${um.awayPossession}%. Efektivitas transisi lewat ${um.goalSummary} yang akhirnya menentukan hasil.`,
          emotion: 'ANALYTICAL',
        },
        {
          speaker: 'HOST',
          speakerName: TV_SPEAKER_PROFILES.HOST.name,
          text: um.motmName
            ? `Pantas saja ${um.motmName} terpilih sebagai Man of the Match berkat kontribusi nyatanya sepanjang laga.`
            : `Pertandingan dengan tensi tinggi yang pasti memberi banyak catatan berharga bagi staf pelatih.`,
          emotion: 'CALM',
        },
      ]
    : [
        {
          speaker: 'HOST',
          speakerName: TV_SPEAKER_PROFILES.HOST.name,
          text: `Menjelang kickoff perdana ${dossier.userClubName}, Coach Raka memantau kesiapan skuad di sesi latihan terakhir dengan pakem ${dossier.userTactics.formation}.`,
          emotion: 'CALM',
        },
        {
          speaker: 'PUNDIT_TAKTIK',
          speakerName: TV_SPEAKER_PROFILES.PUNDIT_TAKTIK.name,
          text: `Kombinasi ${humanizeTacticToken(dossier.userTactics.passingStyle)} dan ${humanizeTacticToken(dossier.userTactics.defensiveLine)} terlihat sudah klik. Tinggal bagaimana lini tengah menjaga ${humanizeTacticToken(dossier.userTactics.tempo)} sejak menit pertama.`,
          emotion: 'ANALYTICAL',
        },
      ];

  const seg3Lines: TvDialogueLine[] = [
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: `Sekarang kita masuk ke sesi debat paling ditunggu! Bang Marco, kalau melihat adu taktik ${dossier.userClubName} dengan ${dossier.userTactics.formation} dan pendekatan ${humanizeTacticToken(dossier.userTactics.mentality)} melawan filosofi ${dossier.rivalTactics.managerName} bersama ${dossier.rivalTactics.clubName}, siapa yang lebih siap secara mental?`,
      emotion: 'DEBATE',
    },
    {
      speaker: 'PUNDIT_PRAGMATIS',
      speakerName: TV_SPEAKER_PROFILES.PUNDIT_PRAGMATIS.name,
      text: `Jangan pernah tertipu statistik di atas kertas, Bung Hadi! ${dossier.rivalTactics.managerName} itu pelatih bertangan dingin yang terkenal dengan ciri khas ${dossier.rivalTactics.keyTrait}. Kalau ${dossier.userClubShort} memaksakan ${humanizeTacticToken(dossier.userTactics.tempo)} tanpa disiplin bertahan, serangan balik mereka bisa sangat mematikan di 15 menit terakhir!`,
      emotion: 'DEBATE',
    },
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: `Ciri khas pragmatis yang selalu jadi senjata rahasia ${dossier.rivalTactics.shortName}. Tapi keberanian ${dossier.userClubShort} bermain ${humanizeTacticToken(dossier.userTactics.width)} bukankah juga sering bikin lawan tertekan?`,
      emotion: 'EXCITED',
    },
    {
      speaker: 'PUNDIT_PRAGMATIS',
      speakerName: TV_SPEAKER_PROFILES.PUNDIT_PRAGMATIS.name,
      text: `Betul, asal pemain kunci menjaga stamina di atas 65% sampai menit ke-70 dan pergantian pemain dilakukan tepat waktu. Di panggung elite Eropa, detail kecil semacam itu yang menentukan juara.`,
      emotion: 'DEBATE',
    },
  ];

  const seg4Lines: TvDialogueLine[] = [
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: `Kita geser ke peta klasemen dan kancah Eropa. ${dossier.uclNote} Untuk sementara ${leader ? `${leader.clubName} masih memimpin klasemen dengan ${leader.points} poin` : 'persaingan papan atas berlangsung sangat ketat'}.`,
      emotion: 'CALM',
    },
    {
      speaker: 'PUNDIT_PRAGMATIS',
      speakerName: TV_SPEAKER_PROFILES.PUNDIT_PRAGMATIS.name,
      text:
        dossier.recentTransfers.length > 0
          ? `Apalagi bursa transfer juga ikut memanaskan persaingan! Kepindahan ${dossier.recentTransfers[0].playerName} dari ${dossier.recentTransfers[0].fromClubShort} ke ${dossier.recentTransfers[0].toClubShort} senilai ${dossier.recentTransfers[0].feeMillion.toFixed(1)} juta euro memberi warna baru di kompetisi.`
          : topScorer && topScorer.goals > 0
          ? `Dan coba lihat daftar pencetak gol terbanyak! ${topScorer.playerName} dari ${topScorer.clubShort} sudah mengemas ${topScorer.goals} gol dan ${topScorer.assists} assist. Kalau ketajamannya terjaga terus, kandidat kuat Ballon d'Or musim ini sudah makin jelas.`
          : `Semua penyerang top Eropa sedang memburu keran gol pembuka mereka. Konsistensi di Liga Domestik dan Liga Champions bakal menentukan siapa yang pantas meraih Ballon d'Or akhir musim nanti.`,
      emotion: 'EXCITED',
    },
  ];

  const seg5Lines: TvDialogueLine[] = [
    {
      speaker: 'HOST',
      speakerName: TV_SPEAKER_PROFILES.HOST.name,
      text: dossier.upcomingMatch
        ? `Sebagai penutup, pekan depan kita bakal menyaksikan duel ${dossier.upcomingMatch.homeName} melawan ${dossier.upcomingMatch.awayName}. Coach Raka, apa satu kunci terpenting untuk meredam racikan ${dossier.upcomingMatch.opponentManagerName}?`
        : `Sebagai penutup edisi malam ini, Coach Raka melihat fokus utama untuk pekan pertandingan berikutnya.`,
      emotion: 'CALM',
    },
    {
      speaker: 'PUNDIT_TAKTIK',
      speakerName: TV_SPEAKER_PROFILES.PUNDIT_TAKTIK.name,
      text: dossier.upcomingMatch
        ? `Yang wajib diwaspadai tentu gaya ${dossier.upcomingMatch.opponentStyleTitle} racikan ${dossier.upcomingMatch.opponentManagerName}. Mengontrol ruang tengah dan memanfaatkan situasi bola mati sejak menit awal bakal sangat krusial. Terima kasih pemirsa, sampai jumpa di edisi berikutnya!`
        : `Kuncinya jaga rotasi pemain inti, pertahankan kekompakan formasi, dan tuntaskan setiap peluang di kotak penalti. Sampai berjumpa di siaran studio berikutnya!`,
      emotion: 'ANALYTICAL',
    },
  ];

  const segments: TvBroadcastSegment[] = [
    {
      id: 'seg-1-headlines',
      index: 0,
      title: 'Pembukaan & Headline Pekan Ini',
      boardMode: 'HEADLINES',
      primaryPundit: 'PUNDIT_TAKTIK',
      lines: seg1Lines,
      keySummary: `${dossier.userClubName} di peringkat #${dossier.userRank} (${dossier.userPoints} Pts) pada ${dossier.weekLabel}.`,
    },
    {
      id: 'seg-2-stats',
      index: 1,
      title: 'Bedah Laga, Statistik & xG',
      boardMode: 'MATCH_STATS',
      primaryPundit: 'PUNDIT_TAKTIK',
      lines: seg2Lines,
      keySummary: um
        ? `Analisis laga ${um.homeShort} ${um.homeGoals}-${um.awayGoals} ${um.awayShort} (xG ${um.homeXg}-${um.awayXg}).`
        : `Persiapan awal musim ${dossier.userClubName}.`,
    },
    {
      id: 'seg-3-tactics',
      index: 2,
      title: 'Debat Taktik & Filosofi Pelatih',
      boardMode: 'TACTICS_CLASH',
      primaryPundit: 'PUNDIT_PRAGMATIS',
      lines: seg3Lines,
      keySummary: `Benturan filosofi ${dossier.userTactics.managerName} vs ${dossier.rivalTactics.managerName} (${dossier.rivalTactics.styleTitle}).`,
    },
    {
      id: 'seg-4-standings',
      index: 3,
      title: 'Klasemen Eropa, UCL & Top Skor',
      boardMode: 'STANDINGS',
      primaryPundit: 'PUNDIT_PRAGMATIS',
      lines: seg4Lines,
      keySummary: leader
        ? `Persaingan gelar dipimpin ${leader.clubName} (${leader.points} Pts).`
        : 'Persaingan Liga & UCL.',
    },
    {
      id: 'seg-5-preview',
      index: 4,
      title: 'Prediksi Pekan Depan & Penutup',
      boardMode: 'NEXT_FIXTURE',
      primaryPundit: 'PUNDIT_TAKTIK',
      lines: seg5Lines,
      keySummary: dossier.upcomingMatch
        ? `Pratinjau ${dossier.upcomingMatch.homeShort} vs ${dossier.upcomingMatch.awayShort}.`
        : 'Penutup siaran.',
    },
  ];

  // Reorder emphasis based on requested topic so clicking a topic puts it front & center
  if (topic === 'TACTICS_DEBATE') {
    const tactics = segments[2];
    const stats = segments[1];
    segments[1] = { ...tactics, index: 1 };
    segments[2] = { ...stats, index: 2 };
  } else if (topic === 'EUROPE_UCL' || topic === 'AWARDS_RECORDS') {
    const standings = segments[3];
    const stats = segments[1];
    segments[1] = { ...standings, index: 1 };
    segments[3] = { ...stats, index: 3 };
  }

  if (managerQuestion && managerQuestion.trim().length > 0) {
    segments.push(buildManagerQaSegment(dossier, managerQuestion, segments.length));
  }

  const headline =
    topic === 'TACTICS_DEBATE'
      ? `Bedah Taktik: ${dossier.userClubShort} vs Filosofi ${dossier.rivalTactics.managerName}`
      : topic === 'EUROPE_UCL'
      ? `Radar Liga Champions & Klasemen ${dossier.userLeagueName}`
      : topic === 'AWARDS_RECORDS'
      ? `Bursa Top Skor & Kandidat Ballon d'Or ${dossier.seasonLabel}`
      : `Laporan Utama ${dossier.weekLabel}: Sorotan ${dossier.userClubName}`;

  const tickerItems: string[] = [
    `${dossier.userLeagueName}: ${dossier.userClubName} di posisi #${dossier.userRank} (${dossier.userPoints} Poin)`,
    ...dossier.recentTransfers.slice(0, 2).map(
      (tr) =>
        `Bursa Transfer: ${tr.playerName} (${tr.fromClubShort} -> ${tr.toClubShort}, ${tr.feeMillion.toFixed(1)}M Euro)`
    ),
    ...dossier.headlineMatches.map(
      (m) =>
        `${m.competition}: ${m.homeShort} ${m.homeGoals}-${m.awayGoals} ${m.awayShort} (xG ${m.homeXg}-${m.awayXg})`
    ),
    ...(topScorer && topScorer.goals > 0
      ? [
          `Top Skor Sementara: ${topScorer.playerName} (${topScorer.clubShort}) · ${topScorer.goals} Gol`,
        ]
      : []),
    dossier.uclNote,
  ];

  return {
    id: `ep-${dossier.userClubId}-w${dossier.weekNumber}-${topic}`,
    topic,
    headline,
    tickerItems,
    segments,
    continuitySummary: `${dossier.userClubName} (#${dossier.userRank}, ${dossier.userPoints} poin) serta duel taktik melawan ${dossier.rivalTactics.managerName}`,
    source: 'deterministic',
    generatedAt: new Date().toISOString(),
  };
}

export function sanitizeAiEpisodePayload(
  raw: unknown,
  fallback: TvBroadcastEpisode
): TvBroadcastEpisode {
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const rawSegments = Array.isArray(obj.segments) ? obj.segments : [];
  if (rawSegments.length === 0) return fallback;

  const normalizedSegments: TvBroadcastSegment[] = [];
  const validBoards: TvBoardMode[] = [
    'HEADLINES',
    'MATCH_STATS',
    'TACTICS_CLASH',
    'STANDINGS',
    'NEXT_FIXTURE',
  ];

  rawSegments.slice(0, 6).forEach((segRaw, idx) => {
    if (!segRaw || typeof segRaw !== 'object') return;
    const s = segRaw as Record<string, unknown>;
    const rawLines = Array.isArray(s.lines) ? s.lines : [];
    const primaryPundit: 'PUNDIT_TAKTIK' | 'PUNDIT_PRAGMATIS' =
      s.primaryPundit === 'PUNDIT_PRAGMATIS'
        ? 'PUNDIT_PRAGMATIS'
        : 'PUNDIT_TAKTIK';

    const cleanLines: TvDialogueLine[] = [];
    for (const lnRaw of rawLines) {
      if (!lnRaw || typeof lnRaw !== 'object') continue;
      const l = lnRaw as Record<string, unknown>;
      const text = typeof l.text === 'string' ? l.text.trim() : '';
      if (!text) continue;
      // Enforce 2 speakers per segment (HOST + segment's primaryPundit) for Gemini multi-speaker TTS compatibility
      const speaker: TvSpeakerId =
        l.speaker === 'HOST' ? 'HOST' : primaryPundit;
      const emotion: TvDialogueLine['emotion'] =
        l.emotion === 'EXCITED' ||
        l.emotion === 'ANALYTICAL' ||
        l.emotion === 'DEBATE'
          ? l.emotion
          : 'CALM';
      cleanLines.push({
        speaker,
        speakerName: TV_SPEAKER_PROFILES[speaker].name,
        text,
        emotion,
      });
    }

    if (cleanLines.length === 0) return;

    const boardMode = validBoards.includes(s.boardMode as TvBoardMode)
      ? (s.boardMode as TvBoardMode)
      : fallback.segments[idx % fallback.segments.length]?.boardMode ||
        'HEADLINES';

    normalizedSegments.push({
      id:
        typeof s.id === 'string' && s.id.trim()
          ? s.id.trim()
          : `seg-ai-${idx + 1}`,
      index: normalizedSegments.length,
      title:
        typeof s.title === 'string' && s.title.trim()
          ? s.title.trim()
          : fallback.segments[idx % fallback.segments.length]?.title ||
            `Segmen ${idx + 1}`,
      boardMode,
      primaryPundit,
      lines: cleanLines,
      keySummary:
        typeof s.keySummary === 'string' && s.keySummary.trim()
          ? s.keySummary.trim()
          : cleanLines[0].text.slice(0, 90),
    });
  });

  if (normalizedSegments.length === 0) return fallback;

  return {
    ...fallback,
    headline:
      typeof obj.headline === 'string' && obj.headline.trim()
        ? obj.headline.trim()
        : fallback.headline,
    tickerItems:
      Array.isArray(obj.tickerItems) && obj.tickerItems.length > 0
        ? obj.tickerItems
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .slice(0, 6)
        : fallback.tickerItems,
    segments: normalizedSegments,
    continuitySummary:
      typeof obj.continuitySummary === 'string' && obj.continuitySummary.trim()
        ? obj.continuitySummary.trim()
        : fallback.continuitySummary,
    source: 'gemini',
    generatedAt: new Date().toISOString(),
  };
}

export type StudioShotType =
  | 'WIDE'
  | 'HOST'
  | 'PUNDIT_TAKTIK'
  | 'PUNDIT_PRAGMATIS'
  | 'TWO_SHOT_TAKTIK'
  | 'TWO_SHOT_PRAGMATIS'
  | 'MONITOR';

export type NpcGestureMode =
  | 'IDLE_LISTEN'
  | 'LISTEN_NOD'
  | 'SPEAK_EXPLAIN'
  | 'SPEAK_POINT_BOARD'
  | 'SPEAK_DEBATE_SLAM'
  | 'CHECK_TABLET';

export type GazeTarget =
  | 'CAMERA'
  | 'HOST'
  | 'PUNDIT_TAKTIK'
  | 'PUNDIT_PRAGMATIS'
  | 'MONITOR'
  | 'TABLET';

export interface NpcChoreographyState {
  speakerId: TvSpeakerId;
  isSpeaking: boolean;
  gesture: NpcGestureMode;
  gazeTarget: GazeTarget;
  leanForward: number;
  torsoYawOffset: number;
  headTiltZ: number;
  browRaise: number;
  nodIntensity: number;
}

export interface SmartDirectorDirective {
  shot: StudioShotType;
  shotCode: string;
  shotLabel: string;
  dollyZoomFactor: number;
  orbitDriftScale: number;
  highlightBoard: boolean;
  npcs: Record<TvSpeakerId, NpcChoreographyState>;
}

const SHOT_METADATA: Record<StudioShotType, { code: string; label: string }> = {
  WIDE: { code: 'CAM 1', label: 'Crane Studio Wide' },
  HOST: { code: 'CAM 2', label: 'Close-Up Bung Hadi' },
  PUNDIT_TAKTIK: { code: 'CAM 3', label: 'Close-Up Coach Raka' },
  PUNDIT_PRAGMATIS: { code: 'CAM 4', label: 'Close-Up Bang Marco' },
  TWO_SHOT_TAKTIK: { code: 'CAM 5A', label: 'Two-Shot Debat Taktik' },
  TWO_SHOT_PRAGMATIS: { code: 'CAM 5B', label: 'Two-Shot Debat Mentalitas' },
  MONITOR: { code: 'CAM 6', label: 'Layar Taktik & Statistik' },
};

export function resolveSmartStudioDirectorState(params: {
  activeSpeaker: TvSpeakerId;
  primaryPundit: 'PUNDIT_TAKTIK' | 'PUNDIT_PRAGMATIS';
  emotion: TvDialogueLine['emotion'];
  boardMode: TvBoardMode;
  lineText: string;
  segmentIdx: number;
  lineIdx: number;
  totalLines: number;
  lineElapsedSec: number;
  isPlaying: boolean;
  cameraPreset: 'AUTO' | StudioShotType;
}): SmartDirectorDirective {
  const {
    activeSpeaker,
    primaryPundit,
    emotion,
    boardMode,
    lineText,
    segmentIdx,
    lineIdx,
    totalLines,
    lineElapsedSec,
    isPlaying,
    cameraPreset,
  } = params;

  const text = String(lineText || '');
  const mentionsBoardData =
    /(\bxG\b|expected goals|statistik|layar|klasemen|formasi|\d-\d-\d|tembakan|penguasaan bola|peringkat|poin|gol|papan)/i.test(
      text
    );
  const mentionsRaka = /Coach Raka|\bRaka\b/i.test(text);
  const mentionsMarco = /Bang Marco|\bMarco\b/i.test(text);
  const mentionsHadi = /Bung Hadi|\bHadi\b/i.test(text);
  const isHeated =
    emotion === 'DEBATE' ||
    /(!|jangan pernah|mematikan|kunci|wajib|krusial|panas|tegas)/i.test(text);

  let shot: StudioShotType = 'HOST';

  if (cameraPreset !== 'AUTO') {
    shot = cameraPreset;
  } else if (!isPlaying && boardMode === 'TACTICS_CLASH') {
    shot = 'MONITOR';
  } else {
    // 1. Opening / Closing Crane Wide Shot
    const isShowOpening =
      segmentIdx === 0 && lineIdx === 0 && lineElapsedSec < 2.1;
    const isLineClosingBeat =
      lineIdx === totalLines - 1 && lineElapsedSec > 6.2;

    // 2. Tactical Board Cut-Away when speaker explicitly dissects numbers/formations
    const isBoardCutawayWindow =
      mentionsBoardData &&
      (boardMode === 'MATCH_STATS' ||
        boardMode === 'TACTICS_CLASH' ||
        boardMode === 'STANDINGS') &&
      lineElapsedSec >= 2.3 &&
      lineElapsedSec <= 4.3;

    // 3. Dynamic Two-Shot when Host challenges a pundit or during heated back-and-forth
    const isDirectHandoffQuestion =
      activeSpeaker === 'HOST' &&
      (mentionsRaka || mentionsMarco || text.includes('?')) &&
      lineElapsedSec >= 1.8;

    const isDebateTwoShotWindow =
      (emotion === 'DEBATE' || isHeated) &&
      ((lineElapsedSec >= 0.0 && lineElapsedSec < 1.9) ||
        (lineElapsedSec >= 4.8 && lineElapsedSec < 6.8));

    if (isShowOpening || isLineClosingBeat) {
      shot = 'WIDE';
    } else if (isBoardCutawayWindow) {
      shot = 'MONITOR';
    } else if (isDirectHandoffQuestion) {
      if (mentionsRaka) {
        shot = 'TWO_SHOT_TAKTIK';
      } else if (mentionsMarco) {
        shot = 'TWO_SHOT_PRAGMATIS';
      } else {
        shot =
          primaryPundit === 'PUNDIT_TAKTIK'
            ? 'TWO_SHOT_TAKTIK'
            : 'TWO_SHOT_PRAGMATIS';
      }
    } else if (isDebateTwoShotWindow) {
      if (activeSpeaker === 'PUNDIT_TAKTIK') {
        shot = 'TWO_SHOT_TAKTIK';
      } else if (activeSpeaker === 'PUNDIT_PRAGMATIS') {
        shot = 'TWO_SHOT_PRAGMATIS';
      } else {
        shot =
          primaryPundit === 'PUNDIT_TAKTIK'
            ? 'TWO_SHOT_TAKTIK'
            : 'TWO_SHOT_PRAGMATIS';
      }
    } else {
      shot = activeSpeaker;
    }
  }

  // Smooth progressive dolly-in factor as a speaker builds their point
  const dollyZoomFactor =
    shot === 'HOST' || shot === 'PUNDIT_TAKTIK' || shot === 'PUNDIT_PRAGMATIS'
      ? Math.min(0.24, lineElapsedSec * 0.032 + (isHeated ? 0.06 : 0))
      : shot === 'TWO_SHOT_TAKTIK' || shot === 'TWO_SHOT_PRAGMATIS'
      ? 0.08
      : 0;

  const orbitDriftScale =
    shot === 'WIDE' ? 1.35 : shot === 'MONITOR' ? 0.4 : 0.85;

  const secondaryPundit: TvSpeakerId =
    primaryPundit === 'PUNDIT_TAKTIK' ? 'PUNDIT_PRAGMATIS' : 'PUNDIT_TAKTIK';

  const buildNpcState = (id: TvSpeakerId): NpcChoreographyState => {
    const speaking = isPlaying && id === activeSpeaker;

    if (speaking) {
      let gesture: NpcGestureMode = 'SPEAK_EXPLAIN';
      if (mentionsBoardData && lineElapsedSec >= 1.2 && lineElapsedSec <= 4.8) {
        gesture = 'SPEAK_POINT_BOARD';
      } else if (isHeated) {
        gesture = 'SPEAK_DEBATE_SLAM';
      }

      let gazeTarget: GazeTarget = 'CAMERA';
      if (gesture === 'SPEAK_POINT_BOARD' && lineElapsedSec < 3.4) {
        gazeTarget = 'MONITOR';
      } else if (mentionsRaka && id !== 'PUNDIT_TAKTIK') {
        gazeTarget = 'PUNDIT_TAKTIK';
      } else if (mentionsMarco && id !== 'PUNDIT_PRAGMATIS') {
        gazeTarget = 'PUNDIT_PRAGMATIS';
      } else if (mentionsHadi && id !== 'HOST') {
        gazeTarget = 'HOST';
      } else if (
        (shot === 'TWO_SHOT_TAKTIK' || shot === 'TWO_SHOT_PRAGMATIS') &&
        lineElapsedSec > 1.5 &&
        lineElapsedSec < 3.6
      ) {
        gazeTarget =
          id === 'HOST' ? primaryPundit : 'HOST';
      }

      const torsoYawOffset =
        gesture === 'SPEAK_POINT_BOARD'
          ? id === 'PUNDIT_TAKTIK'
            ? -0.22
            : id === 'PUNDIT_PRAGMATIS'
            ? 0.22
            : 0.18
          : gazeTarget === 'PUNDIT_TAKTIK'
          ? 0.14
          : gazeTarget === 'PUNDIT_PRAGMATIS'
          ? -0.14
          : 0;

      return {
        speakerId: id,
        isSpeaking: true,
        gesture,
        gazeTarget,
        leanForward:
          gesture === 'SPEAK_DEBATE_SLAM'
            ? 0.095
            : gesture === 'SPEAK_POINT_BOARD'
            ? 0.04
            : 0.055,
        torsoYawOffset,
        headTiltZ:
          emotion === 'ANALYTICAL'
            ? 0.035
            : emotion === 'DEBATE'
            ? -0.03
            : 0.015,
        browRaise:
          emotion === 'EXCITED'
            ? 0.75
            : emotion === 'DEBATE'
            ? -0.45
            : 0.35,
        nodIntensity: isHeated ? 0.85 : 0.5,
      };
    }

    // Non-speaking NPC reaction logic
    const isSecondaryIdlePundit =
      id === secondaryPundit && activeSpeaker !== id;

    if (
      isSecondaryIdlePundit &&
      mentionsBoardData &&
      lineElapsedSec >= 1.0 &&
      lineElapsedSec <= 3.8
    ) {
      return {
        speakerId: id,
        isSpeaking: false,
        gesture: 'CHECK_TABLET',
        gazeTarget: 'TABLET',
        leanForward: 0.06,
        torsoYawOffset: 0,
        headTiltZ: 0.03,
        browRaise: 0.15,
        nodIntensity: 0.2,
      };
    }

    if (shot === 'MONITOR' && mentionsBoardData) {
      return {
        speakerId: id,
        isSpeaking: false,
        gesture: 'IDLE_LISTEN',
        gazeTarget: 'MONITOR',
        leanForward: 0.02,
        torsoYawOffset: id === 'PUNDIT_TAKTIK' ? -0.16 : id === 'PUNDIT_PRAGMATIS' ? 0.16 : 0.12,
        headTiltZ: 0.02,
        browRaise: 0.25,
        nodIntensity: 0.25,
      };
    }

    return {
      speakerId: id,
      isSpeaking: false,
      gesture: 'LISTEN_NOD',
      gazeTarget: activeSpeaker,
      leanForward: isHeated ? 0.065 : 0.03,
      torsoYawOffset:
        activeSpeaker === 'PUNDIT_TAKTIK' && id === 'HOST'
          ? 0.12
          : activeSpeaker === 'PUNDIT_PRAGMATIS' && id === 'HOST'
          ? -0.12
          : activeSpeaker === 'HOST' && id === 'PUNDIT_TAKTIK'
          ? -0.1
          : activeSpeaker === 'HOST' && id === 'PUNDIT_PRAGMATIS'
          ? 0.1
          : 0,
      headTiltZ: id === 'PUNDIT_TAKTIK' ? 0.04 : -0.035,
      browRaise: isHeated ? -0.2 : 0.2,
      nodIntensity: isHeated ? 0.75 : 0.45,
    };
  };

  const meta = SHOT_METADATA[shot] || SHOT_METADATA.WIDE;

  return {
    shot,
    shotCode: meta.code,
    shotLabel: meta.label,
    dollyZoomFactor,
    orbitDriftScale,
    highlightBoard: mentionsBoardData || shot === 'MONITOR',
    npcs: {
      HOST: buildNpcState('HOST'),
      PUNDIT_TAKTIK: buildNpcState('PUNDIT_TAKTIK'),
      PUNDIT_PRAGMATIS: buildNpcState('PUNDIT_PRAGMATIS'),
    },
  };
}

