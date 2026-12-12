import { DomesticCupCompetition } from './domesticCups';
import { getRoleCompatibilityMultiplier } from './formations';
import {
  calculateStandings,
  createSeededRng,
  getStartersInOrder,
  transferPlayerBetweenClubs,
} from './rules';
import {
  Club,
  Fixture,
  Player,
  PlayerAbilities,
  TrainingFocusId,
  TransferLogEntry,
} from './types';

export interface PlayerMarketValuation {
  marketValueMillion: number;
  askingPriceMillion: number;
  weeklyWageK: number;
  tierLabel: 'World Class' | 'Elite Starter' | 'First Team' | 'Prospect / Squad';
}

export interface TransferWindowStatus {
  isOpen: boolean;
  windowName: string;
  badgeText: 'BUKA' | 'TUTUP';
  detailLabel: string;
  nextOpenWeek: number | null;
}

export interface TransferBidEvaluationResult {
  outcome: 'ACCEPTED' | 'COUNTER_OFFER' | 'REJECTED';
  reason: string;
  counterMillion?: number;
  updatedClubs?: Club[];
  transferLogEntry?: TransferLogEntry;
}

export interface IncomingSellOffer {
  id: string;
  buyerClubId: string;
  buyerClubName: string;
  buyerClubShort: string;
  buyerLeagueId: Club['leagueId'];
  offerMillion: number;
  note: string;
}

export interface TrainingProgramMeta {
  id: TrainingFocusId;
  title: string;
  subtitle: string;
  intensityLabel: string;
  conditionDeltaLabel: string;
  targetDescription: string;
}

export interface TrainingPlayerDelta {
  playerId: string;
  playerName: string;
  position: Player['position'];
  changeSummary: string;
  newOverall: number;
  newCondition: number;
}

export interface TrainingSessionResult {
  updatedClub: Club;
  focusId: TrainingFocusId;
  reportTitle: string;
  summary: string;
  improvedPlayers: TrainingPlayerDelta[];
}

export const TRAINING_PROGRAMS: TrainingProgramMeta[] = [
  {
    id: 'RECOVERY_PHYSIO',
    title: 'Pemulihan & Fisioterapi',
    subtitle: 'Regenerasi otot pasca laga & pencegahan kelelahan',
    intensityLabel: 'Ringan',
    conditionDeltaLabel: '+10% s/d +14% Stamina',
    targetDescription: 'Seluruh pemain kelelahan (<95%) + moral ruang ganti',
  },
  {
    id: 'ATTACK_FINISHING',
    title: 'Penyelesaian Akhir & Serangan',
    subtitle: 'Latihan tembakan kotak penalti, dribel 1v1, dan lari ruang',
    intensityLabel: 'Tinggi',
    conditionDeltaLabel: '-2% Stamina',
    targetDescription: 'Penyerang & sayap (ST, LW, RW, CAM)',
  },
  {
    id: 'TIKI_TAKA_PASSING',
    title: 'Rondo & Visi Umpan',
    subtitle: 'Sirkulasi satu-sentuhan, kontrol bola, dan progresi tengah',
    intensityLabel: 'Sedang',
    conditionDeltaLabel: '-2% Stamina',
    targetDescription: 'Gelandang & kreator (CDM, CM, CAM)',
  },
  {
    id: 'DEFENSIVE_SHAPE',
    title: 'Organisasi Bertahan & Duel Fisik',
    subtitle: 'Garis pertahanan kompak, tekel bersih, dan duel udara',
    intensityLabel: 'Tinggi',
    conditionDeltaLabel: '-2% Stamina',
    targetDescription: 'Kiper, bek, dan gelandang jangkar (GK, CB, LB, RB, CDM)',
  },
  {
    id: 'YOUTH_ACADEMY',
    title: 'Akselerasi Bakat Muda (U-23)',
    subtitle: 'Sesi mentoring khusus pemain berusia 23 tahun ke bawah',
    intensityLabel: 'Sedang',
    conditionDeltaLabel: '-1% Stamina',
    targetDescription: 'Seluruh talenta muda usia <= 23 tahun',
  },
];

