import { useMemo, useState } from 'react';
import { soundEngine } from '../game/audio';
import { LEAGUE_META } from '../game/data2015';
import {
  DomesticCupCompetition,
  getDomesticCupRoundLabel,
} from '../game/domesticCups';
import {
  calculateBallonDorAndSeasonAwards,
  CareerHistoryArchive,
} from '../game/recordsAndWorldCup';
import {
  calculateStandings,
  calculateTeamStrength,
  getDisplayShortName,
} from '../game/rules';
import {
  Club,
  Fixture,
  LeagueId,
  ManagerTab,
  Player,
  SeasonCalendarWeek,
  StandingRow,
  TransferLogEntry,
} from '../game/types';
import {
  ClubBadge,
  ClubFormBadges,
  CountryFlag,
  LeagueLogo,
} from './EmblemsAndCards';
import { PlayerPortrait } from './PlayerPortrait';

type NewspaperEdition = 'ALL' | 'MARCA' | 'GAZZETTA' | 'CHRONICLE';
export type NewspaperPageId = 1 | 2 | 3 | 4 | 5 | 'ALL_PAGES';

interface NewsCenterModalProps {
  clubs: Club[];
  fixtures: Fixture[];
  userClub: Club;
  homeClub: Club;
  awayClub: Club;
  featuredFixture?: Fixture;
  userPlaysThisWeek: boolean;
  userRank: number;
  userStandingRow?: StandingRow;
  currentCalendarWeek: SeasonCalendarWeek;
  calendar?: SeasonCalendarWeek[];
  totalWeeks: number;
  currentTopScorer?: { player: Player; club: Club };
  seasonLabel?: string;
  domesticCups?: DomesticCupCompetition[];
  careerArchive?: CareerHistoryArchive;
  transferLog?: TransferLogEntry[];
  onClose: () => void;
  onNavigateTab: (tab: ManagerTab) => void;
}

const NEWSPAPER_PAGES: {
  id: NewspaperPageId;
  shortLabel: string;
  title: string;
  subtitle: string;
}[] = [
  {
    id: 1,
    shortLabel: 'Hal. 1 · Utama',
    title: 'Halaman 1 — Liputan Utama, Kronologi & Konferensi Pers',
    subtitle: 'Tajuk utama, jalannya pertandingan menit-ke-menit, dan kutipan ruang ganti',
  },
  {
    id: 2,
    shortLabel: 'Hal. 2 · Taktik & Pagelle',
    title: 'Halaman 2 — Bedah Taktik, Duel Bintang & Rapor Pagelle 11 Pemain',
    subtitle: 'Papan analisis formasi, perbandingan atribut kunci, dan nilai rapor starter',
  },
  {
    id: 3,
    shortLabel: 'Hal. 3 · 8 Liga & Piala',
    title: 'Halaman 3 — Keliling 8 Liga Eropa, Piala Domestik & Liga Champions',
    subtitle: 'Peta pemuncak klasemen lintas negara, hasil piala nasional, dan panggung UCL',
  },
  {
    id: 4,
    shortLabel: 'Hal. 4 · Ballon d’Or & Rekor',
    title: 'Halaman 4 — Radar Ballon d’Or, Sepatu Emas, Kopa U-21 & Sejarah',
    subtitle: 'Power ranking kandidat penghargaan Eropa dan milestone sepanjang masa',
  },
  {
    id: 5,
    shortLabel: 'Hal. 5 · Gosip & Kolom Opini',
    title: 'Halaman 5 — Bursa Rumor, Ruang Ganti, Medis & Evaluasi Direksi',
    subtitle: 'Laporan rahasia pemandu bakat, rekomendasi rotasi fisik, dan esai kolumnis',
  },
  {
    id: 'ALL_PAGES',
    shortLabel: '📖 Semua Hal. (1–5)',
    title: 'Edisi Lengkap (Halaman 1 s/d Halaman 5)',
    subtitle: 'Baca seluruh rubrik dan halaman surat kabar secara berurutan',
  },
];

const ALL_LEAGUES: LeagueId[] = [
  'LA_LIGA',
  'PREMIER_LEAGUE',
  'SERIE_A',
  'BUNDESLIGA',
  'EURO_ELITE',
  'PRIMEIRA_LIGA',
  'EREDIVISIE',
  'SUPER_LIG',
];

function computePlayerMatchPagella(
  player: Player,
  fx: Fixture | undefined,
  teamWon: boolean,
  teamLost: boolean
): { score: string; comment: string } {
  let num = 6.5 + (player.overall2015 - 78) * 0.04;
  let goalsInMatch = 0;
  let assistsInMatch = 0;
  let yellowInMatch = false;
  let redInMatch = false;

  if (fx && fx.played) {
    for (const ev of fx.events) {
      if (ev.playerId === player.id) {
        if (ev.type === 'GOAL') goalsInMatch++;
        if (ev.type === 'YELLOW') yellowInMatch = true;
        if (ev.type === 'RED') redInMatch = true;
      }
      if (ev.secondaryPlayerId === player.id && ev.type === 'GOAL') {
        assistsInMatch++;
      }
    }
    num += goalsInMatch * 1.15 + assistsInMatch * 0.65;
    if (teamWon) num += 0.45;
    if (teamLost) num -= 0.35;
    if (yellowInMatch) num -= 0.25;
    if (redInMatch) num -= 1.5;
  } else if (player.stats.apps > 0) {
    num = player.stats.ratingSum / player.stats.apps;
  }

  const clamped = Math.max(4.5, Math.min(9.8, num));
  const score = clamped.toFixed(1);

  let comment = 'Menjaga disiplin posisi sesuai instruksi taktik pelatih.';
  if (redInMatch || (player.suspendedMatches ?? 0) > 0) {
    comment = 'Emosi meledak! Kartu merah merugikan keseimbangan tim.';
  } else if (goalsInMatch >= 2) {
    comment = `Tajam luar biasa! Mencetak ${goalsInMatch} gol penentu di kotak penalti.`;
  } else if (goalsInMatch === 1 && assistsInMatch >= 1) {
    comment = 'Motor serangan komplet: menyumbang 1 gol dan 1 assist krusial.';
  } else if (goalsInMatch === 1) {
    comment = 'Insting predator! Penyelesaian akhir dingin membobol gawang lawan.';
  } else if (assistsInMatch >= 1) {
    comment = `Visi umpan brilian (${assistsInMatch} assist) membelah pertahanan lawan.`;
  } else if (player.position === 'GK') {
    comment = teamLost
      ? 'Jatuh bangun menahan gempuran meski gawang akhirnya kebobolan.'
      : 'Refleks penyelamatan krusial dan komando area penalti sangat tenang.';
  } else if (['CB', 'LB', 'RB'].includes(player.position)) {
    comment = teamLost
      ? 'Sempat kewalahan menghadapi transisi cepat lini depan lawan.'
      : 'kokoh dalam duel udara dan disiplin menutup ruang tembak.';
  } else if (['DM', 'CM', 'AM'].includes(player.position)) {
    comment =
      player.abilities.passing >= 85
        ? 'Metronom lini tengah, mendikte tempo dan distribusi bola akurat.'
        : 'Kerja keras menjelajah lapangan dan memutus alur serangan lawan.';
  } else if (clamped >= 7.6) {
    comment = 'Pergerakan tanpa bola sangat cair dan terus mengancam bek lawan.';
  } else if (player.condition < 78) {
    comment = 'Mulai tampak kelelahan di babak kedua, layak masuk daftar rotasi.';
  }

  return { score, comment };
}

