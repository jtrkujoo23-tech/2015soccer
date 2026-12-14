import { MatchEvent, Player, TeamTactics } from './types';

export interface LiveWinProbabilityInput {
  minute: number;
  played?: boolean;
  homeGoals: number;
  awayGoals: number;
  homeXg: number;
  awayXg: number;
  homePossession: number;
  homeStrength: number;
  awayStrength: number;
}

export interface LiveWinProbability {
  homeWinPct: number;
  drawPct: number;
  awayWinPct: number;
}

export interface AssistantAdviceInput {
  minute: number;
  played?: boolean;
  userIsHome: boolean;
  userGoals: number;
  oppGoals: number;
  userPossession: number;
  userXg: number;
  oppXg: number;
  userShots: number;
  userShotsOnTarget: number;
  userYellowCards: number;
  userSubsUsed: number;
  maxSubs?: number;
  userTactics: TeamTactics;
  oppTactics: TeamTactics;
  userLineup: Player[];
}

export interface AssistantAdviceItem {
  id: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  category: 'SERANGAN' | 'PERTAHANAN' | 'PERGANTIAN' | 'KONTROL' | 'DISIPLIN';
  title: string;
  reason: string;
  actionLabel: string;
  tacticsPatch?: Partial<TeamTactics>;
  openSubModal?: boolean;
}

export interface PlayerLiveStatEntry {
  goals: number;
  assists: number;
  shots: number;
  passesAtt: number;
  passesComp: number;
  tackles: number;
  saves: number;
}

export interface MatchLeaderItem {
  player: Player;
  side: 'HOME' | 'AWAY';
  valueLabel: string;
}