export function getTransferWindowStatus(
  calendarWeek: number
): TransferWindowStatus {
  if (calendarWeek <= 6) {
    const remaining = 7 - calendarWeek;
    return {
      isOpen: true,
      windowName: 'Bursa Transfer Musim Panas 2014',
      badgeText: 'BUKA',
      detailLabel: `Aktif hingga Pekan 6 (sisa ${remaining} pekan)`,
      nextOpenWeek: null,
    };
  }
  if (calendarWeek <= 10) {
    return {
      isOpen: false,
      windowName: 'Bursa Transfer Ditutup',
      badgeText: 'TUTUP',
      detailLabel: 'Jendela Musim Dingin dibuka pada Pekan 11',
      nextOpenWeek: 11,
    };
  }
  if (calendarWeek <= 14) {
    const remaining = 15 - calendarWeek;
    return {
      isOpen: true,
      windowName: 'Bursa Transfer Musim Dingin Januari',
      badgeText: 'BUKA',
      detailLabel: `Aktif hingga Pekan 14 (sisa ${remaining} pekan)`,
      nextOpenWeek: null,
    };
  }
  return {
    isOpen: false,
    windowName: 'Skuad Terkunci (Fase Akhir Musim)',
    badgeText: 'TUTUP',
    detailLabel: 'Penentuan gelar & fase gugur UCL — pendaftaran skuad ditutup',
    nextOpenWeek: null,
  };
}

export function calculatePlayerMarketValuation(
  player: Player,
  clubReputation = 82
): PlayerMarketValuation {
  const ovr = player.overall2015;
  // Exponential 2015 valuation curve: OVR 75 ~ €6M, OVR 82 ~ €20M, OVR 88 ~ €48M, OVR 93+ ~ €95M+
  const baseFromOvr =
    ovr >= 90
      ? 58 + (ovr - 90) * 18
      : ovr >= 84
      ? 26 + (ovr - 84) * 5.2
      : ovr >= 78
      ? 10 + (ovr - 78) * 2.5
      : Math.max(2, 2 + (ovr - 70) * 0.9);

  // Age curve: U-23 high potential premium, 30+ gradual decline
  let ageMult = 1.0;
  if (player.age <= 21) ageMult = 1.24;
  else if (player.age <= 24) ageMult = 1.15;
  else if (player.age <= 27) ageMult = 1.06;
  else if (player.age <= 29) ageMult = 0.95;
  else if (player.age <= 31) ageMult = 0.78;
  else ageMult = 0.58;

  // Position premium (forwards & creative CAMs fetch slightly more in 2015 market)
  let posMult = 1.0;
  if (['ST', 'LW', 'RW'].includes(player.position)) posMult = 1.12;
  else if (player.position === 'CAM') posMult = 1.08;
  else if (player.position === 'GK') posMult = 0.85;

  // Form & season stats bonus
  const formBonus =
    player.stats.goals * 0.75 +
    player.stats.assists * 0.45 +
    player.stats.manOfTheMatch * 0.9;

  const rawMarket = Math.max(
    1.5,
    baseFromOvr * ageMult * posMult + formBonus
  );
  const marketValueMillion = Number(rawMarket.toFixed(1));

  // Asking price includes club leverage & starter importance
  const starterPremium = player.isStarter ? 1.16 : 0.96;
  const repPremium = clubReputation >= 88 ? 1.1 : clubReputation >= 82 ? 1.04 : 0.98;
  const askingPriceMillion = Number(
    Math.max(marketValueMillion * 0.95, marketValueMillion * starterPremium * repPremium).toFixed(1)
  );

  const weeklyWageK = Math.round(
    Math.max(18, Math.pow(Math.max(1, ovr - 62), 1.68) * 1.15)
  );

  const tierLabel: PlayerMarketValuation['tierLabel'] =
    ovr >= 88
      ? 'World Class'
      : ovr >= 83
      ? 'Elite Starter'
      : ovr >= 78
      ? 'First Team'
      : 'Prospect / Squad';

  return {
    marketValueMillion,
    askingPriceMillion,
    weeklyWageK,
    tierLabel,
  };
}