export function NewsCenterModal({
  clubs,
  fixtures,
  userClub,
  homeClub,
  awayClub,
  featuredFixture,
  userPlaysThisWeek,
  userRank,
  userStandingRow,
  currentCalendarWeek,
  calendar,
  totalWeeks,
  currentTopScorer,
  seasonLabel = '2014/15',
  domesticCups = [],
  careerArchive,
  transferLog = [],
  onClose,
  onNavigateTab,
}: NewsCenterModalProps) {
  const [edition, setEdition] = useState<NewspaperEdition>('ALL');
  const [activePage, setActivePage] = useState<NewspaperPageId>(1);
  const [selectedWeekNum, setSelectedWeekNum] = useState<number>(
    currentCalendarWeek.week
  );

  // Resolve week context (supports reading current week or back-issues from earlier weeks)
  const inspectedCalendarWeek: SeasonCalendarWeek = useMemo(() => {
    if (selectedWeekNum === currentCalendarWeek.week) {
      return currentCalendarWeek;
    }
    const found = calendar?.find((w) => w.week === selectedWeekNum);
    if (found) return found;
    return {
      week: selectedWeekNum,
      label: `Pekan ${selectedWeekNum}`,
      competitionType: 'LEAGUE',
      roundNumber: selectedWeekNum,
      completed: selectedWeekNum < currentCalendarWeek.week,
    };
  }, [selectedWeekNum, currentCalendarWeek, calendar]);

  const weekFixtures = useMemo(
    () => fixtures.filter((f) => f.calendarWeek === inspectedCalendarWeek.week),
    [fixtures, inspectedCalendarWeek.week]
  );

  const inspectedUserMatch = useMemo(() => {
    if (selectedWeekNum === currentCalendarWeek.week && userPlaysThisWeek && featuredFixture) {
      return featuredFixture;
    }
    return weekFixtures.find(
      (f) => f.homeClubId === userClub.id || f.awayClubId === userClub.id
    );
  }, [
    selectedWeekNum,
    currentCalendarWeek.week,
    userPlaysThisWeek,
    featuredFixture,
    weekFixtures,
    userClub.id,
  ]);

  const inspectedPlaysThisWeek = Boolean(inspectedUserMatch);
  const inspectedHomeClub = useMemo(() => {
    if (!inspectedUserMatch) return homeClub;
    return clubs.find((c) => c.id === inspectedUserMatch.homeClubId) || homeClub;
  }, [clubs, inspectedUserMatch, homeClub]);

  const inspectedAwayClub = useMemo(() => {
    if (!inspectedUserMatch) return awayClub;
    return clubs.find((c) => c.id === inspectedUserMatch.awayClubId) || awayClub;
  }, [clubs, inspectedUserMatch, awayClub]);

  const opponentClub = useMemo(() => {
    if (inspectedPlaysThisWeek && inspectedUserMatch) {
      return inspectedUserMatch.homeClubId === userClub.id
        ? inspectedAwayClub
        : inspectedHomeClub;
    }
    return (
      clubs.find((c) => c.leagueId === userClub.leagueId && c.id !== userClub.id) ||
      awayClub
    );
  }, [
    inspectedPlaysThisWeek,
    inspectedUserMatch,
    userClub.id,
    userClub.leagueId,
    inspectedAwayClub,
    inspectedHomeClub,
    clubs,
    awayClub,
  ]);

  const userStar = useMemo(
    () =>
      [...userClub.players]
        .filter((p) => p.isStarter)
        .sort(
          (a, b) =>
            b.stats.goals * 10 +
            b.overall2015 -
            (a.stats.goals * 10 + a.overall2015)
        )[0] || userClub.players[0],
    [userClub.players]
  );

  const oppStar = useMemo(
    () =>
      [...opponentClub.players]
        .filter((p) => p.isStarter)
        .sort(
          (a, b) =>
            b.stats.goals * 10 +
            b.overall2015 -
            (a.stats.goals * 10 + a.overall2015)
        )[0] || opponentClub.players[0],
    [opponentClub.players]
  );

  const userStr = useMemo(() => calculateTeamStrength(userClub), [userClub]);
  const oppStr = useMemo(
    () => calculateTeamStrength(opponentClub),
    [opponentClub]
  );
  const leagueMeta = LEAGUE_META[userClub.leagueId];

  const isMatchPlayed = Boolean(
    inspectedPlaysThisWeek && inspectedUserMatch?.played
  );
  const userWonLastFeatured = Boolean(
    isMatchPlayed &&
      inspectedUserMatch &&
      ((inspectedUserMatch.homeClubId === userClub.id &&
        inspectedUserMatch.homeGoals > inspectedUserMatch.awayGoals) ||
        (inspectedUserMatch.awayClubId === userClub.id &&
          inspectedUserMatch.awayGoals > inspectedUserMatch.homeGoals))
  );

  const userLostLastFeatured = Boolean(
    isMatchPlayed &&
      inspectedUserMatch &&
      ((inspectedUserMatch.homeClubId === userClub.id &&
        inspectedUserMatch.homeGoals < inspectedUserMatch.awayGoals) ||
        (inspectedUserMatch.awayClubId === userClub.id &&
          inspectedUserMatch.awayGoals < inspectedUserMatch.homeGoals))
  );

  // Newspaper 1 (MARCA TACTICA - Spanish sensationalist, fiery, star-focused)
  const marcaHeadline = !inspectedPlaysThisWeek
    ? `JEDA TAKTIK ${userClub.shortName.toUpperCase()}! ${getDisplayShortName(
        userStar.name
      ).toUpperCase()} MATANGKAN FORMASI DI KAMAR GANTI`
    : isMatchPlayed
    ? userWonLastFeatured
      ? `FENOMENAL! ${userClub.shortName.toUpperCase()} BUNGKAM ${opponentClub.shortName.toUpperCase()} DI ${inspectedHomeClub.stadium.toUpperCase()}!`
      : userLostLastFeatured
      ? `ALARM KRITIS DI ${userClub.shortName.toUpperCase()}! TAKTIK ${userClub.manager2015.toUpperCase()} DISOROT MEDIA SPANYOL`
      : `DRAMA SENGIT ${inspectedHomeClub.shortName.toUpperCase()} VS ${inspectedAwayClub.shortName.toUpperCase()} BERAKHIR IMBANG!`
    : `DUEL BARA API! ${userClub.shortName.toUpperCase()} SIAP GEMPUR ${opponentClub.shortName.toUpperCase()} PEKAN INI!`;

  const marcaBody = !inspectedPlaysThisWeek
    ? `Tidak bertanding di panggung ${inspectedCalendarWeek.label} memberi kesempatan emas bagi ${userClub.name} untuk memulihkan fisik pemain kunci. ${userStar.name} (OVR ${userStar.overall2015}) dilaporkan tampil tajam dalam latihan tertutup menuju laga berikutnya.`
    : isMatchPlayed && inspectedUserMatch
    ? `Pertandingan berintensitas tinggi berakhir ${inspectedUserMatch.homeGoals}-${inspectedUserMatch.awayGoals}! Statistik mencatat total ${
        inspectedUserMatch.homeShots + inspectedUserMatch.awayShots
      } tembakan dilepaskan (${
        inspectedUserMatch.homeShotsOnTarget +
        inspectedUserMatch.awayShotsOnTarget
      } tepat sasaran) dengan dominasi bola ${
        inspectedUserMatch.homePossession
      }% vs ${
        inspectedUserMatch.awayPossession
      }%. Fans ${userClub.shortName} kini menantikan konsistensi di klasemen ${leagueMeta.name}.`
    : `Laga panas menanti di ${inspectedHomeClub.stadium}! Sorotan tertuju kepada ${userStar.name} (${userStar.stats.goals} gol musim ini) untuk membongkar skema ${opponentClub.tactics.formation} racikan ${opponentClub.manager2015}.`;

  // Press conference quotes
  const userManagerQuote = !inspectedPlaysThisWeek
    ? `“Pekan jeda ini sangat berharga. Kami fokus memulihkan stamina starter dan mematangkan variasi umpan ${userClub.tactics.passingStyle} sebelum kembali bertarung.”`
    : isMatchPlayed && inspectedUserMatch
    ? userWonLastFeatured
      ? `“Para pemain mengeksekusi skema ${userClub.tactics.formation} dengan disiplin luar biasa. Kemenangan atas ${opponentClub.shortName} membuktikan mental juara ruang ganti kami.”`
      : userLostLastFeatured
      ? `“Hasil yang menyakitkan, tetapi tanggung jawab penuh ada pada saya. Kami akan mengevaluasi organisasi lini belakang dan bangkit di pekan berikutnya.”`
      : `“Satu poin dalam laga seketat ini patut dihargai, meski kami menciptakan peluang untuk memenangkan pertandingan.”`
    : `“Kami menghormati kualitas ${opponentClub.name} di bawah ${opponentClub.manager2015}, namun ${userClub.shortName} turun ke lapangan dengan satu target: mendominasi dan meraih tiga poin.”`;

  const oppManagerQuote = isMatchPlayed
    ? userWonLastFeatured
      ? `“${userClub.shortName} menghukum celah kecil kami. Transisi mereka bersama ${getDisplayShortName(
          userStar.name
        )} sangat sulit dihentikan hari ini.”`
      : userLostLastFeatured
      ? `“Rencana taktik ${opponentClub.tactics.formation} kami berjalan sempurna. Kami berhasil meredam kreator lini tengah ${userClub.shortName} sejak menit awal.”`
      : `“Pertarungan taktik yang sangat menguras energi. Kedua tim sama-sama pantas mendapatkan poin.”`
    : `“Menghadapi ${userClub.name} selalu menuntut konsentrasi 100%. Kami sudah menyiapkan antisipasi khusus untuk mengunci pergerakan ${getDisplayShortName(
        userStar.name
      )}.”`;

  // Newspaper 2 (LA GAZZETTA TATTICA - Italian tactical board, Pagelle ratings, analytical)
  const coachPagella = !inspectedPlaysThisWeek
    ? '7.0'
    : userWonLastFeatured
    ? '8.5'
    : userLostLastFeatured
    ? '5.5'
    : '7.0';

  const gazzettaTacticalVerdict =
    opponentClub.tactics.mentality === 'DEFENSIVE'
      ? `Lawan memakai blok rendah (${opponentClub.tactics.pressing}). Lebarkan serangan ke sisi sayap dengan Tempo Cepat dan manfaatkan tembakan jarak jauh.`
      : opponentClub.tactics.mentality === 'ALL_OUT_ATTACK' ||
        opponentClub.tactics.defensiveLine === 'HIGH_LINE'
      ? `Lawan berani mendorong garis pertahanan tinggi. Celah di belakang bek terbuka lebar untuk umpan terobosan Direct Counter!`
      : `Pertarungan lini tengah sangat seimbang (${userClub.tactics.formation} vs ${opponentClub.tactics.formation}). Kontrol bola, kesabaran build-up & pressing terukur menjadi kunci.`;

  const userSuspended = userClub.players.filter(
    (p) => (p.suspendedMatches ?? 0) > 0
  );
  const oppSuspended = opponentClub.players.filter(
    (p) => (p.suspendedMatches ?? 0) > 0
  );

  const userCup = domesticCups.find((c) => c.leagueId === userClub.leagueId);
  const userCupMatches = userCup
    ? userCup.matches.filter(
        (m) => m.homeClubId === userClub.id || m.awayClubId === userClub.id
      )
    : [];
  const nextUserCupMatch = userCupMatches.find((m) => !m.played);
  const lastPlayedUserCupMatch = [...userCupMatches]
    .reverse()
    .find((m) => m.played);
  const cupChampion = userCup?.championClubId
    ? clubs.find((c) => c.id === userCup.championClubId)
    : undefined;

  let cupHeadlineNote = '';
  if (userCup) {
    if (cupChampion) {
      cupHeadlineNote = `Juara ${userCup.name}: ${cupChampion.name}!`;
    } else if (nextUserCupMatch) {
      const cupOppId =
        nextUserCupMatch.homeClubId === userClub.id
          ? nextUserCupMatch.awayClubId
          : nextUserCupMatch.homeClubId;
      const cupOpp = clubs.find((c) => c.id === cupOppId);
      cupHeadlineNote = `${userCup.name} (${getDomesticCupRoundLabel(
        userCup.currentRound
      )}): ${userClub.shortName} vs ${cupOpp?.shortName || 'Lawan'}`;
    } else if (lastPlayedUserCupMatch) {
      const hCup = clubs.find((c) => c.id === lastPlayedUserCupMatch.homeClubId);
      const aCup = clubs.find((c) => c.id === lastPlayedUserCupMatch.awayClubId);
      cupHeadlineNote = `${userCup.name}: ${hCup?.shortName || ''} ${
        lastPlayedUserCupMatch.homeGoals
      }-${lastPlayedUserCupMatch.awayGoals} ${aCup?.shortName || ''}${
        lastPlayedUserCupMatch.penaltyNote
          ? ` (${lastPlayedUserCupMatch.penaltyNote})`
          : ''
      }`;
    } else {
      cupHeadlineNote = `${userCup.name}: ${getDomesticCupRoundLabel(
        userCup.currentRound
      )}`;
    }
  }

  const uclUserFixtures = fixtures.filter(
    (f) =>
      f.competition.startsWith('UCL_') &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );
  const uclPlayedCount = uclUserFixtures.filter((f) => f.played).length;
  const latestUclStage =
    [...uclUserFixtures].reverse()[0]?.stageLabel || 'Fase Grup';

  const topAssister = useMemo(
    () =>
      [...clubs.flatMap((c) => c.players.map((p) => ({ player: p, club: c })))]
        .sort((a, b) => b.player.stats.assists - a.player.stats.assists)
        .find((x) => x.player.stats.assists > 0),
    [clubs]
  );

  const latestBallonDor =
    careerArchive && careerArchive.pastBallonDorWinners.length > 0
      ? careerArchive.pastBallonDorWinners[0]
      : undefined;

  // Live season awards & Ballon d'Or rankings for Page 4
  const seasonAwards = useMemo(
    () => calculateBallonDorAndSeasonAwards(clubs, fixtures, seasonLabel),
    [clubs, fixtures, seasonLabel]
  );

  // League leaders across all 5 European leagues for Page 3
  const fiveLeagueLeaders = useMemo(() => {
    return ALL_LEAGUES.map((lid) => {
      const lClubs = clubs.filter((c) => c.leagueId === lid);
      const lFixes = fixtures.filter((f) => f.competition === lid);
      const table = calculateStandings(lClubs, lFixes);
      const leaderRow = table[0];
      const runnerUpRow = table[1];
      const leaderClub =
        clubs.find((c) => c.id === leaderRow?.clubId) || lClubs[0];
      const runnerUpClub =
        clubs.find((c) => c.id === runnerUpRow?.clubId) || lClubs[1];
      return {
        leagueId: lid,
        meta: LEAGUE_META[lid],
        leaderClub,
        leaderRow,
        runnerUpClub,
        runnerUpRow,
        gap: (leaderRow?.points || 0) - (runnerUpRow?.points || 0),
      };
    });
  }, [clubs, fixtures]);

  // Pagelle 11 Starters for Page 2
  const starterPagelleRows = useMemo(() => {
    const starters = userClub.players.filter((p) => p.isStarter).slice(0, 11);
    return starters.map((p) => ({
      player: p,
      ...computePlayerMatchPagella(
        p,
        inspectedUserMatch,
        userWonLastFeatured,
        userLostLastFeatured
      ),
    }));
  }, [
    userClub.players,
    inspectedUserMatch,
    userWonLastFeatured,
    userLostLastFeatured,
  ]);

  // Team season aggregate metrics for Page 2 Chronicle analytics
  const computeClubSeasonMetrics = (club: Club) => {
    const played = fixtures.filter(
      (f) => f.played && (f.homeClubId === club.id || f.awayClubId === club.id)
    );
    const count = played.length || 1;
    let poss = 0;
    let passAcc = 0;
    let shots = 0;
    let shotsOt = 0;
    let gf = 0;
    let ga = 0;
    for (const m of played) {
      if (m.homeClubId === club.id) {
        poss += m.homePossession;
        passAcc += m.homePassAccuracy;
        shots += m.homeShots;
        shotsOt += m.homeShotsOnTarget;
        gf += m.homeGoals;
        ga += m.awayGoals;
      } else {
        poss += m.awayPossession;
        passAcc += m.awayPassAccuracy;
        shots += m.awayShots;
        shotsOt += m.awayShotsOnTarget;
        gf += m.awayGoals;
        ga += m.homeGoals;
      }
    }
    return {
      playedCount: played.length,
      avgPoss: played.length > 0 ? Math.round(poss / count) : 50,
      avgPassAcc: played.length > 0 ? Math.round(passAcc / count) : 84,
      shots,
      shotsOt,
      gf,
      ga,
      conversionPct: shots > 0 ? Math.round((gf / shots) * 100) : 0,
    };
  };

  const userMetrics = useMemo(
    () => computeClubSeasonMetrics(userClub),
    [userClub, fixtures]
  );
  const oppMetrics = useMemo(
    () => computeClubSeasonMetrics(opponentClub),
    [opponentClub, fixtures]
  );

  // Squad fitness, rotation & young talent for Page 5
  const avgSquadStamina = useMemo(() => {
    if (userClub.players.length === 0) return 100;
    return Math.round(
      userClub.players.reduce((acc, p) => acc + p.condition, 0) /
        userClub.players.length
    );
  }, [userClub.players]);

  const fatiguedStarters = useMemo(
    () =>
      userClub.players
        .filter((p) => p.isStarter && p.condition < 82)
        .sort((a, b) => a.condition - b.condition),
    [userClub.players]
  );

  const freshBenchOptions = useMemo(
    () =>
      userClub.players
        .filter(
          (p) => !p.isStarter && (p.suspendedMatches ?? 0) === 0 && p.condition >= 85
        )
        .sort((a, b) => b.overall2015 - a.overall2015)
        .slice(0, 4),
    [userClub.players]
  );

  const youngestClubProspect = useMemo(
    () =>
      [...userClub.players].sort(
        (a, b) => a.age - b.age || b.overall2015 - a.overall2015
      )[0] || userClub.players[0],
    [userClub.players]
  );

  const europeanScoutTarget = useMemo(() => {
    const candidates = clubs
      .filter((c) => c.id !== userClub.id)
      .flatMap((c) => c.players.map((p) => ({ player: p, club: c })))
      .filter((x) => x.player.overall2015 >= userStr.overall - 1)
      .sort(
        (a, b) =>
          b.player.stats.goals * 8 +
          b.player.overall2015 -
          (a.player.stats.goals * 8 + a.player.overall2015)
      );
    return candidates[0];
  }, [clubs, userClub.id, userStr.overall]);

  // Board confidence grade
  const boardVerdict = useMemo(() => {
    const expectedRank = userClub.reputation2015 >= 90 ? 2 : userClub.reputation2015 >= 84 ? 4 : 6;
    const diff = expectedRank - userRank;
    if (userRank === 1) {
      return {
        grade: 'A+',
        status: 'SANGAT PUAS (KANDIDAT JUARA)',
        color: 'text-emerald-400 border-emerald-500/40 bg-emerald-500/15',
        note: `Dewan direksi ${userClub.name} memberikan apresiasi tertinggi atas kepemimpinan ${userClub.manager2015} di puncak klasemen ${leagueMeta.name}.`,
      };
    }
    if (diff >= 0 || userRank <= 3) {
      return {
        grade: 'A-',
        status: 'STABIL & SESUAI TARGET EROPA',
        color: 'text-sky-300 border-sky-400/40 bg-sky-500/15',
        note: `Manajemen menilai performa tim berada di jalur yang tepat untuk mengamankan tiket kompetisi elite Eropa musim depan.`,
      };
    }
    if (userRank <= 6) {
      return {
        grade: 'B',
        status: 'MENUNTUT KONSISTENSI LEBIH',
        color: 'text-amber-300 border-amber-400/40 bg-amber-500/15',
        note: `Direksi mengingatkan bahwa posisi #${userRank} belum sepenuhnya aman dan meminta peningkatan poin di laga kandang.`,
      };
    }
    return {
      grade: 'C',
      status: 'DALAM EVALUASI KETAT DIREKSI',
      color: 'text-rose-300 border-rose-500/40 bg-rose-500/15',
      note: `Posisi #${userRank} berada di bawah ekspektasi awal musim. Direksi menuntut perubahan taktik segera untuk mendongkrak posisi klasemen.`,
    };
  }, [userClub.reputation2015, userClub.name, userClub.manager2015, userRank, leagueMeta.name]);

  // Newspaper 3 (THE FOOTBALL CHRONICLE - British broadsheet, calm, data-driven, title race & Golden Boot)
  const chronicleLead =
    userRank <= 2
      ? `${userClub.name} menjaga laju impresif di papan atas ${leagueMeta.name} Musim ${seasonLabel} (Posisi #${userRank}, ${
          userStandingRow?.points || 0
        } poin, selisih gol ${
          (userStandingRow?.gd || 0) >= 0
            ? `+${userStandingRow?.gd || 0}`
            : userStandingRow?.gd || 0
        }). Stabilitas lini belakang dan kedalaman skuad membuat peluang juara terbuka lebar.`
      : userRank <= 4
      ? `Berada di peringkat #${userRank} (${leagueMeta.name} ${seasonLabel}), ${userClub.name} masih kokoh di zona Liga Champions. Konsistensi tandang melawan rival langsung akan menentukan posisi akhir musim.`
      : `${userClub.name} tertahan di posisi #${userRank} klasemen sementara Musim ${seasonLabel}. Penyesuaian taktik sebelum kick-off sangat disarankan agar jarak poin dengan empat besar tidak melebar.`;

  const showPage = (p: 1 | 2 | 3 | 4 | 5) =>
    activePage === 'ALL_PAGES' || activePage === p;

  const handleStepPage = (dir: -1 | 1) => {
    soundEngine.playUiClick();
    const cur = activePage === 'ALL_PAGES' ? 1 : activePage;
    const next = Math.max(1, Math.min(5, cur + dir)) as 1 | 2 | 3 | 4 | 5;
    setActivePage(next);
  };

  return (
    <div
      data-testid="manager-inbox-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbox-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-[#0A1324] border border-white/12 rounded-2xl p-3 sm:p-5 shadow-2xl space-y-3 max-h-[94vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ==================== TOP MODAL HEADER & ARCHIVE WEEK SELECTOR ==================== */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClubBadge club={userClub} size="sm" />
            <div className="min-w-0">
              <div className="text-[10px] sm:text-[11px] font-mono font-bold text-emerald-400 truncate">
                KIOS PERS EROPA · MUSIM {seasonLabel} · PEKAN{' '}
                {inspectedCalendarWeek.week}/{totalWeeks} · 5 HALAMAN MENDALAM
              </div>
              <h2
                id="inbox-modal-title"
                className="font-display text-lg sm:text-2xl font-bold text-white leading-tight truncate"
              >
                3 Koran Utama Eropa — {userClub.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Back-Issue Week Selector */}
            <div className="flex items-center gap-1.5 bg-[#060C17] border border-white/10 rounded-lg px-2 py-1">
              <label
                htmlFor="news-week-select"
                className="text-[10px] font-mono text-slate-400 uppercase hidden sm:inline"
              >
                Edisi:
              </label>
              <select
                id="news-week-select"
                data-testid="news-week-select"
                value={selectedWeekNum}
                onChange={(e) => {
                  soundEngine.playUiClick();
                  setSelectedWeekNum(Number(e.target.value));
                }}
                className="bg-transparent text-xs font-mono font-bold text-amber-300 focus:outline-none cursor-pointer"
              >
                {Array.from(
                  { length: currentCalendarWeek.week },
                  (_, idx) => idx + 1
                ).map((wk) => {
                  const wMeta = calendar?.find((c) => c.week === wk);
                  return (
                    <option key={wk} value={wk} className="bg-[#0A1324] text-white">
                      Pekan {wk}
                      {wk === currentCalendarWeek.week ? ' (Terkini)' : ''}
                      {wMeta ? ` · ${wMeta.label}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              data-testid="btn-close-inbox"
              onClick={() => {
                soundEngine.playUiClick();
                onClose();
              }}
              className="px-3 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        </div>

        {/* ==================== ROW 1: NEWSPAPER EDITION FILTER TABS ==================== */}
        <div
          role="tablist"
          aria-label="Pilih Edisi Koran Berita"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-[#060C17] p-1 rounded-xl border border-white/[0.07]"
        >
          {[
            { id: 'ALL', label: '📰 Semua (3 Koran)' },
            { id: 'MARCA', label: '🇪🇸 Marca Tactica' },
            { id: 'GAZZETTA', label: '🇮🇹 Gazzetta Tattica' },
            { id: 'CHRONICLE', label: '🇬🇧 Football Chronicle' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={edition === tab.id}
              data-testid={`news-paper-tab-${tab.id.toLowerCase()}`}
              onClick={() => {
                soundEngine.playUiClick();
                setEdition(tab.id as NewspaperEdition);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer truncate ${
                edition === tab.id
                  ? 'bg-emerald-500 text-slate-950 font-bold shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ==================== ROW 2: MULTI-PAGE RUBRIK NAVIGATOR (HALAMAN 1–5) ==================== */}
        <div className="bg-[#060C17] border border-white/[0.08] rounded-xl p-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none max-w-full pb-0.5 sm:pb-0">
              {NEWSPAPER_PAGES.map((pg) => {
                const isSelected = activePage === pg.id;
                return (
                  <button
                    key={String(pg.id)}
                    type="button"
                    data-testid={`news-page-btn-${pg.id}`}
                    onClick={() => {
                      soundEngine.playUiClick();
                      setActivePage(pg.id);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 font-bold shadow-sm'
                        : 'bg-white/[0.04] text-slate-300 hover:text-white hover:bg-white/[0.08]'
                    }`}
                  >
                    {pg.shortLabel}
                  </button>
                );
              })}
            </div>

            {activePage !== 'ALL_PAGES' && (
              <div className="flex items-center gap-1 shrink-0 ml-auto">
                <button
                  type="button"
                  data-testid="news-prev-page"
                  disabled={activePage === 1}
                  onClick={() => handleStepPage(-1)}
                  className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/12 disabled:opacity-35 text-[11px] font-mono text-slate-200 cursor-pointer"
                >
                  ◀ Hal.
                </button>
                <span className="text-[11px] font-mono text-amber-300 px-1.5">
                  {activePage}/5
                </span>
                <button
                  type="button"
                  data-testid="news-next-page"
                  disabled={activePage === 5}
                  onClick={() => handleStepPage(1)}
                  className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/12 disabled:opacity-35 text-[11px] font-mono text-slate-200 cursor-pointer"
                >
                  Hal. ▶
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 border-t border-white/[0.05] pt-1.5 px-1">
            <span className="font-semibold text-slate-200 truncate">
              {NEWSPAPER_PAGES.find((p) => p.id === activePage)?.title}
            </span>
            <span className="hidden md:inline text-slate-400 truncate">
              {NEWSPAPER_PAGES.find((p) => p.id === activePage)?.subtitle}
            </span>
          </div>
        </div>

        {/* ==================== 3 NEWSPAPERS MULTI-PAGE FEED ==================== */}
        <div className="space-y-4">
          {/* =================================================================================
              KORAN 1: MARCA TACTICA (SPANISH SENSATIONALIST & STAR-DRIVEN DAILY)
             ================================================================================= */}
          {(edition === 'ALL' || edition === 'MARCA') && (
            <article
              data-testid="newspaper-marca"
              className="rounded-xl overflow-hidden border-2 border-red-600/50 bg-gradient-to-br from-[#1B090C] via-[#120A12] to-[#0A101E] shadow-lg"
            >
              {/* Spanish Masthead */}
              <div className="bg-gradient-to-r from-red-700 via-red-600 to-amber-500 px-3.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CountryFlag country="ESP" className="w-5 h-3.5 shrink-0" />
                  <span className="font-display text-lg sm:text-xl font-black tracking-wider text-white uppercase drop-shadow">
                    MARCA TACTICA
                  </span>
                  <span className="hidden sm:inline text-[10px] font-mono text-amber-100/90">
                    · DIARIO DEPORTIVO DE EUROPA
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-black/40 text-[10px] font-mono font-bold text-amber-300 uppercase shrink-0">
                  EDISI MADRID · HAL. {activePage === 'ALL_PAGES' ? '1–5' : activePage}
                </span>
              </div>

              <div className="p-3.5 sm:p-4 space-y-4">
                {/* MARCA PAGE 1: HEADLINE, MATCH TIMELINE / PREVIEW & LOCKER ROOM QUOTES */}
                {showPage(1) && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-amber-300">
                      <span>
                        🔥 HALAMAN 1: PORTADA UTAMA ·{' '}
                        {inspectedCalendarWeek.label.toUpperCase()}
                      </span>
                      <span className="text-red-300">
                        OVR TIM {userStr.overall} VS {oppStr.overall}
                      </span>
                    </div>

                    <h3 className="font-display text-lg sm:text-2xl font-black text-amber-300 leading-snug tracking-tight">
                      “{marcaHeadline}”
                    </h3>

                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                      {marcaBody}
                    </p>

                    {/* Match Events Timeline (if played) OR Pre-Match Star Clash (if upcoming) */}
                    {isMatchPlayed && inspectedUserMatch ? (
                      <div className="rounded-xl bg-black/35 border border-red-500/30 p-3 space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-mono text-amber-300 border-b border-white/10 pb-1.5">
                          <span>
                            ⏱️ KRONOLOGI PERTANDINGAN ({inspectedHomeClub.shortName}{' '}
                            {inspectedUserMatch.homeGoals} -{' '}
                            {inspectedUserMatch.awayGoals}{' '}
                            {inspectedAwayClub.shortName})
                          </span>
                          <span>
                            Penguasaan: {inspectedUserMatch.homePossession}% -{' '}
                            {inspectedUserMatch.awayPossession}%
                          </span>
                        </div>
                        {inspectedUserMatch.events.length > 0 ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                            {inspectedUserMatch.events.slice(0, 8).map((ev, i) => {
                              const evClub =
                                ev.teamId === inspectedHomeClub.id
                                  ? inspectedHomeClub
                                  : inspectedAwayClub;
                              const icon =
                                ev.type === 'GOAL'
                                  ? '⚽'
                                  : ev.type === 'RED'
                                  ? '🟥'
                                  : ev.type === 'YELLOW'
                                  ? '🟨'
                                  : '🔄';
                              return (
                                <div
                                  key={`${ev.minute}-${i}`}
                                  className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-white/[0.04] border border-white/[0.06]"
                                >
                                  <span className="truncate text-slate-200">
                                    <strong className="font-mono text-amber-300">
                                      {ev.minute}&apos;
                                    </strong>{' '}
                                    {icon} {ev.playerName}
                                    {ev.secondaryPlayerName && ev.type === 'GOAL'
                                      ? ` (ast. ${getDisplayShortName(
                                          ev.secondaryPlayerName
                                        )})`
                                      : ''}
                                  </span>
                                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                    {evClub.shortName}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="text-xs text-slate-400 italic">
                            Duel taktis ketat tanpa gol tercipta sepanjang 90 menit.
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-black/35 border border-amber-500/30 p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="bg-white/[0.03] rounded-lg p-2 border border-white/[0.06]">
                          <div className="text-[10px] font-mono text-amber-300">
                            LINI SERANG (ATT)
                          </div>
                          <div className="font-bold text-white mt-0.5">
                            {userClub.shortName} {userStr.attack} vs{' '}
                            {oppStr.attack} {opponentClub.shortName}
                          </div>
                        </div>
                        <div className="bg-white/[0.03] rounded-lg p-2 border border-white/[0.06]">
                          <div className="text-[10px] font-mono text-amber-300">
                            LINI TENGAH (MID)
                          </div>
                          <div className="font-bold text-white mt-0.5">
                            {userClub.shortName} {userStr.midfield} vs{' '}
                            {oppStr.midfield} {opponentClub.shortName}
                          </div>
                        </div>
                        <div className="bg-white/[0.03] rounded-lg p-2 border border-white/[0.06]">
                          <div className="text-[10px] font-mono text-amber-300">
                            PERTAHANAN (DEF)
                          </div>
                          <div className="font-bold text-white mt-0.5">
                            {userClub.shortName} {userStr.defense} vs{' '}
                            {oppStr.defense} {opponentClub.shortName}
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Exclusive Press Conference Quotes */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                      <div className="rounded-xl bg-[#0D0811] border border-red-500/25 p-3 space-y-1">
                        <div className="text-[10px] font-mono font-bold text-amber-300 uppercase">
                          🎙️ KONFERENSI PERS · {userClub.manager2015} ({userClub.shortName})
                        </div>
                        <p className="text-xs text-slate-200 italic leading-relaxed">
                          {userManagerQuote}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#0D0811] border border-white/10 p-3 space-y-1">
                        <div className="text-[10px] font-mono font-bold text-red-300 uppercase">
                          🎙️ KOMENTAR LAWAN · {opponentClub.manager2015} ({opponentClub.shortName})
                        </div>
                        <p className="text-xs text-slate-300 italic leading-relaxed">
                          {oppManagerQuote}
                        </p>
                      </div>
                    </div>

                    {(userSuspended.length > 0 || oppSuspended.length > 0) && (
                      <div className="rounded-lg bg-rose-950/60 border border-rose-500/45 px-3 py-2 text-[11px] text-rose-200 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-rose-300">
                            🟥 KARTU MERAH &amp; SKORSING:
                          </span>
                          {userSuspended.length > 0 && (
                            <span>
                              {userClub.shortName}:{' '}
                              {userSuspended
                                .map(
                                  (p) =>
                                    `${getDisplayShortName(p.name)} (${
                                      p.suspendedMatches
                                    } laga)`
                                )
                                .join(', ')}
                            </span>
                          )}
                          {oppSuspended.length > 0 && (
                            <span className="text-rose-300/90">
                              · {opponentClub.shortName}:{' '}
                              {oppSuspended
                                .map((p) => getDisplayShortName(p.name))
                                .join(', ')}
                            </span>
                          )}
                        </div>
                        {userSuspended.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onNavigateTab('TACTICS');
                            }}
                            className="px-2 py-0.5 rounded bg-rose-500/30 hover:bg-rose-500/50 text-rose-100 font-semibold cursor-pointer"
                          >
                            Cek Pengganti →
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* MARCA PAGE 2: EL DUELO DE ESTRELLAS (STAR VS STAR ATTRIBUTE BREAKDOWN) */}
                {showPage(2) && (
                  <div className="space-y-3 pt-2 border-t border-red-500/25">
                    <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
                      <span>⚡ HALAMAN 2: EL DUELO DE ESTRELLAS (HEAD-TO-HEAD BINTANG)</span>
                      <span>RADAR ATRIBUT 2015</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        { label: 'BINTANG UTAMA TIM', player: userStar, club: userClub },
                        { label: 'ANCAMAN UTAMA LAWAN', player: oppStar, club: opponentClub },
                      ].map((item) => (
                        <div
                          key={item.player.id}
                          className="rounded-xl bg-black/40 border border-red-500/30 p-3 flex items-center gap-3"
                        >
                          <PlayerPortrait
                            player={item.player}
                            club={item.club}
                            size="md"
                            showNumberBadge
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="text-[10px] font-mono text-amber-300">
                              {item.label} · {item.club.shortName}
                            </div>
                            <div className="font-display text-base font-bold text-white truncate">
                              {item.player.name}{' '}
                              <span className="text-amber-400 font-mono text-xs">
                                (OVR {item.player.overall2015})
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-300">
                              Posisi {item.player.position} · Usia {item.player.age} ·{' '}
                              {item.player.stats.goals} Gol / {item.player.stats.assists} Assist
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 6 Attribute Comparison Bars */}
                    <div className="rounded-xl bg-black/35 border border-white/10 p-3 space-y-2">
                      <div className="text-[10px] font-mono text-slate-400 uppercase text-center">
                        Perbandingan Atribut Kunci ({getDisplayShortName(userStar.name)} vs{' '}
                        {getDisplayShortName(oppStar.name)})
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono">
                        {(
                          [
                            { label: 'Shooting', k: 'shooting' },
                            { label: 'Passing', k: 'passing' },
                            { label: 'Dribbling', k: 'dribbling' },
                            { label: 'Pace', k: 'pace' },
                            { label: 'Vision', k: 'vision' },
                            { label: 'Stamina', k: 'stamina' },
                          ] as const
                        ).map((attr) => {
                          const v1 = userStar.abilities[attr.k];
                          const v2 = oppStar.abilities[attr.k];
                          return (
                            <div
                              key={attr.k}
                              className="bg-white/[0.03] border border-white/[0.06] rounded-lg px-2.5 py-1.5 flex items-center justify-between"
                            >
                              <span
                                className={
                                  v1 >= v2 ? 'text-emerald-400 font-bold' : 'text-slate-400'
                                }
                              >
                                {v1}
                              </span>
                              <span className="text-slate-300 text-[10px]">
                                {attr.label}
                              </span>
                              <span
                                className={
                                  v2 > v1 ? 'text-amber-300 font-bold' : 'text-slate-400'
                                }
                              >
                                {v2}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* MARCA PAGE 3: JORNADA EUROPEA (MATCHDAY SCORES & UPSETS) */}
                {showPage(3) && (
                  <div className="space-y-2.5 pt-2 border-t border-red-500/25">
                    <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
                      <span>
                        🌍 HALAMAN 3: JORNADA EUROPEA · HASIL &amp; JADWAL PEKAN{' '}
                        {inspectedCalendarWeek.week}
                      </span>
                      <span>{weekFixtures.length} PERTANDINGAN</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                      {weekFixtures.slice(0, 14).map((fx) => {
                        const hc = clubs.find((c) => c.id === fx.homeClubId);
                        const ac = clubs.find((c) => c.id === fx.awayClubId);
                        const involvesUser =
                          fx.homeClubId === userClub.id ||
                          fx.awayClubId === userClub.id;
                        return (
                          <div
                            key={fx.id}
                            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-xs gap-2 ${
                              involvesUser
                                ? 'bg-red-950/50 border-amber-400/50 text-white font-semibold'
                                : 'bg-black/35 border-white/[0.07] text-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 truncate">
                              {hc && <ClubBadge club={hc} size="xs" />}
                              <span className="truncate">{hc?.shortName}</span>
                              <span className="text-slate-500 font-mono text-[10px]">
                                vs
                              </span>
                              <span className="truncate">{ac?.shortName}</span>
                              {ac && <ClubBadge club={ac} size="xs" />}
                            </div>
                            <span
                              className={`font-mono text-[11px] font-bold shrink-0 ${
                                fx.played ? 'text-amber-300' : 'text-slate-400'
                              }`}
                            >
                              {fx.played
                                ? `${fx.homeGoals} - ${fx.awayGoals}`
                                : fx.stageLabel}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* MARCA PAGE 4: CARRERA POR EL BALÓN DE ORO (TOP 5 POWER RANKING) */}
                {showPage(4) && (
                  <div className="space-y-2.5 pt-2 border-t border-red-500/25">
                    <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
                      <span>
                        🏆 HALAMAN 4: RADAR BALÓN DE ORO ({seasonLabel})
                      </span>
                      <span>TOP 5 KANDIDAT TERKUAT</span>
                    </div>

                    <div className="space-y-1.5">
                      {seasonAwards.ballonDorTop10.slice(0, 5).map((nom) => (
                        <div
                          key={nom.player.id}
                          className="rounded-lg bg-black/40 border border-amber-400/25 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                              {nom.rank}
                            </span>
                            <PlayerPortrait
                              player={nom.player}
                              club={nom.club}
                              size="xs"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {nom.player.name}{' '}
                                <span className="text-[10px] font-mono text-slate-400">
                                  ({nom.club.shortName})
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-400">
                                {nom.goals} Gol · {nom.assists} Assist · Rating{' '}
                                {nom.avgRating.toFixed(2)}
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono shrink-0">
                            <div className="text-amber-300 font-bold">
                              {nom.voteSharePct}% suara
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {nom.points} pts
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* MARCA PAGE 5: CONFIDENCIAL VESTUARIO & MERCATO RUMORS */}
                {showPage(5) && (
                  <div className="space-y-2.5 pt-2 border-t border-red-500/25">
                    <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
                      <span>🕵️ HALAMAN 5: CONFIDENCIAL VESTUARIO &amp; BURSA TRANSFER</span>
                      <span>EKSKLUSIF MADRID</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-black/40 border border-red-500/25 p-3 space-y-1">
                        <div className="font-mono text-[10px] font-bold text-amber-300">
                          📡 RADAR PEMANDU BAKAT EROPA
                        </div>
                        <p className="text-slate-200 leading-relaxed">
                          Performa konsisten{' '}
                          <strong className="text-white">{userStar.name}</strong> (OVR{' '}
                          {userStar.overall2015}) membuat direksi{' '}
                          <strong className="text-white">{userClub.name}</strong>{' '}
                          menyiapkan klausul perpanjangan kontrak prioritas. Sementara
                          itu, pemandu bakat klub memantau bintang{' '}
                          <strong className="text-amber-300">
                            {europeanScoutTarget?.player.name} (
                            {europeanScoutTarget?.club.shortName})
                          </strong>{' '}
                          di bursa Eropa.
                        </p>
                      </div>

                      <div className="rounded-xl bg-black/40 border border-red-500/25 p-3 space-y-1">
                        <div className="font-mono text-[10px] font-bold text-emerald-300">
                          🔋 BAROMETER KEBUGARAN &amp; KAS TRANSFER
                        </div>
                        <p className="text-slate-200 leading-relaxed">
                          Stamina skuad inti{' '}
                          <strong className="text-white">{userClub.shortName}</strong>{' '}
                          berada di angka{' '}
                          <strong className="text-emerald-300">
                            {avgSquadStamina}%
                          </strong>
                          , dengan kas belanja{' '}
                          <strong className="text-amber-300 font-mono tabular-nums">
                            €{userClub.budgetMillion.toFixed(1)}M
                          </strong>
                          .{' '}
                          {fatiguedStarters.length > 0
                            ? `${fatiguedStarters
                                .slice(0, 2)
                                .map((p) => getDisplayShortName(p.name))
                                .join(' & ')} membutuhkan sesi pemulihan ekstra.`
                            : 'Seluruh 11 pemain inti berada dalam kondisi fisik prima.'}
                        </p>
                      </div>
                    </div>

                    {transferLog.length > 0 && (
                      <div className="rounded-xl bg-black/45 border border-amber-400/25 p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between text-[10px] font-mono text-amber-300">
                          <span>💼 TRANSAKSI RESMI BURSA EROPA TERKINI</span>
                          <span>{transferLog.length} DEAL TERCATAT</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {transferLog.slice(0, 4).map((tr) => (
                            <div
                              key={tr.id}
                              className="rounded-lg bg-white/[0.04] border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-white truncate">
                                  {tr.playerName}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {tr.fromClubShort} → {tr.toClubShort} · Pekan{' '}
                                  {tr.week}
                                </div>
                              </div>
                              <span className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums shrink-0">
                                €{tr.feeMillion.toFixed(1)}M
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Marca Footer Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-red-500/20">
                  <div className="flex items-center gap-2 text-[11px] text-amber-200">
                    <span className="px-2 py-0.5 rounded bg-red-600/30 border border-red-500/40 font-mono font-bold">
                      ★ Bintang Sorotan: {userStar.name} ({userStar.stats.goals}G ·{' '}
                      {userStar.stats.assists}A · OVR {userStar.overall2015})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateTab('TRANSFER_HUB');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 text-amber-200 text-xs font-semibold cursor-pointer"
                    >
                      Bursa Transfer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateTab('PITCH_MATCH');
                      }}
                      className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Ke Laga 2D →
                    </button>
                  </div>
                </div>
              </div>
            </article>
          )}

          {/* =================================================================================
              KORAN 2: LA GAZZETTA TATTICA (ITALIAN PINK PAPER — TACTICS & PAGELLE)
             ================================================================================= */}
          {(edition === 'ALL' || edition === 'GAZZETTA') && (
            <article
              data-testid="newspaper-gazzetta"
              className="rounded-xl overflow-hidden border border-rose-300/40 bg-[#19111B] shadow-lg"
            >
              {/* Italian Pink Paper Masthead */}
              <div className="bg-gradient-to-r from-[#F9A8D4] via-[#FBCFE8] to-[#FDE68A] px-3.5 py-2 flex items-center justify-between gap-2 text-slate-950">
                <div className="flex items-center gap-2 min-w-0">
                  <CountryFlag country="ITA" className="w-5 h-3.5 shrink-0" />
                  <span className="font-serif text-base sm:text-xl font-black italic tracking-tight truncate">
                    La Gazzetta Tattica
                  </span>
                  <span className="hidden sm:inline text-[10px] font-mono font-semibold text-slate-800">
                    · LAVAGNA TATTICA &amp; PAGELLE
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-950/85 text-[10px] font-mono font-bold text-rose-200 uppercase shrink-0">
                  MILANO · HAL. {activePage === 'ALL_PAGES' ? '1–5' : activePage}
                </span>
              </div>

              <div className="p-3.5 sm:p-4 space-y-4">
                {/* GAZZETTA PAGE 1: TACTICAL BOARD & COACH PAGELLA */}
                {showPage(1) && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
                      <span className="text-rose-300 font-bold">
                        📋 HALAMAN 1: LAVAGNA TATTICA · PAGELLE PELATIH
                      </span>
                      <span className="px-2 py-0.5 rounded bg-rose-400/20 text-rose-200 border border-rose-400/35 font-bold">
                        Rapor Pelatih: {coachPagella}/10
                      </span>
                    </div>

                    <h3 className="font-serif text-base sm:text-xl font-bold text-rose-100 leading-snug">
                      Bedah Skema {userClub.tactics.formation} ({userClub.shortName})
                      Menghadapi {opponentClub.tactics.formation} (
                      {opponentClub.shortName})
                    </h3>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {gazzettaTacticalVerdict}
                    </p>

                    {/* Tactical Comparison Pills */}
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 font-mono text-[10px] sm:text-[11px]">
                      <div className="bg-[#0B0F1A] border border-white/[0.08] rounded-lg p-2">
                        <div className="text-slate-400">MENTALITAS</div>
                        <div className="font-bold text-rose-300 truncate">
                          {userClub.tactics.mentality}
                        </div>
                      </div>
                      <div className="bg-[#0B0F1A] border border-white/[0.08] rounded-lg p-2">
                        <div className="text-slate-400">PRESSING</div>
                        <div className="font-bold text-amber-300 truncate">
                          {userClub.tactics.pressing}
                        </div>
                      </div>
                      <div className="bg-[#0B0F1A] border border-white/[0.08] rounded-lg p-2">
                        <div className="text-slate-400">GARIS BEK</div>
                        <div className="font-bold text-emerald-300 truncate">
                          {userClub.tactics.defensiveLine}
                        </div>
                      </div>
                      <div className="bg-[#0B0F1A] border border-white/[0.08] rounded-lg p-2">
                        <div className="text-slate-400">GAYA UMPAN</div>
                        <div className="font-bold text-sky-300 truncate">
                          {userClub.tactics.passingStyle}
                        </div>
                      </div>
                      <div className="bg-[#0B0F1A] border border-white/[0.08] rounded-lg p-2 col-span-2 sm:col-span-1">
                        <div className="text-slate-400">TEMPO &amp; LEBAR</div>
                        <div className="font-bold text-purple-300 truncate">
                          {userClub.tactics.tempo} · {userClub.tactics.width}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* GAZZETTA PAGE 2: LE PAGELLE DELLA SQUADRA (11 STARTER RATINGS & SCOUT NOTES) */}
                {showPage(2) && (
                  <div className="space-y-2.5 pt-2 border-t border-rose-400/20">
                    <div className="flex items-center justify-between text-[10px] font-mono text-rose-300">
                      <span>
                        ⭐ HALAMAN 2: LE PAGELLE DELLA SQUADRA (RAPOR 11 STARTER{' '}
                        {userClub.shortName})
                      </span>
                      <span>SKALA 4.5 – 9.8</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {starterPagelleRows.map((row) => (
                        <div
                          key={row.player.id}
                          className="rounded-xl bg-[#0B0F1A] border border-rose-300/20 p-2.5 flex items-start gap-2.5"
                        >
                          <PlayerPortrait
                            player={row.player}
                            club={userClub}
                            size="xs"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-xs text-white truncate">
                                #{row.player.number} {row.player.name}{' '}
                                <span className="text-[10px] font-mono text-rose-300">
                                  ({row.player.position})
                                </span>
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded font-mono text-[11px] font-black shrink-0 ${
                                  Number(row.score) >= 7.5
                                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                                    : Number(row.score) <= 5.8
                                    ? 'bg-rose-500/25 text-rose-300 border border-rose-400/40'
                                    : 'bg-rose-300/20 text-rose-100 border border-rose-300/30'
                                }`}
                              >
                                {row.score}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 leading-snug mt-0.5">
                              {row.comment}
                            </p>
                            <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center gap-2">
                              <span>Fisik {row.player.condition}%</span>
                              <span>·</span>
                              <span>
                                Musim: {row.player.stats.goals}G /{' '}
                                {row.player.stats.assists}A
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* GAZZETTA PAGE 3: SPECIALE COPPE (5 DOMESTIC CUPS & UCL REPORT) */}
                {showPage(3) && (
                  <div className="space-y-2.5 pt-2 border-t border-rose-400/20">
                    <div className="flex items-center justify-between text-[10px] font-mono text-rose-300">
                      <span>
                        🏆 HALAMAN 3: SPECIALE COPPE NAZIONALI &amp; CHAMPIONS LEAGUE
                      </span>
                      <span>5 PIALA DOMESTIK</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {domesticCups.map((cup) => {
                        const champ = cup.championClubId
                          ? clubs.find((c) => c.id === cup.championClubId)
                          : undefined;
                        const latestCupMatch = [...cup.matches]
                          .reverse()
                          .find((m) => m.played);
                        const hc = latestCupMatch
                          ? clubs.find((c) => c.id === latestCupMatch.homeClubId)
                          : undefined;
                        const ac = latestCupMatch
                          ? clubs.find((c) => c.id === latestCupMatch.awayClubId)
                          : undefined;
                        return (
                          <div
                            key={cup.cupId}
                            className="rounded-xl bg-[#0B0F1A] border border-rose-300/20 p-2.5 space-y-1 text-xs"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-bold text-rose-200 truncate">
                                🏆 {cup.name}
                              </span>
                              <span className="text-[10px] font-mono text-amber-300 shrink-0">
                                {getDomesticCupRoundLabel(cup.currentRound)}
                              </span>
                            </div>
                            {champ ? (
                              <div className="text-emerald-300 font-semibold text-[11px]">
                                👑 Juara: {champ.name}
                              </div>
                            ) : latestCupMatch ? (
                              <div className="text-[11px] text-slate-300 truncate">
                                Terakhir: {hc?.shortName} {latestCupMatch.homeGoals}-
                                {latestCupMatch.awayGoals} {ac?.shortName}
                                {latestCupMatch.penaltyNote
                                  ? ` (${latestCupMatch.penaltyNote})`
                                  : ''}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400">
                                Menunggu jadwal kick-off babak awal
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* GAZZETTA PAGE 4: CAPOCANNONIERE, REGISTA D'ORO, YASHIN & KOPA U-21 */}
                {showPage(4) && (
                  <div className="space-y-2.5 pt-2 border-t border-rose-400/20">
                    <div className="flex items-center justify-between text-[10px] font-mono text-rose-300">
                      <span>
                        🎖️ HALAMAN 4: CAPOCANNONIERE, REGISTA D’ORO &amp; TROFEO KOPA
                      </span>
                      <span>PENGHARGAAN INDIVIDUAL</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 flex items-center gap-2.5">
                        <PlayerPortrait
                          player={seasonAwards.goldenBoot.player}
                          club={seasonAwards.goldenBoot.club}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-amber-300">
                            👟 SEPATU EMAS (GOLDEN BOOT)
                          </div>
                          <div className="font-bold text-white truncate">
                            {seasonAwards.goldenBoot.player.name} (
                            {seasonAwards.goldenBoot.club.shortName})
                          </div>
                          <div className="text-[11px] font-mono text-slate-300">
                            {seasonAwards.goldenBoot.goals} Gol ·{' '}
                            {seasonAwards.goldenBoot.assists} Assist
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 flex items-center gap-2.5">
                        <PlayerPortrait
                          player={seasonAwards.goldenPlaymaker.player}
                          club={seasonAwards.goldenPlaymaker.club}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-sky-300">
                            🎯 REGISTA D’ORO (TOP PLAYMAKER)
                          </div>
                          <div className="font-bold text-white truncate">
                            {seasonAwards.goldenPlaymaker.player.name} (
                            {seasonAwards.goldenPlaymaker.club.shortName})
                          </div>
                          <div className="text-[11px] font-mono text-slate-300">
                            {seasonAwards.goldenPlaymaker.assists} Assist · Visi{' '}
                            {seasonAwards.goldenPlaymaker.vision}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 flex items-center gap-2.5">
                        <PlayerPortrait
                          player={seasonAwards.yashinTrophy.player}
                          club={seasonAwards.yashinTrophy.club}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-emerald-300">
                            🧤 YASHIN TROPHY (KIPER TERBAIK)
                          </div>
                          <div className="font-bold text-white truncate">
                            {seasonAwards.yashinTrophy.player.name} (
                            {seasonAwards.yashinTrophy.club.shortName})
                          </div>
                          <div className="text-[11px] font-mono text-slate-300">
                            {seasonAwards.yashinTrophy.cleanSheets} Clean Sheet · Rating{' '}
                            {seasonAwards.yashinTrophy.avgRating.toFixed(2)}
                          </div>
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 flex items-center gap-2.5">
                        <PlayerPortrait
                          player={seasonAwards.kopaTrophy.player}
                          club={seasonAwards.kopaTrophy.club}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-[10px] font-mono text-rose-300">
                            💎 KOPA TROPHY (WONDERKID MUDA)
                          </div>
                          <div className="font-bold text-white truncate">
                            {seasonAwards.kopaTrophy.player.name} (Usia{' '}
                            {seasonAwards.kopaTrophy.age} ·{' '}
                            {seasonAwards.kopaTrophy.club.shortName})
                          </div>
                          <div className="text-[11px] font-mono text-slate-300">
                            {seasonAwards.kopaTrophy.goals} Gol ·{' '}
                            {seasonAwards.kopaTrophy.assists} Assist
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* GAZZETTA PAGE 5: IL PUNTO MEDICO, ROTATION & YOUTH FOCUS */}
                {showPage(5) && (
                  <div className="space-y-2.5 pt-2 border-t border-rose-400/20">
                    <div className="flex items-center justify-between text-[10px] font-mono text-rose-300">
                      <span>
                        🩺 HALAMAN 5: IL PUNTO MEDICO, REKOMENDASI ROTASI &amp; TALENTA MUDA
                      </span>
                      <span>STAF MILANELLO</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 space-y-1.5">
                        <div className="font-mono text-[10px] font-bold text-rose-300">
                          🔄 SARAN ROTASI BANGKU CADANGAN
                        </div>
                        <p className="text-slate-300 leading-relaxed">
                          {freshBenchOptions.length > 0
                            ? `Pemain cadangan dengan kebugaran penuh yang siap diturunkan sebagai starter atau supersub pekan ini: ${freshBenchOptions
                                .map(
                                  (p) =>
                                    `${getDisplayShortName(p.name)} (${p.position}, OVR ${
                                      p.overall2015
                                    }, Fisik ${p.condition}%)`
                                )
                                .join(', ')}.`
                            : 'Seluruh pemain cadangan sedang dalam pemulihan stamina.'}
                        </p>
                      </div>

                      <div className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3 space-y-1.5">
                        <div className="font-mono text-[10px] font-bold text-amber-300">
                          🌱 SOROTAN TALENTA MUDA ({userClub.shortName})
                        </div>
                        <p className="text-slate-300 leading-relaxed">
                          Analis Italia menyoroti perkembangan{' '}
                          <strong className="text-white">
                            {youngestClubProspect.name}
                          </strong>{' '}
                          (Usia {youngestClubProspect.age} thn, {youngestClubProspect.position}
                          , OVR {youngestClubProspect.overall2015}). Memberinya menit
                          bermain reguler akan menjaga dinamika kecepatan skuad.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Gazzetta Footer Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-rose-400/20 text-xs">
                  <div className="flex flex-wrap items-center gap-2 text-slate-300">
                    <span>
                      Kekuatan Lawan ({opponentClub.shortName}): OVR {oppStr.overall}
                    </span>
                    {cupHeadlineNote && (
                      <span className="px-2 py-0.5 rounded bg-rose-400/15 border border-rose-300/30 text-[11px] font-mono text-rose-200">
                        🏆 {cupHeadlineNote}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {userCup && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onNavigateTab('DOMESTIC_CUPS');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-rose-100 font-semibold text-xs cursor-pointer"
                      >
                        Piala Domestik
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigateTab('TACTICS');
                      }}
                      className="px-3 py-1 rounded-lg bg-rose-300 hover:bg-rose-200 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      Sesuaikan Taktik →
                    </button>
                  </div>
                </div>
              </div>
            </article>
          )}

          {/* =================================================================================
              KORAN 3: THE FOOTBALL CHRONICLE (BRITISH BROADSHEET — DATA & EDITORIAL)
             ================================================================================= */}
          {(edition === 'ALL' || edition === 'CHRONICLE') && (
            <article
              data-testid="newspaper-chronicle"
              className="rounded-xl overflow-hidden border border-amber-300/35 bg-[#0C1420] shadow-lg"
            >
              {/* Classic British Broadsheet Masthead */}
              <div className="bg-[#F4EFE6] text-slate-950 px-3.5 py-2 flex items-center justify-between gap-2 border-b-2 border-slate-900">
                <div className="flex items-center gap-2 min-w-0">
                  <CountryFlag country="ENG" className="w-5 h-3.5 shrink-0" />
                  <span className="font-serif text-base sm:text-xl font-extrabold tracking-tight truncate">
                    The Football Chronicle
                  </span>
                  <span className="hidden sm:inline text-[10px] font-mono font-bold text-slate-600">
                    · FLEET STREET ANALYTICS &amp; ARCHIVE
                  </span>
                </div>
                <span className="text-[10px] font-mono font-bold text-slate-800 uppercase shrink-0">
                  LONDON · HAL. {activePage === 'ALL_PAGES' ? '1–5' : activePage}
                </span>
              </div>

              <div className="p-3.5 sm:p-4 space-y-4">
                {/* CHRONICLE PAGE 1: STANDINGS REPORT, FORM & GOLDEN BOOT */}
                {showPage(1) && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400">
                      <span className="text-sky-400 font-semibold">
                        📰 HALAMAN 1: LAPORAN KLASEMEN &amp; PERBURUAN SEPATU EMAS
                      </span>
                      <span className="text-emerald-400 font-bold">
                        #{userRank} {leagueMeta.name} · {userStandingRow?.points || 0}{' '}
                        Pts
                      </span>
                    </div>

                    <h3 className="font-serif text-base sm:text-xl font-bold text-slate-100 leading-snug">
                      Evaluasi Direksi &amp; Tren Performa 5 Laga Terakhir{' '}
                      {userClub.name}
                    </h3>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      {chronicleLead}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#070E1A] border border-white/[0.06] rounded-lg p-2.5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <span>Tren Form:</span>
                        <ClubFormBadges
                          clubId={userClub.id}
                          fixtures={fixtures}
                          size="sm"
                        />
                      </div>

                      {currentTopScorer && (
                        <div className="flex items-center gap-1.5 text-xs text-amber-300 font-mono">
                          <span>👟 Top Skor:</span>
                          <span className="font-bold text-white">
                            {currentTopScorer.player.name} (
                            {currentTopScorer.player.stats.goals}G)
                          </span>
                        </div>
                      )}

                      {topAssister && (
                        <div className="flex items-center gap-1.5 text-xs text-sky-300 font-mono">
                          <span>🎯 Raja Assist:</span>
                          <span className="font-bold text-white">
                            {getDisplayShortName(topAssister.player.name)} (
                            {topAssister.player.stats.assists}A)
                          </span>
                        </div>
                      )}
                    </div>

                    {(userClub.inChampionsLeague || latestBallonDor) && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 px-1">
                        {userClub.inChampionsLeague && (
                          <span className="text-sky-300">
                            ★ Liga Champions: {latestUclStage} ({uclPlayedCount} laga
                            dimainkan)
                          </span>
                        )}
                        {latestBallonDor && (
                          <span className="text-amber-300">
                            🏅 Ballon d’Or {latestBallonDor.year}:{' '}
                            {latestBallonDor.winnerName}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* CHRONICLE PAGE 2: HEAD-TO-HEAD SEASON METRICS & ANALYTICS */}
                {showPage(2) && (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-[10px] font-mono text-sky-300">
                      <span>
                        📊 HALAMAN 2: ANALITIK STATISTIK MUSIM ({userClub.shortName} VS{' '}
                        {opponentClub.shortName})
                      </span>
                      <span>DATA LABORATORIUM LONDON</span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                      <div className="rounded-lg bg-[#070E1A] border border-white/[0.07] p-2.5">
                        <div className="text-[10px] text-slate-400">RATA-RATA POSSESSION</div>
                        <div className="text-sm font-bold text-emerald-300 mt-0.5">
                          {userMetrics.avgPoss}%{' '}
                          <span className="text-slate-500 text-xs">vs</span>{' '}
                          <span className="text-amber-300">{oppMetrics.avgPoss}%</span>
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070E1A] border border-white/[0.07] p-2.5">
                        <div className="text-[10px] text-slate-400">AKURASI UMPAN</div>
                        <div className="text-sm font-bold text-sky-300 mt-0.5">
                          {userMetrics.avgPassAcc}%{' '}
                          <span className="text-slate-500 text-xs">vs</span>{' '}
                          <span className="text-amber-300">
                            {oppMetrics.avgPassAcc}%
                          </span>
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070E1A] border border-white/[0.07] p-2.5">
                        <div className="text-[10px] text-slate-400">TEMBAKAN (ON TARGET)</div>
                        <div className="text-sm font-bold text-white mt-0.5">
                          {userMetrics.shots} ({userMetrics.shotsOt}) vs{' '}
                          {oppMetrics.shots} ({oppMetrics.shotsOt})
                        </div>
                      </div>
                      <div className="rounded-lg bg-[#070E1A] border border-white/[0.07] p-2.5">
                        <div className="text-[10px] text-slate-400">KONVERSI GOL</div>
                        <div className="text-sm font-bold text-amber-300 mt-0.5">
                          {userMetrics.conversionPct}% vs {oppMetrics.conversionPct}%
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* CHRONICLE PAGE 3: 5 EUROPEAN LEAGUES TITLE RACE TABLE */}
                {showPage(3) && (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-[10px] font-mono text-sky-300">
                      <span>
                        🏛️ HALAMAN 3: PETA PEMUNCAK KLASEMEN 5 LIGA TOP EROPA (
                        {seasonLabel})
                      </span>
                      <span>PERBURUAN GELAR</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {fiveLeagueLeaders.map((item) => (
                        <div
                          key={item.leagueId}
                          className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <LeagueLogo competitionId={item.leagueId} size="xs" />
                            <div className="min-w-0">
                              <div className="text-[10px] font-mono text-slate-400 truncate">
                                {item.meta.name}
                              </div>
                              <div className="font-bold text-white truncate flex items-center gap-1">
                                <span>1. {item.leaderClub.shortName}</span>
                                <span className="text-emerald-400 font-mono">
                                  ({item.leaderRow?.points || 0} pts)
                                </span>
                              </div>
                            </div>
                          </div>
                          <div className="text-right font-mono text-[10px] text-slate-400 shrink-0">
                            <div>
                              2. {item.runnerUpClub.shortName} (
                              {item.runnerUpRow?.points || 0} pts)
                            </div>
                            <div className="text-amber-300">
                              Jarak: +{item.gap} poin
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* CHRONICLE PAGE 4: HISTORICAL ARCHIVE & ALL-TIME RECORDS */}
                {showPage(4) && (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-[10px] font-mono text-sky-300">
                      <span>
                        📜 HALAMAN 4: ARSIP SEJARAH, BALLON D’OR &amp; KOLEKSI TROFI
                      </span>
                      <span>ALL-TIME HALL OF FAME</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-3 space-y-1.5">
                        <div className="text-[10px] font-mono font-bold text-amber-300">
                          🏅 DAFTAR PEMENANG BALLON D’OR TERAKHIR
                        </div>
                        <div className="space-y-1">
                          {(careerArchive?.pastBallonDorWinners || [])
                            .slice(0, 4)
                            .map((rec, idx) => (
                              <div
                                key={`${rec.year}-${idx}`}
                                className="flex items-center justify-between text-[11px] border-b border-white/[0.04] pb-1"
                              >
                                <span className="text-white font-semibold truncate">
                                  <strong className="font-mono text-amber-300">
                                    {rec.year}
                                  </strong>{' '}
                                  · {rec.winnerName} ({rec.clubName})
                                </span>
                                <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                  {rec.goals}G / {rec.assists}A
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>

                      <div className="rounded-xl bg-[#070E1A] border border-white/[0.07] p-3 space-y-1.5">
                        <div className="text-[10px] font-mono font-bold text-sky-300">
                          🏛️ REKAM JEJAK KARIER ({userClub.name})
                        </div>
                        <p className="text-slate-300 leading-relaxed text-[11px]">
                          Musim selesai di arsip karier:{' '}
                          <strong className="text-white">
                            {careerArchive?.seasonsCompleted || 0} musim
                          </strong>
                          . Koleksi gelar liga baru sejak 2014/15:{' '}
                          <strong className="text-emerald-300">
                            {careerArchive?.clubLeagueTitles[userClub.id] || 0} trofi
                          </strong>
                          , dan gelar Liga Champions baru:{' '}
                          <strong className="text-amber-300">
                            {careerArchive?.clubUclTitles[userClub.id] || 0} trofi
                          </strong>
                          .
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* CHRONICLE PAGE 5: BOARDROOM VERDICT & FLEET STREET COLUMNIST ESSAY */}
                {showPage(5) && (
                  <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between text-[10px] font-mono text-sky-300">
                      <span>
                        ✒️ HALAMAN 5: RAPOR DEWAN DIREKSI &amp; KOLOM OPINI FLEET STREET
                      </span>
                      <span>EDITORIAL MENDALAM</span>
                    </div>

                    <div className="rounded-xl bg-[#070E1A] border border-white/10 p-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1 flex-1 min-w-[220px]">
                        <div className="text-[10px] font-mono text-slate-400">
                          TINGKAT KEPERCAYAAN DEWAN DIREKSI ({userClub.name.toUpperCase()})
                        </div>
                        <div className="text-xs font-bold text-white">
                          {boardVerdict.status}
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {boardVerdict.note}
                        </p>
                      </div>
                      <div
                        className={`px-3.5 py-2 rounded-xl border font-mono text-xl font-black ${boardVerdict.color}`}
                      >
                        {boardVerdict.grade}
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#070E1A] border border-white/[0.06] p-3 space-y-1.5 text-xs text-slate-300 leading-relaxed font-serif">
                      <div className="font-mono text-[10px] text-amber-300 font-sans uppercase">
                        KOLOM OPINI UTAMA · OLEH SIR HENRY WINTERBOTTOM (LONDON)
                      </div>
                      <p>
                        “Mengamati evolusi taktik{' '}
                        <strong className="text-white">{userClub.name}</strong> pada
                        Musim {seasonLabel} memperlihatkan betapa krusialnya keseimbangan
                        antara struktur formasi{' '}
                        <strong className="text-white">
                          {userClub.tactics.formation}
                        </strong>{' '}
                        dan manajemen kebugaran pemain. Dengan koleksi{' '}
                        <strong className="text-white">
                          {userStandingRow?.points || 0} poin
                        </strong>{' '}
                        serta rasio konversi tembakan{' '}
                        <strong className="text-white">
                          {userMetrics.conversionPct}%
                        </strong>
                        , nasib musim ini akan ditentukan oleh ketepatan rotasi skuad di
                        paruh kedua kompetisi.”
                      </p>
                    </div>
                  </div>
                )}

                {/* Chronicle Footer Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1.5 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('LEAGUES');
                    }}
                    className="px-3 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 text-xs font-medium text-slate-200 cursor-pointer"
                  >
                    Cek Klasemen Liga
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('HALL_OF_FAME');
                    }}
                    className="px-3 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    Rekor &amp; Ballon d’Or
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('STATS');
                    }}
                    className="px-3 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-300 text-xs font-semibold cursor-pointer"
                  >
                    Pusat Statistik
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('TRANSFER_HUB');
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-semibold cursor-pointer"
                  >
                    Bursa &amp; Latihan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onNavigateTab('SQUAD');
                    }}
                    className="px-3 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/10 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Radar Pemain →
                  </button>
                </div>
              </div>
            </article>
          )}
        </div>

        {/* ==================== BOTTOM PAGINATION BAR ==================== */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08] text-xs">
          <div className="text-[11px] font-mono text-slate-400">
            Menampilkan:{' '}
            <strong className="text-amber-300">
              {NEWSPAPER_PAGES.find((p) => p.id === activePage)?.shortLabel}
            </strong>{' '}
            · Pekan {inspectedCalendarWeek.week}/{totalWeeks}
          </div>

          <div className="flex items-center gap-1.5">
            {activePage !== 'ALL_PAGES' ? (
              <>
                <button
                  type="button"
                  disabled={activePage === 1}
                  onClick={() => handleStepPage(-1)}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/12 disabled:opacity-35 text-slate-200 font-mono text-[11px] cursor-pointer"
                >
                  ◀ Halaman Sebelumnya
                </button>
                <button
                  type="button"
                  disabled={activePage === 5}
                  onClick={() => handleStepPage(1)}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 disabled:opacity-35 text-emerald-300 font-mono text-[11px] font-bold cursor-pointer"
                >
                  Halaman Berikutnya ▶
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playUiClick();
                  setActivePage(1);
                }}
                className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/12 text-slate-200 font-mono text-[11px] cursor-pointer"
              >
                Kembali ke Mode Per Halaman (Hal. 1)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