export interface ExcitingMatchMetrics {
  homeShotAccuracyPct: number;
  awayShotAccuracyPct: number;
  homeConversionPct: number;
  awayConversionPct: number;
  totalDuels: number;
  duelIntensityLabel: string;
  topRated: MatchLeaderItem | null;
  topThreat: MatchLeaderItem | null;
  topPasser: MatchLeaderItem | null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeLiveWinProbability(
  input: LiveWinProbabilityInput
): LiveWinProbability {
  const {
    minute,
    played = false,
    homeGoals,
    awayGoals,
    homeXg,
    awayXg,
    homePossession,
    homeStrength,
    awayStrength,
  } = input;

  const diff = homeGoals - awayGoals;
  if (played) {
    if (diff > 0) return { homeWinPct: 100, drawPct: 0, awayWinPct: 0 };
    if (diff < 0) return { homeWinPct: 0, drawPct: 0, awayWinPct: 100 };
    return { homeWinPct: 0, drawPct: 100, awayWinPct: 0 };
  }

  const progress = clamp(minute / 90, 0, 1);
  const remaining = Math.max(0.05, 1 - progress * 0.9);
  const strengthGap = clamp((homeStrength - awayStrength) / 14, -1.5, 1.5);
  const xgGap = clamp((homeXg - awayXg) * 0.75, -2.0, 2.0);
  const possGap = clamp((homePossession - 50) / 45, -0.45, 0.45);

  const scoreWeight = 1.65 + progress * 2.2;
  const edge =
    diff * scoreWeight +
    (strengthGap * 0.55 + xgGap * 0.65 + possGap * 0.25) * remaining;

  const baseDrawScale = Math.max(0.08, (1 - Math.abs(diff) * 0.38) * (0.34 - progress * 0.14));
  const drawProbability =
    diff === 0
      ? clamp(0.28 + (1 - Math.min(1, Math.abs(edge))) * 0.12 - progress * 0.06, 0.16, 0.44)
      : clamp(baseDrawScale / (1 + Math.abs(diff) * 0.9), 0.04, 0.28);

  const homeShareOfDecisive = 1 / (1 + Math.exp(-edge * 1.45));
  const decisivePool = 1 - drawProbability;

  let homeWinPct = Math.round(decisivePool * homeShareOfDecisive * 100);
  let drawPct = Math.round(drawProbability * 100);
  let awayWinPct = 100 - homeWinPct - drawPct;

  if (awayWinPct < 0) {
    homeWinPct += awayWinPct;
    awayWinPct = 0;
  }

  return {
    homeWinPct: clamp(homeWinPct, 0, 100),
    drawPct: clamp(drawPct, 0, 100),
    awayWinPct: clamp(awayWinPct, 0, 100),
  };
}

export function computeAssistantMatchAdvice(
  input: AssistantAdviceInput
): AssistantAdviceItem[] {
  const {
    minute,
    played = false,
    userGoals,
    oppGoals,
    userPossession,
    userXg,
    oppXg,
    userShots,
    userShotsOnTarget,
    userYellowCards,
    userSubsUsed,
    maxSubs = 5,
    userTactics,
    oppTactics,
    userLineup,
  } = input;

  if (played) {
    const scoreDiff = userGoals - oppGoals;
    if (scoreDiff > 0) {
      return [
        {
          id: 'POST_WIN_REVIEW',
          priority: 'LOW',
          category: 'KONTROL',
          title: 'Evaluasi Efisiensi Kemenangan',
          reason: `Skuad tampil disiplin dengan skor ${userGoals}-${oppGoals} (xG ${userXg.toFixed(
            2
          )} vs ${oppXg.toFixed(2)}). Pertahankan rotasi kebugaran untuk pekan berikutnya.`,
          actionLabel: 'Siap Pekan Berikutnya',
        },
      ];
    }
    return [
      {
        id: 'POST_LOSS_OR_DRAW_REVIEW',
        priority: 'MEDIUM',
        category: 'SERANGAN',
        title: 'Evaluasi Penyelesaian Akhir',
        reason: `Laga usai ${userGoals}-${oppGoals} dengan ${userShotsOnTarget}/${userShots} tembakan tepat sasaran. Pertajam komposisi lini depan di papan taktik sebelum laga berikut.`,
        actionLabel: 'Catat Evaluasi',
      },
    ];
  }

  const advice: AssistantAdviceItem[] = [];
  const scoreDiff = userGoals - oppGoals;
  const subsLeft = Math.max(0, maxSubs - userSubsUsed);

  // 1. Fatigue / Substitution Advice
  const tiredStarters = userLineup
    .filter((p) => Math.round(p.condition) < 62)
    .sort((a, b) => a.condition - b.condition);

  if (subsLeft > 0 && tiredStarters.length > 0 && minute >= 45) {
    const lowest = tiredStarters[0];
    advice.push({
      id: 'TIRED_STARTER_SUB',
      priority: lowest.condition < 54 ? 'HIGH' : 'MEDIUM',
      category: 'PERGANTIAN',
      title: `Segarkan ${lowest.name} (${Math.round(lowest.condition)}%)`,
      reason: `${tiredStarters.length} pemain inti mulai kelelahan di menit ${minute}'. Masih ada ${subsLeft} jatah pergantian untuk menjaga intensitas.`,
      actionLabel: 'Buka Pergantian',
      openSubModal: true,
    });
  }

  // 2. Trailing / Chasing the game
  if (scoreDiff < 0 && minute >= 35) {
    const needsAllOut = minute >= 72 && scoreDiff <= -1;
    const targetMentality = needsAllOut ? 'ALL_OUT_ATTACK' : 'ATTACKING';
    if (userTactics.mentality !== targetMentality) {
      advice.push({
        id: 'EQUALIZE_PUSH',
        priority: 'HIGH',
        category: 'SERANGAN',
        title: needsAllOut
          ? 'Gempur Habis-Habisan (All-Out)'
          : 'Naikkan Mentalitas Menyerang',
        reason: `Sedang tertinggal ${userGoals}-${oppGoals} di menit ${minute}' (xG tim ${userXg.toFixed(
          2
        )}). Dorong garis tekanan dan tempo untuk membalikkan keadaan.`,
        actionLabel: needsAllOut
          ? 'Aktifkan All-Out + Gegenpress'
          : 'Ubah ke Menyerang + Cepat',
        tacticsPatch: {
          mentality: targetMentality,
          pressing: 'GEGENPRESS',
          tempo: 'FAST_INTENSE',
        },
      });
    }
  }

  // 3. Protecting a narrow lead late in match
  if (scoreDiff > 0 && minute >= 70 && userTactics.mentality !== 'DEFENSIVE') {
    advice.push({
      id: 'PROTECT_LEAD',
      priority: 'HIGH',
      category: 'PERTAHANAN',
      title: 'Kunci Keunggulan Skor',
      reason: `Unggul ${userGoals}-${oppGoals} jelang akhir laga (${minute}'). Rapatkan blok pertahanan agar tidak kecolongan serangan balik lawan.`,
      actionLabel: 'Rapatkan Low Block',
      tacticsPatch: {
        mentality: 'DEFENSIVE',
        pressing: 'LOW_BLOCK',
        tempo: 'SLOW_CONTROL',
        timeWasting: 'HOLD_LEAD',
      },
    });
  }

  // 4. Breaking opponent Low Block / Defensive setup
  if (
    scoreDiff <= 0 &&
    (oppTactics.pressing === 'LOW_BLOCK' || oppTactics.mentality === 'DEFENSIVE') &&
    userTactics.attackFocus !== 'RIGHT_WING' &&
    userTactics.width !== 'WIDE_WINGS'
  ) {
    advice.push({
      id: 'UNLOCK_LOW_BLOCK',
      priority: 'MEDIUM',
      category: 'SERANGAN',
      title: 'Lebarkan Serangan Bongkar Parkir Bus',
      reason: `Lawan bermain ${oppTactics.pressing === 'LOW_BLOCK' ? 'Low Block' : 'bertahan rapat'}. Tarik bek lawan ke sisi lapangan dengan lebar sayap dan fokus kanan/kiri.`,
      actionLabel: 'Lebarkan Sayap + Fokus Kanan',
      tacticsPatch: {
        width: 'WIDE_WINGS',
        attackFocus: 'RIGHT_WING',
      },
    });
  }

  // 5. Losing Midfield / Possession battle
  if (userPossession <= 42 && minute >= 18 && userTactics.passingStyle !== 'TIKI_TAKA_SHORT') {
    advice.push({
      id: 'WIN_POSSESSION',
      priority: 'MEDIUM',
      category: 'KONTROL',
      title: 'Stabilkan Penguasaan Bola Tengah',
      reason: `Penguasaan bola baru ${userPossession}% vs lawan ${
        100 - userPossession
      }%. Gunakan umpan pendek Tiki-Taka & fokus tengah untuk merebut ritme.`,
      actionLabel: 'Pakai Tiki-Taka + Tengah',
      tacticsPatch: {
        passingStyle: 'TIKI_TAKA_SHORT',
        attackFocus: 'CENTRAL',
      },
    });
  }

  // 6. High xG / Shots but low accuracy -> encourage direct finishing or central focus
  if (
    userShots >= 6 &&
    userShotsOnTarget / Math.max(1, userShots) < 0.35 &&
    userTactics.tempo === 'FAST_INTENSE'
  ) {
    advice.push({
      id: 'CALM_FINISHING',
      priority: 'MEDIUM',
      category: 'KONTROL',
      title: 'Rapikan Finishing di Kotak Penalti',
      reason: `Baru ${userShotsOnTarget} dari ${userShots} tembakan yang mengarah ke gawang. Turunkan tempo ke standar agar umpan akhir lebih matang.`,
      actionLabel: 'Tempo Standar & Fokus Tengah',
      tacticsPatch: {
        tempo: 'STANDARD',
        attackFocus: 'CENTRAL',
      },
    });
  }

  // 7. Card risk discipline
  if (userYellowCards >= 3 && userTactics.tacklingIntensity !== 'CAUTIOUS') {
    advice.push({
      id: 'DISCIPLINE_CAREFUL',
      priority: 'MEDIUM',
      category: 'DISIPLIN',
      title: 'Redam Risiko Kartu Merah',
      reason: `Sudah ${userYellowCards} kartu kuning diterima tim Anda. Kurangi agresivitas tekel agar tidak kehilangan pemain.`,
      actionLabel: 'Tekel Hati-Hati',
      tacticsPatch: {
        tacklingIntensity: 'CAUTIOUS',
      },
    });
  }

  // Fallback smart early/balanced advice when match is tight & no urgent crisis
  if (advice.length === 0) {
    if (userTactics.passingStyle !== 'DIRECT_COUNTER' && oppTactics.defensiveLine === 'HIGH_LINE') {
      advice.push({
        id: 'EXPLOIT_HIGH_LINE',
        priority: 'LOW',
        category: 'SERANGAN',
        title: 'Manfaatkan Garis Bek Tinggi Lawan',
        reason: `Lawan memasang High Line. Umpan langsung cepat ke belakang bek sangat efektif untuk menciptakan peluang satu lawan satu.`,
        actionLabel: 'Pakai Direct Counter',
        tacticsPatch: {
          passingStyle: 'DIRECT_COUNTER',
          counterAttack: true,
        },
      });
    } else {
      advice.push({
        id: 'STEADY_GAMEPLAN',
        priority: 'LOW',
        category: 'KONTROL',
        title: 'Rencana Taktik Berjalan Solid',
        reason: `Dominasi seimbang (${userPossession}% penguasaan bola · xG ${userXg.toFixed(
          2
        )} vs ${oppXg.toFixed(2)}). Jika ingin memvariasikan alur serangan, ubah fokus serangan tim.`,
        actionLabel:
          userTactics.attackFocus === 'LEFT_WING'
            ? 'Fokus Serangan Tengah'
            : 'Fokus Serangan Kiri',
        tacticsPatch:
          userTactics.attackFocus === 'LEFT_WING'
            ? { attackFocus: 'CENTRAL' }
            : { attackFocus: 'LEFT_WING' },
      });
    }
  }

  return advice.slice(0, 3);
}

export function computeExcitingMatchMetrics(params: {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  homeShotsOT: number;
  awayShotsOT: number;
  homeTackles: number;
  awayTackles: number;
  homeDribbles: number;
  awayDribbles: number;
  homeLineup: Player[];
  awayLineup: Player[];
  liveRatings: Record<string, number>;
  livePlayerStats: Record<string, PlayerLiveStatEntry>;
}): ExcitingMatchMetrics {
  const {
    homeGoals,
    awayGoals,
    homeShots,
    awayShots,
    homeShotsOT,
    awayShotsOT,
    homeTackles,
    awayTackles,
    homeDribbles,
    awayDribbles,
    homeLineup,
    awayLineup,
    liveRatings,
    livePlayerStats,
  } = params;

  const homeShotAccuracyPct =
    homeShots > 0 ? Math.round((homeShotsOT / homeShots) * 100) : 0;
  const awayShotAccuracyPct =
    awayShots > 0 ? Math.round((awayShotsOT / awayShots) * 100) : 0;

  const homeConversionPct =
    homeShots > 0 ? Math.round((homeGoals / homeShots) * 100) : 0;
  const awayConversionPct =
    awayShots > 0 ? Math.round((awayGoals / awayShots) * 100) : 0;

  const totalDuels = homeTackles + awayTackles + homeDribbles + awayDribbles;
  const duelIntensityLabel =
    totalDuels >= 34 ? 'Sengit' : totalDuels >= 16 ? 'Ketat' : 'Taktis';

  const allPool: { player: Player; side: 'HOME' | 'AWAY' }[] = [
    ...homeLineup.map((p) => ({ player: p, side: 'HOME' as const })),
    ...awayLineup.map((p) => ({ player: p, side: 'AWAY' as const })),
  ];

  let topRated: MatchLeaderItem | null = null;
  let bestRating = -1;
  let topThreat: MatchLeaderItem | null = null;
  let bestThreatScore = -1;
  let topPasser: MatchLeaderItem | null = null;
  let bestPassesScore = -1;

  const isAttackerPos = (pos: string) =>
    ['ST', 'CF', 'LW', 'RW', 'CAM'].includes(pos);
  const isMidfielderPos = (pos: string) =>
    ['CM', 'CAM', 'CDM', 'LM', 'RM'].includes(pos);

  for (const item of allPool) {
    const st = livePlayerStats[item.player.id];
    const rtg = liveRatings[item.player.id] ?? 6.5;
    if (
      rtg > bestRating ||
      (rtg === bestRating &&
        item.player.overall2015 > (topRated?.player.overall2015 ?? 0))
    ) {
      bestRating = rtg;
      topRated = {
        player: item.player,
        side: item.side,
        valueLabel: rtg.toFixed(1),
      };
    }

    const shots = st?.shots ?? 0;
    const goals = st?.goals ?? 0;
    const isGk = item.player.position === 'GK';
    const threatTieBonus =
      (isGk ? -500 : isAttackerPos(item.player.position) ? 200 : 80) +
      item.player.overall2015;
    const threatScore = (goals * 3 + shots) * 1000 + threatTieBonus;
    if (threatScore > bestThreatScore) {
      bestThreatScore = threatScore;
      topThreat = {
        player: item.player,
        side: item.side,
        valueLabel:
          goals > 0
            ? `${goals}G · ${shots} Tmb`
            : shots > 0
            ? `${shots} Tmb`
            : `OVR ${item.player.overall2015} · Siap Tembak`,
      };
    }

    const passesComp = st?.passesComp ?? 0;
    const passTieBonus =
      (isGk ? -500 : isMidfielderPos(item.player.position) ? 200 : 80) +
      item.player.overall2015;
    const passesScore = passesComp * 1000 + passTieBonus;
    if (passesScore > bestPassesScore) {
      bestPassesScore = passesScore;
      topPasser = {
        player: item.player,
        side: item.side,
        valueLabel:
          passesComp > 0
            ? `${passesComp} Ump`
            : `OVR ${item.player.overall2015} · Pengatur`,
      };
    }
  }

  return {
    homeShotAccuracyPct,
    awayShotAccuracyPct,
    homeConversionPct,
    awayConversionPct,
    totalDuels,
    duelIntensityLabel,
    topRated,
    topThreat,
    topPasser,
  };
}

export type TimelineHighlightFilter = 'ALL' | 'KEY_MOMENTS' | 'CARDS_SUBS';

export function filterMatchTimelineEvents(
  events: MatchEvent[],
  filter: TimelineHighlightFilter
): MatchEvent[] {
  if (filter === 'ALL') return events;
  if (filter === 'KEY_MOMENTS') {
    return events.filter(
      (ev) =>
        ev.type === 'GOAL' ||
        ev.type === 'OWN_GOAL' ||
        ev.type === 'SHOT_SAVED' ||
        ev.type === 'KEY_PASS' ||
        ev.type === 'VAR'
    );
  }
  return events.filter(
    (ev) => ev.type === 'YELLOW' || ev.type === 'RED' || ev.type === 'SUB'
  );
}