export function evaluateClubTransferBid(params: {
  clubs: Club[];
  buyerClubId: string;
  sellerClubId: string;
  playerId: string;
  offerMillion: number;
  calendarWeek: number;
  seasonLabel: string;
  seed?: number;
}): TransferBidEvaluationResult {
  const {
    clubs,
    buyerClubId,
    sellerClubId,
    playerId,
    offerMillion,
    calendarWeek,
    seasonLabel,
    seed = 2015,
  } = params;

  const windowStatus = getTransferWindowStatus(calendarWeek);
  if (!windowStatus.isOpen) {
    return {
      outcome: 'REJECTED',
      reason: `Bursa transfer sedang ditutup (${windowStatus.detailLabel}).`,
    };
  }

  if (buyerClubId === sellerClubId) {
    return {
      outcome: 'REJECTED',
      reason: 'Tidak dapat mengajukan tawaran kepada klub sendiri.',
    };
  }

  const buyer = clubs.find((c) => c.id === buyerClubId);
  const seller = clubs.find((c) => c.id === sellerClubId);
  if (!buyer || !seller) {
    return { outcome: 'REJECTED', reason: 'Klub tidak ditemukan.' };
  }

  const target = seller.players.find((p) => p.id === playerId);
  if (!target) {
    return {
      outcome: 'REJECTED',
      reason: 'Pemain sudah tidak berada di skuad klub penjual.',
    };
  }

  const cleanOffer = Number(Math.max(0.5, offerMillion).toFixed(1));
  if (buyer.budgetMillion < cleanOffer) {
    return {
      outcome: 'REJECTED',
      reason: `Anggaran transfer ${buyer.shortName} (€${buyer.budgetMillion.toFixed(
        1
      )}M) tidak mencukupi untuk tawaran €${cleanOffer.toFixed(1)}M.`,
    };
  }

  if (seller.players.length <= 13) {
    return {
      outcome: 'REJECTED',
      reason: `${seller.name} menolak melepas ${target.name} karena kedalaman skuad minimal (13 pemain) telah tercapai.`,
    };
  }

  if (target.position === 'GK') {
    const gkCount = seller.players.filter((p) => p.position === 'GK').length;
    if (gkCount <= 1) {
      return {
        outcome: 'REJECTED',
        reason: `${seller.name} menolak karena ${target.name} adalah satu-satunya kiper di skuad utama.`,
      };
    }
  }

  const valuation = calculatePlayerMarketValuation(target, seller.reputation2015);
  const rng = createSeededRng(seed + calendarWeek * 31 + target.overall2015 * 7);
  const sameLeagueMarkup = buyer.leagueId === seller.leagueId ? 1.08 : 1.0;
  const untouchableStarMarkup =
    target.isStarter && target.overall2015 >= seller.reputation2015 + 3 ? 1.15 : 1.0;
  const variance = 0.96 + rng() * 0.08;

  const reservationPrice = Number(
    (
      valuation.askingPriceMillion *
      sameLeagueMarkup *
      untouchableStarMarkup *
      variance
    ).toFixed(1)
  );

  if (cleanOffer >= reservationPrice) {
    const movedClubs = transferPlayerBetweenClubs(
      clubs,
      sellerClubId,
      buyerClubId,
      playerId
    );
    const updatedClubs = movedClubs.map((c) => {
      if (c.id === buyerClubId) {
        return {
          ...c,
          budgetMillion: Number(Math.max(0, c.budgetMillion - cleanOffer).toFixed(1)),
        };
      }
      if (c.id === sellerClubId) {
        return {
          ...c,
          budgetMillion: Number((c.budgetMillion + cleanOffer).toFixed(1)),
        };
      }
      return c;
    });

    const logEntry: TransferLogEntry = {
      id: `tr-buy-${calendarWeek}-${playerId}-${Date.now()}`,
      week: calendarWeek,
      seasonLabel,
      playerId: target.id,
      playerName: target.name,
      position: target.position,
      overall: target.overall2015,
      fromClubId: seller.id,
      fromClubName: seller.name,
      fromClubShort: seller.shortName,
      toClubId: buyer.id,
      toClubName: buyer.name,
      toClubShort: buyer.shortName,
      feeMillion: cleanOffer,
      initiatedBy: 'USER_BUY',
    };

    return {
      outcome: 'ACCEPTED',
      reason: `Kesepakatan tercapai! ${seller.name} menerima tawaran €${cleanOffer.toFixed(
        1
      )}M untuk ${target.name}.`,
      updatedClubs,
      transferLogEntry: logEntry,
    };
  }

  if (cleanOffer >= reservationPrice * 0.78) {
    const counterMillion = Number(
      Math.max(cleanOffer + 1, reservationPrice).toFixed(1)
    );
    return {
      outcome: 'COUNTER_OFFER',
      counterMillion,
      reason: `${seller.name} menilai tawaran €${cleanOffer.toFixed(
        1
      )}M masih sedikit kurang dan mengajukan harga balik €${counterMillion.toFixed(
        1
      )}M.`,
    };
  }

  return {
    outcome: 'REJECTED',
    counterMillion: reservationPrice,
    reason: `${seller.name} menolak tegas tawaran €${cleanOffer.toFixed(
      1
    )}M untuk ${target.name}. Estimasi tuntutan klub: sekitar €${reservationPrice.toFixed(
      1
    )}M.`,
  };
}

export function generateAiSellOffersForUserPlayer(params: {
  clubs: Club[];
  userClubId: string;
  playerId: string;
  calendarWeek: number;
  seed?: number;
}): { ok: boolean; reason?: string; offers: IncomingSellOffer[] } {
  const { clubs, userClubId, playerId, calendarWeek, seed = 2015 } = params;
  const windowStatus = getTransferWindowStatus(calendarWeek);
  if (!windowStatus.isOpen) {
    return {
      ok: false,
      reason: `Bursa transfer sedang tutup (${windowStatus.detailLabel}).`,
      offers: [],
    };
  }

  const userClub = clubs.find((c) => c.id === userClubId);
  if (!userClub) return { ok: false, reason: 'Klub tidak ditemukan.', offers: [] };

  if (userClub.players.length <= 13) {
    return {
      ok: false,
      reason: 'Skuad minimal 13 pemain diperlukan agar tim tetap kompetitif.',
      offers: [],
    };
  }

  const player = userClub.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, reason: 'Pemain tidak ditemukan.', offers: [] };
  }

  if (player.position === 'GK') {
    const gkCount = userClub.players.filter((p) => p.position === 'GK').length;
    if (gkCount <= 1) {
      return {
        ok: false,
        reason: 'Tidak dapat menjual satu-satunya penjaga gawang di skuad.',
        offers: [],
      };
    }
  }

  const val = calculatePlayerMarketValuation(player, userClub.reputation2015);
  const rng = createSeededRng(seed + calendarWeek * 47 + player.overall2015 * 11);

  const candidates = clubs
    .filter((c) => c.id !== userClubId && c.budgetMillion >= Math.max(3, val.marketValueMillion * 0.72))
    .map((c) => {
      const starters = getStartersInOrder(c);
      const samePosStarter = starters
        .filter((s) => getRoleCompatibilityMultiplier(player.position, s.position) >= 0.94)
        .sort((a, b) => a.overall2015 - b.overall2015)[0];
      const needBonus = samePosStarter
        ? Math.max(0, player.overall2015 - samePosStarter.overall2015) * 1.8
        : 2;
      const affordScore = Math.min(25, c.budgetMillion / 4);
      return {
        club: c,
        score: needBonus + affordScore + rng() * 6,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (candidates.length === 0) {
    return {
      ok: false,
      reason: `Belum ada klub Eropa dengan anggaran mencukupi untuk menebus ${player.name} (€${val.marketValueMillion.toFixed(
        1
      )}M) pekan ini.`,
      offers: [],
    };
  }

  const offers: IncomingSellOffer[] = candidates.map((entry, idx) => {
    const factor = 0.88 + rng() * 0.22 - idx * 0.03;
    const rawOffer = Math.min(
      entry.club.budgetMillion,
      Math.max(1.5, val.marketValueMillion * factor)
    );
    const offerMillion = Number(rawOffer.toFixed(1));
    return {
      id: `sell-offer-${player.id}-${entry.club.id}`,
      buyerClubId: entry.club.id,
      buyerClubName: entry.club.name,
      buyerClubShort: entry.club.shortName,
      buyerLeagueId: entry.club.leagueId,
      offerMillion,
      note:
        offerMillion >= val.marketValueMillion
          ? 'Tawaran penuh sesuai nilai pasar'
          : 'Tawaran negosiasi awal',
    };
  });

  return { ok: true, offers };
}

export function executeUserPlayerSale(params: {
  clubs: Club[];
  userClubId: string;
  buyerClubId: string;
  playerId: string;
  feeMillion: number;
  calendarWeek: number;
  seasonLabel: string;
}): {
  ok: boolean;
  reason: string;
  updatedClubs?: Club[];
  transferLogEntry?: TransferLogEntry;
} {
  const {
    clubs,
    userClubId,
    buyerClubId,
    playerId,
    feeMillion,
    calendarWeek,
    seasonLabel,
  } = params;

  const userClub = clubs.find((c) => c.id === userClubId);
  const buyerClub = clubs.find((c) => c.id === buyerClubId);
  if (!userClub || !buyerClub) {
    return { ok: false, reason: 'Klub pembeli atau penjual tidak ditemukan.' };
  }

  const player = userClub.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, reason: 'Pemain tidak lagi tersedia di skuad.' };
  }

  if (buyerClub.budgetMillion < feeMillion) {
    return {
      ok: false,
      reason: `Anggaran ${buyerClub.shortName} tidak lagi mencukupi.`,
    };
  }

  const movedClubs = transferPlayerBetweenClubs(
    clubs,
    userClubId,
    buyerClubId,
    playerId
  );

  const updatedClubs = movedClubs.map((c) => {
    if (c.id === userClubId) {
      return {
        ...c,
        budgetMillion: Number((c.budgetMillion + feeMillion).toFixed(1)),
      };
    }
    if (c.id === buyerClubId) {
      return {
        ...c,
        budgetMillion: Number(Math.max(0, c.budgetMillion - feeMillion).toFixed(1)),
      };
    }
    return c;
  });

  const transferLogEntry: TransferLogEntry = {
    id: `tr-sell-${calendarWeek}-${playerId}-${Date.now()}`,
    week: calendarWeek,
    seasonLabel,
    playerId: player.id,
    playerName: player.name,
    position: player.position,
    overall: player.overall2015,
    fromClubId: userClub.id,
    fromClubName: userClub.name,
    fromClubShort: userClub.shortName,
    toClubId: buyerClub.id,
    toClubName: buyerClub.name,
    toClubShort: buyerClub.shortName,
    feeMillion: Number(feeMillion.toFixed(1)),
    initiatedBy: 'USER_SELL',
  };

  return {
    ok: true,
    reason: `${player.name} resmi dijual ke ${buyerClub.name} senilai €${feeMillion.toFixed(
      1
    )}M.`,
    updatedClubs,
    transferLogEntry,
  };
}

function clampAbility(val: number): number {
  return Math.max(40, Math.min(99, Math.round(val)));
}

function bumpAbilities(
  abilities: PlayerAbilities,
  keys: Array<keyof PlayerAbilities>,
  delta: number
): PlayerAbilities {
  const next = { ...abilities };
  for (const k of keys) {
    next[k] = clampAbility(next[k] + delta);
  }
  return next;
}

export function applyWeeklyTrainingSession(
  club: Club,
  focusId: TrainingFocusId,
  calendarWeek: number
): TrainingSessionResult {
  const improvedPlayers: TrainingPlayerDelta[] = [];

  const updatedPlayers = club.players.map((p) => {
    if (focusId === 'RECOVERY_PHYSIO') {
      const condGain = p.condition < 80 ? 14 : p.condition < 94 ? 9 : 4;
      const nextCondition = Math.min(100, p.condition + condGain);
      const nextMorale = Math.min(100, p.morale + 3);
      if (nextCondition > p.condition) {
        improvedPlayers.push({
          playerId: p.id,
          playerName: p.name,
          position: p.position,
          changeSummary: `Stamina +${nextCondition - p.condition}% · Moral +3`,
          newOverall: p.overall2015,
          newCondition: nextCondition,
        });
      }
      return {
        ...p,
        condition: nextCondition,
        morale: nextMorale,
      };
    }

    if (focusId === 'ATTACK_FINISHING') {
      const isTarget = ['ST', 'LW', 'RW', 'CAM'].includes(p.position);
      if (!isTarget) return p;
      const nextCondition = Math.max(55, p.condition - 2);
      const canGrow = p.overall2015 < 95 && (p.age <= 27 || p.abilities.shooting < 92);
      const nextAbilities = canGrow
        ? bumpAbilities(p.abilities, ['shooting', 'dribbling', 'penalty_taking'], 1)
        : p.abilities;
      const nextOvr =
        canGrow && (p.abilities.shooting + p.abilities.dribbling + calendarWeek) % 2 === 0
          ? Math.min(99, p.overall2015 + 1)
          : p.overall2015;
      improvedPlayers.push({
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        changeSummary: canGrow
          ? `SHO +1, DRI +1${nextOvr > p.overall2015 ? `, OVR ${p.overall2015}→${nextOvr}` : ''}`
          : 'Ketajaman terjaga (+2 Moral)',
        newOverall: nextOvr,
        newCondition: nextCondition,
      });
      return {
        ...p,
        overall2015: nextOvr,
        condition: nextCondition,
        morale: Math.min(100, p.morale + 2),
        abilities: nextAbilities,
      };
    }

    if (focusId === 'TIKI_TAKA_PASSING') {
      const isTarget = ['CDM', 'CM', 'CAM', 'LW', 'RW'].includes(p.position);
      if (!isTarget) return p;
      const nextCondition = Math.max(55, p.condition - 2);
      const canGrow = p.overall2015 < 95 && (p.age <= 28 || p.abilities.passing < 93);
      const nextAbilities = canGrow
        ? bumpAbilities(p.abilities, ['passing', 'vision'], 1)
        : p.abilities;
      const nextOvr =
        canGrow && (p.abilities.passing + p.abilities.vision + calendarWeek) % 2 === 0
          ? Math.min(99, p.overall2015 + 1)
          : p.overall2015;
      improvedPlayers.push({
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        changeSummary: canGrow
          ? `PAS +1, VIS +1${nextOvr > p.overall2015 ? `, OVR ${p.overall2015}→${nextOvr}` : ''}`
          : 'Ritme umpan terjaga (+2 Moral)',
        newOverall: nextOvr,
        newCondition: nextCondition,
      });
      return {
        ...p,
        overall2015: nextOvr,
        condition: nextCondition,
        morale: Math.min(100, p.morale + 2),
        abilities: nextAbilities,
      };
    }

    if (focusId === 'DEFENSIVE_SHAPE') {
      const isTarget = ['GK', 'CB', 'LB', 'RB', 'CDM'].includes(p.position);
      if (!isTarget) return p;
      const nextCondition = Math.max(55, p.condition - 2);
      const canGrow = p.overall2015 < 94 && (p.age <= 29 || p.abilities.defending < 92);
      const nextAbilities = canGrow
        ? bumpAbilities(p.abilities, ['defending', 'physical'], 1)
        : p.abilities;
      const nextOvr =
        canGrow && (p.abilities.defending + p.abilities.physical + calendarWeek) % 2 === 0
          ? Math.min(99, p.overall2015 + 1)
          : p.overall2015;
      improvedPlayers.push({
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        changeSummary: canGrow
          ? `DEF +1, PHY +1${nextOvr > p.overall2015 ? `, OVR ${p.overall2015}→${nextOvr}` : ''}`
          : 'Disiplin lini belakang terjaga (+2 Moral)',
        newOverall: nextOvr,
        newCondition: nextCondition,
      });
      return {
        ...p,
        overall2015: nextOvr,
        condition: nextCondition,
        morale: Math.min(100, p.morale + 2),
        abilities: nextAbilities,
      };
    }

    // YOUTH_ACADEMY (U-23)
    if (p.age <= 23) {
      const nextCondition = Math.max(60, p.condition - 1);
      const nextAbilities = bumpAbilities(
        p.abilities,
        ['pace', 'passing', 'stamina'],
        1
      );
      const nextOvr = Math.min(96, p.overall2015 + 1);
      improvedPlayers.push({
        playerId: p.id,
        playerName: p.name,
        position: p.position,
        changeSummary: `U-23 Boost: OVR ${p.overall2015}→${nextOvr} · PAC/PAS/STA +1`,
        newOverall: nextOvr,
        newCondition: nextCondition,
      });
      return {
        ...p,
        overall2015: nextOvr,
        condition: nextCondition,
        morale: Math.min(100, p.morale + 5),
        abilities: nextAbilities,
      };
    }
    return p;
  });

  const programMeta =
    TRAINING_PROGRAMS.find((t) => t.id === focusId) || TRAINING_PROGRAMS[0];

  const summary =
    improvedPlayers.length > 0
      ? `Sesi "${programMeta.title}" selesai di Pekan ${calendarWeek}: ${improvedPlayers.length} pemain mendapat peningkatan langsung.`
      : `Sesi "${programMeta.title}" selesai di Pekan ${calendarWeek}: kebugaran & kesiapan skuad tetap terjaga.`;

  return {
    updatedClub: {
      ...club,
      players: updatedPlayers,
    },
    focusId,
    reportTitle: `${programMeta.title} · Pekan ${calendarWeek}`,
    summary,
    improvedPlayers,
  };
}

export interface SeasonFinancialRewardSummary {
  clubId: string;
  leagueRank: number;
  leaguePrizeMillion: number;
  uclStageReached: string;
  uclPrizeMillion: number;
  cupStageReached: string;
  cupPrizeMillion: number;
  tvRightsMillion: number;
  annualUpkeepMillion: number;
  totalEarnedMillion: number;
  netBudgetDeltaMillion: number;
  projectedNextBudgetMillion: number;
  boardVerdict: string;
}

const LEAGUE_PRIZE_BY_RANK = [55, 42, 34, 28, 22, 18, 16, 14, 12, 10];

export function calculateClubSeasonFinancialSummary(
  club: Club,
  clubs: Club[],
  fixtures: Fixture[],
  domesticCups: DomesticCupCompetition[] = []
): SeasonFinancialRewardSummary {
  const leagueClubs = clubs.filter((c) => c.leagueId === club.leagueId);
  const leagueFixtures = fixtures.filter((f) => f.competition === club.leagueId);
  const standings = calculateStandings(leagueClubs, leagueFixtures);
  const rankIdx = standings.findIndex((r) => r.clubId === club.id);
  const leagueRank = rankIdx >= 0 ? rankIdx + 1 : leagueClubs.length;

  const leaguePrizeMillion =
    LEAGUE_PRIZE_BY_RANK[Math.min(LEAGUE_PRIZE_BY_RANK.length - 1, Math.max(0, leagueRank - 1))] ||
    10;

  // Evaluate UCL progression bonuses
  let uclPrizeMillion = 0;
  let uclStageReached = 'Tidak Lolos UCL';
  const uclFixturesPlayed = fixtures.filter(
    (f) =>
      f.played &&
      String(f.competition).startsWith('UCL') &&
      (f.homeClubId === club.id || f.awayClubId === club.id)
  );
  if (club.inChampionsLeague || uclFixturesPlayed.length > 0) {
    uclPrizeMillion = 12;
    uclStageReached = 'Fase Grup UCL';
    const comps = new Set(uclFixturesPlayed.map((f) => f.competition));
    if (comps.has('UCL_R16')) {
      uclPrizeMillion += 8;
      uclStageReached = '16 Besar UCL';
    }
    if (comps.has('UCL_QF')) {
      uclPrizeMillion += 12;
      uclStageReached = 'Perempat Final UCL';
    }
    if (comps.has('UCL_SF')) {
      uclPrizeMillion += 16;
      uclStageReached = 'Semifinal UCL';
    }
    const uclFinal = uclFixturesPlayed.find((f) => f.competition === 'UCL_FINAL');
    if (uclFinal) {
      const wonFinal =
        (uclFinal.homeClubId === club.id && uclFinal.homeGoals >= uclFinal.awayGoals) ||
        (uclFinal.awayClubId === club.id && uclFinal.awayGoals > uclFinal.homeGoals);
      if (wonFinal) {
        uclPrizeMillion += 32;
        uclStageReached = 'Juara UEFA Champions League';
      } else {
        uclPrizeMillion += 18;
        uclStageReached = 'Finalis UCL';
      }
    }
  }

  // Evaluate Domestic Cup bonuses
  let cupPrizeMillion = 0;
  let cupStageReached = 'Terhenti Awal';
  const matchingCup = domesticCups.find((cup) => cup.leagueId === club.leagueId);
  if (matchingCup) {
    if (matchingCup.championClubId === club.id) {
      cupPrizeMillion = 15;
      cupStageReached = `Juara ${matchingCup.name}`;
    } else {
      const cupMatches = matchingCup.matches.filter(
        (m) => m.played && (m.homeClubId === club.id || m.awayClubId === club.id)
      );
      if (cupMatches.some((m) => m.round === 'FINAL')) {
        cupPrizeMillion = 8;
        cupStageReached = `Finalis ${matchingCup.name}`;
      } else if (cupMatches.some((m) => m.round === 'SF')) {
        cupPrizeMillion = 4;
        cupStageReached = `Semifinal ${matchingCup.name}`;
      } else if (cupMatches.length > 0) {
        cupPrizeMillion = 1.5;
        cupStageReached = `Peserta ${matchingCup.name}`;
      }
    }
  }

  const tvRightsMillion = Number(
    Math.min(28, Math.max(14, club.reputation2015 * 0.28)).toFixed(1)
  );
  const annualUpkeepMillion = Number(
    (club.reputation2015 * 0.30 + club.players.length * 0.42).toFixed(1)
  );

  const totalEarnedMillion = Number(
    (leaguePrizeMillion + uclPrizeMillion + cupPrizeMillion + tvRightsMillion).toFixed(1)
  );
  const netBudgetDeltaMillion = Number(
    (totalEarnedMillion - annualUpkeepMillion).toFixed(1)
  );
  const projectedNextBudgetMillion = Number(
    Math.min(290, Math.max(25, club.budgetMillion + netBudgetDeltaMillion)).toFixed(1)
  );

  let boardVerdict = 'Ekspektasi Terpenuhi — Anggaran stabil untuk musim baru.';
  if (leagueRank === 1 || uclStageReached.startsWith('Juara')) {
    boardVerdict = 'Direksi Sangat Puas — Bonus juara & kucuran dana transfer penuh disetujui!';
  } else if (leagueRank <= 4 || cupPrizeMillion >= 8) {
    boardVerdict = 'Target Eropa Tercapai — Dewan menyetujui suntikan dana kompetisi elit.';
  } else if (leagueRank >= 8) {
    boardVerdict = 'Evaluasi Ketat Direksi — Pertahankan neraca sehat lewat penjualan & latihan muda.';
  }

  return {
    clubId: club.id,
    leagueRank,
    leaguePrizeMillion,
    uclStageReached,
    uclPrizeMillion,
    cupStageReached,
    cupPrizeMillion,
    tvRightsMillion,
    annualUpkeepMillion,
    totalEarnedMillion,
    netBudgetDeltaMillion,
    projectedNextBudgetMillion,
    boardVerdict,
  };
}

export function applyEndOfSeasonClubBudgets(
  clubs: Club[],
  fixtures: Fixture[],
  domesticCups: DomesticCupCompetition[] = []
): {
  updatedClubs: Club[];
  summariesByClubId: Record<string, SeasonFinancialRewardSummary>;
} {
  const summariesByClubId: Record<string, SeasonFinancialRewardSummary> = {};
  const updatedClubs = clubs.map((club) => {
    const summary = calculateClubSeasonFinancialSummary(
      club,
      clubs,
      fixtures,
      domesticCups
    );
    summariesByClubId[club.id] = summary;
    return {
      ...club,
      budgetMillion: summary.projectedNextBudgetMillion,
    };
  });

  return { updatedClubs, summariesByClubId };
}

