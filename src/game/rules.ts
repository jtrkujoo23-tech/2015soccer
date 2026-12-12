import {
  FM_MASTER_GRID,
  FM_MASTER_SLOT_IDS,
  FORMATION_ACTIVE_SLOTS,
  FORMATIONS,
  getClubLineupMap,
  getRoleCompatibilityMultiplier,
  syncPlayersWithLineup,
} from './formations.ts';
import type {
  Club,
  Fixture,
  FmSlotId,
  FormationId,
  LeagueId,
  LiveMatchOverridePayload,
  MatchEvent,
  Player,
  PositionRole,
  SeasonCalendarWeek,
  StandingRow,
  TeamTactics,
  UclGroupId,
} from './types.ts';

export const UCL_GROUPS: UclGroupId[] = ['A', 'B', 'C', 'D', 'E', 'F'];

export function getDisplayShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  const last = parts[parts.length - 1];
  if (last === 'Jr' || last === 'Jr.') {
    return `${parts[parts.length - 2]} Jr`;
  }
  if (fullName === 'Giovani dos Santos') return 'G. dos Santos';
  if (fullName === 'Jonathan dos Santos') return 'J. dos Santos';
  const secondLast = parts[parts.length - 2].toLowerCase();
  if (['de', 'di', 'van', 'del', 'da', 'el', 'al'].includes(secondLast)) {
    return `${parts[parts.length - 2]} ${last}`;
  }
  return last;
}

export interface TeamStrengthBreakdown {
  attack: number;
  midfield: number;
  defense: number;
  overall: number;
  chemistry: number;
  possessionBonus: number;
  pressingBonus: number;
  counterBonus: number;
  avgPassAbility: number;
  avgDribbleAbility: number;
  avgShootAbility: number;
  avgTackleAbility: number;
  avgPaceAbility: number;
}

export function calculatePlayerEffectiveRating(
  player: Player,
  assignedSlotRole: PositionRole,
  tactics: TeamTactics
): number {
  const compat = getRoleCompatibilityMultiplier(player.position, assignedSlotRole);
  const ab = player.abilities;

  let styleBonus = 0;
  if (tactics.passingStyle === 'TIKI_TAKA_SHORT') {
    styleBonus += (ab.passing - 80) * 0.08 + (ab.vision - 80) * 0.07;
  } else if (tactics.passingStyle === 'DIRECT_COUNTER') {
    styleBonus += (ab.pace - 80) * 0.09 + (ab.shooting - 75) * 0.05;
  } else {
    styleBonus += (ab.passing - 80) * 0.04 + (ab.dribbling - 80) * 0.04;
  }

  if (tactics.pressing === 'GEGENPRESS') {
    styleBonus += (ab.stamina - 80) * 0.07 + (ab.defending - 70) * 0.04;
  }

  const condFactor = 0.85 + (Math.max(40, player.condition) / 100) * 0.15;
  const raw = (player.overall2015 + styleBonus) * compat * condFactor;
  return Math.round(Math.max(50, Math.min(99, raw)));
}

export function getStartersInOrder(club: Club): Player[] {
  const activeSlots =
    FORMATION_ACTIVE_SLOTS[club.tactics.formation] ||
    FORMATION_ACTIVE_SLOTS['4-3-3'];
  const lineupMap = getClubLineupMap(club);
  const playerById = new Map(club.players.map((p) => [p.id, p]));

  // Ordered slots: GK first, then active formation slots, then any custom off-formation Master Grid slots
  const orderedOccupiedSlots: FmSlotId[] = [
    ...activeSlots.filter((s) => Boolean(lineupMap[s])),
    ...FM_MASTER_SLOT_IDS.filter(
      (s) => !activeSlots.includes(s) && Boolean(lineupMap[s])
    ),
  ];

  const result: Player[] = [];
  const usedPlayerIds = new Set<string>();
  const usedSlots = new Set<FmSlotId>();

  for (const slotId of orderedOccupiedSlots) {
    const pid = lineupMap[slotId];
    const p = pid ? playerById.get(pid) : undefined;
    if (p && !usedPlayerIds.has(p.id)) {
      result.push({
        ...p,
        assignedSlot: slotId,
        slotIndex: result.length,
      });
      usedPlayerIds.add(p.id);
      usedSlots.add(slotId);
    }
  }

  // If fewer than 11 slots are filled (e.g. vacant slots after changing formation), fill remaining active slots with best compatible bench players
  if (result.length < 11) {
    const vacantSlots = activeSlots.filter((s) => !usedSlots.has(s));
    for (const slotId of vacantSlots) {
      if (result.length >= 11) break;
      const targetRole = FM_MASTER_GRID[slotId].role;
      const candidate = club.players
        .filter((p) => !usedPlayerIds.has(p.id))
        .sort((a, b) => {
          const scoreA =
            a.overall2015 *
            getRoleCompatibilityMultiplier(a.position, targetRole);
          const scoreB =
            b.overall2015 *
            getRoleCompatibilityMultiplier(b.position, targetRole);
          return scoreB - scoreA;
        })[0];
      if (candidate) {
        result.push({
          ...candidate,
          assignedSlot: slotId,
          slotIndex: result.length,
        });
        usedPlayerIds.add(candidate.id);
        usedSlots.add(slotId);
      }
    }
  }

  // Ensure GK is at index 0 so goalkeeper physics & net protection work reliably
  const gkIdx = result.findIndex(
    (p) => p.assignedSlot === 'GK' || p.position === 'GK'
  );
  if (gkIdx > 0) {
    const [gkPlayer] = result.splice(gkIdx, 1);
    result.unshift(gkPlayer);
  }

  return result.slice(0, 11).map((p, idx) => ({
    ...p,
    slotIndex: idx,
  }));
}

/**
 * Returns 11 match-eligible starters, automatically replacing any suspended
 * player (suspendedMatches > 0) with the best eligible bench alternative
 * without mutating the manager's saved formation slots.
 */
export function resolveMatchEligibleStarters(club: Club): Player[] {
  const baseStarters = getStartersInOrder(club);
  const starterIds = new Set(baseStarters.map((p) => p.id));
  const usedBenchIds = new Set<string>();

  const hasSuspended = baseStarters.some(
    (p) => (p.suspendedMatches ?? 0) > 0
  );
  if (!hasSuspended) return baseStarters;

  return baseStarters.map((p, idx) => {
    if ((p.suspendedMatches ?? 0) <= 0) return p;

    const targetRole = p.assignedSlot
      ? FM_MASTER_GRID[p.assignedSlot]?.role || p.position
      : p.position;
    const isGkSlot = idx === 0 || p.assignedSlot === 'GK' || p.position === 'GK';

    const eligibleBench = club.players.filter(
      (cand) =>
        !starterIds.has(cand.id) &&
        !usedBenchIds.has(cand.id) &&
        (cand.suspendedMatches ?? 0) <= 0
    );

    const pool = isGkSlot
      ? eligibleBench.filter((c) => c.position === 'GK')
      : eligibleBench.filter((c) => c.position !== 'GK');
    const searchPool = pool.length > 0 ? pool : eligibleBench;

    const replacement = [...searchPool].sort(
      (a, b) =>
        calculatePlayerEffectiveRating(b, targetRole, club.tactics) -
        calculatePlayerEffectiveRating(a, targetRole, club.tactics)
    )[0];

    if (!replacement) return p;
    usedBenchIds.add(replacement.id);
    return {
      ...replacement,
      assignedSlot: p.assignedSlot,
      slotIndex: idx,
    };
  });
}

export function calculateTeamStrength(club: Club): TeamStrengthBreakdown {
  const slots = FORMATIONS[club.tactics.formation] || FORMATIONS['4-3-3'];
  const starters = getStartersInOrder(club);

  let attSum = 0;
  let attCount = 0;
  let midSum = 0;
  let midCount = 0;
  let defSum = 0;
  let defCount = 0;
  let compatSum = 0;

  let passSum = 0;
  let dribSum = 0;
  let shootSum = 0;
  let tackleSum = 0;
  let paceSum = 0;

  starters.forEach((p, idx) => {
    const slot = slots[idx] || slots[0];
    const effectiveRole: PositionRole =
      p.assignedSlot && FM_MASTER_GRID[p.assignedSlot]
        ? FM_MASTER_GRID[p.assignedSlot].role
        : slot.role;
    const eff = calculatePlayerEffectiveRating(p, effectiveRole, club.tactics);
    const compat = getRoleCompatibilityMultiplier(p.position, effectiveRole);
    compatSum += compat;

    passSum += p.abilities.passing;
    dribSum += p.abilities.dribbling;
    shootSum += p.abilities.shooting;
    tackleSum += p.abilities.defending;
    paceSum += p.abilities.pace;

    if (['ST', 'LW', 'RW'].includes(effectiveRole)) {
      attSum += eff;
      attCount++;
    } else if (['CAM', 'CM', 'CDM'].includes(effectiveRole)) {
      midSum += eff;
      midCount++;
    } else {
      defSum += eff;
      defCount++;
    }
  });

  const n = Math.max(1, starters.length);
  const chemistry = Math.round((compatSum / n) * 100);

  let attack = attCount > 0 ? attSum / attCount : 80;
  let midfield = midCount > 0 ? midSum / midCount : 80;
  let defense = defCount > 0 ? defSum / defCount : 80;

  // Apply tactical modifiers
  if (club.tactics.mentality === 'ATTACKING') {
    attack += 2.2;
    defense -= 1.2;
  } else if (club.tactics.mentality === 'ALL_OUT_ATTACK') {
    attack += 4.0;
    defense -= 3.0;
  } else if (club.tactics.mentality === 'DEFENSIVE') {
    defense += 2.5;
    attack -= 1.8;
  }

  let possessionBonus = 0;
  if (club.tactics.mentality === 'ALL_OUT_ATTACK') possessionBonus += 4.5;
  else if (club.tactics.mentality === 'ATTACKING') possessionBonus += 2.5;
  else if (club.tactics.mentality === 'DEFENSIVE') possessionBonus -= 4.5;

  if (club.tactics.pressing === 'LOW_BLOCK') possessionBonus -= 3.5;
  else if (club.tactics.pressing === 'GEGENPRESS') possessionBonus += 1.5;

  if (club.tactics.defensiveLine === 'HIGH_LINE') possessionBonus += 1.5;
  else if (club.tactics.defensiveLine === 'DEEP') possessionBonus -= 1.5;

  if (club.tactics.passingStyle === 'TIKI_TAKA_SHORT') possessionBonus += 6;
  if (club.tactics.passingStyle === 'DIRECT_COUNTER') possessionBonus -= 4;
  if (club.tactics.tempo === 'SLOW_CONTROL') possessionBonus += 3;

  let pressingBonus = 0;
  if (club.tactics.pressing === 'GEGENPRESS') pressingBonus = 5;
  else if (club.tactics.pressing === 'MID_BLOCK') pressingBonus = 2;
  else if (club.tactics.pressing === 'LOW_BLOCK') {
    defense += 2.2;
  }

  if (club.tactics.width === 'NARROW_CENTRAL' && club.tactics.mentality === 'DEFENSIVE') {
    defense += 1.0;
  }

  let counterBonus = 0;
  if (club.tactics.passingStyle === 'DIRECT_COUNTER') counterBonus = 5;
  if (club.tactics.counterAttack) {
    counterBonus += 3;
    attack += 0.8;
  }
  if (club.tactics.offsideTrap) {
    pressingBonus += 1.5;
    defense += 0.6;
  }
  if (club.tactics.creativeFreedom === 'EXPRESSIVE') {
    attack += 1.2;
    possessionBonus += 1.5;
  } else if (club.tactics.creativeFreedom === 'DISCIPLINED') {
    defense += 1.2;
  }
  if (club.tactics.markingStyle === 'MAN_TO_MAN') {
    pressingBonus += 2;
    defense += 0.8;
  }
  if (club.tactics.tacklingIntensity === 'AGGRESSIVE') {
    pressingBonus += 2;
    defense += 0.6;
  } else if (club.tactics.tacklingIntensity === 'CAUTIOUS') {
    possessionBonus += 1.0;
  }
  if (club.tactics.gkDistribution === 'SHORT_BUILD') {
    possessionBonus += 2.0;
  } else if (club.tactics.gkDistribution === 'FAST_COUNTER') {
    counterBonus += 2.5;
  }

  const overall = Math.round((attack * 0.34 + midfield * 0.33 + defense * 0.33));

  return {
    attack: Math.round(attack),
    midfield: Math.round(midfield),
    defense: Math.round(defense),
    overall,
    chemistry,
    possessionBonus,
    pressingBonus,
    counterBonus,
    avgPassAbility: Math.round(passSum / n),
    avgDribbleAbility: Math.round(dribSum / n),
    avgShootAbility: Math.round(shootSum / n),
    avgTackleAbility: Math.round(tackleSum / n),
    avgPaceAbility: Math.round(paceSum / n),
  };
}

// Deterministic seeded PRNG (Mulberry32)
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeightedPlayer(
  players: Player[],
  weightFn: (p: Player) => number,
  rng: () => number
): Player {
  const weights = players.map((p) => Math.max(1, weightFn(p)));
  const total = weights.reduce((acc, v) => acc + v, 0);
  let r = rng() * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[players.length - 1];
}

export type NpcTacticalScenarioId =
  | 'UNDERDOG_DEFENSIVE_COUNTER'
  | 'DECISIVE_MATCH_CAUTIOUS'
  | 'REGULAR_MATCH_ALL_OUT'
  | 'FAVORITE_DOMINANCE'
  | 'LATE_PROTECT_LEAD'
  | 'SECOND_HALF_PRESS_COMEBACK'
  | 'LATE_CHASE_EQUALIZER';

export type ManagerTacticalArchetype =
  | 'POSSESSION_CONTROL'
  | 'PRAGMATIC_COUNTER'
  | 'GEGENPRESS_HIGH'
  | 'BALANCED_ADAPTIVE';

export interface SquadTacticalCapacity {
  avgPassVision: number;
  avgStamina: number;
  avgCondition: number;
  avgPace: number;
  avgDefending: number;
  canSustainHighPress: boolean;
  canExecuteTikiTaka: boolean;
  hasFastCounterThreat: boolean;
}

export type NpcFocusZone = 'BALANCED' | 'LEFT' | 'RIGHT' | 'CENTRAL';

export interface OpponentVulnerabilityAnalysis {
  recommendedAttackFocus: NpcFocusZone;
  flankLeftWeakness: number;
  flankRightWeakness: number;
  centralWeakness: number;
  summary: string;
}

export interface ManagerIndividualProfile {
  managerName: string;
  archetype: ManagerTacticalArchetype;
  styleTitle: string;
  keyTrait: string;
  stubbornness: number;
  signatureFormation: FormationId;
  altFormation: FormationId;
  signatureTactics: Pick<
    TeamTactics,
    | 'mentality'
    | 'passingStyle'
    | 'pressing'
    | 'tempo'
    | 'width'
    | 'defensiveLine'
  >;
}

export interface NpcManagerTacticalPlan {
  tactics: TeamTactics;
  scenarioId: NpcTacticalScenarioId;
  archetype: ManagerTacticalArchetype;
  managerProfile: ManagerIndividualProfile;
  capacity: SquadTacticalCapacity;
  scenarioLabel: string;
  adaptationNote: string;
  isDecisiveMatch: boolean;
  strengthDiff: number;
  mentalityLabel: string;
  passingLabel: string;
  pressingLabel: string;
  recommendedAttackFocus: NpcFocusZone;
  vulnerabilityNote: string;
  rematchAdjusted: boolean;
  formationShifted: boolean;
}

export function computeOpponentVulnerability(
  opponentClub: Club
): OpponentVulnerabilityAnalysis {
  const starters = resolveMatchEligibleStarters(opponentClub);
  let flankLeftWeakness = 0;
  let flankRightWeakness = 0;
  let centralWeakness = 0;
  let hasDefensiveMid = false;

  const scorePlayerVulnerability = (p: Player): number => {
    const role =
      p.assignedSlot && FM_MASTER_GRID[p.assignedSlot]
        ? FM_MASTER_GRID[p.assignedSlot].role
        : p.position;
    const compat = getRoleCompatibilityMultiplier(p.position, role);
    let weak = 0;
    if (p.condition < 74) weak += (74 - p.condition) * 0.65;
    if (p.abilities.pace < 76) weak += (76 - p.abilities.pace) * 0.55;
    if (p.abilities.defending < 75) weak += (75 - p.abilities.defending) * 0.65;
    if (compat < 0.92) weak += (0.95 - compat) * 32;
    return weak;
  };

  for (const p of starters) {
    const slot = p.assignedSlot;
    const role =
      slot && FM_MASTER_GRID[slot] ? FM_MASTER_GRID[slot].role : p.position;
    if (role === 'CDM' || slot === 'CDM') {
      hasDefensiveMid = true;
    }
    const w = scorePlayerVulnerability(p);
    if (
      slot === 'LB' ||
      slot === 'LWB' ||
      slot === 'LM' ||
      role === 'LB'
    ) {
      flankLeftWeakness += w * 1.15;
    } else if (
      slot === 'RB' ||
      slot === 'RWB' ||
      slot === 'RM' ||
      role === 'RB'
    ) {
      flankRightWeakness += w * 1.15;
    } else if (
      slot === 'CB' ||
      slot === 'LCB' ||
      slot === 'RCB' ||
      slot === 'CDM' ||
      role === 'CB' ||
      role === 'CDM'
    ) {
      centralWeakness += w * 0.9;
    }
  }

  // Missing natural holding midfielder or extreme narrow wings leaves structural pockets
  if (!hasDefensiveMid) {
    centralWeakness += 7.5;
  }
  if (opponentClub.tactics.width === 'NARROW_CENTRAL') {
    flankLeftWeakness += 4.5;
    flankRightWeakness += 4.5;
  } else if (opponentClub.tactics.width === 'WIDE_WINGS') {
    centralWeakness += 3.5;
  }

  const roundedLeft = Number(flankLeftWeakness.toFixed(1));
  const roundedRight = Number(flankRightWeakness.toFixed(1));
  const roundedCentral = Number(centralWeakness.toFixed(1));

  const ranked = [
    { zone: 'LEFT' as const, val: roundedLeft, label: 'sayap kiri lawan' },
    { zone: 'RIGHT' as const, val: roundedRight, label: 'sayap kanan lawan' },
    { zone: 'CENTRAL' as const, val: roundedCentral, label: 'koridor tengah lawan' },
  ].sort((a, b) => b.val - a.val);

  const top = ranked[0];
  const runnerUp = ranked[1];
  const hasClearWeakness = top.val >= 8 && top.val - runnerUp.val >= 2;
  const recommendedAttackFocus: NpcFocusZone = hasClearWeakness
    ? top.zone
    : 'BALANCED';

  const summary = hasClearWeakness
    ? `Target eksploitasi ${top.label} (${top.zone === 'CENTRAL' && !hasDefensiveMid ? 'tanpa gelandang bertahan murni' : 'kelelahan/kalah kecepatan'})`
    : 'Distribusi serangan seimbang mencari celah antarlini';

  return {
    recommendedAttackFocus,
    flankLeftWeakness: roundedLeft,
    flankRightWeakness: roundedRight,
    centralWeakness: roundedCentral,
    summary,
  };
}

export function resolveManagerArchetype(club: Club): ManagerTacticalArchetype {
  const mgr = (club.manager2015 || '').toLowerCase();
  if (
    mgr.includes('ancelotti') ||
    mgr.includes('benítez') ||
    mgr.includes('benitez') ||
    mgr.includes('mancini') ||
    mgr.includes('fournier') ||
    mgr.includes('cocu') ||
    mgr.includes('marco silva') ||
    mgr.includes('hamza') ||
    mgr.includes('hiddink') ||
    mgr.includes('wilmots') ||
    mgr.includes('pékerman') ||
    mgr.includes('pekerman') ||
    mgr.includes('kovač') ||
    mgr.includes('kovac') ||
    mgr.includes('nawałka') ||
    mgr.includes('nawalka') ||
    mgr.includes('petković') ||
    mgr.includes('petkovic') ||
    mgr.includes('quinteros') ||
    mgr.includes('gareca')
  ) {
    return 'BALANCED_ADAPTIVE';
  }
  if (
    mgr.includes('simeone') ||
    mgr.includes('mourinho') ||
    mgr.includes('allegri') ||
    mgr.includes('di matteo') ||
    mgr.includes('moyes') ||
    mgr.includes('gracia') ||
    mgr.includes('ventura') ||
    mgr.includes('carver') ||
    mgr.includes('stramaccioni') ||
    mgr.includes('marcelino') ||
    mgr.includes('hecking') ||
    mgr.includes('jardim') ||
    mgr.includes('deschamps') ||
    mgr.includes('conte') ||
    mgr.includes('santos') ||
    mgr.includes('nuno') ||
    mgr.includes('inzaghi') ||
    mgr.includes('mihajlović') ||
    mgr.includes('mihajlovic') ||
    mgr.includes('weinzierl') ||
    mgr.includes('skrypnyk') ||
    mgr.includes('tabárez') ||
    mgr.includes('tabarez') ||
    mgr.includes('dunga') ||
    mgr.includes('hodgson') ||
    mgr.includes('coleman') ||
    mgr.includes('ranieri') ||
    mgr.includes('queiroz') ||
    mgr.includes('lagerbäck') ||
    mgr.includes('renard') ||
    mgr.includes('olsen') ||
    mgr.includes('hamrén')
  ) {
    return 'PRAGMATIC_COUNTER';
  }
  if (
    mgr.includes('guardiola') ||
    mgr.includes('enrique') ||
    mgr.includes('wenger') ||
    mgr.includes('blanc') ||
    mgr.includes('pellegrini') ||
    mgr.includes('van gaal') ||
    mgr.includes('de boer') ||
    mgr.includes('martínez') ||
    mgr.includes('martinez') ||
    mgr.includes('monk') ||
    mgr.includes('lopetegui') ||
    mgr.includes('favre') ||
    mgr.includes('del bosque') ||
    mgr.includes('löw') ||
    mgr.includes('low') ||
    mgr.includes('montella') ||
    mgr.includes('martino') ||
    mgr.includes('postecoglou') ||
    mgr.includes('senamuang') ||
    mgr.includes('riedl')
  ) {
    return 'POSSESSION_CONTROL';
  }
  if (
    mgr.includes('klopp') ||
    mgr.includes('schmidt') ||
    mgr.includes('bielsa') ||
    mgr.includes('pochettino') ||
    mgr.includes('emery') ||
    mgr.includes('valverde') ||
    mgr.includes('berizzo') ||
    mgr.includes('rodgers') ||
    mgr.includes('koeman') ||
    mgr.includes('sampaoli') ||
    mgr.includes('garcia') ||
    mgr.includes('jesus') ||
    mgr.includes('gisdol') ||
    mgr.includes('pioli') ||
    mgr.includes('schaaf') ||
    mgr.includes('herrera') ||
    mgr.includes('klinsmann') ||
    mgr.includes('terim')
  ) {
    return 'GEGENPRESS_HIGH';
  }

  // Fallback to authentic club base tactical DNA + actual squad ability profile
  if (
    club.tactics.mentality === 'DEFENSIVE' ||
    club.tactics.pressing === 'LOW_BLOCK' ||
    club.tactics.defensiveLine === 'DEEP' ||
    (club.tactics.passingStyle === 'DIRECT_COUNTER' &&
      club.tactics.pressing !== 'GEGENPRESS' &&
      club.tactics.mentality !== 'ATTACKING')
  ) {
    return 'PRAGMATIC_COUNTER';
  }
  if (club.tactics.passingStyle === 'TIKI_TAKA_SHORT') {
    return 'POSSESSION_CONTROL';
  }
  if (
    club.tactics.pressing === 'GEGENPRESS' &&
    club.tactics.tempo === 'FAST_INTENSE'
  ) {
    return 'GEGENPRESS_HIGH';
  }

  const cap = computeSquadTacticalCapacity(club);
  if (cap.avgPassVision >= 80 && cap.avgPassVision >= cap.avgStamina + 1.5) {
    return 'POSSESSION_CONTROL';
  }
  if (cap.avgStamina >= 80 && cap.hasFastCounterThreat) {
    return 'GEGENPRESS_HIGH';
  }
  if (cap.avgDefending >= 79 && !cap.canExecuteTikiTaka) {
    return 'PRAGMATIC_COUNTER';
  }
  return 'BALANCED_ADAPTIVE';
}

const CURATED_MANAGER_SIGNATURES: Array<{
  match: string[];
  styleTitle: string;
  keyTrait: string;
  stubbornness: number;
  altFormation: FormationId;
  overrides?: Partial<
    Pick<
      TeamTactics,
      | 'mentality'
      | 'passingStyle'
      | 'pressing'
      | 'tempo'
      | 'width'
      | 'defensiveLine'
    >
  >;
}> = [
  // LA LIGA (10 Managers)
  {
    match: ['enrique'],
    styleTitle: 'Vertical Tiki-Taka & Trisula MSN',
    keyTrait: 'Sirkulasi pendek cepat langsung menuju trisula penyerang dengan Gegenpress tinggi',
    stubbornness: 0.88,
    altFormation: '3-5-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['ancelotti'],
    styleTitle: 'La Décima Fluid Balance & Transisi Kilat',
    keyTrait: 'Keseimbangan lini tengah (Kroos-Modrić) yang fleksibel antara penguasaan bola dan serangan balik cepat',
    stubbornness: 0.42,
    altFormation: '4-4-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['simeone'],
    styleTitle: 'Cholo-ismo: Blok Sempit 4-4-2 & Counter Baja',
    keyTrait: 'Dua lini empat pemain super rapat di tengah, duel fisik agresif, dan serangan balik vertikal kilat',
    stubbornness: 0.90,
    altFormation: '4-1-4-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'NARROW_CENTRAL', defensiveLine: 'DEEP' },
  },
  {
    match: ['nuno'],
    styleTitle: 'Mestalla Compact Press & Transisi Sayap',
    keyTrait: 'Organisasi blok tengah disiplin yang meledak lewat kecepatan kedua sayap',
    stubbornness: 0.55,
    altFormation: '3-5-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['emery'],
    styleTitle: 'Pizjuán High-Intensity Flank Overload',
    keyTrait: 'Pressing terkoordinasi dengan transisi sayap cepat dan adaptasi taktis lawan yang tajam',
    stubbornness: 0.58,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['marcelino'],
    styleTitle: 'Submarino 4-4-2 Serangan Balik Simetris',
    keyTrait: 'Formasi 4-4-2 klasik ultra-kompak dengan kombinasi serangan balik pendek-cepat mematikan',
    stubbornness: 0.78,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['valverde'],
    styleTitle: 'Txingurri High Press & Umpan Silang Dinamis',
    keyTrait: 'Tekanan tinggi sejak lini depan dipadukan permainan sayap agresif khas San Mamés',
    stubbornness: 0.72,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['moyes'],
    styleTitle: 'British Pragmatic Two-Banks-of-Four',
    keyTrait: 'Pertahanan zona berlapis yang disiplin dengan distribusi bola melebar ke sayap',
    stubbornness: 0.65,
    altFormation: '4-4-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['gracia'],
    styleTitle: 'La Rosaleda Mid-Block Trap & Direct Counter',
    keyTrait: 'Jebakan pressing di lini tengah untuk memicu serangan balik vertikal cepat',
    stubbornness: 0.64,
    altFormation: '4-4-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['berizzo'],
    styleTitle: 'Bielsista High Man-Marking & Tiki-Taka',
    keyTrait: 'Murid Marcelo Bielsa: pressing satu-lawan-satu di garis tinggi dengan sirkulasi bola pendek berani',
    stubbornness: 0.84,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },

  // PREMIER LEAGUE (10 Managers)
  {
    match: ['mourinho'],
    styleTitle: 'The Special One Pragmatic Masterclass',
    keyTrait: 'Pertahanan blok rendah-menengah super disiplin yang menghukum kesalahan lawan lewat transisi klinis',
    stubbornness: 0.35,
    altFormation: '5-3-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'DEEP' },
  },
  {
    match: ['pellegrini'],
    styleTitle: 'El Ingeniero Attacking Fluidity',
    keyTrait: 'Permainan menyerang atraktif dengan umpan pendek cepat dan dukungan penuh fullback',
    stubbornness: 0.76,
    altFormation: '4-4-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['wenger'],
    styleTitle: 'Wengerball Kombinasi Satu-Dua Koridor Tengah',
    keyTrait: 'Umpan pendek satu-sentuhan bertempo cepat di area half-space dengan garis pertahanan tinggi',
    stubbornness: 0.86,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['van gaal'],
    styleTitle: 'Total Football Metodis & Sirkulasi Sabar',
    keyTrait: 'Penguasaan bola struktural bertempo lambat-terukur untuk meminimalkan risiko kehilangan bola',
    stubbornness: 0.90,
    altFormation: '3-5-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'SLOW_CONTROL', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['rodgers'],
    styleTitle: 'Anfield Fluid Pressing & Dynamic 4-3-3',
    keyTrait: 'Kombinasi pressing agresif di awal laga dengan sirkulasi bola mengalir ke sayap cepat',
    stubbornness: 0.70,
    altFormation: '3-5-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['pochettino'],
    styleTitle: 'High-Energy Gegenpress & Compact Half-Spaces',
    keyTrait: 'Stamina fisik prima untuk menekan lawan sejak kotak penalti mereka dengan garis tinggi',
    stubbornness: 0.82,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['martínez', 'martinez'],
    styleTitle: 'Goodison Patient Back-Four Build-Up',
    keyTrait: 'Membangun serangan dari kaki ke kaki sejak kiper/bek tengah dengan fullback ofensif',
    stubbornness: 0.84,
    altFormation: '4-3-3',
    overrides: { mentality: 'BALANCED', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['koeman'],
    styleTitle: 'Dutch Structured Press & Direct Wing Play',
    keyTrait: 'Organisasi pertahanan Belanda yang rapi dipadukan pressing tinggi dan umpan silang akurat',
    stubbornness: 0.68,
    altFormation: '4-3-3',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['monk'],
    styleTitle: 'Swanselona Possession & Mid-Block Discipline',
    keyTrait: 'Sirkulasi umpan pendek sabar warisan filosofi Swansea dengan blok tengah terorganisir',
    stubbornness: 0.76,
    altFormation: '4-3-3',
    overrides: { mentality: 'BALANCED', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['carver'],
    styleTitle: 'St James’ Direct Counter & Long Flank Balls',
    keyTrait: 'Gaya langsung Inggris mengandalkan bola panjang cepat ke ruang kosong di sayap',
    stubbornness: 0.55,
    altFormation: '4-4-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },

  // SERIE A (10 Managers)
  {
    match: ['allegri'],
    styleTitle: 'Max Allegri Tattica Flessibile & 3-5-2 Kontrol',
    keyTrait: 'Sangat cerdik membaca kelemahan lawan, menjaga blok dalam yang rapat, dan mengontrol tempo laga',
    stubbornness: 0.30,
    altFormation: '4-3-3',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'DEEP' },
  },
  {
    match: ['rudi garcia', 'garcia'],
    styleTitle: 'Giallorossi Speed Wings & Vertical Possession',
    keyTrait: 'Menguasai lini tengah lalu melepas umpan terobosan kilat ke winger berkecepatan tinggi',
    stubbornness: 0.72,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['inzaghi'],
    styleTitle: 'Rossoneri Contropiede & Serangan Sayap',
    keyTrait: 'Menunggu di blok tengah lalu melancarkan serangan balik cepat lewat penetrasi winger',
    stubbornness: 0.56,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['mancini'],
    styleTitle: 'Mancio Controllo Tattico & Konstruksi Terukur',
    keyTrait: 'Permainan terorganisir bertempo sedang yang mengandalkan kualitas teknik gelandang serang',
    stubbornness: 0.52,
    altFormation: '4-3-3',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['benítez', 'benitez'],
    styleTitle: 'Rafa Benítez Metodis Zona 4-2-3-1',
    keyTrait: 'Jarak antarlini sangat presisi di Mid Block dengan transisi terstruktur ke empat pemain depan',
    stubbornness: 0.60,
    altFormation: '4-1-4-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['pioli'],
    styleTitle: 'Biancocelesti Vertical 4-3-3 & Wing Overloads',
    keyTrait: 'Permainan vertikal agresif bertempo tinggi dengan dukungan gelandang box-to-box ke kotak penalti',
    stubbornness: 0.68,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['montella'],
    styleTitle: 'L’Aeroplanino Technical 3-5-2 Tiki-Taka',
    keyTrait: 'Sepak bola indah berbasis penguasaan bola pendek oleh kuartet gelandang teknis di lini tengah',
    stubbornness: 0.83,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['mihajlović', 'mihajlovic'],
    styleTitle: 'Sinisa Grinta Agresif & Pressing Keras',
    keyTrait: 'Mentalitas petarung tanpa kompromi, tekel keras di lini tengah, dan eksekusi bola mati mematikan',
    stubbornness: 0.66,
    altFormation: '4-4-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['ventura'],
    styleTitle: 'Toro 3-5-2 Catenaccio & Wing-Back Counter',
    keyTrait: 'Blok rendah tiga bek tengah rapat yang memancing lawan maju sebelum melepas counter lewat wingback',
    stubbornness: 0.80,
    altFormation: '5-3-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'LOW_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'DEEP' },
  },
  {
    match: ['stramaccioni'],
    styleTitle: 'Friuli 3-5-2 Pertahanan Dalam & Umpan Terobosan',
    keyTrait: 'Pertahanan rapat di area sendiri untuk memberi ruang lari bagi duet penyerang cepat',
    stubbornness: 0.60,
    altFormation: '5-3-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'DEEP' },
  },

  // BUNDESLIGA (10 Managers)
  {
    match: ['guardiola'],
    styleTitle: 'Juego de Posición & Total Midfield Overload',
    keyTrait: 'Dominasi penguasaan bola ekstrem, garis pertahanan sangat tinggi, dan Gegenpress 6 detik setelah hilang bola',
    stubbornness: 0.94,
    altFormation: '3-5-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['klopp'],
    styleTitle: 'Heavy Metal Gegenpressing & Transisi Kilat',
    keyTrait: 'Gegenpressing eksplosif begitu lawan menguasai bola, langsung menghantam lewat serangan balik vertikal',
    stubbornness: 0.86,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'DIRECT_COUNTER', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['hecking'],
    styleTitle: 'Wölfe Power Transition & Playmaker De Bruyne',
    keyTrait: 'Kombinasi organisasi pertahanan solid dan transisi cepat memanfaatkan visi kreator serangan',
    stubbornness: 0.62,
    altFormation: '4-4-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['schmidt'],
    styleTitle: 'Werkself Ultra-Vertical 8-Second Gegenpress',
    keyTrait: 'Pressing paling ekstrem di Jerman: tolak umpan lambat, paksa duel fisik & tembak dalam 8 detik',
    stubbornness: 0.90,
    altFormation: '4-4-2',
    overrides: { mentality: 'ATTACKING', passingStyle: 'DIRECT_COUNTER', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['di matteo'],
    styleTitle: 'Knappen Ultra-Pragmatic Defensive Block',
    keyTrait: 'Fokus utama mengamankan kerapatan pertahanan dan meminimalkan ruang tembak lawan',
    stubbornness: 0.72,
    altFormation: '5-3-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['favre'],
    styleTitle: 'Foals Patient Short Build-Up & Compact 4-4-2',
    keyTrait: 'Dua blok empat pemain sangat rapi saat bertahan, lalu membelah lawan lewat kombinasi umpan pendek cerdas',
    stubbornness: 0.85,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['gisdol'],
    styleTitle: 'Kraichgau High-Tempo Gegenpress',
    keyTrait: 'Permainan agresif berisiko tinggi dengan lari tanpa henti dan transisi vertikal cepat',
    stubbornness: 0.78,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'DIRECT_COUNTER', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['weinzierl'],
    styleTitle: 'Fuggerstädter Compact 4-1-4-1 & Flank Switch',
    keyTrait: 'Kolektivitas tim pekerja keras yang menutup tengah dan menyerang cepat dari sayap',
    stubbornness: 0.64,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'STANDARD' },
  },
  {
    match: ['skrypnyk'],
    styleTitle: 'Werder Raute 4-4-2 Berlian Ofensif',
    keyTrait: 'Tradisi ofensif Werder Bremen dengan gelandang berlian dan duet striker agresif',
    stubbornness: 0.65,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['schaaf'],
    styleTitle: 'Adler Offensivfußball & Garis Tinggi Berani',
    keyTrait: 'Filosofi menyerang terbuka tanpa takut kebobolan dengan garis pertahanan tinggi',
    stubbornness: 0.82,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },

  // EURO ELITE (10 Managers)
  {
    match: ['blanc'],
    styleTitle: 'Parc des Princes Trio Midfield Possession',
    keyTrait: 'Dominasi penguasaan bola elegan melalui trio gelandang (Verratti-Motta-Matuidi) dengan tempo terkontrol',
    stubbornness: 0.82,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'MID_BLOCK', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['jardim'],
    styleTitle: 'Rocher Defensive Steel & Lethal Counter',
    keyTrait: 'Pertahanan terbaik di Liga Champions: blok dalam kedap suara yang mematikan saat serangan balik',
    stubbornness: 0.76,
    altFormation: '4-1-4-1',
    overrides: { mentality: 'BALANCED', passingStyle: 'DIRECT_COUNTER', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'DEEP' },
  },
  {
    match: ['lopetegui'],
    styleTitle: 'Dragões Positional Tiki-Taka & High Press',
    keyTrait: 'Mazhab Spanyol: penguasaan bola posisional berpadu pressing tinggi dan bek sayap ofensif',
    stubbornness: 0.85,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['jesus'],
    styleTitle: 'Águias High-Line 4-4-2 & Overload Cepat',
    keyTrait: 'Formasi 4-4-2 ofensif khas Jorge Jesus dengan garis tinggi, winger menusuk, dan tekanan konstan',
    stubbornness: 0.80,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['de boer'],
    styleTitle: 'Ajax School 4-3-3 Sirkulasi Belakang',
    keyTrait: 'Membangun serangan sabar dari bek tengah dengan segitiga umpan pendek dan winger melebar di garis kapur',
    stubbornness: 0.88,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'STANDARD', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['hamza'],
    styleTitle: 'Cimbom Passionate Attack & Playmaker Focus',
    keyTrait: 'Permainan menyerang berenergi tinggi yang berporos pada visi kreator dan tembakan jarak jauh Sneijder',
    stubbornness: 0.55,
    altFormation: '4-4-2',
    overrides: { mentality: 'BALANCED', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'BALANCED', defensiveLine: 'STANDARD' },
  },
  {
    match: ['fournier'],
    styleTitle: 'Gones 4-4-2 Berlian & Duet Lacazette-Fekir',
    keyTrait: 'Lini tengah berlian sempit yang mendominasi koridor tengah untuk menyuplai duet penyerang lincah',
    stubbornness: 0.68,
    altFormation: '4-3-3',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'MID_BLOCK', tempo: 'FAST_INTENSE', width: 'NARROW_CENTRAL', defensiveLine: 'STANDARD' },
  },
  {
    match: ['bielsa'],
    styleTitle: 'El Loco Man-to-Man Press & All-Out Attack',
    keyTrait: 'Tanpa kompromi: selalu menyerang total, pressing satu-lawan-satu di seluruh lapangan melawan siapa pun',
    stubbornness: 0.96,
    altFormation: '4-3-3',
    overrides: { mentality: 'ALL_OUT_ATTACK', passingStyle: 'DIRECT_COUNTER', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['cocu'],
    styleTitle: 'Eindhoven Dynamic 4-3-3 & Transisi Sayap',
    keyTrait: 'Keseimbangan organisasi lini tengah dengan ledakan transisi cepat winger pencetak gol',
    stubbornness: 0.64,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'MIXED', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },
  {
    match: ['marco silva'],
    styleTitle: 'Leões High-Energy 4-3-3 & Overlapping Fullbacks',
    keyTrait: 'Sirkulasi bola cepat ke sayap dengan tekanan tinggi dan agresivitas lini kedua',
    stubbornness: 0.68,
    altFormation: '4-2-3-1',
    overrides: { mentality: 'ATTACKING', passingStyle: 'TIKI_TAKA_SHORT', pressing: 'GEGENPRESS', tempo: 'FAST_INTENSE', width: 'WIDE_WINGS', defensiveLine: 'HIGH_LINE' },
  },

  // ICONIC NATIONAL TEAM MANAGERS
  {
    match: ['del bosque'],
    styleTitle: 'La Roja Tiki-Taka & Double Pivot Control',
    keyTrait: 'Dominasi penguasaan bola penuh lewat kombinasi gelandang teknikal Spanyol',
    stubbornness: 0.88,
    altFormation: '4-2-3-1',
  },
  {
    match: ['löw', 'low'],
    styleTitle: 'Die Mannschaft Weltmeister Fluid Possession',
    keyTrait: 'Kombinasi penguasaan bola modern, rotasi posisi cair, dan garis pertahanan tinggi',
    stubbornness: 0.82,
    altFormation: '4-3-3',
  },
  {
    match: ['conte'],
    styleTitle: 'Azzurri 3-5-2 Automatismi & Blok Baja',
    keyTrait: 'Pola pergerakan 3-5-2 yang terlatih secara mekanis dengan pertahanan tiga bek tangguh',
    stubbornness: 0.85,
    altFormation: '5-3-2',
  },
  {
    match: ['deschamps'],
    styleTitle: 'Les Bleus Pragmatic Power & Fast Transition',
    keyTrait: 'Mengutamakan keseimbangan fisik lini tengah dan kecepatan serangan balik',
    stubbornness: 0.65,
    altFormation: '4-2-3-1',
  },
  {
    match: ['santos'],
    styleTitle: 'Seleção Disciplined Block & Clinical Counter',
    keyTrait: 'Organisasi pertahanan rapat yang sangat sulit ditembus di turnamen gugur',
    stubbornness: 0.78,
    altFormation: '4-4-2',
  },
  {
    match: ['sampaoli'],
    styleTitle: 'La Roja Bielsista Ultra-Pressing',
    keyTrait: 'Pressing intensitas tinggi tanpa henti dan transisi vertikal cepat di seluruh lapangan',
    stubbornness: 0.90,
    altFormation: '3-5-2',
  },
  {
    match: ['martino'],
    styleTitle: 'Albiceleste Positional Passing & High Line',
    keyTrait: 'Membangun serangan pendek dari belakang untuk memaksimalkan kreator lini depan',
    stubbornness: 0.78,
    altFormation: '4-3-3',
  },
  {
    match: ['tabárez', 'tabarez'],
    styleTitle: 'El Maestro Garra Charrúa 4-4-2 Counter',
    keyTrait: 'Disiplin pertahanan berlapis khas Uruguay yang mengandalkan ketajaman duet striker',
    stubbornness: 0.82,
    altFormation: '4-1-4-1',
  },
  {
    match: ['dunga'],
    styleTitle: 'Seleção Pragmatic Counter-Attack',
    keyTrait: 'Transisi cepat vertikal dari blok tengah yang padat',
    stubbornness: 0.72,
    altFormation: '4-3-3',
  },
  {
    match: ['hodgson'],
    styleTitle: 'Three Lions Structured Two-Banks-of-Four',
    keyTrait: 'Organisasi zona konservatif dengan serangan balik lewat kecepatan sayap',
    stubbornness: 0.70,
    altFormation: '4-4-2',
  },
];

export function getManagerIndividualProfile(club: Club): ManagerIndividualProfile {
  const archetype = resolveManagerArchetype(club);
  const mgrLower = (club.manager2015 || '').toLowerCase();
  const matched = CURATED_MANAGER_SIGNATURES.find((item) =>
    item.match.some((kw) => mgrLower.includes(kw))
  );

  const baseSig: Pick<
    TeamTactics,
    | 'mentality'
    | 'passingStyle'
    | 'pressing'
    | 'tempo'
    | 'width'
    | 'defensiveLine'
  > = {
    mentality: club.tactics.mentality,
    passingStyle: club.tactics.passingStyle,
    pressing: club.tactics.pressing,
    tempo: club.tactics.tempo,
    width: club.tactics.width,
    defensiveLine: club.tactics.defensiveLine,
    ...(matched?.overrides || {}),
  };

  if (matched) {
    return {
      managerName: club.manager2015,
      archetype,
      styleTitle: matched.styleTitle,
      keyTrait: matched.keyTrait,
      stubbornness: matched.stubbornness,
      signatureFormation: club.tactics.formation,
      altFormation: matched.altFormation,
      signatureTactics: baseSig,
    };
  }

  const fallbackAlt: FormationId =
    club.tactics.formation === '4-3-3'
      ? '4-2-3-1'
      : club.tactics.formation === '4-2-3-1'
      ? '4-4-2'
      : club.tactics.formation === '3-5-2'
      ? '5-3-2'
      : '4-3-3';

  const fallbackStyle =
    archetype === 'POSSESSION_CONTROL'
      ? 'Kontrol Penguasaan Bola & Sirkulasi Pendek'
      : archetype === 'GEGENPRESS_HIGH'
      ? 'Pressing Tinggi & Transisi Agresif'
      : archetype === 'PRAGMATIC_COUNTER'
      ? 'Organisasi Blok Rapat & Serangan Balik'
      : 'Keseimbangan Taktis & Adaptasi Lini';

  return {
    managerName: club.manager2015,
    archetype,
    styleTitle: `${fallbackStyle} · ${club.manager2015 || club.shortName}`,
    keyTrait: `Mengoptimalkan formasi ${club.tactics.formation} sesuai kapasitas pemain ${club.shortName}`,
    stubbornness: archetype === 'BALANCED_ADAPTIVE' ? 0.5 : 0.72,
    signatureFormation: club.tactics.formation,
    altFormation: fallbackAlt,
    signatureTactics: baseSig,
  };
}

export function computeSquadTacticalCapacity(club: Club): SquadTacticalCapacity {
  const starters = getStartersInOrder(club);
  const outfield = starters.filter((p, idx) => idx > 0 && p.position !== 'GK');
  const pool = outfield.length > 0 ? outfield : starters;
  const n = Math.max(1, pool.length);

  const avgPassVision = Number(
    (
      pool.reduce(
        (sum, p) => sum + p.abilities.passing * 0.55 + p.abilities.vision * 0.45,
        0
      ) / n
    ).toFixed(1)
  );
  const avgStamina = Number(
    (pool.reduce((sum, p) => sum + p.abilities.stamina, 0) / n).toFixed(1)
  );
  const avgCondition = Number(
    (pool.reduce((sum, p) => sum + p.condition, 0) / n).toFixed(1)
  );
  const attackers = pool.filter((p) =>
    ['ST', 'LW', 'RW', 'CAM'].includes(p.position)
  );
  const pacePool = attackers.length > 0 ? attackers : pool;
  const avgPace = Number(
    (
      pacePool.reduce((sum, p) => sum + p.abilities.pace, 0) /
      Math.max(1, pacePool.length)
    ).toFixed(1)
  );
  const defenders = pool.filter((p) =>
    ['CB', 'LB', 'RB', 'CDM'].includes(p.position)
  );
  const defPool = defenders.length > 0 ? defenders : pool;
  const avgDefending = Number(
    (
      defPool.reduce((sum, p) => sum + p.abilities.defending, 0) /
      Math.max(1, defPool.length)
    ).toFixed(1)
  );

  return {
    avgPassVision,
    avgStamina,
    avgCondition,
    avgPace,
    avgDefending,
    canSustainHighPress: avgStamina >= 76 && avgCondition >= 68,
    canExecuteTikiTaka: avgPassVision >= 78,
    hasFastCounterThreat: avgPace >= 79,
  };
}

export function resolveLive2DPossessionTeam(params: {
  setPieceActive: boolean;
  setPieceAttTeam: 'HOME' | 'AWAY';
  carrierTeam: 'HOME' | 'AWAY' | null;
  shotActive: boolean;
  shotAttTeam: 'HOME' | 'AWAY';
  lastTouchTeam?: 'HOME' | 'AWAY' | null;
  lastPassTeam?: 'HOME' | 'AWAY' | null;
}): 'HOME' | 'AWAY' {
  if (params.setPieceActive) return params.setPieceAttTeam;
  if (params.carrierTeam) return params.carrierTeam;
  if (params.shotActive) return params.shotAttTeam;
  return params.lastTouchTeam || params.lastPassTeam || 'HOME';
}

export function isDecisiveFixture(
  fixture: Fixture,
  npcClub: Club,
  opponentClub: Club
): boolean {
  // 1. Any UEFA Champions League, Domestic Cup, or International Knockout tie is a decisive match
  if (
    fixture.competition === 'UCL_R16' ||
    fixture.competition === 'UCL_QF' ||
    fixture.competition === 'UCL_SF' ||
    fixture.competition === 'UCL_FINAL' ||
    fixture.competition === 'DOMESTIC_CUP' ||
    fixture.competition === 'INTL_KNOCKOUT'
  ) {
    return true;
  }
  // 2. Final 2 matchdays of UCL Group Stage (Matchday 5 & 6) or Matchday 3 of International Groups/Qualifiers
  if (fixture.competition === 'UCL_GROUP' && fixture.matchday >= 5) {
    return true;
  }
  if (
    (fixture.competition === 'INTL_GROUP' ||
      fixture.competition === 'INTL_QUALIFIER') &&
    fixture.matchday >= 3
  ) {
    return true;
  }
  // 3. Late-season League run-in (Matchday 7+) or clash of two elite title contenders
  if (fixture.matchday >= 7) {
    return true;
  }
  if (npcClub.reputation2015 >= 88 && opponentClub.reputation2015 >= 88) {
    return true;
  }
  return false;
}

function getBaseSquadPower(club: Club): number {
  const starters = getStartersInOrder(club);
  const avgOvr =
    starters.reduce((sum, p) => sum + p.overall2015, 0) /
    Math.max(1, starters.length);
  return avgOvr * 0.65 + club.reputation2015 * 0.35;
}

export function evaluateNpcManagerTactics(params: {
  npcClub: Club;
  opponentClub: Club;
  fixture: Fixture;
  matchMinute?: number;
  npcGoals?: number;
  opponentGoals?: number;
  forceDecisive?: boolean;
  npcRedCards?: number;
  opponentRedCards?: number;
  previousFixtures?: Fixture[];
}): NpcManagerTacticalPlan {
  const {
    npcClub,
    opponentClub,
    fixture,
    matchMinute = 0,
    npcGoals = 0,
    opponentGoals = 0,
    forceDecisive,
    npcRedCards = 0,
    opponentRedCards = 0,
    previousFixtures = [],
  } = params;

  const isDecisiveMatch =
    forceDecisive ?? isDecisiveFixture(fixture, npcClub, opponentClub);

  const archetype = resolveManagerArchetype(npcClub);
  const managerProfile = getManagerIndividualProfile(npcClub);
  const sig = managerProfile.signatureTactics;
  const capacity = computeSquadTacticalCapacity(npcClub);
  const oppCapacity = computeSquadTacticalCapacity(opponentClub);
  const vuln = computeOpponentVulnerability(opponentClub);
  const npcPower = getBaseSquadPower(npcClub);
  const oppPower = getBaseSquadPower(opponentClub);
  const homeAdv = fixture.homeClubId === npcClub.id ? 1.2 : -0.6;
  const strengthDiff = Number((npcPower + homeAdv - oppPower).toFixed(1));
  const scoreDiff = npcGoals - opponentGoals;

  // Inspect head-to-head rematch history from earlier in the season
  const priorMeetings = previousFixtures
    .filter(
      (f) =>
        f.played &&
        f.id !== fixture.id &&
        ((f.homeClubId === npcClub.id && f.awayClubId === opponentClub.id) ||
          (f.homeClubId === opponentClub.id && f.awayClubId === npcClub.id))
    )
    .sort((a, b) => b.calendarWeek - a.calendarWeek);
  const lastMeeting = priorMeetings[0];
  let rematchMemoryLoss = false;
  let rematchHeavyLoss = false;
  let rematchLostPossession = false;
  if (lastMeeting) {
    const npcWasHome = lastMeeting.homeClubId === npcClub.id;
    const npcLastG = npcWasHome ? lastMeeting.homeGoals : lastMeeting.awayGoals;
    const oppLastG = npcWasHome ? lastMeeting.awayGoals : lastMeeting.homeGoals;
    const npcLastPoss = npcWasHome
      ? lastMeeting.homePossession
      : lastMeeting.awayPossession;
    if (npcLastG < oppLastG) {
      rematchMemoryLoss = true;
      rematchHeavyLoss = oppLastG - npcLastG >= 2;
      rematchLostPossession = npcLastPoss <= 44;
    }
  }

  // Start from the manager's personal signature tactics (preserving club formation & key player IDs)
  const nextTactics: TeamTactics = {
    ...npcClub.tactics,
    ...sig,
    formation: npcClub.tactics.formation,
  };
  const initialFormation: FormationId = npcClub.tactics.formation;
  let scenarioId: NpcTacticalScenarioId = 'REGULAR_MATCH_ALL_OUT';
  let scenarioLabel = `${managerProfile.styleTitle}`;
  let adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): ${managerProfile.keyTrait}`;

  // ==================== 1. BASELINE STRATEGY BY INDIVIDUAL MANAGER PROFILE, SQUAD CAPACITY & MATCH STAKES ====================
  if (strengthDiff <= -1.8) {
    if (
      strengthDiff > -4.5 &&
      archetype === 'POSSESSION_CONTROL' &&
      capacity.canExecuteTikiTaka
    ) {
      // Ideological possession manager (Favre, Martínez, Monk, Montella, Van Gaal) keeps personal short-passing build-up, width & tempo
      nextTactics.mentality = 'BALANCED';
      nextTactics.passingStyle = 'TIKI_TAKA_SHORT';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.width = sig.width;
      nextTactics.tempo = sig.tempo;
      scenarioId = 'DECISIVE_MATCH_CAUTIOUS';
      scenarioLabel = `${managerProfile.styleTitle} — Disiplin Blok Tengah & Sirkulasi Pendek`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): tetap setia pada filosofi umpan pendek (Pass/Vis ${Math.round(capacity.avgPassVision)}) sambil menjaga kerapatan blok tengah vs ${opponentClub.shortName}`;
    } else if (
      strengthDiff > -4.5 &&
      archetype === 'GEGENPRESS_HIGH' &&
      capacity.canSustainHighPress
    ) {
      // Ideological high-pressing manager (Klopp, Schmidt, Bielsa, Pochettino) keeps personal pressing, width & tempo
      nextTactics.mentality =
        managerProfile.stubbornness >= 0.92 ? sig.mentality : 'BALANCED';
      nextTactics.passingStyle =
        sig.passingStyle === 'TIKI_TAKA_SHORT' && capacity.canExecuteTikiTaka
          ? 'TIKI_TAKA_SHORT'
          : sig.passingStyle;
      nextTactics.pressing = 'GEGENPRESS';
      nextTactics.defensiveLine =
        managerProfile.stubbornness >= 0.92 ? sig.defensiveLine : 'STANDARD';
      nextTactics.width = sig.width;
      nextTactics.tempo = sig.tempo;
      scenarioId = 'REGULAR_MATCH_ALL_OUT';
      scenarioLabel = `${managerProfile.styleTitle} — Tekanan Aktif & Transisi Vertikal`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): menolak parkir bus pasif, tetap menerapkan pressing agresif (Stamina ${Math.round(capacity.avgStamina)}) terhadap ${opponentClub.shortName}`;
    } else {
      // Lawan Jauh Lebih Kuat atau Pelatih Pragmatis -> Main Bertahan, Parkir Bus & Serangan Balik Cepat
      nextTactics.mentality = 'DEFENSIVE';
      nextTactics.passingStyle =
        archetype === 'POSSESSION_CONTROL' && capacity.canExecuteTikiTaka && strengthDiff > -3.0
          ? 'MIXED'
          : strengthDiff > -3.5
            ? sig.passingStyle
            : 'DIRECT_COUNTER';
      nextTactics.pressing = 'LOW_BLOCK';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.width =
        strengthDiff > -3.5
          ? sig.width
          : 'NARROW_CENTRAL';
      nextTactics.tempo =
        strengthDiff <= -4.5 || !capacity.hasFastCounterThreat
          ? 'SLOW_CONTROL'
          : 'FAST_INTENSE';
      scenarioId = 'UNDERDOG_DEFENSIVE_COUNTER';
      scenarioLabel = `${managerProfile.styleTitle} — Bertahan Rapat (Low Block) & Direct Counter`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): menyadari kualitas ${opponentClub.shortName} lebih unggul, rapatkan blok rendah & andalkan transisi cepat`;
    }
  } else if (isDecisiveMatch) {
    // Pertandingan Penentu -> Hati-Hati sesuai karakter pribadi pelatih & kapasitas pemain
    nextTactics.mentality =
      archetype === 'PRAGMATIC_COUNTER' || strengthDiff <= -1.0
        ? 'DEFENSIVE'
        : 'BALANCED';
    nextTactics.passingStyle =
      sig.passingStyle === 'TIKI_TAKA_SHORT' && capacity.canExecuteTikiTaka
        ? 'TIKI_TAKA_SHORT'
        : archetype === 'PRAGMATIC_COUNTER' && strengthDiff < -1.5
          ? 'DIRECT_COUNTER'
          : sig.passingStyle;
    nextTactics.pressing =
      strengthDiff <= -1.0 || archetype === 'PRAGMATIC_COUNTER'
        ? 'LOW_BLOCK'
        : managerProfile.stubbornness >= 0.88 && capacity.canSustainHighPress
          ? sig.pressing
          : 'MID_BLOCK';
    nextTactics.defensiveLine =
      strengthDiff <= -1.0 || archetype === 'PRAGMATIC_COUNTER'
        ? 'DEEP'
        : managerProfile.stubbornness >= 0.90 && strengthDiff >= -0.5
          ? sig.defensiveLine
          : 'STANDARD';
    nextTactics.width = sig.width;
    nextTactics.tempo =
      archetype === 'PRAGMATIC_COUNTER' && strengthDiff < -1.5
        ? 'SLOW_CONTROL'
        : sig.tempo;
    scenarioId = 'DECISIVE_MATCH_CAUTIOUS';
    scenarioLabel = `${managerProfile.styleTitle} — Laga Penentu Disiplin & Terukur`;
    adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): laga krusial, menjaga disiplin struktur & meminimalkan ruang antar lini`;
  } else if (strengthDiff > 3.2) {
    // NPC Jauh Lebih Kuat di Laga Biasa -> Dominasi sesuai gaya pribadi pelatih & kapasitas skuad
    if (archetype === 'PRAGMATIC_COUNTER') {
      nextTactics.mentality = 'ATTACKING';
      nextTactics.passingStyle = sig.passingStyle === 'MIXED' ? 'MIXED' : 'DIRECT_COUNTER';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.width = sig.width;
      nextTactics.tempo = capacity.hasFastCounterThreat ? 'FAST_INTENSE' : sig.tempo;
      scenarioId = 'FAVORITE_DOMINANCE';
      scenarioLabel = `${managerProfile.styleTitle} — Kendali Pragmatis & Transisi Tajam`;
    } else {
      nextTactics.mentality =
        sig.tempo === 'SLOW_CONTROL' && managerProfile.stubbornness >= 0.85
          ? 'ATTACKING'
          : 'ALL_OUT_ATTACK';
      nextTactics.passingStyle =
        sig.passingStyle === 'TIKI_TAKA_SHORT' && capacity.canExecuteTikiTaka
          ? 'TIKI_TAKA_SHORT'
          : capacity.canExecuteTikiTaka && archetype === 'POSSESSION_CONTROL'
            ? 'TIKI_TAKA_SHORT'
            : 'MIXED';
      nextTactics.pressing =
        sig.pressing === 'MID_BLOCK' && managerProfile.stubbornness >= 0.84
          ? 'MID_BLOCK'
          : capacity.canSustainHighPress
            ? 'GEGENPRESS'
            : 'MID_BLOCK';
      nextTactics.defensiveLine =
        sig.defensiveLine === 'STANDARD' && managerProfile.stubbornness >= 0.88
          ? 'STANDARD'
          : 'HIGH_LINE';
      nextTactics.width = sig.width;
      nextTactics.tempo =
        sig.tempo === 'SLOW_CONTROL' && managerProfile.stubbornness >= 0.85
          ? 'SLOW_CONTROL'
          : 'FAST_INTENSE';
      scenarioId = 'FAVORITE_DOMINANCE';
      scenarioLabel = `${managerProfile.styleTitle} — Dominasi Penuh Sesuai Filosofi Pelatih`;
    }
    adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): unggul materi pemain atas ${opponentClub.shortName}, terapkan ciri khas ${managerProfile.styleTitle}`;
  } else {
    // Laga Biasa & Kekuatan Berimbang -> Gunakan GAYA KHAS PRIBADI PELATIH (bukan template seragam!)
    if (archetype === 'PRAGMATIC_COUNTER') {
      nextTactics.mentality = strengthDiff < 0 ? 'DEFENSIVE' : sig.mentality;
      nextTactics.passingStyle =
        strengthDiff < -1.5 ? 'DIRECT_COUNTER' : sig.passingStyle;
      nextTactics.pressing =
        strengthDiff < 0
          ? 'LOW_BLOCK'
          : sig.pressing === 'GEGENPRESS' && capacity.canSustainHighPress
            ? 'GEGENPRESS'
            : sig.pressing;
      nextTactics.defensiveLine = sig.defensiveLine;
      nextTactics.width = sig.width;
      nextTactics.tempo =
        sig.tempo === 'FAST_INTENSE' && capacity.hasFastCounterThreat
          ? 'FAST_INTENSE'
          : sig.tempo;
      scenarioId = 'UNDERDOG_DEFENSIVE_COUNTER';
      scenarioLabel = `${managerProfile.styleTitle} — Organisasi Khas & Transisi`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): ${managerProfile.keyTrait} (Pace ${Math.round(capacity.avgPace)})`;
    } else if (archetype === 'POSSESSION_CONTROL' && capacity.canExecuteTikiTaka) {
      // Preserve Van Gaal's SLOW_CONTROL + MID_BLOCK, Wenger's MID_BLOCK + BALANCED width + FAST_INTENSE, Favre's 4-4-2 BALANCED + MID_BLOCK, Pep/Enrique's GEGENPRESS + HIGH_LINE!
      nextTactics.mentality = sig.mentality;
      nextTactics.passingStyle = 'TIKI_TAKA_SHORT';
      nextTactics.pressing =
        sig.pressing === 'GEGENPRESS' && capacity.canSustainHighPress
          ? 'GEGENPRESS'
          : 'MID_BLOCK';
      nextTactics.defensiveLine = sig.defensiveLine;
      nextTactics.width = sig.width;
      nextTactics.tempo = sig.tempo;
      scenarioId = 'FAVORITE_DOMINANCE';
      scenarioLabel = `${managerProfile.styleTitle} — Kontrol Umpan Khas Pelatih`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): ${managerProfile.keyTrait} (Pass/Vis ${Math.round(capacity.avgPassVision)})`;
    } else if (archetype === 'GEGENPRESS_HIGH' && capacity.canSustainHighPress) {
      nextTactics.mentality =
        strengthDiff >= 0 ? 'ALL_OUT_ATTACK' : sig.mentality;
      nextTactics.passingStyle =
        sig.passingStyle === 'TIKI_TAKA_SHORT' && capacity.canExecuteTikiTaka
          ? 'TIKI_TAKA_SHORT'
          : sig.passingStyle;
      nextTactics.pressing =
        sig.pressing === 'MID_BLOCK' && managerProfile.stubbornness >= 0.75
          ? 'MID_BLOCK'
          : 'GEGENPRESS';
      nextTactics.defensiveLine = sig.defensiveLine;
      nextTactics.width = sig.width;
      nextTactics.tempo = sig.tempo;
      scenarioId = 'REGULAR_MATCH_ALL_OUT';
      scenarioLabel = `${managerProfile.styleTitle} — Intensitas Tinggi Khas Pelatih`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): ${managerProfile.keyTrait} (Stamina ${Math.round(capacity.avgStamina)})`;
    } else {
      // BALANCED_ADAPTIVE (Ancelotti, Benítez, Mancini, Fournier, Cocu, Marco Silva, Hamza)
      nextTactics.mentality =
        strengthDiff >= 1.2 && capacity.canSustainHighPress
          ? 'ATTACKING'
          : sig.mentality;
      nextTactics.passingStyle =
        sig.passingStyle === 'TIKI_TAKA_SHORT' && !capacity.canExecuteTikiTaka
          ? 'MIXED'
          : sig.passingStyle;
      nextTactics.pressing =
        sig.pressing === 'GEGENPRESS' && !capacity.canSustainHighPress
          ? 'MID_BLOCK'
          : sig.pressing;
      nextTactics.defensiveLine = sig.defensiveLine;
      nextTactics.width = sig.width;
      nextTactics.tempo = sig.tempo;
      scenarioId = 'REGULAR_MATCH_ALL_OUT';
      scenarioLabel = `${managerProfile.styleTitle} — Keseimbangan & Eksploitasi Taktis`;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}): ${managerProfile.keyTrait}`;
    }
  }

  // ==================== 1B. HEAD-TO-HEAD REMATCH MEMORY ====================
  if (rematchMemoryLoss && strengthDiff < 4.0) {
    if (rematchHeavyLoss || rematchLostPossession) {
      if (nextTactics.mentality === 'ALL_OUT_ATTACK') {
        nextTactics.mentality = 'BALANCED';
      } else if (nextTactics.mentality === 'ATTACKING' && strengthDiff < 1.5) {
        nextTactics.mentality = 'BALANCED';
      }
      if (nextTactics.defensiveLine === 'HIGH_LINE') {
        nextTactics.defensiveLine = 'STANDARD';
      }
      if (archetype !== 'POSSESSION_CONTROL' || rematchLostPossession) {
        nextTactics.pressing = strengthDiff < 0 ? 'LOW_BLOCK' : 'MID_BLOCK';
        nextTactics.passingStyle = 'DIRECT_COUNTER';
      }
    }
    adaptationNote = `Belajar dari kekalahan pertemuan sebelumnya vs ${opponentClub.shortName}: perketat organisasi blok & optimalkan transisi`;
  }

  // ==================== 2. COUNTER-TACTICS AGAINST OPPONENT'S ACTIVE SETUP, WIDTH & PACE ====================
  const oppTactics = opponentClub.tactics;
  if (
    oppTactics.mentality === 'DEFENSIVE' &&
    oppTactics.pressing === 'LOW_BLOCK'
  ) {
    // Opponent parks the bus -> stretch wide and circulate patiently according to squad passing capacity
    if (!(matchMinute >= 65 && scoreDiff > 0)) {
      nextTactics.width = 'WIDE_WINGS';
      nextTactics.passingStyle = capacity.canExecuteTikiTaka
        ? 'TIKI_TAKA_SHORT'
        : 'MIXED';
      if (!isDecisiveMatch || scoreDiff < 0) {
        nextTactics.mentality =
          archetype === 'PRAGMATIC_COUNTER' && strengthDiff < 1.5
            ? 'ATTACKING'
            : 'ALL_OUT_ATTACK';
        nextTactics.defensiveLine =
          archetype === 'PRAGMATIC_COUNTER' ? 'STANDARD' : 'HIGH_LINE';
      } else if (strengthDiff >= -2.5) {
        nextTactics.mentality = 'ATTACKING';
      } else {
        nextTactics.mentality = 'BALANCED';
      }
      adaptationNote = `${npcClub.manager2015} vs Low Block ${opponentClub.shortName}: buka lebar sayap & sirkulasi ${nextTactics.passingStyle === 'TIKI_TAKA_SHORT' ? 'Tiki-Taka' : 'umpan sabar'} membongkar parkir bus`;
    }
  } else if (
    oppTactics.mentality === 'ALL_OUT_ATTACK' ||
    (oppTactics.defensiveLine === 'HIGH_LINE' &&
      oppTactics.mentality !== 'DEFENSIVE')
  ) {
    const oppIsAllOut = oppTactics.mentality === 'ALL_OUT_ATTACK';
    // Opponent uses All-Out Attack / High Line -> response depends on Manager Archetype + Squad Capacity!
    if (
      archetype === 'POSSESSION_CONTROL' &&
      capacity.canExecuteTikiTaka &&
      strengthDiff >= (oppIsAllOut ? -1.5 : -4.2)
    ) {
      // Technical possession manager tries to starve the attacker of the ball via Tiki-Taka & their own personal tempo/width
      nextTactics.mentality =
        isDecisiveMatch || strengthDiff < -1.0 ? 'BALANCED' : sig.mentality;
      nextTactics.passingStyle = 'TIKI_TAKA_SHORT';
      nextTactics.pressing =
        sig.pressing === 'GEGENPRESS' && capacity.canSustainHighPress && strengthDiff >= 0.5
          ? 'GEGENPRESS'
          : 'MID_BLOCK';
      nextTactics.defensiveLine =
        !oppIsAllOut && managerProfile.stubbornness >= 0.90 && strengthDiff >= -0.5
          ? sig.defensiveLine
          : 'STANDARD';
      nextTactics.tempo = sig.tempo;
      nextTactics.width = sig.width;
      scenarioId = isDecisiveMatch ? 'DECISIVE_MATCH_CAUTIOUS' : 'FAVORITE_DOMINANCE';
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}) vs ${oppIsAllOut ? 'All-Out' : 'Garis Tinggi'} ${opponentClub.shortName}: modal teknik tinggi (Pass/Vis ${Math.round(capacity.avgPassVision)}) pilih kontrol Tiki-Taka untuk merebut bola`;
    } else if (
      archetype === 'GEGENPRESS_HIGH' &&
      capacity.canSustainHighPress &&
      strengthDiff >= (oppIsAllOut ? -1.5 : -4.2) &&
      (!isDecisiveMatch || !oppIsAllOut)
    ) {
      // High-stamina Gegenpress manager fights fire with vertical counter-pressing
      nextTactics.mentality =
        isDecisiveMatch && strengthDiff < 1.5
          ? 'BALANCED'
          : strengthDiff >= 1.5 || managerProfile.stubbornness >= 0.94
          ? 'ALL_OUT_ATTACK'
          : strengthDiff >= -1.0
          ? 'ATTACKING'
          : 'BALANCED';
      nextTactics.passingStyle =
        !oppIsAllOut
          ? sig.passingStyle === 'TIKI_TAKA_SHORT' && !capacity.canExecuteTikiTaka
            ? 'MIXED'
            : sig.passingStyle
          : 'DIRECT_COUNTER';
      nextTactics.pressing = 'GEGENPRESS';
      nextTactics.defensiveLine =
        !oppIsAllOut && managerProfile.stubbornness >= 0.82
          ? sig.defensiveLine
          : 'STANDARD';
      nextTactics.tempo = 'FAST_INTENSE';
      nextTactics.width = sig.width;
      scenarioId = isDecisiveMatch ? 'DECISIVE_MATCH_CAUTIOUS' : 'REGULAR_MATCH_ALL_OUT';
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}) vs ${oppIsAllOut ? 'All-Out' : 'Garis Tinggi'} ${opponentClub.shortName}: ladeni agresivitas dengan Gegenpress & umpan vertikal cepat (Stamina ${Math.round(capacity.avgStamina)})`;
    } else if (
      archetype === 'BALANCED_ADAPTIVE' &&
      !oppIsAllOut &&
      strengthDiff >= -2.5 &&
      capacity.canSustainHighPress
    ) {
      // Balanced adaptive manager (Ancelotti, Benítez, Mancini, Cocu) stays structured in their own width & tempo without parking a passive bus
      nextTactics.mentality = isDecisiveMatch ? 'BALANCED' : strengthDiff >= 0 ? sig.mentality : 'BALANCED';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.passingStyle = capacity.hasFastCounterThreat ? 'DIRECT_COUNTER' : sig.passingStyle;
      nextTactics.tempo = sig.tempo;
      nextTactics.width = sig.width;
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}) vs Garis Tinggi ${opponentClub.shortName}: pertahankan organisasi Mid Block & eksploitasi ruang belakang garis tinggi lawan`;
    } else {
      // Pragmatic Counter, Heavy Underdog, or Fatigued squad -> Compact Block + Direct Counter!
      const goDeepDefensive =
        archetype === 'PRAGMATIC_COUNTER' ||
        strengthDiff <= 0.5 ||
        isDecisiveMatch ||
        !capacity.canSustainHighPress;
      nextTactics.mentality = goDeepDefensive ? 'DEFENSIVE' : 'BALANCED';
      nextTactics.pressing =
        goDeepDefensive && (strengthDiff <= 1.2 || archetype === 'PRAGMATIC_COUNTER')
          ? 'LOW_BLOCK'
          : 'MID_BLOCK';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.width =
        !oppIsAllOut && managerProfile.stubbornness >= 0.72
          ? sig.width
          : goDeepDefensive && capacity.avgDefending >= 75
          ? 'NARROW_CENTRAL'
          : 'BALANCED';
      nextTactics.passingStyle = 'DIRECT_COUNTER';
      nextTactics.tempo = capacity.hasFastCounterThreat ? 'FAST_INTENSE' : sig.tempo;
      if (!isDecisiveMatch) {
        scenarioId = 'UNDERDOG_DEFENSIVE_COUNTER';
      }
      adaptationNote = `${npcClub.manager2015} (${managerProfile.styleTitle}) vs ${
        oppIsAllOut ? 'All-Out' : 'Garis Tinggi'
      } ${opponentClub.shortName}: tarik blok rapat (${nextTactics.pressing === 'LOW_BLOCK' ? 'Low Block' : 'Mid Block'}) & incar Direct Counter (Pace ${Math.round(capacity.avgPace)})`;
    }
  } else if (oppTactics.passingStyle === 'TIKI_TAKA_SHORT') {
    if (
      strengthDiff >= -1.8 &&
      capacity.canSustainHighPress &&
      (archetype === 'GEGENPRESS_HIGH' || sig.pressing === 'GEGENPRESS') &&
      !(matchMinute >= 65 && scoreDiff > 0)
    ) {
      nextTactics.pressing = 'GEGENPRESS';
      adaptationNote = `Adaptasi vs Tiki-Taka ${opponentClub.shortName}: Gegenpress tinggi untuk memutus umpan pendek lawan`;
    } else if (
      archetype === 'POSSESSION_CONTROL' &&
      capacity.canExecuteTikiTaka &&
      strengthDiff >= -1.8
    ) {
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.passingStyle = 'TIKI_TAKA_SHORT';
      adaptationNote = `Adaptasi vs Tiki-Taka ${opponentClub.shortName}: jaga blok tengah rapat & adu penguasaan bola`;
    } else {
      nextTactics.mentality = 'DEFENSIVE';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.width =
        managerProfile.stubbornness >= 0.78 ? sig.width : 'NARROW_CENTRAL';
      nextTactics.pressing = 'LOW_BLOCK';
      nextTactics.passingStyle =
        strengthDiff < -1.5 ? 'DIRECT_COUNTER' : sig.passingStyle;
      adaptationNote = `Adaptasi vs Tiki-Taka ${opponentClub.shortName}: parkir bus & padatkan koridor tengah lapangan`;
    }
  }

  // Opponent width & pace micro-adjustments
  if (
    oppTactics.width === 'WIDE_WINGS' &&
    nextTactics.width === 'NARROW_CENTRAL' &&
    strengthDiff > -3.0 &&
    scoreDiff <= 0 &&
    managerProfile.stubbornness < 0.85
  ) {
    nextTactics.width = 'BALANCED';
  } else if (
    oppTactics.width === 'NARROW_CENTRAL' &&
    (nextTactics.mentality === 'ATTACKING' ||
      nextTactics.mentality === 'ALL_OUT_ATTACK') &&
    managerProfile.stubbornness < 0.85
  ) {
    nextTactics.width = 'WIDE_WINGS';
  }

  // Respect opponent sprint threat: avoid suicidal HIGH_LINE vs elite pace unless desperate or chasing
  if (
    oppCapacity.avgPace >= 83 &&
    capacity.avgDefending < 81 &&
    nextTactics.defensiveLine === 'HIGH_LINE' &&
    scoreDiff >= 0
  ) {
    nextTactics.defensiveLine = 'STANDARD';
  }

  // ==================== 3. LIVE IN-MATCH SCORELINE & CLOCK ADAPTATION (MINUTES 1'-90') ====================
  if (matchMinute >= 65 && scoreDiff > 0) {
    // Protecting a lead: Possession-control coaches keep the ball with Tiki-Taka; others park the bus
    if (
      archetype === 'POSSESSION_CONTROL' &&
      capacity.canExecuteTikiTaka &&
      npcRedCards === 0 &&
      strengthDiff >= -1.5 &&
      !(matchMinute >= 85 && scoreDiff === 1 && strengthDiff < 1.5)
    ) {
      nextTactics.mentality = 'BALANCED';
      nextTactics.passingStyle = 'TIKI_TAKA_SHORT';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.tempo = 'SLOW_CONTROL';
      nextTactics.width = 'WIDE_WINGS';
      scenarioId = 'LATE_PROTECT_LEAD';
      scenarioLabel =
        'Unggul Skor Menit Akhir — Kontrol Penguasaan Bola & Redam Tempo';
      adaptationNote = `Menit ${matchMinute}': mengamankan keunggulan ${npcGoals}-${opponentGoals} dengan sirkulasi Tiki-Taka sabar`;
    } else {
      nextTactics.mentality = 'DEFENSIVE';
      nextTactics.pressing = 'LOW_BLOCK';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.passingStyle = 'DIRECT_COUNTER';
      nextTactics.tempo = 'SLOW_CONTROL';
      nextTactics.width = 'NARROW_CENTRAL';
      scenarioId = 'LATE_PROTECT_LEAD';
      scenarioLabel =
        'Unggul Skor Menit Akhir — Kunci Pertahanan (Parkir Bus) & Counter';
      adaptationNote = `Menit ${matchMinute}': mengamankan keunggulan ${npcGoals}-${opponentGoals} dengan blok rapat & serangan balik`;
    }
  } else if (strengthDiff <= -3.5 && scoreDiff <= -2) {
    // Deep underdog down by 2+ goals against a giant -> avoid heavy humiliation by keeping a disciplined block
    nextTactics.mentality = 'DEFENSIVE';
    nextTactics.pressing = 'LOW_BLOCK';
    nextTactics.defensiveLine = 'DEEP';
    nextTactics.passingStyle = 'DIRECT_COUNTER';
    nextTactics.width = 'NARROW_CENTRAL';
    nextTactics.tempo = 'FAST_INTENSE';
    scenarioId = 'UNDERDOG_DEFENSIVE_COUNTER';
    scenarioLabel =
      'Bertahan Disiplin vs Raksasa — Cegah Kebobolan Tambahan & Counter';
    adaptationNote = `Menit ${matchMinute}': tertinggal ${npcGoals}-${opponentGoals} dari ${opponentClub.shortName}, rapatkan barisan & incar celah counter`;
  } else if (
    matchMinute >= 70 &&
    scoreDiff < 0 &&
    (strengthDiff > -3.5 || (matchMinute >= 78 && scoreDiff === -1))
  ) {
    // Trailing in the final minutes (or within 1 goal late as underdog) -> All-Out Chase Equalizer
    nextTactics.mentality = 'ALL_OUT_ATTACK';
    nextTactics.pressing = 'GEGENPRESS';
    nextTactics.defensiveLine = 'HIGH_LINE';
    nextTactics.tempo = 'FAST_INTENSE';
    nextTactics.width = 'WIDE_WINGS';
    nextTactics.passingStyle =
      oppTactics.defensiveLine === 'HIGH_LINE' ? 'DIRECT_COUNTER' : 'MIXED';
    scenarioId = 'LATE_CHASE_EQUALIZER';
    scenarioLabel =
      'Tertinggal di Menit Krusial — All-Out Attack Gempur Kotak Penalti!';
    adaptationNote = `Menit ${matchMinute}': tertinggal ${npcGoals}-${opponentGoals}, seluruh lini naik membantu serangan`;
  } else if (matchMinute >= 52 && scoreDiff < 0) {
    if (
      strengthDiff <= -3.5 ||
      (archetype === 'PRAGMATIC_COUNTER' && !capacity.canSustainHighPress)
    ) {
      // Smart underdog trailing 0-1 at min 52-77: stay compact in mid/low block and look for Direct Counter instead of suicidal high line
      nextTactics.mentality = 'BALANCED';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.passingStyle = 'DIRECT_COUNTER';
      nextTactics.tempo = 'FAST_INTENSE';
      nextTactics.width = 'NARROW_CENTRAL';
      scenarioId = 'UNDERDOG_DEFENSIVE_COUNTER';
      scenarioLabel =
        'Underdog Disiplin — Tetap Rapat & Incar Serangan Balik';
      adaptationNote = `Menit ${matchMinute}': tidak terpancing naik terlalu tinggi lawan ${opponentClub.shortName}, jaga blok rapat & Direct Counter`;
    } else if (
      (archetype === 'PRAGMATIC_COUNTER' || archetype === 'BALANCED_ADAPTIVE') &&
      scoreDiff === -1 &&
      matchMinute < 68
    ) {
      // Calm step-up before panic stations
      nextTactics.mentality = 'ATTACKING';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.tempo = 'STANDARD';
      scenarioId = 'SECOND_HALF_PRESS_COMEBACK';
      scenarioLabel =
        'Tertinggal Babak Kedua — Naikan Tempo Terukur & Cari Celah';
      adaptationNote = `Menit ${matchMinute}': menaikkan intensitas serangan secara terukur tanpa membuka ruang counter`;
    } else {
      // Gegenpress / down 2+ -> step up attacking & pressing
      nextTactics.mentality = 'ALL_OUT_ATTACK';
      nextTactics.pressing = capacity.canSustainHighPress ? 'GEGENPRESS' : 'MID_BLOCK';
      nextTactics.defensiveLine = 'HIGH_LINE';
      nextTactics.tempo = 'FAST_INTENSE';
      scenarioId = 'SECOND_HALF_PRESS_COMEBACK';
      scenarioLabel =
        'Tertinggal di Babak Kedua — Tingkatkan Agresivitas & Gegenpress';
      adaptationNote = `Menit ${matchMinute}': merespons ketertinggalan dengan menaikkan garis tekanan`;
    }
  }

  // ==================== 4. DYNAMIC FORMATION SHIFT & RED-CARD (10 vs 11) ADAPTATION ====================
  if (npcRedCards > 0) {
    // Down to 10 men -> immediately shift to compact defensive shape
    if (
      nextTactics.formation !== '5-3-2' &&
      nextTactics.formation !== '4-1-4-1'
    ) {
      nextTactics.formation = scoreDiff >= 0 ? '5-3-2' : '4-1-4-1';
    }
    if (scoreDiff >= 0 || matchMinute < 76) {
      nextTactics.mentality = scoreDiff >= 0 ? 'DEFENSIVE' : 'BALANCED';
      nextTactics.pressing = scoreDiff >= 0 ? 'LOW_BLOCK' : 'MID_BLOCK';
      nextTactics.defensiveLine = 'DEEP';
      nextTactics.passingStyle = 'DIRECT_COUNTER';
      nextTactics.width = 'NARROW_CENTRAL';
      scenarioId =
        scoreDiff >= 0 ? 'LATE_PROTECT_LEAD' : 'UNDERDOG_DEFENSIVE_COUNTER';
    } else {
      nextTactics.mentality = 'ATTACKING';
      nextTactics.pressing = 'MID_BLOCK';
      nextTactics.defensiveLine = 'STANDARD';
      nextTactics.passingStyle = 'DIRECT_COUNTER';
    }
    scenarioLabel = 'Bermain 10 Pemain (Kartu Merah) — Formasi Kompak & Transisi';
    adaptationNote = `${npcClub.manager2015} (10 pemain): ubah formasi ke ${nextTactics.formation} untuk menutup ruang dan mengincar serangan balik`;
  } else {
    if (opponentRedCards > 0) {
      // Opponent down to 10 men -> stretch wide & turn up the heat!
      nextTactics.width = 'WIDE_WINGS';
      if (scoreDiff <= 0) {
        nextTactics.mentality = 'ALL_OUT_ATTACK';
        nextTactics.defensiveLine = 'HIGH_LINE';
        nextTactics.pressing = capacity.canSustainHighPress ? 'GEGENPRESS' : 'MID_BLOCK';
      } else if (matchMinute < 80 && nextTactics.mentality === 'DEFENSIVE') {
        nextTactics.mentality = 'BALANCED';
        nextTactics.pressing = 'MID_BLOCK';
      }
      if (
        scoreDiff <= 0 &&
        (nextTactics.formation === '5-3-2' || nextTactics.formation === '4-1-4-1')
      ) {
        nextTactics.formation = '4-2-3-1';
      }
      adaptationNote = `${npcClub.manager2015}: unggul jumlah pemain (11 vs 10) atas ${opponentClub.shortName}, lebarkan permainan ke kedua sayap`;
    }

    // Standard late-match structural formation shift
    if (
      matchMinute >= 74 &&
      scoreDiff === 1 &&
      archetype !== 'POSSESSION_CONTROL' &&
      (nextTactics.formation === '4-3-3' ||
        nextTactics.formation === '4-2-3-1' ||
        nextTactics.formation === '3-5-2')
    ) {
      nextTactics.formation =
        archetype === 'PRAGMATIC_COUNTER' ? '5-3-2' : '4-1-4-1';
    } else if (
      matchMinute >= 70 &&
      scoreDiff < 0 &&
      strengthDiff > -3.5 &&
      (nextTactics.formation === '5-3-2' ||
        nextTactics.formation === '4-1-4-1' ||
        nextTactics.formation === '4-4-2')
    ) {
      nextTactics.formation = '4-2-3-1';
    }
  }

  const formationShifted = nextTactics.formation !== initialFormation;
  if (
    vuln.recommendedAttackFocus !== 'BALANCED' &&
    npcRedCards === 0 &&
    opponentRedCards === 0 &&
    !rematchMemoryLoss &&
    matchMinute < 65
  ) {
    adaptationNote = `${adaptationNote} (${vuln.summary})`;
  }

  const mentalityLabel =
    nextTactics.mentality === 'DEFENSIVE'
      ? 'Bertahan'
      : nextTactics.mentality === 'BALANCED'
      ? 'Seimbang (Hati-Hati)'
      : nextTactics.mentality === 'ATTACKING'
      ? 'Menyerang'
      : 'All-Out Attack';

  const passingLabel =
    nextTactics.passingStyle === 'TIKI_TAKA_SHORT'
      ? 'Tiki-Taka'
      : nextTactics.passingStyle === 'DIRECT_COUNTER'
      ? 'Direct Counter'
      : 'Mixed';

  const pressingLabel =
    nextTactics.pressing === 'LOW_BLOCK'
      ? 'Low Block'
      : nextTactics.pressing === 'MID_BLOCK'
      ? 'Mid Block'
      : 'Gegenpress';

  return {
    tactics: nextTactics,
    scenarioId,
    archetype,
    managerProfile,
    capacity,
    scenarioLabel,
    adaptationNote,
    isDecisiveMatch,
    strengthDiff,
    mentalityLabel,
    passingLabel,
    pressingLabel,
    recommendedAttackFocus: vuln.recommendedAttackFocus,
    vulnerabilityNote: vuln.summary,
    rematchAdjusted: rematchMemoryLoss,
    formationShifted,
  };
}

function clampSim(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getPlayerSlotRole(p: Player): PositionRole {
  if (p.assignedSlot && FM_MASTER_GRID[p.assignedSlot]) {
    return FM_MASTER_GRID[p.assignedSlot].role;
  }
  return p.position;
}

function getStarterCompat(p: Player): number {
  return getRoleCompatibilityMultiplier(p.position, getPlayerSlotRole(p));
}

export interface SmartSubstitutionDecision {
  outPlayer: Player;
  inPlayer: Player;
  targetSlot: FmSlotId;
  reason: string;
  isStructuralShift?: boolean;
}

function pickStructuralTargetSlot(
  inPosition: PositionRole,
  occupiedSlots: Set<FmSlotId>
): FmSlotId {
  const prefByRole: Record<PositionRole, FmSlotId[]> = {
    GK: ['GK'],
    CB: ['CB', 'RCB', 'LCB'],
    LB: ['LB', 'LWB', 'CB'],
    RB: ['RB', 'RWB', 'CB'],
    CDM: ['CDM', 'CM', 'CB'],
    CM: ['CM', 'RCM', 'LCM', 'CDM'],
    CAM: ['CAM', 'RAM', 'LAM', 'CM'],
    LW: ['LAM', 'LM'],
    RW: ['RAM', 'RM'],
    ST: ['ST', 'RST', 'LST'],
  };
  const prefs = prefByRole[inPosition] || ['CM'];
  return prefs.find((s) => !occupiedSlots.has(s)) || prefs[0];
}

export function evaluateSmartSubstitution(params: {
  club: Club;
  activePitchPlayers: Player[];
  liveRatings: Record<string, number>;
  benchPool: Player[];
  subsUsed: number;
  matchMinute: number;
  goalsFor: number;
  goalsAgainst: number;
  usedSubOutIds?: Set<string>;
  hasRedCard?: boolean;
}): SmartSubstitutionDecision | null {
  const {
    activePitchPlayers,
    liveRatings,
    benchPool,
    subsUsed,
    matchMinute,
    goalsFor,
    goalsAgainst,
    usedSubOutIds,
    hasRedCard = false,
  } = params;

  const emergencyRedCard = Boolean(hasRedCard && matchMinute >= 15);
  if (subsUsed >= 5 || (!emergencyRedCard && matchMinute < 48) || benchPool.length === 0) {
    return null;
  }

  const activeIds = new Set(activePitchPlayers.map((p) => p.id));
  const availableBench = benchPool.filter(
    (p) => !activeIds.has(p.id) && !usedSubOutIds?.has(p.id)
  );
  if (availableBench.length === 0) {
    return null;
  }

  const occupiedSlots = new Set<FmSlotId>(
    activePitchPlayers
      .map((p) => p.assignedSlot)
      .filter((s): s is FmSlotId => Boolean(s))
  );
  const activeDefCount = activePitchPlayers.filter((p) =>
    ['CB', 'LB', 'RB'].includes(getPlayerSlotRole(p))
  ).length;
  const activeAttCount = activePitchPlayers.filter((p) =>
    ['ST', 'LW', 'RW', 'CAM'].includes(getPlayerSlotRole(p))
  ).length;

  const goalDiff = goalsFor - goalsAgainst;
  const isTrailing = goalDiff < 0 && matchMinute >= 54;
  const isLeading = goalDiff > 0 && matchMinute >= 66;

  let bestScore = -999;
  let bestDecision: SmartSubstitutionDecision | null = null;

  for (const outPlayer of activePitchPlayers) {
    const isGkOut = outPlayer.position === 'GK' || outPlayer.assignedSlot === 'GK';
    // Never sub goalkeeper unless severely exhausted (< 58)
    if (isGkOut && outPlayer.condition >= 58) continue;

    const baseSlot: FmSlotId = outPlayer.assignedSlot || (isGkOut ? 'GK' : 'CM');
    const outRole: PositionRole =
      (FM_MASTER_GRID[baseSlot]?.role as PositionRole) || outPlayer.position;

    const outRating = liveRatings[outPlayer.id] ?? 6.8;
    const fatigueDrop = Math.max(0, 88 - outPlayer.condition);
    const outCondFactor = 0.72 + 0.28 * (Math.max(40, outPlayer.condition) / 100);
    const outEff =
      outPlayer.overall2015 * outCondFactor + (outRating - 6.8) * 6;

    // Protect high-performing stars unless genuinely fatigued or tactical sacrifice for red card
    const starProtectionPenalty =
      outRating >= 7.6 && outPlayer.condition >= 65 && !emergencyRedCard ? -8.5 : 0;

    for (const inPlayer of availableBench) {
      if (isGkOut && inPlayer.position !== 'GK') continue;
      if (!isGkOut && inPlayer.position === 'GK') continue;

      const directCompat = getRoleCompatibilityMultiplier(inPlayer.position, outRole);

      // Evaluate Cross-Role Tactical Structural Shifts (10-man defensive patch, trailing offense overload, leading lock)
      let isStructuralShift = false;
      let chosenTargetSlot: FmSlotId = baseSlot;
      let effectiveCompat = directCompat;
      let structuralBonus = 0;

      if (directCompat < 0.88) {
        const redCardDefCover =
          emergencyRedCard &&
          activeDefCount < 4 &&
          ['LW', 'RW', 'CAM', 'ST'].includes(outRole) &&
          ['CB', 'LB', 'RB', 'CDM'].includes(inPlayer.position);
        const trailingOffensiveSwitch =
          isTrailing &&
          matchMinute >= 60 &&
          activeAttCount <= 4 &&
          ['CB', 'LB', 'RB', 'CDM'].includes(outRole) &&
          ['ST', 'CAM', 'LW', 'RW'].includes(inPlayer.position) &&
          inPlayer.overall2015 >= 75;
        const leadingDefensiveLock =
          isLeading &&
          matchMinute >= 68 &&
          ['LW', 'RW', 'CAM', 'ST'].includes(outRole) &&
          ['CDM', 'CB', 'LB', 'RB'].includes(inPlayer.position);

        if (!redCardDefCover && !trailingOffensiveSwitch && !leadingDefensiveLock) {
          continue;
        }

        isStructuralShift = true;
        chosenTargetSlot = pickStructuralTargetSlot(inPlayer.position, occupiedSlots);
        const newSlotRole: PositionRole =
          (FM_MASTER_GRID[chosenTargetSlot]?.role as PositionRole) || inPlayer.position;
        effectiveCompat = getRoleCompatibilityMultiplier(inPlayer.position, newSlotRole);
        if (effectiveCompat < 0.88) continue;

        structuralBonus = redCardDefCover
          ? 12.0
          : trailingOffensiveSwitch
            ? 5.5
            : 5.0;
      }

      const inCondFactor = 0.72 + 0.28 * (Math.max(40, inPlayer.condition) / 100);
      const inEff = inPlayer.overall2015 * effectiveCompat * inCondFactor;

      let tacticalBonus = 0;
      if (emergencyRedCard && ['CB', 'LB', 'RB', 'CDM'].includes(inPlayer.position)) {
        tacticalBonus += 6.5;
      } else if (isTrailing) {
        const attGain =
          (inPlayer.abilities.shooting +
            inPlayer.abilities.pace +
            inPlayer.abilities.dribbling -
            (outPlayer.abilities.shooting +
              outPlayer.abilities.pace +
              outPlayer.abilities.dribbling)) /
          28;
        tacticalBonus +=
          attGain * 3.8 +
          (['ST', 'LW', 'RW', 'CAM'].includes(inPlayer.position) ? 2.4 : 0);
      } else if (isLeading) {
        const defGain =
          (inPlayer.abilities.defending +
            inPlayer.abilities.stamina +
            inPlayer.abilities.physical -
            (outPlayer.abilities.defending +
              outPlayer.abilities.stamina +
              outPlayer.abilities.physical)) /
          28;
        tacticalBonus +=
          defGain * 3.8 +
          (['CDM', 'CB', 'LB', 'RB', 'CM'].includes(inPlayer.position) ? 2.4 : 0);
      } else {
        tacticalBonus += (inPlayer.condition - outPlayer.condition) * 0.2;
      }

      const compatScore = effectiveCompat >= 0.94 ? 3.5 : -6.5;
      const underperfBonus = outRating < 6.4 ? (6.5 - outRating) * 8.0 : 0;

      const pairScore =
        inEff -
        outEff +
        fatigueDrop * 0.52 +
        underperfBonus +
        tacticalBonus +
        structuralBonus +
        compatScore +
        starProtectionPenalty;

      const minThreshold = emergencyRedCard ? -4.0 : matchMinute >= 68 ? -1.5 : 1.0;
      if (pairScore > minThreshold && pairScore > bestScore) {
        bestScore = pairScore;
        const reason = isStructuralShift
          ? emergencyRedCard
            ? 'Tutup lubang lini belakang usai kartu merah'
            : isTrailing
              ? 'Ubah struktur ofensif kejar ketertinggalan'
              : 'Kunci pertahanan dengan gelandang/bek segar'
          : outPlayer.condition < 74
            ? 'Stamina menurun, butuh tenaga segar'
            : isTrailing
              ? 'Kejar gol (penyegaran lini serang)'
              : isLeading
                ? 'Amankan keunggulan (pertahanan segar)'
                : outRating < 6.4
                  ? 'Penyegaran performa lapangan'
                  : 'Rotasi taktis babak kedua';

        bestDecision = {
          outPlayer,
          inPlayer,
          targetSlot: chosenTargetSlot,
          reason,
          isStructuralShift,
        };
      }
    }
  }

  return bestDecision;
}

export function applyNpcPreMatchRotation(club: Club): Club {
  const baseStarters = resolveMatchEligibleStarters(club);
  const starterIds = new Set(baseStarters.map((p) => p.id));
  const usedBenchIds = new Set<string>();
  let changed = false;

  const updatedPlayers = club.players.map((p) => ({ ...p }));
  const byId = new Map(updatedPlayers.map((p) => [p.id, p]));
  const nextLineup: Club['lineup'] = { ...getClubLineupMap(club) };

  for (const starter of baseStarters) {
    if (starter.slotIndex === 0 || starter.position === 'GK') continue;
    if (starter.condition >= 74) continue;

    const slot = starter.assignedSlot;
    const role =
      slot && FM_MASTER_GRID[slot] ? FM_MASTER_GRID[slot].role : starter.position;

    const replacement = updatedPlayers
      .filter(
        (cand) =>
          !starterIds.has(cand.id) &&
          !usedBenchIds.has(cand.id) &&
          cand.position !== 'GK' &&
          (cand.suspendedMatches ?? 0) <= 0 &&
          cand.condition >= 85 &&
          getRoleCompatibilityMultiplier(cand.position, role) >= 0.92 &&
          cand.overall2015 >= starter.overall2015 - 6
      )
      .sort(
        (a, b) =>
          calculatePlayerEffectiveRating(b, role, club.tactics) -
          calculatePlayerEffectiveRating(a, role, club.tactics)
      )[0];

    if (!replacement) continue;

    const starterRef = byId.get(starter.id);
    const replRef = byId.get(replacement.id);
    if (!starterRef || !replRef) continue;

    usedBenchIds.add(replacement.id);
    starterRef.isStarter = false;
    starterRef.slotIndex = replRef.slotIndex;
    starterRef.assignedSlot = undefined;

    replRef.isStarter = true;
    replRef.slotIndex = starter.slotIndex;
    replRef.assignedSlot = slot;
    if (slot) nextLineup[slot] = replRef.id;
    changed = true;
  }

  if (!changed) return club;
  return {
    ...club,
    lineup: nextLineup,
    players: updatedPlayers,
  };
}

export function simulateMatchFixture(
  fixture: Fixture,
  homeClub: Club,
  awayClub: Club,
  seed: number,
  overrideScore?: LiveMatchOverridePayload,
  userClubId?: string | string[],
  seasonFixtures?: Fixture[]
): {
  updatedFixture: Fixture;
  updatedHomePlayers: Player[];
  updatedAwayPlayers: Player[];
} {
  const rng = createSeededRng(seed);

  const userClubIdSet = new Set(
    Array.isArray(userClubId)
      ? userClubId
      : userClubId
        ? [userClubId]
        : []
  );
  const isHomeUserClub = userClubIdSet.has(homeClub.id);
  const isAwayUserClub = userClubIdSet.has(awayClub.id);

  // Pre-match NPC fatigue rotation (rotates heavily fatigued non-GK starters < 74% with fresh bench)
  const preparedHomeClub =
    overrideScore || isHomeUserClub ? homeClub : applyNpcPreMatchRotation(homeClub);
  const preparedAwayClub =
    overrideScore || isAwayUserClub ? awayClub : applyNpcPreMatchRotation(awayClub);

  // Deep clone players upfront so goal/assist/stat tallies stay 100% deterministic and self-contained
  const updatedHomePlayers: Player[] = preparedHomeClub.players.map((p) => ({
    ...p,
    stats: { ...p.stats },
  }));
  const updatedAwayPlayers: Player[] = preparedAwayClub.players.map((p) => ({
    ...p,
    stats: { ...p.stats },
  }));

  const preMatchHomeSuspendedIds = new Set(
    updatedHomePlayers
      .filter((p) => (p.suspendedMatches ?? 0) > 0)
      .map((p) => p.id)
  );
  const preMatchAwaySuspendedIds = new Set(
    updatedAwayPlayers
      .filter((p) => (p.suspendedMatches ?? 0) > 0)
      .map((p) => p.id)
  );

  const homeOrder = resolveMatchEligibleStarters({
    ...preparedHomeClub,
    players: updatedHomePlayers,
  });
  const awayOrder = resolveMatchEligibleStarters({
    ...preparedAwayClub,
    players: updatedAwayPlayers,
  });
  const homeById = new Map(updatedHomePlayers.map((p) => [p.id, p]));
  const awayById = new Map(updatedAwayPlayers.map((p) => [p.id, p]));

  const homeStarters = homeOrder.map((p) => {
    const ref = homeById.get(p.id) || p;
    ref.assignedSlot = p.assignedSlot;
    ref.slotIndex = p.slotIndex;
    return ref;
  });
  const awayStarters = awayOrder.map((p) => {
    const ref = awayById.get(p.id) || p;
    ref.assignedSlot = p.assignedSlot;
    ref.slotIndex = p.slotIndex;
    return ref;
  });

  // Track live in-match active XI & bench clones so substitutions never overwrite permanent saved lineups
  let activeHomeLineup: Player[] = homeStarters.map((p) => ({ ...p }));
  let activeAwayLineup: Player[] = awayStarters.map((p) => ({ ...p }));
  const homeStarterIds = new Set(homeStarters.map((p) => p.id));
  const awayStarterIds = new Set(awayStarters.map((p) => p.id));
  const homeBenchPool: Player[] = updatedHomePlayers
    .filter((p) => !homeStarterIds.has(p.id) && (p.suspendedMatches ?? 0) <= 0)
    .map((p) => ({ ...p }));
  const awayBenchPool: Player[] = updatedAwayPlayers
    .filter((p) => !awayStarterIds.has(p.id) && (p.suspendedMatches ?? 0) <= 0)
    .map((p) => ({ ...p }));

  const homeSubOutIds = new Set<string>();
  const awaySubOutIds = new Set<string>();
  const homeSubInIds = new Set<string>();
  const awaySubInIds = new Set<string>();
  const simSentOffIds = new Set<string>();
  let homeRedCards = 0;
  let awayRedCards = 0;
  let homeSubsUsed = 0;
  let awaySubsUsed = 0;

  let homeOutfield = activeHomeLineup.filter((p, i) => i > 0 && p.position !== 'GK');
  let awayOutfield = activeAwayLineup.filter((p, i) => i > 0 && p.position !== 'GK');
  let homeGk = activeHomeLineup[0];
  let awayGk = activeAwayLineup[0];

  const twoLeggedLeg = (fixture as { leg?: 1 | 2 }).leg;
  const isKnockoutComp =
    twoLeggedLeg !== 1 &&
    twoLeggedLeg !== 2 &&
    (fixture.competition === 'UCL_R16' ||
      fixture.competition === 'UCL_QF' ||
      fixture.competition === 'UCL_SF' ||
      fixture.competition === 'UCL_FINAL' ||
      fixture.competition === 'DOMESTIC_CUP' ||
      fixture.competition === 'INTL_KNOCKOUT');

  let homeGoals = 0;
  let awayGoals = 0;
  let baseHomeXg = 0;
  let baseAwayXg = 0;
  let homePossession = 50;
  let homeShots = 0;
  let awayShots = 0;
  let homeShotsOnTarget = 0;
  let awayShotsOnTarget = 0;
  let homeDribbles = 0;
  let awayDribbles = 0;
  let homeTackles = 0;
  let awayTackles = 0;
  let homePassAccuracy = 82;
  let awayPassAccuracy = 82;
  let homePassesAttempted: number | undefined = overrideScore?.homePassesAttempted;
  let homePassesCompleted: number | undefined = overrideScore?.homePassesCompleted;
  let awayPassesAttempted: number | undefined = overrideScore?.awayPassesAttempted;
  let awayPassesCompleted: number | undefined = overrideScore?.awayPassesCompleted;
  let homeSaves = 0;
  let awaySaves = 0;
  let homeOffsides = 0;
  let awayOffsides = 0;
  let homeBigChances = 0;
  let awayBigChances = 0;
  let homeFouls = 0;
  let awayFouls = 0;
  let homeCorners = 0;
  let awayCorners = 0;
  let homeYellowCards = 0;
  let awayYellowCards = 0;

  const events: MatchEvent[] = overrideScore?.events ? [...overrideScore.events] : [];

  if (overrideScore) {
    // Live 2D match result passed verbatim (100% synced with 2D scoreboard & telemetry)
    homeGoals = overrideScore.homeGoals;
    awayGoals = overrideScore.awayGoals;
    const homeStr = calculateTeamStrength(homeClub);
    const awayStr = calculateTeamStrength(awayClub);
    homePossession =
      overrideScore.homePossession !== undefined
        ? clampSim(Math.round(overrideScore.homePossession), 1, 99)
        : 50;
    homeShots = overrideScore.homeShots ?? Math.max(homeGoals + 2, 6);
    awayShots = overrideScore.awayShots ?? Math.max(awayGoals + 2, 5);
    homeShotsOnTarget =
      overrideScore.homeShotsOnTarget ??
      Math.max(homeGoals, Math.min(homeShots, Math.round(homeShots * 0.45)));
    awayShotsOnTarget =
      overrideScore.awayShotsOnTarget ??
      Math.max(awayGoals, Math.min(awayShots, Math.round(awayShots * 0.45)));
    homeDribbles =
      overrideScore.homeDribbles ??
      Math.max(5, Math.round((homeStr.avgDribbleAbility - 65) * 0.72));
    awayDribbles =
      overrideScore.awayDribbles ??
      Math.max(5, Math.round((awayStr.avgDribbleAbility - 65) * 0.70));
    homeTackles =
      overrideScore.homeTackles ??
      Math.max(8, Math.round((homeStr.avgTackleAbility - 55) * 0.62 + homeStr.pressingBonus));
    awayTackles =
      overrideScore.awayTackles ??
      Math.max(8, Math.round((awayStr.avgTackleAbility - 55) * 0.62 + awayStr.pressingBonus));
    baseHomeXg =
      overrideScore.homeXg !== undefined
        ? Number(overrideScore.homeXg.toFixed(2))
        : Number((homeShots * 0.11 + homeShotsOnTarget * 0.16).toFixed(2));
    baseAwayXg =
      overrideScore.awayXg !== undefined
        ? Number(overrideScore.awayXg.toFixed(2))
        : Number((awayShots * 0.11 + awayShotsOnTarget * 0.16).toFixed(2));
    homePassAccuracy =
      overrideScore.homePassAccuracy !== undefined
        ? clampSim(Math.round(overrideScore.homePassAccuracy), 0, 100)
        : overrideScore.homePassesAttempted && overrideScore.homePassesAttempted > 0
          ? Math.round(
              ((overrideScore.homePassesCompleted ?? 0) /
                overrideScore.homePassesAttempted) *
                100
            )
          : clampSim(
              Math.round(
                homeStr.avgPassAbility * 0.98 +
                  (homeClub.tactics.passingStyle === 'TIKI_TAKA_SHORT' ? 4 : -1)
              ),
              72,
              94
            );
    awayPassAccuracy =
      overrideScore.awayPassAccuracy !== undefined
        ? clampSim(Math.round(overrideScore.awayPassAccuracy), 0, 100)
        : overrideScore.awayPassesAttempted && overrideScore.awayPassesAttempted > 0
          ? Math.round(
              ((overrideScore.awayPassesCompleted ?? 0) /
                overrideScore.awayPassesAttempted) *
                100
            )
          : clampSim(
              Math.round(
                awayStr.avgPassAbility * 0.98 +
                  (awayClub.tactics.passingStyle === 'TIKI_TAKA_SHORT' ? 4 : -1)
              ),
              72,
              94
            );
    homeSaves =
      overrideScore.homeSaves ?? Math.max(0, awayShotsOnTarget - awayGoals);
    awaySaves =
      overrideScore.awaySaves ?? Math.max(0, homeShotsOnTarget - homeGoals);
    homeOffsides = overrideScore.homeOffsides ?? 0;
    awayOffsides = overrideScore.awayOffsides ?? 0;
    homeBigChances =
      overrideScore.homeBigChances ?? Math.max(homeGoals, Math.round(homeShotsOnTarget * 0.6));
    awayBigChances =
      overrideScore.awayBigChances ?? Math.max(awayGoals, Math.round(awayShotsOnTarget * 0.6));
    const evHomeYellows = events.filter(
      (e) => e.type === 'YELLOW' && e.teamId === homeClub.id
    ).length;
    const evAwayYellows = events.filter(
      (e) => e.type === 'YELLOW' && e.teamId === awayClub.id
    ).length;
    const evHomeReds = events.filter(
      (e) => e.type === 'RED' && e.teamId === homeClub.id
    ).length;
    const evAwayReds = events.filter(
      (e) => e.type === 'RED' && e.teamId === awayClub.id
    ).length;
    homeYellowCards = overrideScore.homeYellowCards ?? evHomeYellows;
    awayYellowCards = overrideScore.awayYellowCards ?? evAwayYellows;
    homeRedCards = overrideScore.homeRedCards ?? evHomeReds;
    awayRedCards = overrideScore.awayRedCards ?? evAwayReds;
    homeFouls =
      overrideScore.homeFouls ??
      Math.max(homeYellowCards + homeRedCards, Math.round(homeTackles * 0.45));
    awayFouls =
      overrideScore.awayFouls ??
      Math.max(awayYellowCards + awayRedCards, Math.round(awayTackles * 0.45));
    homeCorners =
      overrideScore.homeCorners ??
      Math.max(1, Math.round(homeShots * 0.35));
    awayCorners =
      overrideScore.awayCorners ??
      Math.max(1, Math.round(awayShots * 0.35));
  } else {
    // 2D-ALIGNED 90-MINUTE SIMULATION ENGINE (Mode Instan = Laga 2D)
    const isHomeUser = isHomeUserClub;
    const isAwayUser = isAwayUserClub;

    let activeHomeTactics: TeamTactics = { ...homeClub.tactics };
    let activeAwayTactics: TeamTactics = { ...awayClub.tactics };

    const liveRatingsSim: Record<string, number> = {};
    for (const p of [...updatedHomePlayers, ...updatedAwayPlayers]) {
      liveRatingsSim[p.id] = Number(
        Math.max(6.2, Math.min(8.0, 6.7 + (p.overall2015 - 78) * 0.025)).toFixed(1)
      );
    }

    let homePossTicks = 0;
    let awayPossTicks = 0;
    let homePassAtt = 0;
    let homePassComp = 0;
    let awayPassAtt = 0;
    let awayPassComp = 0;
    let homeDribbleEvLogged = false;
    let awayPlaymakerEvLogged = false;

    const pickShooter = (pool: Player[]): Player =>
      pickWeightedPlayer(
        pool,
        (p) => {
          const role = getPlayerSlotRole(p);
          const roleMult =
            role === 'ST'
              ? 3.6
              : role === 'LW' || role === 'RW'
              ? 2.8
              : role === 'CAM'
              ? 2.0
              : role === 'CM'
              ? 1.1
              : 0.35;
          return (
            Math.pow(Math.max(10, p.abilities.shooting - 42), 1.6) *
            roleMult *
            getStarterCompat(p)
          );
        },
        rng
      );

    const pickPasser = (pool: Player[], playmakerId?: string): Player =>
      pickWeightedPlayer(
        pool,
        (p) => {
          const role = getPlayerSlotRole(p);
          const playmakerMult =
            p.id === playmakerId
              ? 2.2
              : ['CAM', 'LW', 'RW', 'CM', 'CDM'].includes(role)
              ? 1.7
              : 0.8;
          return (
            Math.pow(
              Math.max(10, (p.abilities.passing + p.abilities.vision) / 2 - 42),
              1.5
            ) *
            playmakerMult *
            getStarterCompat(p)
          );
        },
        rng
      );

    const pickDefender = (pool: Player[]): Player =>
      pickWeightedPlayer(
        pool,
        (p) => {
          const role = getPlayerSlotRole(p);
          const defMult = ['CB', 'LB', 'RB', 'CDM'].includes(role)
            ? 2.8
            : role === 'CM'
            ? 1.2
            : 0.35;
          return (
            Math.pow(Math.max(10, p.abilities.defending - 40), 1.45) *
            defMult *
            getStarterCompat(p)
          );
        },
        rng
      );

    const pickAerialTarget = (
      pool: Player[],
      designatedTargetManId?: string
    ): Player =>
      pickWeightedPlayer(
        pool,
        (p) => {
          const role = getPlayerSlotRole(p);
          const boxMult =
            role === 'ST'
              ? 4.0
              : role === 'CAM' || role === 'LW' || role === 'RW'
              ? 1.8
              : role === 'CB'
              ? 1.2
              : 0.5;
          const targetManMult =
            designatedTargetManId && p.id === designatedTargetManId ? 2.8 : 1.0;
          return (
            Math.max(15, (p.abilities.physical + p.abilities.shooting) * 0.5) *
            boxMult *
            targetManMult
          );
        },
        rng
      );

    const recordGoal = (
      minute: number,
      attClub: Club,
      defClub: Club,
      shooter: Player,
      assister: Player | undefined,
      isHomeAtt: boolean,
      finishKind: 'NORMAL' | 'HEADER' | 'VOLLEY' | 'PENALTY' | 'FREE_KICK',
      customFinishDetail?: string
    ) => {
      if (isHomeAtt) homeGoals += 1;
      else awayGoals += 1;
      liveRatingsSim[shooter.id] = Math.min(10, (liveRatingsSim[shooter.id] ?? 6.8) + 1.1);
      if (assister) {
        liveRatingsSim[assister.id] = Math.min(10, (liveRatingsSim[assister.id] ?? 6.8) + 0.6);
      }

      const finishText =
        customFinishDetail
          ? customFinishDetail
          : finishKind === 'PENALTY'
          ? `eksekusi penalti dingin (PEN ${getPlayerPenaltyTaking(shooter)})`
          : finishKind === 'FREE_KICK'
          ? `tendangan bebas melengkung`
          : finishKind === 'HEADER'
          ? `sundulan tajam`
          : finishKind === 'VOLLEY'
          ? `tendangan voli keras`
          : assister
          ? `menuntaskan umpan terobosan akurat dari ${assister.name}`
          : `tembakan akurat (SHO ${shooter.abilities.shooting})`;

      events.push({
        minute,
        type: 'GOAL',
        teamId: attClub.id,
        playerId: shooter.id,
        playerName: shooter.name,
        secondaryPlayerId: assister?.id,
        secondaryPlayerName: assister?.name,
        description:
          finishKind === 'NORMAL' && assister
            ? `GOL! ${shooter.name} ${finishText} menjebol gawang ${defClub.shortName}!`
            : `GOL! ${shooter.name} (${attClub.shortName}) mencetak gol lewat ${finishText}!`,
      });
    };

    const emitSimCard = (
      minuteNow: number,
      defClub: Club,
      offender: Player,
      isHomeAtt: boolean,
      forceStraightRed: boolean
    ) => {
      if (forceStraightRed) {
        simSentOffIds.add(offender.id);
        if (isHomeAtt) {
          awayRedCards++;
          awayOutfield = activeAwayLineup.filter(
            (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
          );
        } else {
          homeRedCards++;
          homeOutfield = activeHomeLineup.filter(
            (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
          );
        }
        events.push({
          minute: minuteNow,
          type: 'RED',
          teamId: defClub.id,
          playerId: offender.id,
          playerName: offender.name,
          description: `🟥 KARTU MERAH! ${offender.name} (${defClub.shortName}) diusir wasit akibat pelanggaran berbahaya (skorsing 1 laga).`,
        });
        return;
      }

      const priorYellows = events.filter(
        (ev) => ev.type === 'YELLOW' && ev.playerId === offender.id
      ).length;
      // Booked defenders play more cautiously to avoid a 2nd yellow unless they make a reckless lunge
      if (priorYellows >= 1 && rng() < 0.8) {
        return;
      }
      if (priorYellows >= 1) {
        simSentOffIds.add(offender.id);
        if (isHomeAtt) {
          awayRedCards++;
          awayOutfield = activeAwayLineup.filter(
            (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
          );
        } else {
          homeRedCards++;
          homeOutfield = activeHomeLineup.filter(
            (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
          );
        }
      }
      events.push({
        minute: minuteNow,
        type: priorYellows >= 1 ? 'RED' : 'YELLOW',
        teamId: defClub.id,
        playerId: offender.id,
        playerName: offender.name,
        description:
          priorYellows >= 1
            ? `🟥 KARTU MERAH! ${offender.name} (${defClub.shortName}) menerima kartu kuning kedua (skorsing 1 laga).`
            : `🟨 Kartu Kuning untuk ${offender.name} (${defClub.shortName}) karena tekel keras.`,
      });
    };

    const buildActiveMatchClub = (
      baseClub: Club,
      tactics: TeamTactics,
      activeLineup: Player[]
    ): Club => {
      const lineupMap: Club['lineup'] = {};
      activeLineup.forEach((p) => {
        if (p.assignedSlot) lineupMap[p.assignedSlot] = p.id;
      });
      const activeById = new Map(activeLineup.map((p) => [p.id, p]));
      return {
        ...baseClub,
        tactics,
        lineup: lineupMap,
        players: baseClub.players.map((p) => activeById.get(p.id) || p),
      };
    };

    const applyInMatchSub = (
      side: 'HOME' | 'AWAY',
      minuteNow: number
    ) => {
      const baseClub = side === 'HOME' ? homeClub : awayClub;
      const tactics = side === 'HOME' ? activeHomeTactics : activeAwayTactics;
      const activeLineup = side === 'HOME' ? activeHomeLineup : activeAwayLineup;
      const benchPool = side === 'HOME' ? homeBenchPool : awayBenchPool;
      const subsUsed = side === 'HOME' ? homeSubsUsed : awaySubsUsed;
      const subOutIds = side === 'HOME' ? homeSubOutIds : awaySubOutIds;
      const subInIds = side === 'HOME' ? homeSubInIds : awaySubInIds;

      const decision = evaluateSmartSubstitution({
        club: { ...baseClub, tactics },
        activePitchPlayers: activeLineup,
        liveRatings: liveRatingsSim,
        benchPool,
        subsUsed,
        matchMinute: minuteNow,
        goalsFor: side === 'HOME' ? homeGoals : awayGoals,
        goalsAgainst: side === 'HOME' ? awayGoals : homeGoals,
        usedSubOutIds: subOutIds,
        hasRedCard: (side === 'HOME' ? homeRedCards : awayRedCards) > 0,
      });
      if (!decision) return;

      const outIdx = activeLineup.findIndex((p) => p.id === decision.outPlayer.id);
      if (outIdx < 0) return;

      const freshSub: Player = {
        ...decision.inPlayer,
        condition: Math.max(92, decision.inPlayer.condition),
        assignedSlot: decision.targetSlot,
        slotIndex: decision.outPlayer.slotIndex,
      };
      activeLineup[outIdx] = freshSub;
      subOutIds.add(decision.outPlayer.id);
      subInIds.add(decision.inPlayer.id);

      const nextCount = subsUsed + 1;
      if (side === 'HOME') {
        homeSubsUsed = nextCount;
        homeOutfield = activeHomeLineup.filter(
          (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
        );
        homeGk = activeHomeLineup[0];
      } else {
        awaySubsUsed = nextCount;
        awayOutfield = activeAwayLineup.filter(
          (p, i) => i > 0 && p.position !== 'GK' && !simSentOffIds.has(p.id)
        );
        awayGk = activeAwayLineup[0];
      }

      events.push({
        minute: minuteNow,
        type: 'SUB',
        teamId: baseClub.id,
        playerId: decision.inPlayer.id,
        playerName: decision.inPlayer.name,
        secondaryPlayerId: decision.outPlayer.id,
        secondaryPlayerName: decision.outPlayer.name,
        description: `🔄 Pergantian ${baseClub.shortName} (${nextCount}/5): ${decision.inPlayer.name} masuk menggantikan ${decision.outPlayer.name} — ${decision.reason}.`,
      });
    };

    let homeFocusZone: NpcFocusZone = 'BALANCED';
    let awayFocusZone: NpcFocusZone = 'BALANCED';

    // Simulate 18 five-minute match phases across 0'-90'
    for (let block = 0; block < 18; block++) {
      const blockStartMin = block * 5 + 1;

      // Live stamina drain per 5-minute block scaled by pressing, tempo, and player endurance
      const drainSide = (lineup: Player[], t: TeamTactics) => {
        const pressMult =
          t.pressing === 'GEGENPRESS' ? 1.32 : t.pressing === 'LOW_BLOCK' ? 0.82 : 1.0;
        const tempoMult =
          t.tempo === 'FAST_INTENSE' ? 1.18 : t.tempo === 'SLOW_CONTROL' ? 0.88 : 1.0;
        for (const p of lineup) {
          if (p.position === 'GK') continue;
          const baseDrain = (1.35 + (100 - p.abilities.stamina) * 0.032) * pressMult * tempoMult;
          p.condition = Math.max(42, p.condition - baseDrain);
        }
      };
      drainSide(activeHomeLineup, activeHomeTactics);
      drainSide(activeAwayLineup, activeAwayTactics);

      // Automatic smart substitutions between minutes 52'–87' (or emergency >= 15' on red card, max 5 per team)
      if (blockStartMin >= 51 || (blockStartMin >= 16 && (homeRedCards > 0 || awayRedCards > 0))) {
        const subMin = clampSim(blockStartMin + 2, 16, 88);
        if (blockStartMin >= 51 || homeRedCards > 0) applyInMatchSub('HOME', subMin);
        if (blockStartMin >= 51 || awayRedCards > 0) applyInMatchSub('AWAY', subMin);
      }

      const simHomeClub = buildActiveMatchClub(preparedHomeClub, activeHomeTactics, activeHomeLineup);
      const simAwayClub = buildActiveMatchClub(preparedAwayClub, activeAwayTactics, activeAwayLineup);

      // Simultaneous NPC Manager adaptation snapshot (neither side gets an unfair sequential peek in the same tick)
      const nextHomePlan = !isHomeUser
        ? evaluateNpcManagerTactics({
            npcClub: simHomeClub,
            opponentClub: simAwayClub,
            fixture,
            matchMinute: block * 5,
            npcGoals: homeGoals,
            opponentGoals: awayGoals,
            npcRedCards: homeRedCards,
            opponentRedCards: awayRedCards,
            previousFixtures: seasonFixtures,
          })
        : null;

      const nextAwayPlan = !isAwayUser
        ? evaluateNpcManagerTactics({
            npcClub: simAwayClub,
            opponentClub: simHomeClub,
            fixture,
            matchMinute: block * 5,
            npcGoals: awayGoals,
            opponentGoals: homeGoals,
            npcRedCards: awayRedCards,
            opponentRedCards: homeRedCards,
            previousFixtures: seasonFixtures,
          })
        : null;

      if (nextHomePlan) {
        activeHomeTactics = nextHomePlan.tactics;
        homeFocusZone = nextHomePlan.recommendedAttackFocus;
      } else {
        activeHomeTactics = { ...preparedHomeClub.tactics };
      }

      if (nextAwayPlan) {
        activeAwayTactics = nextAwayPlan.tactics;
        awayFocusZone = nextAwayPlan.recommendedAttackFocus;
      } else {
        activeAwayTactics = { ...preparedAwayClub.tactics };
      }

      const homeStr = calculateTeamStrength({ ...simHomeClub, tactics: activeHomeTactics });
      const awayStr = calculateTeamStrength({ ...simAwayClub, tactics: activeAwayTactics });
      const redDiffPoss = (awayRedCards - homeRedCards) * 6.5;

      const homeMidCtrl =
        homeStr.midfield * 1.1 +
        homeStr.avgPassAbility * 0.45 +
        homeStr.possessionBonus +
        (activeHomeTactics.pressing === 'GEGENPRESS' ? 2.2 : 0) +
        redDiffPoss +
        2.8;
      const awayMidCtrl =
        awayStr.midfield * 1.1 +
        awayStr.avgPassAbility * 0.45 +
        awayStr.possessionBonus +
        (activeAwayTactics.pressing === 'GEGENPRESS' ? 2.2 : 0);

      const midDelta = homeMidCtrl - awayMidCtrl;
      const sliceHomePoss = clampSim(
        0.5 + Math.tanh(midDelta / 25) * 0.205 + (rng() - 0.5) * 0.16,
        0.26,
        0.74
      );
      homePossTicks += sliceHomePoss;
      awayPossTicks += 1 - sliceHomePoss;

      const tempoScore =
        (activeHomeTactics.tempo === 'FAST_INTENSE'
          ? 0.22
          : activeHomeTactics.tempo === 'SLOW_CONTROL'
          ? -0.14
          : 0) +
        (activeAwayTactics.tempo === 'FAST_INTENSE'
          ? 0.22
          : activeAwayTactics.tempo === 'SLOW_CONTROL'
          ? -0.14
          : 0);
      const seqRoll = rng() + tempoScore;
      const seqCount = seqRoll > 0.78 ? 4 : seqRoll > 0.28 ? 3 : 2;

      for (let s = 0; s < seqCount; s++) {
        const minuteNow = clampSim(
          blockStartMin + Math.floor((s / Math.max(1, seqCount)) * 5),
          1,
          90
        );

        const homeAttProb = clampSim(
          sliceHomePoss +
            0.015 +
            (activeHomeTactics.mentality === 'ALL_OUT_ATTACK'
              ? 0.025
              : activeHomeTactics.mentality === 'DEFENSIVE'
              ? -0.02
              : 0) -
            (activeAwayTactics.mentality === 'ALL_OUT_ATTACK'
              ? 0.025
              : activeAwayTactics.mentality === 'DEFENSIVE'
              ? -0.02
              : 0),
          0.28,
          0.72
        );
        const isHomeAtt = rng() < homeAttProb;

        const attClub = isHomeAtt ? homeClub : awayClub;
        const defClub = isHomeAtt ? awayClub : homeClub;
        const attTactics = isHomeAtt ? activeHomeTactics : activeAwayTactics;
        const defTactics = isHomeAtt ? activeAwayTactics : activeHomeTactics;
        const attStr = isHomeAtt ? homeStr : awayStr;
        const defStr = isHomeAtt ? awayStr : homeStr;
        const attOutfield = isHomeAtt ? homeOutfield : awayOutfield;
        const defOutfield = isHomeAtt ? awayOutfield : homeOutfield;
        const attFocus = isHomeAtt ? homeFocusZone : awayFocusZone;
        const oppGk = isHomeAtt ? awayGk : homeGk;
        const gkSkill =
          (oppGk?.abilities.defending ?? 80) * 0.75 + (oppGk?.overall2015 ?? 80) * 0.25;
        if (attOutfield.length === 0 || defOutfield.length === 0) continue;

        const carrier = pickShooter(attOutfield);
        const passer = pickPasser(attOutfield, attTactics.playmakerId);
        const nearestDef = pickDefender(defOutfield);

        const defLowBlock =
          defTactics.pressing === 'LOW_BLOCK' || defTactics.mentality === 'DEFENSIVE';
        const isTikiTaka = attTactics.passingStyle === 'TIKI_TAKA_SHORT';
        const isDirectCounter = attTactics.passingStyle === 'DIRECT_COUNTER';

        // 1. Midfield / Final-Third Dribble vs Compact Defense Tackle Duel
        const tackleTriggerChance = defLowBlock
          ? 0.62
          : defTactics.pressing === 'GEGENPRESS'
          ? 0.54
          : 0.44;
        let compactLowBlockBonus = defLowBlock
          ? defTactics.width === 'NARROW_CENTRAL'
            ? 8.2
            : 7.0
          : defTactics.pressing === 'GEGENPRESS'
          ? 5.0
          : defTactics.pressing === 'MID_BLOCK'
          ? 3.2
          : 0;

        // Exploit opponent's vulnerable zone when NPC deliberately targets it
        if (attFocus !== 'BALANCED') {
          compactLowBlockBonus -= 1.2;
        }
        // Numerical manpower advantage when defender is down to 10 men
        const defSideReds = isHomeAtt ? awayRedCards : homeRedCards;
        const attSideReds = isHomeAtt ? homeRedCards : awayRedCards;
        if (defSideReds > attSideReds) {
          compactLowBlockBonus -= 2.4;
        } else if (attSideReds > defSideReds) {
          compactLowBlockBonus += 1.6;
        }

        // Direct Counter punishes exposed High Line!
        if (
          isDirectCounter &&
          defTactics.defensiveLine === 'HIGH_LINE' &&
          defTactics.mentality !== 'DEFENSIVE'
        ) {
          compactLowBlockBonus -= 2.8;
        }

        if (rng() < tackleTriggerChance) {
          const foulRoll = rng();
          if (foulRoll < 0.011) {
            // Penalty Kick driven by penalty_taking attribute & designated penaltyTakerId
            const penShooter = pickPenaltyTaker(
              attOutfield,
              attTactics.penaltyTakerId || attTactics.freeKickTakerId
            );
            const penRes = evaluatePenaltyKickOutcome(
              penShooter,
              oppGk,
              rng,
              false
            );
            if (isHomeAtt) {
              homeShots += 1;
              if (penRes.isOnTarget) homeShotsOnTarget += 1;
              baseHomeXg += 0.76;
            } else {
              awayShots += 1;
              if (penRes.isOnTarget) awayShotsOnTarget += 1;
              baseAwayXg += 0.76;
            }
            if (penRes.isGoal) {
              recordGoal(
                minuteNow,
                attClub,
                defClub,
                penShooter,
                undefined,
                isHomeAtt,
                'PENALTY',
                `${penRes.styleLabel} (PEN ${getPlayerPenaltyTaking(penShooter)})`
              );
            } else {
              liveRatingsSim[penShooter.id] = Math.max(
                4.5,
                (liveRatingsSim[penShooter.id] ?? 6.8) - 0.45
              );
              if (penRes.outcome === 'SAVED_BY_GK' && oppGk) {
                liveRatingsSim[oppGk.id] = Math.min(
                  10,
                  (liveRatingsSim[oppGk.id] ?? 6.8) + 0.65
                );
              }
            }
            continue;
          }
          if (foulRoll < 0.088) {
            // Direct Free Kick + Realistic Yellow or Straight Red Card
            const cardRoll = rng();
            if (cardRoll < 0.016) {
              emitSimCard(minuteNow, defClub, nearestDef, isHomeAtt, true);
            } else if (cardRoll < 0.48) {
              emitSimCard(minuteNow, defClub, nearestDef, isHomeAtt, false);
            }
            const fkShooter = pickFreeKickTaker(
              attOutfield,
              attTactics.freeKickTakerId
            );
            if (isHomeAtt) {
              homeShots += 1;
              baseHomeXg += 0.11;
            } else {
              awayShots += 1;
              baseAwayXg += 0.11;
            }
            if (rng() < 0.48) {
              if (isHomeAtt) homeShotsOnTarget += 1;
              else awayShotsOnTarget += 1;
              const fkGoalProb = clampSim(
                0.19 + (fkShooter.abilities.shooting - gkSkill) * 0.004,
                0.08,
                0.34
              );
              if (rng() < fkGoalProb) {
                recordGoal(
                  minuteNow,
                  attClub,
                  defClub,
                  fkShooter,
                  undefined,
                  isHomeAtt,
                  'FREE_KICK'
                );
              }
            }
            continue;
          }

          const carrierFatigue = 0.76 + 0.24 * (carrier.condition / 100);
          const defFatigue = 0.76 + 0.24 * (nearestDef.condition / 100);
          const dribScore =
            (carrier.abilities.dribbling * 0.65 + carrier.abilities.pace * 0.35) *
              getStarterCompat(carrier) *
              carrierFatigue +
            (rng() - 0.5) * 22;
          const tackleScore =
            (nearestDef.abilities.defending * 0.65 + nearestDef.abilities.physical * 0.35) *
              getStarterCompat(nearestDef) *
              defFatigue +
            compactLowBlockBonus +
            (rng() - 0.5) * 22;

          if (dribScore >= tackleScore) {
            if (isHomeAtt) {
              homeDribbles += 1;
              if (!homeDribbleEvLogged && rng() < 0.35) {
                homeDribbleEvLogged = true;
                events.push({
                  minute: minuteNow,
                  type: 'DRIBBLE_RUN',
                  teamId: attClub.id,
                  playerId: carrier.id,
                  playerName: carrier.name,
                  description: `${carrier.name} melewati kawalan ${nearestDef.name} dengan akselerasi tajam (DRI ${carrier.abilities.dribbling}).`,
                });
              }
            } else {
              awayDribbles += 1;
            }
            // Occasional tactical foul booking when beaten on the break
            if (rng() < 0.04) {
              emitSimCard(minuteNow, defClub, nearestDef, isHomeAtt, false);
            }
          } else {
            if (isHomeAtt) awayTackles += 1;
            else homeTackles += 1;
            continue;
          }
        }

        // 2. Passing / Build-Up vs Compact Lane Interception
        const laneInterceptPenalty = defLowBlock
          ? defTactics.width === 'NARROW_CENTRAL'
            ? 0.2
            : 0.16
          : defTactics.pressing === 'GEGENPRESS'
          ? 0.11
          : 0.06;
        const passSkill =
          (passer.abilities.passing * 0.6 + passer.abilities.vision * 0.4) *
          getStarterCompat(passer);
        const passSuccessProb = clampSim(
          0.77 +
            (passSkill - 75) * 0.008 +
            (isTikiTaka ? 0.07 : isDirectCounter ? 0.0 : 0.02) -
            laneInterceptPenalty,
          0.44,
          0.93
        );
        const cyclePasses = isTikiTaka ? 11 : 8;
        const cycleComp = Math.round(cyclePasses * passSuccessProb);
        if (isHomeAtt) {
          homePassAtt += cyclePasses;
          homePassComp += cycleComp;
          homePossTicks += 0.14;
        } else {
          awayPassAtt += cyclePasses;
          awayPassComp += cycleComp;
          awayPossTicks += 0.14;
        }

        if (rng() >= passSuccessProb) {
          if (rng() < 0.42) {
            if (isHomeAtt) awayTackles += 1;
            else homeTackles += 1;
          }
          continue;
        }

        if (!isHomeAtt && !awayPlaymakerEvLogged && rng() < 0.25) {
          awayPlaymakerEvLogged = true;
          events.push({
            minute: minuteNow,
            type: 'KEY_PASS',
            teamId: attClub.id,
            playerId: passer.id,
            playerName: passer.name,
            description: `Umpan kunci membelah pertahanan dari ${passer.name} (PAS ${passer.abilities.passing}, VIS ${passer.abilities.vision}).`,
          });
        }

        // 3. Final Third: Flank Crossing Aerial Duel vs Open-Play Shot
        const crossChance =
          attTactics.width === 'WIDE_WINGS' ? 0.34 : isTikiTaka ? 0.14 : 0.22;

        if (rng() < crossChance) {
          const boxTarget = pickAerialTarget(
            attOutfield,
            attTactics.targetManId
          );
          const markerDef = pickDefender(defOutfield);
          const duel = resolveAerialDuelOutcome(
            boxTarget.abilities.physical,
            boxTarget.abilities.shooting,
            boxTarget.abilities.dribbling,
            markerDef.abilities.physical,
            markerDef.abilities.defending,
            0.48,
            rng()
          );
          if (duel.winner === 'DEFENDER') {
            continue;
          }
          if (isHomeAtt) homeShots += 1;
          else awayShots += 1;

          const shootSkill =
            (boxTarget.abilities.shooting * 0.75 + boxTarget.abilities.stamina * 0.25) *
            getStarterCompat(boxTarget);
          const onTargetChance = clampSim(0.52 + (shootSkill - 75) * 0.011, 0.28, 0.78);
          const goalProb = clampSim(0.21 + (shootSkill - gkSkill) * 0.0075, 0.08, 0.44);
          const shotXg = clampSim(onTargetChance * goalProb, 0.05, 0.36);
          if (isHomeAtt) baseHomeXg += shotXg;
          else baseAwayXg += shotXg;

          if (rng() < onTargetChance) {
            if (isHomeAtt) homeShotsOnTarget += 1;
            else awayShotsOnTarget += 1;
            const assister = passer.id !== boxTarget.id ? passer : undefined;
            if (rng() < goalProb) {
              recordGoal(
                minuteNow,
                attClub,
                defClub,
                boxTarget,
                assister,
                isHomeAtt,
                duel.finishType === 'VOLLEY' ? 'VOLLEY' : 'HEADER'
              );
            } else if (rng() < 0.18) {
              // Corner follow-up after GK parry using designated Corner Taker & Target Man
              const cornerTaker = pickCornerTaker(
                attOutfield,
                attTactics.cornerTakerId,
                attTactics.playmakerId
              );
              const cornerTarget = pickAerialTarget(
                attOutfield,
                attTactics.targetManId
              );
              if (isHomeAtt) {
                homeShots += 1;
                baseHomeXg += 0.08;
              } else {
                awayShots += 1;
                baseAwayXg += 0.08;
              }
              if (rng() < 0.46) {
                if (isHomeAtt) homeShotsOnTarget += 1;
                else awayShotsOnTarget += 1;
                if (rng() < 0.14) {
                  recordGoal(
                    minuteNow,
                    attClub,
                    defClub,
                    cornerTarget,
                    cornerTaker.id !== cornerTarget.id
                      ? cornerTaker
                      : passer.id !== cornerTarget.id
                        ? passer
                        : undefined,
                    isHomeAtt,
                    'HEADER'
                  );
                }
              }
            }
          }
        } else {
          // Open-play shot window driven by Mentality, Attack vs Defense, Home Advantage, and Tactical Counter
          const homeAttEdge = isHomeAtt ? 0.025 : -0.005;
          const shotReachProb = clampSim(
            (attTactics.mentality === 'ALL_OUT_ATTACK'
              ? 0.56
              : attTactics.mentality === 'ATTACKING'
              ? 0.52
              : attTactics.mentality === 'DEFENSIVE'
              ? 0.42
              : 0.48) +
              homeAttEdge +
              (attStr.attack - defStr.defense) * 0.0055 +
              (isDirectCounter && defTactics.defensiveLine === 'HIGH_LINE' ? 0.08 : 0) -
              (defLowBlock ? 0.09 : 0),
            0.25,
            0.68
          );

          if (rng() < shotReachProb) {
            const shooter = pickShooter(attOutfield);
            if (isHomeAtt) homeShots += 1;
            else awayShots += 1;

            const mentalityShotBonus =
              attTactics.mentality === 'ALL_OUT_ATTACK'
                ? 3.0
                : attTactics.mentality === 'ATTACKING'
                ? 1.8
                : attTactics.mentality === 'DEFENSIVE'
                ? -0.8
                : 0;
            const shootSkill =
              (shooter.abilities.shooting * 0.7 + shooter.abilities.vision * 0.3) *
                getStarterCompat(shooter) +
              mentalityShotBonus;

            const onTargetChance = clampSim(0.47 + (shootSkill - 75) * 0.01, 0.25, 0.74);
            const goalProb = clampSim(
              0.2 +
                (shootSkill - gkSkill) * 0.0068 +
                (isTikiTaka ? 0.015 : 0) +
                (isDirectCounter && defTactics.defensiveLine === 'HIGH_LINE' ? 0.04 : 0) -
                (defLowBlock ? 0.035 : 0),
              0.06,
              0.42
            );
            const shotXg = clampSim(onTargetChance * goalProb, 0.04, 0.34);
            if (isHomeAtt) baseHomeXg += shotXg;
            else baseAwayXg += shotXg;

            if (rng() < onTargetChance) {
              if (isHomeAtt) homeShotsOnTarget += 1;
              else awayShotsOnTarget += 1;
              if (rng() < goalProb) {
                const assister =
                  passer.id !== shooter.id && rng() < 0.78 ? passer : undefined;
                recordGoal(minuteNow, attClub, defClub, shooter, assister, isHomeAtt, 'NORMAL');
              } else if (rng() < 0.18) {
                // Corner follow-up after GK diving parry
                const cornerTarget = pickAerialTarget(attOutfield);
                if (isHomeAtt) {
                  homeShots += 1;
                  baseHomeXg += 0.08;
                } else {
                  awayShots += 1;
                  baseAwayXg += 0.08;
                }
                if (rng() < 0.45) {
                  if (isHomeAtt) homeShotsOnTarget += 1;
                  else awayShotsOnTarget += 1;
                  if (rng() < 0.14) {
                    recordGoal(
                      minuteNow,
                      attClub,
                      defClub,
                      cornerTarget,
                      passer.id !== cornerTarget.id ? passer : undefined,
                      isHomeAtt,
                      'HEADER'
                    );
                  }
                }
              }
            }
          }
        }
      }
    }

    // Knockout stage tie-breaker (no draws in UCL R16/QF/SF/FINAL or INTL_KNOCKOUT)
    if (isKnockoutComp && homeGoals === awayGoals) {
      const homeFinalStr = calculateTeamStrength({ ...homeClub, tactics: activeHomeTactics });
      const awayFinalStr = calculateTeamStrength({ ...awayClub, tactics: activeAwayTactics });
      const homeWinsEt = homeFinalStr.overall + rng() * 5 >= awayFinalStr.overall + rng() * 5;
      const winClub = homeWinsEt ? homeClub : awayClub;
      const loseClub = homeWinsEt ? awayClub : homeClub;
      const winPool = homeWinsEt ? homeOutfield : awayOutfield;
      const winTactics = homeWinsEt ? activeHomeTactics : activeAwayTactics;
      const etScorer = pickShooter(winPool);
      const etPasser = pickPasser(winPool, winTactics.playmakerId);
      if (homeWinsEt) {
        homeShots += 1;
        homeShotsOnTarget += 1;
      } else {
        awayShots += 1;
        awayShotsOnTarget += 1;
      }
      const etMinute = 91 + Math.floor(rng() * 28);
      recordGoal(
        etMinute,
        winClub,
        loseClub,
        etScorer,
        etPasser.id !== etScorer.id ? etPasser : undefined,
        homeWinsEt,
        'NORMAL'
      );
    }

    // Guarantee at least one highlight event when needed for match feed richness
    if (!homeDribbleEvLogged && homeOutfield.length > 0) {
      const topDrib = pickWeightedPlayer(
        homeOutfield,
        (p) => Math.pow(Math.max(10, p.abilities.dribbling - 55), 1.8),
        rng
      );
      events.push({
        minute: Math.floor(rng() * 38) + 12,
        type: 'DRIBBLE_RUN',
        teamId: homeClub.id,
        playerId: topDrib.id,
        playerName: topDrib.name,
        description: `${topDrib.name} melewati dua pemain belakang dengan teknik dribbling tinggi (DRI ${topDrib.abilities.dribbling}).`,
      });
    }
    if (!awayPlaymakerEvLogged && awayOutfield.length > 0) {
      const topVis = pickWeightedPlayer(
        awayOutfield,
        (p) => Math.pow(Math.max(10, p.abilities.vision - 55), 1.8),
        rng
      );
      events.push({
        minute: Math.floor(rng() * 38) + 46,
        type: 'KEY_PASS',
        teamId: awayClub.id,
        playerId: topVis.id,
        playerName: topVis.name,
        description: `Umpan kunci membelah pertahanan dari ${topVis.name} (PAS ${topVis.abilities.passing}, VIS ${topVis.abilities.vision}).`,
      });
    }

    const totalPoss = Math.max(1, homePossTicks + awayPossTicks);
    homePossession = clampSim(Math.round((homePossTicks / totalPoss) * 100), 28, 72);
    homePassAccuracy =
      homePassAtt > 0 ? clampSim(Math.round((homePassComp / homePassAtt) * 100), 70, 94) : 81;
    awayPassAccuracy =
      awayPassAtt > 0 ? clampSim(Math.round((awayPassComp / awayPassAtt) * 100), 70, 94) : 80;
  }

  const awayPossession = 100 - homePossession;

  const sentOffIds = new Set<string>();
  const yellowCountInMatch = new Map<string, number>();

  // Sync goal/assist/yellow card/red card/sub appearance tallies cleanly from match events (both Instant & Live 2D)
  for (const ev of events) {
    if (ev.type === 'GOAL') {
      const list = ev.teamId === homeClub.id ? updatedHomePlayers : updatedAwayPlayers;
      const sc = list.find((p) => p.id === ev.playerId);
      if (sc) sc.stats.goals += 1;
      if (ev.secondaryPlayerId) {
        const as = list.find((p) => p.id === ev.secondaryPlayerId);
        if (as) as.stats.assists += 1;
      }
    } else if (ev.type === 'YELLOW') {
      const list = ev.teamId === homeClub.id ? updatedHomePlayers : updatedAwayPlayers;
      const yc = list.find((p) => p.id === ev.playerId);
      if (yc) yc.stats.yellowCards += 1;
      const nextY = (yellowCountInMatch.get(ev.playerId) ?? 0) + 1;
      yellowCountInMatch.set(ev.playerId, nextY);
      if (nextY >= 2) {
        sentOffIds.add(ev.playerId);
      }
    } else if (ev.type === 'RED') {
      sentOffIds.add(ev.playerId);
    } else if (ev.type === 'SUB') {
      if (ev.teamId === homeClub.id) homeSubInIds.add(ev.playerId);
      else if (ev.teamId === awayClub.id) awaySubInIds.add(ev.playerId);
    }
  }

  events.sort((a, b) => a.minute - b.minute);

  const computedRatings: Record<string, number> = {
    ...(overrideScore?.playerRatings || {}),
  };
  const computedPlayerStats: NonNullable<
    LiveMatchOverridePayload['playerStats']
  > = {
    ...(overrideScore?.playerStats || {}),
  };

  // Update per-player match stats (apps, passes, dribbles, tackles, ratings) for starters + substituted-in players
  const updateTeamPlayerStats = (
    starters: Player[],
    allTeamPlayers: Player[],
    subInIds: Set<string>,
    preMatchSuspendedIds: Set<string>,
    goalsFor: number,
    goalsAgainst: number,
    passAcc: number,
    teamDribbles: number,
    possRatio: number,
    teamSaves: number
  ): { passAtt: number; passComp: number } => {
    const participants: Player[] = [...starters];
    for (const pid of subInIds) {
      if (!participants.some((s) => s.id === pid)) {
        const benchRef = allTeamPlayers.find((p) => p.id === pid);
        if (benchRef) participants.push(benchRef);
      }
    }
    const participantIds = new Set(participants.map((p) => p.id));
    let totalPassAtt = 0;
    let totalPassComp = 0;

    participants.forEach((p) => {
      const isSub = subInIds.has(p.id) && !starters.some((s) => s.id === p.id);
      const minScale = isSub ? 0.45 : 1.0;

      p.stats.apps += 1;
      if (p.position === 'GK' && goalsAgainst === 0 && !isSub) {
        p.stats.cleanSheets += 1;
      }

      const goalEvents = events.filter(
        (e) => e.type === 'GOAL' && e.playerId === p.id
      ).length;
      const assistEvents = events.filter(
        (e) => e.type === 'GOAL' && e.secondaryPlayerId === p.id
      ).length;
      const liveTele = overrideScore?.playerStats?.[p.id];

      const possScale = 0.8 + possRatio * 0.42;
      const pAttempts =
        liveTele !== undefined
          ? Math.max(0, liveTele.passesAtt)
          : Math.round(
              (p.abilities.passing * 0.45 +
                (p.position === 'CM' || p.position === 'CDM' || p.position === 'CAM'
                  ? 18
                  : 6)) *
                (0.85 + rng() * 0.3) *
                minScale *
                possScale
            );
      const pCompleted =
        liveTele !== undefined
          ? Math.min(pAttempts, Math.max(0, liveTele.passesComp))
          : Math.min(
              pAttempts,
              Math.round(
                pAttempts * ((passAcc + (p.abilities.passing - 80) * 0.35) / 100)
              )
            );
      p.stats.passesAttempted += pAttempts;
      p.stats.passesCompleted += pCompleted;
      totalPassAtt += pAttempts;
      totalPassComp += pCompleted;

      let pShots = 0;
      let tWon = 0;
      const pSaves =
        liveTele !== undefined
          ? Math.max(0, liveTele.saves)
          : p.position === 'GK'
            ? teamSaves
            : 0;

      if (p.position !== 'GK') {
        const isAttRole = ['ST', 'LW', 'RW', 'CAM'].includes(p.position);
        pShots =
          liveTele !== undefined
            ? Math.max(goalEvents, liveTele.shots)
            : Math.max(
                goalEvents,
                Math.round(
                  ((isAttRole ? 2.1 : 0.7) * (p.abilities.shooting / 82) +
                    rng() * (isAttRole ? 1.6 : 0.8)) *
                    minScale
                )
              );
        const pShotsOT =
          liveTele !== undefined
            ? Math.min(
                pShots,
                Math.max(
                  goalEvents,
                  events.filter(
                    (e) => e.type === 'SHOT_SAVED' && e.secondaryPlayerId === p.id
                  ).length + goalEvents
                )
              )
            : Math.min(
                pShots,
                Math.max(
                  goalEvents,
                  Math.round(pShots * (0.42 + (p.abilities.shooting - 75) * 0.01))
                )
              );
        p.stats.shots += pShots;
        p.stats.shotsOnTarget += pShotsOT;

        const dribbleEventsCount = events.filter(
          (e) => e.type === 'DRIBBLE_RUN' && e.playerId === p.id
        ).length;
        const dAtt = overrideScore
          ? dribbleEventsCount
          : Math.max(
              0,
              Math.round(
                (((p.abilities.dribbling - 65) / 8) * (teamDribbles / 12) +
                  rng() * 2) *
                  minScale
              )
            );
        const dComp = overrideScore
          ? dribbleEventsCount
          : Math.min(
              dAtt,
              Math.round(dAtt * (0.52 + (p.abilities.dribbling - 70) * 0.012))
            );
        p.stats.dribblesAttempted += dAtt;
        p.stats.dribblesCompleted += dComp;

        tWon =
          liveTele !== undefined
            ? Math.max(0, liveTele.tackles)
            : Math.max(
                0,
                Math.round(
                  ((p.abilities.defending - 50) / 14) * (0.7 + rng() * 0.6) * minScale
                )
              );
        p.stats.tacklesWon += tWon;
      }

      // Match rating (5.4 to 10.0)
      const liveRtg = overrideScore?.playerRatings?.[p.id];
      let matchRating =
        typeof liveRtg === 'number' && liveRtg > 0
          ? liveRtg
          : 6.5 +
            (p.overall2015 - 80) * 0.04 +
            goalEvents * 1.1 +
            assistEvents * 0.7 +
            (goalsFor > goalsAgainst ? 0.35 : goalsFor === goalsAgainst ? 0.05 : -0.25) +
            (goalsAgainst === 0 && ['GK', 'CB', 'LB', 'RB'].includes(p.position) && !isSub ? 0.45 : 0) +
            (sentOffIds.has(p.id) ? -0.9 : 0) +
            (rng() - 0.5) * 0.4;

      matchRating = Math.max(5.4, Math.min(10.0, Number(matchRating.toFixed(1))));
      p.stats.ratingSum = Number((p.stats.ratingSum + matchRating).toFixed(2));

      computedRatings[p.id] = matchRating;
      computedPlayerStats[p.id] = {
        goals: liveTele !== undefined ? Math.max(goalEvents, liveTele.goals) : goalEvents,
        assists: liveTele !== undefined ? Math.max(assistEvents, liveTele.assists) : assistEvents,
        shots: pShots,
        passesAtt: pAttempts,
        passesComp: pCompleted,
        tackles: tWon,
        saves: pSaves,
      };

      // Stamina drain & recovery (preserving healthy post-match career recovery)
      const drain = Math.max(2, Math.round((100 - p.abilities.stamina) * 0.18 + 3) * (isSub ? 0.5 : 1));
      p.condition = Math.max(68, Math.min(100, Math.round(p.condition - drain + 4)));

      // Red card issued in this match imposes 1-match suspension for next fixture
      if (sentOffIds.has(p.id)) {
        p.suspendedMatches = Math.max(p.suspendedMatches ?? 0, 1);
      }
    });

    // Rested non-participants recover stamina (+14) and serve any active suspension
    for (const p of allTeamPlayers) {
      if (participantIds.has(p.id)) continue;
      p.condition = Math.min(100, Math.round(p.condition + 14));
      if (preMatchSuspendedIds.has(p.id)) {
        p.suspendedMatches = Math.max(0, (p.suspendedMatches ?? 0) - 1);
      }
    }

    return { passAtt: totalPassAtt, passComp: totalPassComp };
  };

  const homePlayerPasses = updateTeamPlayerStats(
    homeStarters,
    updatedHomePlayers,
    homeSubInIds,
    preMatchHomeSuspendedIds,
    homeGoals,
    awayGoals,
    homePassAccuracy,
    homeDribbles,
    homePossession / 100,
    homeSaves
  );
  const awayPlayerPasses = updateTeamPlayerStats(
    awayStarters,
    updatedAwayPlayers,
    awaySubInIds,
    preMatchAwaySuspendedIds,
    awayGoals,
    homeGoals,
    awayPassAccuracy,
    awayDribbles,
    awayPossession / 100,
    awaySaves
  );

  if (homePassesAttempted === undefined || (!overrideScore && homePassesAttempted <= 0)) {
    homePassesAttempted = homePlayerPasses.passAtt;
    homePassesCompleted = homePlayerPasses.passComp;
    if (homePassesAttempted > 0) {
      homePassAccuracy = clampSim(
        Math.round(((homePassesCompleted ?? 0) / homePassesAttempted) * 100),
        68,
        95
      );
    }
  }
  if (awayPassesAttempted === undefined || (!overrideScore && awayPassesAttempted <= 0)) {
    awayPassesAttempted = awayPlayerPasses.passAtt;
    awayPassesCompleted = awayPlayerPasses.passComp;
    if (awayPassesAttempted > 0) {
      awayPassAccuracy = clampSim(
        Math.round(((awayPassesCompleted ?? 0) / awayPassesAttempted) * 100),
        68,
        95
      );
    }
  }
  if (!overrideScore) {
    homeSaves = Math.max(0, awayShotsOnTarget - awayGoals);
    awaySaves = Math.max(0, homeShotsOnTarget - homeGoals);
    homeBigChances = Math.max(homeGoals, Math.round(homeShotsOnTarget * 0.65));
    awayBigChances = Math.max(awayGoals, Math.round(awayShotsOnTarget * 0.65));
    homeOffsides = Math.max(0, Math.round(homeShots * 0.14));
    awayOffsides = Math.max(0, Math.round(awayShots * 0.14));
    homeYellowCards = events.filter(
      (e) => e.type === 'YELLOW' && e.teamId === homeClub.id
    ).length;
    awayYellowCards = events.filter(
      (e) => e.type === 'YELLOW' && e.teamId === awayClub.id
    ).length;
    homeRedCards = events.filter(
      (e) => e.type === 'RED' && e.teamId === homeClub.id
    ).length;
    awayRedCards = events.filter(
      (e) => e.type === 'RED' && e.teamId === awayClub.id
    ).length;
    homeFouls = Math.max(
      homeYellowCards + homeRedCards + 2,
      Math.round(homeTackles * 0.48)
    );
    awayFouls = Math.max(
      awayYellowCards + awayRedCards + 2,
      Math.round(awayTackles * 0.48)
    );
    homeCorners = Math.max(1, Math.round(homeShots * 0.38));
    awayCorners = Math.max(1, Math.round(awayShots * 0.38));
  }

  // Determine Man of the Match across all active participants (starters + subs), aligned with 2D match ratings
  const allMatchParticipants = [
    ...homeStarters,
    ...updatedHomePlayers.filter((p) => homeSubInIds.has(p.id) && !homeStarterIds.has(p.id)),
    ...awayStarters,
    ...updatedAwayPlayers.filter((p) => awaySubInIds.has(p.id) && !awayStarterIds.has(p.id)),
  ];
  let motm = allMatchParticipants[0];
  let bestMotmRating = -999;
  let bestTieScore = -999;
  for (const p of allMatchParticipants) {
    const rating = computedRatings[p.id] ?? 6.5;
    const gCount = events.filter((e) => e.type === 'GOAL' && e.playerId === p.id).length;
    const aCount = events.filter((e) => e.type === 'GOAL' && e.secondaryPlayerId === p.id).length;
    const tieScore = gCount * 3.5 + aCount * 2.2 + p.overall2015 * 0.05;
    if (
      rating > bestMotmRating ||
      (rating === bestMotmRating && tieScore > bestTieScore)
    ) {
      bestMotmRating = rating;
      bestTieScore = tieScore;
      motm = p;
    }
  }
  if (motm) {
    motm.stats.manOfTheMatch += 1;
  }

  const updatedFixture: Fixture = {
    ...fixture,
    played: true,
    homeGoals,
    awayGoals,
    homeXg: Number(baseHomeXg.toFixed(2)),
    awayXg: Number(baseAwayXg.toFixed(2)),
    homePossession,
    awayPossession,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homePassAccuracy,
    awayPassAccuracy,
    homePassesAttempted,
    homePassesCompleted,
    awayPassesAttempted,
    awayPassesCompleted,
    homeSaves,
    awaySaves,
    homeOffsides,
    awayOffsides,
    homeBigChances,
    awayBigChances,
    homeFouls,
    awayFouls,
    homeCorners,
    awayCorners,
    homeYellowCards,
    awayYellowCards,
    homeRedCards,
    awayRedCards,
    homeDribbles,
    awayDribbles,
    homeTackles,
    awayTackles,
    events,
    motmPlayerId: motm?.id,
    playerRatings: computedRatings,
    playerStats: computedPlayerStats,
  };

  return {
    updatedFixture,
    updatedHomePlayers,
    updatedAwayPlayers,
  };
}

export function calculateStandings(
  clubs: Club[],
  fixtures: Fixture[]
): StandingRow[] {
  const rowsMap = new Map<string, StandingRow>();

  for (const c of clubs) {
    rowsMap.set(c.id, {
      clubId: c.id,
      clubName: c.name,
      shortName: c.shortName,
      primaryColor: c.primaryColor,
      secondaryColor: c.secondaryColor,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
      form: [],
    });
  }

  const playedFixtures = fixtures
    .filter((f) => f.played)
    .sort((a, b) => a.calendarWeek - b.calendarWeek);

  for (const f of playedFixtures) {
    const home = rowsMap.get(f.homeClubId);
    const away = rowsMap.get(f.awayClubId);
    if (!home || !away) continue;

    home.played += 1;
    away.played += 1;
    home.gf += f.homeGoals;
    home.ga += f.awayGoals;
    home.gd = home.gf - home.ga;

    away.gf += f.awayGoals;
    away.ga += f.homeGoals;
    away.gd = away.gf - away.ga;

    if (f.homeGoals > f.awayGoals) {
      home.won += 1;
      home.points += 3;
      home.form = [...home.form.slice(-4), 'W'];
      away.lost += 1;
      away.form = [...away.form.slice(-4), 'L'];
    } else if (f.homeGoals < f.awayGoals) {
      away.won += 1;
      away.points += 3;
      away.form = [...away.form.slice(-4), 'W'];
      home.lost += 1;
      home.form = [...home.form.slice(-4), 'L'];
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
      home.form = [...home.form.slice(-4), 'D'];
      away.form = [...away.form.slice(-4), 'D'];
    }
  }

  return Array.from(rowsMap.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.clubName.localeCompare(b.clubName);
  });
}

// Generate double round-robin fixtures for a 6-team league (10 matchdays) or 4-team UCL group (6 matchdays)
function createRoundRobinPairs(teamIds: string[]): [string, string][][] {
  const list = [...teamIds];
  if (list.length % 2 !== 0) list.push('BYE');
  const n = list.length;
  const half = n / 2;
  const rounds: [string, string][][] = [];

  const rotating = list.slice(1);
  for (let r = 0; r < n - 1; r++) {
    const roundPairs: [string, string][] = [];
    const current = [list[0], ...rotating];
    for (let i = 0; i < half; i++) {
      const t1 = current[i];
      const t2 = current[n - 1 - i];
      if (t1 !== 'BYE' && t2 !== 'BYE') {
        roundPairs.push(r % 2 === 0 ? [t1, t2] : [t2, t1]);
      }
    }
    rounds.push(roundPairs);
    rotating.unshift(rotating.pop()!);
  }

  // Second half (reverse home/away)
  const secondHalf = rounds.map((rnd) =>
    rnd.map(([h, a]) => [a, h] as [string, string])
  );
  return [...rounds, ...secondHalf];
}

export function generateSeasonSchedule(clubs: Club[]): {
  calendar: SeasonCalendarWeek[];
  fixtures: Fixture[];
} {
  // Unified 20-week calendar interleaving 10 League Matchdays + 6 UCL Group Matchdays + UCL R16 + UCL QF + UCL SF + UCL Final
  const calendarPlan: Omit<SeasonCalendarWeek, 'completed'>[] = [
    { week: 1, label: 'Pekan 1 — Liga Domestik MD 1', competitionType: 'LEAGUE', roundNumber: 1 },
    { week: 2, label: 'Pekan 2 — Liga Domestik MD 2', competitionType: 'LEAGUE', roundNumber: 2 },
    { week: 3, label: 'Pekan 3 — Liga Champions Grup MD 1', competitionType: 'UCL_GROUP', roundNumber: 1 },
    { week: 4, label: 'Pekan 4 — Liga Domestik MD 3', competitionType: 'LEAGUE', roundNumber: 3 },
    { week: 5, label: 'Pekan 5 — Liga Champions Grup MD 2', competitionType: 'UCL_GROUP', roundNumber: 2 },
    { week: 6, label: 'Pekan 6 — Liga Domestik MD 4', competitionType: 'LEAGUE', roundNumber: 4 },
    { week: 7, label: 'Pekan 7 — Liga Champions Grup MD 3', competitionType: 'UCL_GROUP', roundNumber: 3 },
    { week: 8, label: 'Pekan 8 — Liga Domestik MD 5', competitionType: 'LEAGUE', roundNumber: 5 },
    { week: 9, label: 'Pekan 9 — Liga Champions Grup MD 4', competitionType: 'UCL_GROUP', roundNumber: 4 },
    { week: 10, label: 'Pekan 10 — Liga Domestik MD 6', competitionType: 'LEAGUE', roundNumber: 6 },
    { week: 11, label: 'Pekan 11 — Liga Champions Grup MD 5', competitionType: 'UCL_GROUP', roundNumber: 5 },
    { week: 12, label: 'Pekan 12 — Liga Domestik MD 7', competitionType: 'LEAGUE', roundNumber: 7 },
    { week: 13, label: 'Pekan 13 — Liga Champions Grup MD 6', competitionType: 'UCL_GROUP', roundNumber: 6 },
    { week: 14, label: 'Pekan 14 — Babak 16 Besar Liga Champions', competitionType: 'UCL_R16', roundNumber: 1 },
    { week: 15, label: 'Pekan 15 — Liga Domestik MD 8', competitionType: 'LEAGUE', roundNumber: 8 },
    { week: 16, label: 'Pekan 16 — Perempat Final Liga Champions', competitionType: 'UCL_QF', roundNumber: 1 },
    { week: 17, label: 'Pekan 17 — Liga Domestik MD 9', competitionType: 'LEAGUE', roundNumber: 9 },
    { week: 18, label: 'Pekan 18 — Semifinal Liga Champions', competitionType: 'UCL_SF', roundNumber: 1 },
    { week: 19, label: 'Pekan 19 — Liga Domestik MD 10 (Final Liga)', competitionType: 'LEAGUE', roundNumber: 10 },
    { week: 20, label: 'Pekan 20 — Final Liga Champions Berlin 2015', competitionType: 'UCL_FINAL', roundNumber: 1 },
  ];

  const calendar: SeasonCalendarWeek[] = calendarPlan.map((c) => ({
    ...c,
    completed: false,
  }));

  const fixtures: Fixture[] = [];

  // 1. Generate 8 Official European Leagues fixtures (10 matchdays each)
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

  for (const leagueId of leagues) {
    const leagueClubIds = clubs
      .filter((c) => c.leagueId === leagueId)
      .map((c) => c.id);
    const rounds = createRoundRobinPairs(leagueClubIds).slice(0, 10); // 10 matchdays per season calendar

    rounds.forEach((pairs, rIdx) => {
      const roundNum = rIdx + 1;
      const calWeek =
        calendar.find(
          (c) => c.competitionType === 'LEAGUE' && c.roundNumber === roundNum
        )?.week || roundNum;

      pairs.forEach(([homeId, awayId], pIdx) => {
        fixtures.push({
          id: `${leagueId}-md${roundNum}-m${pIdx + 1}`,
          calendarWeek: calWeek,
          matchday: roundNum,
          competition: leagueId,
          stageLabel: `Matchday ${roundNum}`,
          homeClubId: homeId,
          awayClubId: awayId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          homeXg: 0,
          awayXg: 0,
          homePossession: 50,
          awayPossession: 50,
          homeShots: 0,
          awayShots: 0,
          homeShotsOnTarget: 0,
          awayShotsOnTarget: 0,
          homePassAccuracy: 85,
          awayPassAccuracy: 85,
          homeDribbles: 0,
          awayDribbles: 0,
          homeTackles: 0,
          awayTackles: 0,
          events: [],
        });
      });
    });
  }

  // 2. Generate UEFA Champions League Group Stage (Groups A, B, C, D, E, F — 24 clubs)
  for (const grp of UCL_GROUPS) {
    const grpClubIds = clubs
      .filter((c) => c.inChampionsLeague && c.uclGroup === grp)
      .map((c) => c.id);
    const rounds = createRoundRobinPairs(grpClubIds); // 6 rounds

    rounds.forEach((pairs, rIdx) => {
      const roundNum = rIdx + 1;
      const calWeek =
        calendar.find(
          (c) => c.competitionType === 'UCL_GROUP' && c.roundNumber === roundNum
        )?.week || roundNum;

      pairs.forEach(([homeId, awayId], pIdx) => {
        fixtures.push({
          id: `UCL-G${grp}-md${roundNum}-m${pIdx + 1}`,
          calendarWeek: calWeek,
          matchday: roundNum,
          competition: 'UCL_GROUP',
          uclGroup: grp,
          stageLabel: `Grup ${grp} · MD ${roundNum}`,
          homeClubId: homeId,
          awayClubId: awayId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          homeXg: 0,
          awayXg: 0,
          homePossession: 50,
          awayPossession: 50,
          homeShots: 0,
          awayShots: 0,
          homeShotsOnTarget: 0,
          awayShotsOnTarget: 0,
          homePassAccuracy: 85,
          awayPassAccuracy: 85,
          homeDribbles: 0,
          awayDribbles: 0,
          homeTackles: 0,
          awayTackles: 0,
          events: [],
        });
      });
    });
  }

  return { calendar, fixtures };
}

// Dynamically seed UCL Round of 16, Quarter-Finals, Semi-Finals, and Final once preceding stage finishes
export function ensureUclKnockoutFixtures(
  clubs: Club[],
  fixtures: Fixture[]
): Fixture[] {
  const nextFixtures = [...fixtures];

  const groupFixtures = nextFixtures.filter((f) => f.competition === 'UCL_GROUP');
  const allGroupsDone =
    groupFixtures.length > 0 && groupFixtures.every((f) => f.played);
  const existingR16 = nextFixtures.filter((f) => f.competition === 'UCL_R16');
  const existingQf = nextFixtures.filter((f) => f.competition === 'UCL_QF');

  if (allGroupsDone && existingR16.length === 0 && existingQf.length === 0) {
    // Top 2 of each of the 6 groups (12 teams) + 4 best 3rd-place teams = 16 Round of 16 teams
    const groupStandings = {} as Record<UclGroupId, StandingRow[]>;
    for (const grp of UCL_GROUPS) {
      groupStandings[grp] = calculateStandings(
        clubs.filter((c) => c.uclGroup === grp),
        groupFixtures.filter((f) => f.uclGroup === grp)
      );
    }

    const thirdPlaced = UCL_GROUPS.map((g) => groupStandings[g]?.[2])
      .filter((r): r is StandingRow => Boolean(r))
      .sort((a, b) => {
        if (b.points !== a.points) return b.points - a.points;
        if (b.gd !== a.gd) return b.gd - a.gd;
        return b.gf - a.gf;
      });

    // If all 6 groups are populated (24 teams), seed 8 Round of 16 ties (16 teams)
    if (thirdPlaced.length >= 4 && groupStandings.D?.[0] && groupStandings.E?.[0] && groupStandings.F?.[0]) {
      const r16Pairs: [string, string][] = [
        [groupStandings.A[0].clubId, thirdPlaced[3].clubId],
        [groupStandings.B[0].clubId, thirdPlaced[2].clubId],
        [groupStandings.C[0].clubId, thirdPlaced[1].clubId],
        [groupStandings.D[0].clubId, thirdPlaced[0].clubId],
        [groupStandings.E[0].clubId, groupStandings.F[1].clubId],
        [groupStandings.F[0].clubId, groupStandings.E[1].clubId],
        [groupStandings.A[1].clubId, groupStandings.C[1].clubId],
        [groupStandings.B[1].clubId, groupStandings.D[1].clubId],
      ];

      r16Pairs.forEach(([homeId, awayId], idx) => {
        nextFixtures.push({
          id: `UCL-R16-${idx + 1}`,
          calendarWeek: 14,
          matchday: 1,
          competition: 'UCL_R16',
          stageLabel: `16 Besar ${idx + 1}`,
          homeClubId: homeId,
          awayClubId: awayId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          homeXg: 0,
          awayXg: 0,
          homePossession: 50,
          awayPossession: 50,
          homeShots: 0,
          awayShots: 0,
          homeShotsOnTarget: 0,
          awayShotsOnTarget: 0,
          homePassAccuracy: 85,
          awayPassAccuracy: 85,
          homeDribbles: 0,
          awayDribbles: 0,
          homeTackles: 0,
          awayTackles: 0,
          events: [],
        });
      });
    }
  }

  const r16Fixtures = nextFixtures.filter((f) => f.competition === 'UCL_R16');
  const allR16Done =
    r16Fixtures.length === 8 && r16Fixtures.every((f) => f.played);

  if (allR16Done && existingQf.length === 0) {
    const r16Winners = r16Fixtures.map((f) =>
      f.homeGoals >= f.awayGoals ? f.homeClubId : f.awayClubId
    );
    const qfPairs: [string, string][] = [
      [r16Winners[0], r16Winners[7]],
      [r16Winners[1], r16Winners[6]],
      [r16Winners[2], r16Winners[5]],
      [r16Winners[3], r16Winners[4]],
    ];

    qfPairs.forEach(([homeId, awayId], idx) => {
      nextFixtures.push({
        id: `UCL-QF-${idx + 1}`,
        calendarWeek: 16,
        matchday: 1,
        competition: 'UCL_QF',
        stageLabel: `Perempat Final ${idx + 1}`,
        homeClubId: homeId,
        awayClubId: awayId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        homeXg: 0,
        awayXg: 0,
        homePossession: 50,
        awayPossession: 50,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homePassAccuracy: 85,
        awayPassAccuracy: 85,
        homeDribbles: 0,
        awayDribbles: 0,
        homeTackles: 0,
        awayTackles: 0,
        events: [],
      });
    });
  }

  const qfFixtures = nextFixtures.filter((f) => f.competition === 'UCL_QF');
  const allQfDone = qfFixtures.length === 4 && qfFixtures.every((f) => f.played);
  const existingSf = nextFixtures.filter((f) => f.competition === 'UCL_SF');

  if (allQfDone && existingSf.length === 0) {
    const winners = qfFixtures.map((f) =>
      f.homeGoals >= f.awayGoals ? f.homeClubId : f.awayClubId
    );
    const sfPairs: [string, string][] = [
      [winners[0], winners[1]],
      [winners[2], winners[3]],
    ];
    sfPairs.forEach(([homeId, awayId], idx) => {
      nextFixtures.push({
        id: `UCL-SF-${idx + 1}`,
        calendarWeek: 18,
        matchday: 1,
        competition: 'UCL_SF',
        stageLabel: `Semifinal ${idx + 1}`,
        homeClubId: homeId,
        awayClubId: awayId,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        homeXg: 0,
        awayXg: 0,
        homePossession: 50,
        awayPossession: 50,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homePassAccuracy: 85,
        awayPassAccuracy: 85,
        homeDribbles: 0,
        awayDribbles: 0,
        homeTackles: 0,
        awayTackles: 0,
        events: [],
      });
    });
  }

  const sfFixtures = nextFixtures.filter((f) => f.competition === 'UCL_SF');
  const allSfDone = sfFixtures.length === 2 && sfFixtures.every((f) => f.played);
  const existingFinal = nextFixtures.filter((f) => f.competition === 'UCL_FINAL');

  if (allSfDone && existingFinal.length === 0) {
    const finalists = sfFixtures.map((f) =>
      f.homeGoals >= f.awayGoals ? f.homeClubId : f.awayClubId
    );
    nextFixtures.push({
      id: 'UCL-FINAL-2015',
      calendarWeek: 20,
      matchday: 1,
      competition: 'UCL_FINAL',
      stageLabel: 'Final Liga Champions — Olympiastadion Berlin',
      homeClubId: finalists[0],
      awayClubId: finalists[1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      homeXg: 0,
      awayXg: 0,
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePassAccuracy: 85,
      awayPassAccuracy: 85,
      homeDribbles: 0,
      awayDribbles: 0,
      homeTackles: 0,
      awayTackles: 0,
      events: [],
    });
  }

  return nextFixtures;
}

export interface UclSeedingPot {
  pot: 1 | 2 | 3 | 4;
  label: string;
  clubs: Club[];
}

export interface UclDrawStep {
  stepNumber: number;
  pot: 1 | 2 | 3 | 4;
  club: Club;
  group: UclGroupId;
}

/**
 * Splits the 24 UEFA Champions League clubs into 4 Official Seeding Pots (6 clubs per pot)
 * ordered by 2014/15 UEFA club coefficient (reputation2015 + squad overall).
 */
export function getUclSeedingPots(clubs: Club[]): UclSeedingPot[] {
  const uclClubs = [...clubs.filter((c) => c.inChampionsLeague)].sort(
    (a, b) =>
      b.reputation2015 - a.reputation2015 ||
      calculateTeamStrength(b).overall - calculateTeamStrength(a).overall ||
      a.name.localeCompare(b.name)
  );

  return [
    {
      pot: 1,
      label: 'Pot 1 — Unggulan Utama & Juara Bertahan',
      clubs: uclClubs.slice(0, 6),
    },
    {
      pot: 2,
      label: 'Pot 2 — Koefisien Elite Eropa',
      clubs: uclClubs.slice(6, 12),
    },
    {
      pot: 3,
      label: 'Pot 3 — Kontender Kontinental',
      clubs: uclClubs.slice(12, 18),
    },
    {
      pot: 4,
      label: 'Pot 4 — Penantang Liga Champions',
      clubs: uclClubs.slice(18, 24),
    },
  ];
}

/**
 * Performs an official UEFA Champions League Group Stage Draw across Groups A–F (4 pots × 6 groups = 24 clubs)
 * with country/league protection so clubs from the same country are placed in different groups whenever possible.
 * Returns the full 24-step draw sequence for ball-by-ball animation as well as the updated clubs.
 */
export function performUclGroupDraw(
  clubs: Club[],
  seed: number = Date.now()
): {
  updatedClubs: Club[];
  drawSteps: UclDrawStep[];
  groups: Record<UclGroupId, Club[]>;
} {
  const rng = createSeededRng(seed);
  const pots = getUclSeedingPots(clubs);
  const groups: Record<UclGroupId, Club[]> = {
    A: [],
    B: [],
    C: [],
    D: [],
    E: [],
    F: [],
  };
  const drawSteps: UclDrawStep[] = [];
  let stepCounter = 1;

  for (const potObj of pots) {
    // Shuffle clubs in this pot
    const shuffledClubs = [...potObj.clubs];
    for (let i = shuffledClubs.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffledClubs[i], shuffledClubs[j]] = [
        shuffledClubs[j],
        shuffledClubs[i],
      ];
    }

    const availableGroups = [...UCL_GROUPS];

    for (const club of shuffledClubs) {
      // Prefer groups that don't yet have a club from the same country
      const validGroups = availableGroups.filter(
        (g) => !groups[g].some((c) => c.country === club.country)
      );
      const pool = validGroups.length > 0 ? validGroups : availableGroups;
      const chosenGroup = pool[Math.floor(rng() * pool.length)];

      const idx = availableGroups.indexOf(chosenGroup);
      if (idx !== -1) availableGroups.splice(idx, 1);

      groups[chosenGroup].push(club);
      drawSteps.push({
        stepNumber: stepCounter++,
        pot: potObj.pot,
        club,
        group: chosenGroup,
      });
    }
  }

  const clubGroupLookup = new Map<string, UclGroupId>();
  for (const grp of UCL_GROUPS) {
    for (const c of groups[grp]) {
      clubGroupLookup.set(c.id, grp);
    }
  }

  const updatedClubs = clubs.map((c) => {
    const newGrp = clubGroupLookup.get(c.id);
    if (newGrp) {
      return { ...c, inChampionsLeague: true, uclGroup: newGrp };
    }
    return c;
  });

  return { updatedClubs, drawSteps, groups };
}

/**
 * Rebuilds the 72 UEFA Champions League Group Stage fixtures (MD 1–6 across Groups A–F)
 * after a new UCL Group Stage Draw is applied.
 */
export function rebuildUclGroupFixtures(
  clubs: Club[],
  existingFixtures: Fixture[],
  calendar: SeasonCalendarWeek[]
): Fixture[] {
  const nonUclFixtures = existingFixtures.filter(
    (f) => !f.competition.startsWith('UCL_')
  );
  const newUclGroupFixtures: Fixture[] = [];

  for (const grp of UCL_GROUPS) {
    const grpClubIds = clubs
      .filter((c) => c.inChampionsLeague && c.uclGroup === grp)
      .map((c) => c.id);
    const rounds = createRoundRobinPairs(grpClubIds);

    rounds.forEach((pairs, rIdx) => {
      const roundNum = rIdx + 1;
      const calWeek =
        calendar.find(
          (c) => c.competitionType === 'UCL_GROUP' && c.roundNumber === roundNum
        )?.week || roundNum * 2 + 1;

      pairs.forEach(([homeId, awayId], pIdx) => {
        newUclGroupFixtures.push({
          id: `UCL-G${grp}-md${roundNum}-m${pIdx + 1}`,
          calendarWeek: calWeek,
          matchday: roundNum,
          competition: 'UCL_GROUP',
          uclGroup: grp,
          stageLabel: `Grup ${grp} · MD ${roundNum}`,
          homeClubId: homeId,
          awayClubId: awayId,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          homeXg: 0,
          awayXg: 0,
          homePossession: 50,
          awayPossession: 50,
          homeShots: 0,
          awayShots: 0,
          homeShotsOnTarget: 0,
          awayShotsOnTarget: 0,
          homePassAccuracy: 85,
          awayPassAccuracy: 85,
          homeDribbles: 0,
          awayDribbles: 0,
          homeTackles: 0,
          awayTackles: 0,
          events: [],
        });
      });
    });
  }

  return [...nonUclFixtures, ...newUclGroupFixtures];
}

/**
 * Performs an official randomized UEFA Champions League Knockout Draw for R16, QF, or SF
 * (only redraws if that knockout stage's matches have not yet been played).
 */
export function performUclKnockoutDraw(
  clubs: Club[],
  fixtures: Fixture[],
  stage: 'UCL_R16' | 'UCL_QF' | 'UCL_SF',
  seed: number = Date.now()
): Fixture[] {
  const rng = createSeededRng(seed);
  const stageFixtures = fixtures.filter((f) => f.competition === stage);
  if (stageFixtures.some((f) => f.played)) {
    return fixtures;
  }

  // Collect all club IDs currently qualified for this stage
  let teamPool: string[] = [];
  if (stageFixtures.length > 0) {
    teamPool = stageFixtures.flatMap((f) => [f.homeClubId, f.awayClubId]);
  } else {
    const synced = ensureUclKnockoutFixtures(clubs, fixtures);
    const autoStage = synced.filter((f) => f.competition === stage);
    if (autoStage.length === 0) return fixtures;
    teamPool = autoStage.flatMap((f) => [f.homeClubId, f.awayClubId]);
  }

  // Shuffle team pool with Fisher-Yates
  const shuffled = [...teamPool];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  const calWeek = stage === 'UCL_R16' ? 14 : stage === 'UCL_QF' ? 16 : 18;
  const labelPrefix =
    stage === 'UCL_R16'
      ? '16 Besar'
      : stage === 'UCL_QF'
      ? 'Perempat Final'
      : 'Semifinal';
  const idPrefix =
    stage === 'UCL_R16' ? 'UCL-R16' : stage === 'UCL_QF' ? 'UCL-QF' : 'UCL-SF';

  const newStageFixtures: Fixture[] = [];
  for (let i = 0; i < shuffled.length; i += 2) {
    const idx = i / 2 + 1;
    newStageFixtures.push({
      id: `${idPrefix}-${idx}`,
      calendarWeek: calWeek,
      matchday: 1,
      competition: stage,
      stageLabel: `${labelPrefix} ${idx}`,
      homeClubId: shuffled[i],
      awayClubId: shuffled[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      homeXg: 0,
      awayXg: 0,
      homePossession: 50,
      awayPossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homePassAccuracy: 85,
      awayPassAccuracy: 85,
      homeDribbles: 0,
      awayDribbles: 0,
      homeTackles: 0,
      awayTackles: 0,
      events: [],
    });
  }

  const remaining = fixtures.filter((f) => f.competition !== stage);
  return [...remaining, ...newStageFixtures];
}

export interface FlightSample25D {
  x: number;
  y: number;
  z: number;
  tangentAngle: number;
  bounced: boolean;
}

/**
 * Evaluates a 2.5D Quadratic Bézier ball trajectory with perpendicular Magnus curve
 * and optional multi-bounce grass physics on the final 25% of flight.
 */
export function evaluateMagnusBezierFlight(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  progress: number,
  curveMagnitude: number,
  peakZ: number,
  multiBounce: boolean
): FlightSample25D {
  const t = Math.max(0, Math.min(1, progress));
  // Smooth ease-out horizontal travel
  const u = 1 - Math.pow(1 - t, 1.32);

  const dx = toX - fromX;
  const dy = toY - fromY;
  const dist = Math.hypot(dx, dy) || 0.0001;
  // Perpendicular normal vector (-dy, dx) for true 2D lateral Magnus swerve
  const nx = -dy / dist;
  const ny = dx / dist;

  const ctrlX = (fromX + toX) * 0.5 + nx * curveMagnitude;
  const ctrlY = (fromY + toY) * 0.5 + ny * curveMagnitude;

  const oneMinusU = 1 - u;
  const x =
    oneMinusU * oneMinusU * fromX +
    2 * oneMinusU * u * ctrlX +
    u * u * toX;
  const y =
    oneMinusU * oneMinusU * fromY +
    2 * oneMinusU * u * ctrlY +
    u * u * toY;

  // Derivative for tangent angle
  const tx = 2 * oneMinusU * (ctrlX - fromX) + 2 * u * (toX - ctrlX);
  const ty = 2 * oneMinusU * (ctrlY - fromY) + 2 * u * (toY - ctrlY);
  const tangentAngle = Math.atan2(ty, tx);

  let z = 0;
  let bounced = false;
  if (!multiBounce || peakZ <= 0.06) {
    z = Math.sin(t * Math.PI) * peakZ;
  } else {
    // Primary flight arc (0..0.74), 1st grass bounce (0.74..0.90), 2nd grass bounce (0.90..1.0)
    if (t < 0.74) {
      const localT = t / 0.74;
      z = Math.sin(localT * Math.PI) * peakZ;
    } else if (t < 0.9) {
      const localT = (t - 0.74) / 0.16;
      z = Math.sin(localT * Math.PI) * (peakZ * 0.34);
      bounced = localT < 0.25;
    } else {
      const localT = (t - 0.9) / 0.1;
      z = Math.sin(localT * Math.PI) * (peakZ * 0.12);
      bounced = localT < 0.3;
    }
  }

  return { x, y, z: Math.max(0, z), tangentAngle, bounced };
}

/**
 * Calculates open-space Lead Pass / Through-Ball coordinates ahead of the receiver's velocity vector.
 */
export function computeLeadPassTarget(
  receiverX: number,
  receiverY: number,
  receiverVx: number,
  receiverVy: number,
  attackDir: 1 | -1,
  visionAbility: number,
  isThroughBall: boolean
): { x: number; y: number; isLeadSpace: boolean } {
  const visionFactor = 0.75 + Math.max(0, visionAbility - 70) / 100;
  const velLeadTime = isThroughBall ? 0.36 * visionFactor : 0.22 * visionFactor;
  const openSpacePush = isThroughBall ? attackDir * 0.055 * visionFactor : attackDir * 0.018;

  const rawX = receiverX + receiverVx * velLeadTime + openSpacePush;
  const rawY = receiverY + receiverVy * velLeadTime;

  const x = Math.max(0.055, Math.min(0.945, rawX));
  const y = Math.max(0.075, Math.min(0.925, rawY));
  const isLeadSpace = Math.hypot(x - receiverX, y - receiverY) > 0.022;

  return { x, y, isLeadSpace };
}

export type SetPieceKind =
  | 'CORNER'
  | 'FREE_KICK'
  | 'PENALTY'
  | 'OFFSIDE'
  | 'THROW_IN'
  | 'GOAL_KICK';

/**
 * Evaluates official football offside law when a forward pass is released.
 * An attacker is offside if they are in the opponent half, ahead of the ball,
 * and closer to the opponent goal line than the second-to-last defender (usually last outfielder).
 */
export function evaluatePassOffside(params: {
  targetX: number;
  attackingTeam: 'HOME' | 'AWAY';
  defenderPositionsX: number[];
  ballX: number;
}): { isOffside: boolean; offsideLineX: number } {
  const { targetX, attackingTeam, defenderPositionsX, ballX } = params;
  if (attackingTeam === 'HOME') {
    const sortedDesc = [...defenderPositionsX].sort((a, b) => b - a);
    const secondLastDef = sortedDesc[1] ?? sortedDesc[0] ?? 0.85;
    const offsideLineX = Math.max(0.5, secondLastDef);
    const inOppHalf = targetX > 0.515;
    const aheadOfBall = targetX > ballX + 0.015;
    return {
      isOffside: inOppHalf && aheadOfBall && targetX > offsideLineX + 0.012,
      offsideLineX,
    };
  } else {
    const sortedAsc = [...defenderPositionsX].sort((a, b) => a - b);
    const secondLastDef = sortedAsc[1] ?? sortedAsc[0] ?? 0.15;
    const offsideLineX = Math.min(0.5, secondLastDef);
    const inOppHalf = targetX < 0.485;
    const aheadOfBall = targetX < ballX - 0.015;
    return {
      isOffside: inOppHalf && aheadOfBall && targetX < offsideLineX - 0.012,
      offsideLineX,
    };
  }
}

/**
 * Computes tactical formation coordinates for all 11 slots of Home and Away teams
 * during Corner Kicks, Free Kicks (with 4-man defensive wall), Penalties, Goal Kicks,
 * Throw-Ins, and Offside Indirect Free Kicks.
 */
export function computeSetPiecePositions(
  kind: SetPieceKind,
  attackingTeam: 'HOME' | 'AWAY',
  ballX: number,
  ballY: number
): {
  homeSlots: { x: number; y: number }[];
  awaySlots: { x: number; y: number }[];
  kickerSlotIndex: number;
} {
  const isHomeAtt = attackingTeam === 'HOME';
  const goalX = isHomeAtt ? 0.965 : 0.035;
  const defGoalX = isHomeAtt ? 0.035 : 0.965;
  const attDir = isHomeAtt ? 1 : -1;

  const attCoords: { x: number; y: number }[] = new Array(11);
  const defCoords: { x: number; y: number }[] = new Array(11);

  if (kind === 'GOAL_KICK') {
    const kickerSlot = 0; // Goalkeeper takes Goal Kick from 6-yard box
    attCoords[0] = { x: defGoalX + attDir * 0.022, y: 0.48 };
    attCoords[1] = { x: defGoalX + attDir * 0.16, y: 0.22 };
    attCoords[2] = { x: defGoalX + attDir * 0.12, y: 0.39 };
    attCoords[3] = { x: defGoalX + attDir * 0.12, y: 0.61 };
    attCoords[4] = { x: defGoalX + attDir * 0.16, y: 0.78 };
    attCoords[5] = { x: defGoalX + attDir * 0.29, y: 0.44 };
    attCoords[6] = { x: defGoalX + attDir * 0.34, y: 0.56 };
    attCoords[7] = { x: 0.5 - attDir * 0.04, y: 0.24 };
    attCoords[8] = { x: 0.5 + attDir * 0.02, y: 0.5 };
    attCoords[9] = { x: 0.5 + attDir * 0.11, y: 0.48 };
    attCoords[10] = { x: 0.5 - attDir * 0.04, y: 0.76 };

    // Defending team stands outside the 18-yard penalty area waiting for the long kick
    defCoords[0] = { x: goalX - attDir * 0.015, y: 0.5 };
    defCoords[1] = { x: goalX - attDir * 0.26, y: 0.2 };
    defCoords[2] = { x: goalX - attDir * 0.24, y: 0.4 };
    defCoords[3] = { x: goalX - attDir * 0.24, y: 0.6 };
    defCoords[4] = { x: goalX - attDir * 0.26, y: 0.8 };
    defCoords[5] = { x: 0.5 + attDir * 0.08, y: 0.35 };
    defCoords[6] = { x: 0.5 + attDir * 0.06, y: 0.52 };
    defCoords[7] = { x: 0.5 + attDir * 0.08, y: 0.7 };
    defCoords[8] = { x: defGoalX + attDir * 0.36, y: 0.42 };
    defCoords[9] = { x: defGoalX + attDir * 0.28, y: 0.5 };
    defCoords[10] = { x: defGoalX + attDir * 0.36, y: 0.6 };

    return {
      homeSlots: isHomeAtt ? attCoords : defCoords,
      awaySlots: isHomeAtt ? defCoords : attCoords,
      kickerSlotIndex: kickerSlot,
    };
  }

  if (kind === 'THROW_IN') {
    const isTop = ballY < 0.5;
    const clampedX = Math.max(0.12, Math.min(0.88, ballX));
    const kickerSlot = isTop ? 4 : 1; // Nearest fullback takes the throw-in
    const edgeY = isTop ? 0.02 : 0.98;
    const nearInY = isTop ? 0.11 : 0.89;
    const midInY = isTop ? 0.19 : 0.81;

    attCoords[0] = { x: defGoalX + attDir * 0.025, y: 0.5 };
    attCoords[1] = { x: Math.max(0.15, Math.min(0.85, clampedX - attDir * 0.12)), y: 0.72 };
    attCoords[4] = { x: Math.max(0.15, Math.min(0.85, clampedX - attDir * 0.12)), y: 0.28 };
    attCoords[kickerSlot] = { x: clampedX, y: edgeY };
    attCoords[2] = { x: Math.max(0.12, Math.min(0.88, clampedX - attDir * 0.14)), y: 0.42 };
    attCoords[3] = { x: Math.max(0.12, Math.min(0.88, clampedX - attDir * 0.14)), y: 0.58 };
    // Two teammates come short along the flank for the throw-in
    attCoords[6] = { x: Math.max(0.08, Math.min(0.92, clampedX + attDir * 0.05)), y: nearInY };
    attCoords[8] = { x: Math.max(0.08, Math.min(0.92, clampedX - attDir * 0.06)), y: midInY };
    attCoords[5] = { x: Math.max(0.12, Math.min(0.88, clampedX)), y: 0.45 };
    attCoords[7] = { x: Math.max(0.1, Math.min(0.9, clampedX + attDir * 0.11)), y: nearInY + (isTop ? 0.06 : -0.06) };
    attCoords[9] = { x: Math.max(0.1, Math.min(0.9, clampedX + attDir * 0.14)), y: isTop ? 0.26 : 0.74 };
    attCoords[10] = { x: Math.max(0.12, Math.min(0.88, clampedX + attDir * 0.06)), y: 0.62 };

    // Defending team tracks the touchline zone tightly
    defCoords[0] = { x: goalX - attDir * 0.02, y: 0.5 };
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach((slotIdx, i) => {
      defCoords[slotIdx] = {
        x: Math.max(0.08, Math.min(0.92, clampedX + attDir * (0.04 + (i % 3) * 0.065))),
        y: isTop
          ? Math.min(0.85, 0.14 + (i % 5) * 0.12)
          : Math.max(0.15, 0.86 - (i % 5) * 0.12),
      };
    });

    return {
      homeSlots: isHomeAtt ? attCoords : defCoords,
      awaySlots: isHomeAtt ? defCoords : attCoords,
      kickerSlotIndex: kickerSlot,
    };
  }

  if (kind === 'OFFSIDE') {
    const kickerSlot = 2; // Center-back restarts play with indirect free kick
    const restartX = Math.max(0.1, Math.min(0.9, ballX));
    const restartY = Math.max(0.14, Math.min(0.86, ballY));
    attCoords[0] = { x: defGoalX + attDir * 0.025, y: 0.5 };
    attCoords[kickerSlot] = { x: restartX - attDir * 0.015, y: restartY };
    attCoords[1] = { x: Math.max(0.08, Math.min(0.92, restartX - attDir * 0.05)), y: 0.2 };
    attCoords[3] = { x: Math.max(0.08, Math.min(0.92, restartX - attDir * 0.03)), y: 0.64 };
    attCoords[4] = { x: Math.max(0.08, Math.min(0.92, restartX - attDir * 0.05)), y: 0.8 };
    attCoords[5] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.12)), y: 0.36 };
    attCoords[6] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.14)), y: 0.52 };
    attCoords[7] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.22)), y: 0.22 };
    attCoords[8] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.2)), y: 0.65 };
    attCoords[9] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.28)), y: 0.48 };
    attCoords[10] = { x: Math.max(0.12, Math.min(0.88, restartX + attDir * 0.22)), y: 0.78 };

    // Team that committed offside retreats 10+ yards back toward their half
    defCoords[0] = { x: goalX - attDir * 0.02, y: 0.5 };
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach((slotIdx, i) => {
      defCoords[slotIdx] = {
        x: Math.max(0.1, Math.min(0.9, restartX + attDir * (0.11 + (i % 3) * 0.08))),
        y: 0.18 + (i % 5) * 0.16,
      };
    });

    return {
      homeSlots: isHomeAtt ? attCoords : defCoords,
      awaySlots: isHomeAtt ? defCoords : attCoords,
      kickerSlotIndex: kickerSlot,
    };
  }

  if (kind === 'CORNER') {
    const isTopCorner = ballY < 0.5;
    const kickerSlot = 7; // RW/CAM takes corner
    attCoords[0] = { x: defGoalX + attDir * 0.02, y: 0.5 }; // GK
    // 2 Fullbacks stay back near halfway line against counter-attacks
    attCoords[1] = { x: 0.5 - attDir * 0.06, y: 0.34 };
    attCoords[4] = { x: 0.5 - attDir * 0.06, y: 0.66 };
    // Kicker at the corner quadrant
    attCoords[kickerSlot] = {
      x: ballX - attDir * 0.008,
      y: isTopCorner ? 0.025 : 0.975,
    };
    // Short corner / edge of box option
    attCoords[6] = {
      x: goalX - attDir * 0.16,
      y: isTopCorner ? 0.24 : 0.76,
    };
    attCoords[5] = { x: goalX - attDir * 0.19, y: 0.5 };
    // 5 Aerial targets crowded in the 6-yard & penalty box
    const boxTargets = [
      { x: goalX - attDir * 0.055, y: 0.43 }, // Near post
      { x: goalX - attDir * 0.065, y: 0.5 }, // Central 6-yard
      { x: goalX - attDir * 0.06, y: 0.57 }, // Far post
      { x: goalX - attDir * 0.1, y: 0.46 }, // Penalty spot run
      { x: goalX - attDir * 0.105, y: 0.55 }, // Back post lurker
    ];
    const attBoxIndices = [2, 3, 8, 9, 10];
    attBoxIndices.forEach((slotIdx, i) => {
      attCoords[slotIdx] = boxTargets[i];
    });

    // Defending team: GK on line, 2 posts, 6 markers in box, 2 counter outlets
    defCoords[0] = { x: goalX - attDir * 0.012, y: 0.5 };
    defCoords[1] = { x: goalX - attDir * 0.018, y: 0.44 }; // Near post guard
    defCoords[4] = { x: goalX - attDir * 0.045, y: isTopCorner ? 0.3 : 0.7 };
    defCoords[2] = { x: goalX - attDir * 0.05, y: 0.47 };
    defCoords[3] = { x: goalX - attDir * 0.05, y: 0.53 };
    defCoords[5] = { x: goalX - attDir * 0.085, y: 0.45 };
    defCoords[6] = { x: goalX - attDir * 0.085, y: 0.54 };
    defCoords[7] = { x: goalX - attDir * 0.13, y: isTopCorner ? 0.36 : 0.64 };
    defCoords[8] = { x: goalX - attDir * 0.14, y: 0.5 };
    defCoords[9] = { x: 0.5 - attDir * 0.02, y: 0.48 }; // Counter striker
    defCoords[10] = { x: goalX - attDir * 0.22, y: isTopCorner ? 0.62 : 0.38 };

    return {
      homeSlots: isHomeAtt ? attCoords : defCoords,
      awaySlots: isHomeAtt ? defCoords : attCoords,
      kickerSlotIndex: kickerSlot,
    };
  }

  if (kind === 'FREE_KICK') {
    const kickerSlot = 10; // Star forward / free-kick specialist
    attCoords[0] = { x: defGoalX + attDir * 0.02, y: 0.5 };
    attCoords[1] = { x: 0.5 - attDir * 0.08, y: 0.32 };
    attCoords[4] = { x: 0.5 - attDir * 0.08, y: 0.68 };
    // Kicker behind ball
    attCoords[kickerSlot] = {
      x: ballX - attDir * 0.026,
      y: ballY + (ballY > 0.5 ? 0.018 : -0.018),
    };
    // Second decoy kicker beside the ball
    attCoords[7] = {
      x: ballX - attDir * 0.018,
      y: ballY + (ballY > 0.5 ? -0.025 : 0.025),
    };
    // Attacking line poised on the edge of the penalty area (18-yard line)
    const lineX = goalX - attDir * 0.145;
    const runnerSlots = [2, 3, 5, 6, 8, 9];
    runnerSlots.forEach((slotIdx, i) => {
      attCoords[slotIdx] = {
        x: lineX - (i % 2) * attDir * 0.02,
        y: 0.33 + i * 0.068,
      };
    });

    // Defending team: GK + 4-man Defensive Wall (Pagar Betis) 9.15m from ball toward goal!
    defCoords[0] = { x: goalX - attDir * 0.012, y: 0.5 };
    const toGoalDx = goalX - ballX;
    const toGoalDy = 0.5 - ballY;
    const toGoalDist = Math.hypot(toGoalDx, toGoalDy) || 1;
    const ux = toGoalDx / toGoalDist;
    const uy = toGoalDy / toGoalDist;
    // Perpendicular vector for spacing the 4-man wall tightly shoulder-to-shoulder
    const wx = -uy;
    const wy = ux;
    const wallCenterX = ballX + ux * 0.088;
    const wallCenterY = ballY + uy * 0.088;
    const wallIndices = [5, 6, 7, 8];
    wallIndices.forEach((slotIdx, i) => {
      const offset = (i - 1.5) * 0.022;
      defCoords[slotIdx] = {
        x: wallCenterX + wx * offset,
        y: wallCenterY + wy * offset,
      };
    });
    // Remaining defenders mark the 18-yard line
    const defLineX = goalX - attDir * 0.12;
    [1, 2, 3, 4, 9, 10].forEach((slotIdx, i) => {
      defCoords[slotIdx] = {
        x: slotIdx === 9 ? 0.5 : defLineX,
        y: slotIdx === 9 ? 0.5 : 0.34 + i * 0.065,
      };
    });

    return {
      homeSlots: isHomeAtt ? attCoords : defCoords,
      awaySlots: isHomeAtt ? defCoords : attCoords,
      kickerSlotIndex: kickerSlot,
    };
  }

  // PENALTY KICK
  const kickerSlot = 9; // Main Striker (#9)
  attCoords[0] = { x: defGoalX + attDir * 0.02, y: 0.5 };
  attCoords[kickerSlot] = { x: ballX - attDir * 0.032, y: 0.505 };
  // All other 9 attackers stand outside the 18-yard box & D-arc
  const outsideX = goalX - attDir * 0.175;
  [1, 2, 3, 4, 5, 6, 7, 8, 10].forEach((slotIdx, i) => {
    attCoords[slotIdx] = {
      x: outsideX - (i % 2) * attDir * 0.035,
      y: 0.22 + i * 0.07,
    };
  });

  // Defending GK on the goal line; all 10 defenders outside the box
  defCoords[0] = { x: goalX - attDir * 0.008, y: 0.5 };
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].forEach((slotIdx, i) => {
    defCoords[slotIdx] = {
      x: outsideX - attDir * 0.015 - (i % 2) * attDir * 0.03,
      y: 0.2 + i * 0.065,
    };
  });

  return {
    homeSlots: isHomeAtt ? attCoords : defCoords,
    awaySlots: isHomeAtt ? defCoords : attCoords,
    kickerSlotIndex: kickerSlot,
  };
}

export type AerialActionKind =
  | 'NONE'
  | 'HEADER'
  | 'VOLLEY'
  | 'CLEARANCE'
  | 'GK_DIVE';

/**
 * Evaluates whether a ball carrier on the wide wing should whip an aerial Flank Cross
 * into the penalty area and computes the optimal target coordinates, curve, and loft.
 */
export function evaluateFlankCrossOpportunity(
  carrierX: number,
  carrierY: number,
  isHome: boolean,
  passingAbility: number,
  visionAbility: number,
  targetStrikerX: number,
  targetStrikerY: number
): {
  shouldCross: boolean;
  targetX: number;
  targetY: number;
  curveMag: number;
  peakZ: number;
} {
  const inAttackingThird = isHome ? carrierX > 0.66 : carrierX < 0.34;
  const onWideFlank = carrierY < 0.29 || carrierY > 0.71;

  if (!inAttackingThird || !onWideFlank) {
    return {
      shouldCross: false,
      targetX: targetStrikerX,
      targetY: targetStrikerY,
      curveMag: 0,
      peakZ: 0.1,
    };
  }

  const attackDir = isHome ? 1 : -1;
  const skillFactor = (passingAbility * 0.6 + visionAbility * 0.4) / 100;
  // Aim into the prime heading/volley corridor (penalty spot to 6-yard line)
  const idealBoxX = isHome ? 0.885 : 0.115;
  const targetX = Math.max(
    0.06,
    Math.min(0.94, targetStrikerX * 0.35 + idealBoxX * 0.65 + attackDir * 0.015)
  );
  // Aim slightly toward central/far-post corridor
  const farPostBias = carrierY < 0.5 ? 0.54 : 0.46;
  const targetY = Math.max(
    0.34,
    Math.min(0.66, targetStrikerY * 0.5 + farPostBias * 0.5)
  );

  // In-swinging or out-swinging Magnus whip
  const flankSign = carrierY < 0.5 ? 1 : -1;
  const curveMag = flankSign * attackDir * (0.055 + skillFactor * 0.03);
  const peakZ = 0.46 + skillFactor * 0.1;

  return {
    shouldCross: true,
    targetX,
    targetY,
    curveMag,
    peakZ,
  };
}

/**
 * Resolves an aerial duel in the penalty box between an attacking target and a marking defender,
 * deciding between a Power/Diving Header, a First-Time Volley, or a Defender Clearing Header.
 */
export function resolveAerialDuelOutcome(
  attackerPhysical: number,
  attackerShooting: number,
  attackerDribbling: number,
  defenderPhysical: number,
  defenderDefending: number,
  ballHeightZ: number,
  randomRoll: number
): {
  winner: 'ATTACKER' | 'DEFENDER';
  finishType: 'HEADER' | 'VOLLEY' | 'CLEARANCE';
  attackerJumpZ: number;
  defenderJumpZ: number;
  shotPowerBoost: number;
} {
  const attAerialScore =
    attackerPhysical * 0.52 +
    attackerShooting * 0.33 +
    attackerDribbling * 0.15 +
    (randomRoll - 0.42) * 28;
  const defAerialScore =
    defenderPhysical * 0.5 + defenderDefending * 0.5;

  const attackerJumpZ =
    0.26 + Math.min(0.22, Math.max(0.05, (attackerPhysical - 60) * 0.0045));
  const defenderJumpZ =
    0.24 + Math.min(0.2, Math.max(0.05, (defenderPhysical - 60) * 0.0042));

  if (attAerialScore >= defAerialScore) {
    // High ball -> Power/Diving Header; dropping/mid-height ball with high technique -> First-Time Volley
    const prefersVolley =
      ballHeightZ < 0.28 ||
      (attackerDribbling >= 84 && randomRoll > 0.58);
    const finishType = prefersVolley ? 'VOLLEY' : 'HEADER';
    return {
      winner: 'ATTACKER',
      finishType,
      attackerJumpZ: finishType === 'HEADER' ? attackerJumpZ : attackerJumpZ * 0.82,
      defenderJumpZ: defenderJumpZ * 0.85,
      shotPowerBoost: finishType === 'VOLLEY' ? 1.22 : 1.12,
    };
  }

  return {
    winner: 'DEFENDER',
    finishType: 'CLEARANCE',
    attackerJumpZ: attackerJumpZ * 0.8,
    defenderJumpZ,
    shotPowerBoost: 1.0,
  };
}

/**
 * Parses a hex color string (#RRGGBB or #RGB) into RGB 0..255 components.
 */
export function parseHexColorToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = (hex || '#000000').replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16) || 0;
    const g = parseInt(clean[1] + clean[1], 16) || 0;
    const b = parseInt(clean[2] + clean[2], 16) || 0;
    return { r, g, b };
  }
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return { r, g, b };
}

/**
 * Detects whether two kit colors clash visually on the 2D pitch (Euclidean RGB distance < 105).
 */
export function areKitColorsClashing(hexA: string, hexB: string): boolean {
  const a = parseHexColorToRgb(hexA);
  const b = parseHexColorToRgb(hexB);
  const dist = Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);
  return dist < 105;
}

/**
 * Resolves the Away team's display kit colors on the 2D pitch, automatically swapping
 * to secondary/away colors (or a high-contrast fallback) if Home and Away primary kits clash.
 */
export function resolveAwayKitDisplayColors(
  homeClub: Pick<Club, 'primaryColor' | 'secondaryColor'>,
  awayClub: Pick<Club, 'primaryColor' | 'secondaryColor' | 'accentColor'>
): { primary: string; secondary: string; clashed: boolean; isClashing: boolean } {
  if (!areKitColorsClashing(homeClub.primaryColor, awayClub.primaryColor)) {
    return {
      primary: awayClub.primaryColor,
      secondary: awayClub.secondaryColor,
      clashed: false,
      isClashing: false,
    };
  }
  // Primary kits clash! Try awayClub.secondaryColor first
  if (!areKitColorsClashing(homeClub.primaryColor, awayClub.secondaryColor)) {
    return {
      primary: awayClub.secondaryColor,
      secondary: awayClub.primaryColor,
      clashed: true,
      isClashing: true,
    };
  }
  // Fallback to accentColor or high-contrast white/navy
  if (
    awayClub.accentColor &&
    !areKitColorsClashing(homeClub.primaryColor, awayClub.accentColor)
  ) {
    return {
      primary: awayClub.accentColor,
      secondary: awayClub.primaryColor,
      clashed: true,
      isClashing: true,
    };
  }
  const homeRgb = parseHexColorToRgb(homeClub.primaryColor);
  const homeLum = 0.299 * homeRgb.r + 0.587 * homeRgb.g + 0.114 * homeRgb.b;
  return {
    primary: homeLum > 140 ? '#0F172A' : '#F8FAFC',
    secondary: '#FACC15',
    clashed: true,
    isClashing: true,
  };
}

/**
 * Computes realistic stoppage/injury time (+1' to +6') for 1st Half (45+X') and 2nd Half (90+X')
 * from match events.
 */
export function computeStoppageTimeMinutes(
  events: MatchEvent[],
  half: 1 | 2
): number {
  const halfEvents = events.filter((ev) =>
    half === 1 ? ev.minute <= 45 : ev.minute > 45 && ev.minute <= 90
  );
  const goalsInHalf = halfEvents.filter(
    (ev) => ev.type === 'GOAL' || ev.type === 'OWN_GOAL'
  ).length;
  const subsInHalf = halfEvents.filter((ev) => ev.type === 'SUB').length;
  const cardsAndVarInHalf = halfEvents.filter(
    (ev) => ev.type === 'YELLOW' || ev.type === 'RED' || ev.type === 'VAR'
  ).length;

  const base = half === 1 ? 1 : 2;
  const raw =
    base +
    Math.ceil(goalsInHalf * 0.65) +
    Math.ceil(subsInHalf * 0.45) +
    Math.ceil(cardsAndVarInHalf * 0.5);
  return Math.max(1, Math.min(half === 1 ? 4 : 6, raw));
}

/**
 * Determines a player's Preferred Foot ('LEFT' | 'RIGHT' | 'BOTH') and display label deterministically.
 */
export function getPlayerPreferredFoot(
  player: Pick<Player, 'id' | 'name' | 'position' | 'abilities'> & {
    customAppearance?: Player['customAppearance'];
  }
): { foot: 'LEFT' | 'RIGHT' | 'BOTH'; label: string; weakFootStars: number } {
  if (player.customAppearance?.preferredFoot) {
    const f = player.customAppearance.preferredFoot;
    const wf =
      typeof player.customAppearance.weakFootStars === 'number'
        ? Math.max(1, Math.min(5, Math.round(player.customAppearance.weakFootStars)))
        : f === 'BOTH'
          ? 5
          : 4;
    return {
      foot: f,
      label:
        f === 'BOTH'
          ? 'Kedua Kaki (5★)'
          : f === 'LEFT'
            ? `Kaki Kiri (${wf}★)`
            : `Kaki Kanan (${wf}★)`,
      weakFootStars: wf,
    };
  }
  const lower = player.name.toLowerCase();
  if (
    lower.includes('cazorla') ||
    lower.includes('kroos') ||
    lower.includes('pedro') ||
    lower.includes('sneijder') ||
    lower.includes('neymar') ||
    lower.includes('ronaldo')
  ) {
    return { foot: 'BOTH', label: 'Kedua Kaki (5★)', weakFootStars: 5 };
  }
  if (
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
    return { foot: 'LEFT', label: 'Kaki Kiri', weakFootStars: 3 };
  }
  let hash = 0;
  for (let i = 0; i < player.id.length; i++) {
    hash = (hash * 31 + player.id.charCodeAt(i)) >>> 0;
  }
  if (player.abilities.dribbling >= 90 && hash % 7 === 0) {
    return { foot: 'BOTH', label: 'Kedua Kaki (5★)', weakFootStars: 5 };
  }
  if (player.position === 'RW' && hash % 3 === 0) {
    return { foot: 'LEFT', label: 'Kaki Kiri', weakFootStars: 3 };
  }
  return hash % 5 === 0
    ? { foot: 'LEFT', label: 'Kaki Kiri', weakFootStars: 3 }
    : { foot: 'RIGHT', label: 'Kaki Kanan', weakFootStars: 4 };
}

/**
 * Computes a player's deterministic height (cm), aerial jumping bonus, jumping reach, and tactical archetype label.
 */
export function getPlayerHeightCmAndAerialBonus(
  player: Pick<Player, 'id' | 'name' | 'position' | 'abilities'> & {
    customAppearance?: Player['customAppearance'];
  }
): {
  heightCm: number;
  aerialBonus: number;
  jumpingReach: number;
  archetypeLabel: string;
} {
  const lower = player.name.toLowerCase();
  let heightCm = 179;
  if (typeof player.customAppearance?.heightCm === 'number') {
    heightCm = Math.max(155, Math.min(206, Math.round(player.customAppearance.heightCm)));
  } else if (lower.includes('ibrahimovi') || lower.includes('courtois') || lower.includes('mertesacker')) {
    heightCm = 196;
  } else if (lower.includes('piqué') || lower.includes('pique') || lower.includes('boateng') || lower.includes('hummels') || lower.includes('neuer') || lower.includes('varane') || lower.includes('pogba')) {
    heightCm = 192;
  } else if (lower.includes('ronaldo') || lower.includes('bale') || lower.includes('benzema') || lower.includes('lewandowski') || lower.includes('cavani') || lower.includes('diego costa') || lower.includes('ramos')) {
    heightCm = 186;
  } else if (lower.includes('messi') || lower.includes('iniesta') || lower.includes('xavi') || lower.includes('modri') || lower.includes('verratti') || lower.includes('cazorla') || lower.includes('jordi alba') || lower.includes('lahm')) {
    heightCm = 170;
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
    const physDelta = Math.round((player.abilities.physical - 76) * 0.35);
    heightCm = Math.max(166, Math.min(198, roleBase + physDelta));
  }

  const aerialBonus = Number(((heightCm - 178) * 0.35 + (player.abilities.physical - 75) * 0.18).toFixed(1));
  const jumpingReach = Math.max(
    55,
    Math.min(
      99,
      Math.round(player.abilities.physical * 0.65 + (heightCm - 165) * 1.05)
    )
  );

  let archetypeLabel = 'Box-to-Box';
  if (player.position === 'GK') {
    archetypeLabel = player.abilities.passing >= 78 ? 'Sweeper Keeper' : 'Shot-Stopper GK';
  } else if (player.position === 'ST') {
    archetypeLabel =
      heightCm >= 186 && player.abilities.physical >= 82
        ? 'Target Man'
        : player.abilities.vision >= 84 && player.abilities.passing >= 80
          ? 'False 9'
          : 'Poacher';
  } else if (player.position === 'LW' || player.position === 'RW') {
    const { foot } = getPlayerPreferredFoot(player);
    const isInverted =
      (player.position === 'RW' && foot === 'LEFT') ||
      (player.position === 'LW' && foot === 'RIGHT');
    archetypeLabel = isInverted ? 'Inverted Winger' : 'Touchline Winger';
  } else if (player.position === 'CAM' || player.position === 'CM' || player.position === 'CDM') {
    archetypeLabel =
      player.abilities.vision >= 86
        ? 'Deep-Lying Playmaker'
        : player.abilities.defending >= 82
          ? 'Ball-Winning Midfielder'
          : 'Box-to-Box Midfielder';
  } else if (player.position === 'CB') {
    archetypeLabel =
      player.abilities.passing >= 78 ? 'Ball-Playing Defender' : 'Stopper CB';
  } else {
    archetypeLabel =
      player.abilities.pace >= 83 ? 'Attacking Wing-Back' : 'Full-Back Defensif';
  }

  return { heightCm, aerialBonus, jumpingReach, archetypeLabel };
}

export interface NpcTransferRecord {
  playerName: string;
  position: PositionRole;
  overall: number;
  fromClubId: string;
  fromClubShort: string;
  toClubId: string;
  toClubShort: string;
  feeMillion: number;
}

/**
 * Periodic NPC transfer window intelligence (runs e.g. Week 5 & Week 12).
 * Wealthy NPC clubs with clear starter gaps sign rotational upgrades from surplus NPC squads.
 * Strictly never touches userClubId or drops any seller club below 15 players.
 */
export function runNpcTransferWindowActivity(
  clubs: Club[],
  userClubId: string,
  calendarWeek: number,
  seed: number
): {
  clubs: Club[];
  transfers: NpcTransferRecord[];
} {
  if (calendarWeek !== 5 && calendarWeek !== 12) {
    return { clubs, transfers: [] };
  }

  const rng = createSeededRng(seed + calendarWeek * 97);
  const working = clubs.map((c) => ({
    ...c,
    lineup: c.lineup ? { ...c.lineup } : undefined,
    players: c.players.map((p) => ({ ...p, stats: { ...p.stats } })),
  }));
  const transfers: NpcTransferRecord[] = [];
  const transferredPlayerIds = new Set<string>();

  // Identify up to 3 NPC buyers with healthy transfer budgets and a weak starter slot (< 78 OVR)
  const buyers = working
    .filter((c) => c.id !== userClubId && c.budgetMillion >= 22)
    .map((c) => {
      const starters = getStartersInOrder(c).filter((p) => p.position !== 'GK');
      const weakest = [...starters].sort((a, b) => a.overall2015 - b.overall2015)[0];
      return { club: c, weakest };
    })
    .filter((item) => item.weakest && item.weakest.overall2015 < 79)
    .sort((a, b) => b.club.budgetMillion - a.club.budgetMillion || rng() - 0.5)
    .slice(0, 3);

  for (const { club: buyer, weakest } of buyers) {
    if (!weakest) continue;
    const targetRole =
      weakest.assignedSlot && FM_MASTER_GRID[weakest.assignedSlot]
        ? FM_MASTER_GRID[weakest.assignedSlot].role
        : weakest.position;

    let bestCandidate: { seller: Club; player: Player; fee: number } | null = null;
    for (const seller of working) {
      if (seller.id === userClubId || seller.id === buyer.id) continue;
      if (seller.players.length <= 15) continue;

      const sellerStarters = new Set(getStartersInOrder(seller).map((s) => s.id));
      const sameRolePool = seller.players.filter(
        (p) =>
          !sellerStarters.has(p.id) &&
          !transferredPlayerIds.has(p.id) &&
          p.position !== 'GK' &&
          getRoleCompatibilityMultiplier(p.position, targetRole) >= 0.94 &&
          p.overall2015 >= weakest.overall2015 + 2 &&
          p.overall2015 <= 84
      );
      for (const cand of sameRolePool) {
        const fee = Math.max(
          7,
          Math.min(26, Math.round((cand.overall2015 - 69) * 1.45))
        );
        if (buyer.budgetMillion < fee) continue;
        if (
          !bestCandidate ||
          cand.overall2015 > bestCandidate.player.overall2015
        ) {
          bestCandidate = { seller, player: cand, fee };
        }
      }
    }

    if (!bestCandidate) continue;
    const { seller, player: signed, fee } = bestCandidate;

    transferredPlayerIds.add(signed.id);
    seller.players = seller.players.filter((p) => p.id !== signed.id);
    seller.budgetMillion = Number((seller.budgetMillion + fee).toFixed(1));
    buyer.budgetMillion = Number((buyer.budgetMillion - fee).toFixed(1));

    // Promote signed player into buyer's weakest starting slot cleanly
    const demotedStarter = buyer.players.find((p) => p.id === weakest.id);
    const signedCopy: Player = {
      ...signed,
      isStarter: true,
      slotIndex: weakest.slotIndex,
      assignedSlot: weakest.assignedSlot,
      condition: Math.max(90, signed.condition),
    };
    if (demotedStarter) {
      demotedStarter.isStarter = false;
      demotedStarter.assignedSlot = undefined;
      demotedStarter.slotIndex = buyer.players.length;
    }
    buyer.players.push(signedCopy);
    if (weakest.assignedSlot) {
      buyer.lineup = {
        ...getClubLineupMap(buyer),
        [weakest.assignedSlot]: signedCopy.id,
      };
    }

    transfers.push({
      playerName: signedCopy.name,
      position: signedCopy.position,
      overall: signedCopy.overall2015,
      fromClubId: seller.id,
      fromClubShort: seller.shortName,
      toClubId: buyer.id,
      toClubShort: buyer.shortName,
      feeMillion: fee,
    });
  }

  return { clubs: working, transfers };
}

/**
 * Transfers a player between two clubs cleanly while keeping the source club's
 * TacticalLineupMap (FmSlotId -> playerId), Starting XI, and set-piece/captain roles in sync.
 */
export function transferPlayerBetweenClubs(
  clubs: Club[],
  fromClubId: string,
  toClubId: string,
  playerId: string
): Club[] {
  if (fromClubId === toClubId) return clubs;
  const sourceClub = clubs.find((c) => c.id === fromClubId);
  const targetClub = clubs.find((c) => c.id === toClubId);
  if (!sourceClub || !targetClub) return clubs;
  if (sourceClub.players.length <= 11) return clubs;
  const movingPlayer = sourceClub.players.find((p) => p.id === playerId);
  if (!movingPlayer) return clubs;

  const remainingRaw = sourceClub.players.filter((p) => p.id !== playerId);
  const nextSourceLineup: Partial<Record<FmSlotId, string>> = {
    ...getClubLineupMap(sourceClub),
  };

  let vacatedSlot: FmSlotId | undefined;
  for (const slotId of FM_MASTER_SLOT_IDS) {
    if (nextSourceLineup[slotId] === playerId) {
      vacatedSlot = slotId;
      delete nextSourceLineup[slotId];
      break;
    }
  }

  if (vacatedSlot || movingPlayer.isStarter) {
    const activeSlots =
      FORMATION_ACTIVE_SLOTS[sourceClub.tactics.formation] ||
      FORMATION_ACTIVE_SLOTS['4-3-3'];
    const targetSlot: FmSlotId | undefined =
      vacatedSlot || activeSlots.find((s) => !nextSourceLineup[s]);
    const assignedIds = new Set(
      Object.values(nextSourceLineup).filter((v): v is string => Boolean(v))
    );
    const targetRole = targetSlot ? FM_MASTER_GRID[targetSlot]?.role : movingPlayer.position;
    const benchCandidates = remainingRaw
      .filter((p) => !assignedIds.has(p.id))
      .sort((a, b) => {
        const compatA = targetRole ? getRoleCompatibilityMultiplier(a.position, targetRole) : 1;
        const compatB = targetRole ? getRoleCompatibilityMultiplier(b.position, targetRole) : 1;
        return b.overall2015 * compatB - a.overall2015 * compatA;
      });

    if (targetSlot && benchCandidates[0]) {
      nextSourceLineup[targetSlot] = benchCandidates[0].id;
    }
  }

  const syncedSourcePlayers = syncPlayersWithLineup(
    remainingRaw,
    nextSourceLineup,
    sourceClub.tactics.formation
  );

  const fallbackLeaderId =
    syncedSourcePlayers.find((p) => p.isStarter)?.id ||
    syncedSourcePlayers[0]?.id ||
    '';
  const nextSourceTactics: TeamTactics = {
    ...sourceClub.tactics,
    captainId:
      sourceClub.tactics.captainId === playerId
        ? fallbackLeaderId
        : sourceClub.tactics.captainId,
    playmakerId:
      sourceClub.tactics.playmakerId === playerId
        ? fallbackLeaderId
        : sourceClub.tactics.playmakerId,
    freeKickTakerId:
      sourceClub.tactics.freeKickTakerId === playerId
        ? fallbackLeaderId
        : sourceClub.tactics.freeKickTakerId,
  };

  const transferredPlayer: Player = {
    ...movingPlayer,
    isStarter: false,
    slotIndex: targetClub.players.length,
    assignedSlot: undefined,
    suspendedMatches: 0,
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
  };

  return clubs.map((c) => {
    if (c.id === fromClubId) {
      return {
        ...c,
        tactics: nextSourceTactics,
        lineup: nextSourceLineup,
        players: syncedSourcePlayers,
      };
    }
    if (c.id === toClubId) {
      return {
        ...c,
        players: [...c.players, transferredPlayer],
      };
    }
    return c;
  });
}

/**
 * Resets per-season player condition, morale, suspensions, and season stats
 * while preserving club identities, custom players, transfers, and tactics.
 */
export function resetClubsForFreshSeason(clubs: Club[]): Club[] {
  return clubs.map((c) => ({
    ...c,
    players: c.players.map((p) => ({
      ...p,
      condition: 100,
      morale: 92,
      suspendedMatches: 0,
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
    })),
  }));
}

// ==================== PENALTY TAKING ATTRIBUTE & VARIED RESOLUTION ENGINE ====================

export type PenaltyKickOutcomeType =
  | 'GOAL_TOP_CORNER'
  | 'GOAL_LOW_CORNER'
  | 'GOAL_PANENKA'
  | 'GOAL_POWER'
  | 'SAVED_BY_GK'
  | 'HIT_WOODWORK'
  | 'MISSED_WIDE';

export interface PenaltyKickResolution {
  isGoal: boolean;
  isOnTarget: boolean;
  outcome: PenaltyKickOutcomeType;
  shotOutcome2D: 'GOAL' | 'SAVE' | 'WOODWORK' | 'MISS';
  goalProb: number;
  saveProb: number;
  woodworkProb: number;
  wideProb: number;
  targetY: number;
  peakZ: number;
  curveMag: number;
  flightDuration: number;
  styleLabel: string;
  calloutText: string;
}

/**
 * Safely retrieves a player's `penalty_taking` attribute (with automatic fallback calculation
 * for backward compatibility with older saved states).
 */
export function getPlayerPenaltyTaking(player: Player): number {
  const raw = player?.abilities?.penalty_taking;
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.max(35, Math.min(99, Math.round(raw)));
  }
  const sho = player?.abilities?.shooting ?? 70;
  const vis = player?.abilities?.vision ?? 70;
  const pas = player?.abilities?.passing ?? 70;
  return Math.max(
    36,
    Math.min(96, Math.round(sho * 0.64 + vis * 0.24 + pas * 0.12))
  );
}

/**
 * Selects the primary penalty taker from active outfield players on the pitch.
 * Prioritizes the team's designated `penaltyTakerId` (or `freeKickTakerId` fallback) if on the pitch,
 * or selects the outfield starter with the highest `penalty_taking` composite score.
 */
export function pickPenaltyTaker(
  outfieldPlayers: Player[],
  designatedTakerId?: string
): Player {
  if (outfieldPlayers.length === 0) {
    throw new Error('pickPenaltyTaker requires at least one player');
  }
  if (designatedTakerId) {
    const designated = outfieldPlayers.find((p) => p.id === designatedTakerId);
    if (designated) {
      return designated;
    }
  }
  return [...outfieldPlayers].sort(
    (a, b) =>
      getPlayerPenaltyTaking(b) * 0.72 +
      b.abilities.shooting * 0.18 +
      b.abilities.vision * 0.1 -
      (getPlayerPenaltyTaking(a) * 0.72 +
        a.abilities.shooting * 0.18 +
        a.abilities.vision * 0.1)
  )[0];
}

/**
 * Selects the primary direct/indirect Free Kick taker from active outfield players on the pitch.
 * Prioritizes `designatedFreeKickTakerId` if present on the pitch, otherwise picks the best shooting+passing+vision specialist.
 */
export function pickFreeKickTaker(
  outfieldPlayers: Player[],
  designatedFreeKickTakerId?: string
): Player {
  if (outfieldPlayers.length === 0) {
    throw new Error('pickFreeKickTaker requires at least one player');
  }
  if (designatedFreeKickTakerId) {
    const designated = outfieldPlayers.find(
      (p) => p.id === designatedFreeKickTakerId
    );
    if (designated) return designated;
  }
  return [...outfieldPlayers].sort(
    (a, b) =>
      b.abilities.shooting * 0.54 +
      b.abilities.passing * 0.28 +
      b.abilities.vision * 0.18 -
      (a.abilities.shooting * 0.54 +
        a.abilities.passing * 0.28 +
        a.abilities.vision * 0.18)
  )[0];
}

/**
 * Selects the primary Corner Kick taker from active outfield players on the pitch.
 * Prioritizes `designatedCornerTakerId` (or `playmakerId` fallback) if on the pitch, otherwise picks the best crossing/passing specialist.
 */
export function pickCornerTaker(
  outfieldPlayers: Player[],
  designatedCornerTakerId?: string,
  playmakerId?: string
): Player {
  if (outfieldPlayers.length === 0) {
    throw new Error('pickCornerTaker requires at least one player');
  }
  if (designatedCornerTakerId) {
    const designated = outfieldPlayers.find(
      (p) => p.id === designatedCornerTakerId
    );
    if (designated) return designated;
  }
  if (playmakerId) {
    const pm = outfieldPlayers.find((p) => p.id === playmakerId);
    if (pm) return pm;
  }
  return [...outfieldPlayers].sort(
    (a, b) =>
      b.abilities.passing * 0.58 +
      b.abilities.vision * 0.3 +
      b.abilities.dribbling * 0.12 -
      (a.abilities.passing * 0.58 +
        a.abilities.vision * 0.3 +
        a.abilities.dribbling * 0.12)
  )[0];
}

/**
 * Selects the primary aerial Target Man in the box for corners and wide set-piece deliveries.
 */
export function pickTargetMan(
  outfieldPlayers: Player[],
  designatedTargetManId?: string
): Player {
  if (outfieldPlayers.length === 0) {
    throw new Error('pickTargetMan requires at least one player');
  }
  if (designatedTargetManId) {
    const designated = outfieldPlayers.find(
      (p) => p.id === designatedTargetManId
    );
    if (designated) return designated;
  }
  return [...outfieldPlayers].sort((a, b) => {
    const aAerial = getPlayerHeightCmAndAerialBonus(a).aerialBonus;
    const bAerial = getPlayerHeightCmAndAerialBonus(b).aerialBonus;
    const aScore =
      a.abilities.physical * 0.52 +
      a.abilities.shooting * 0.28 +
      aAerial * 4.5 +
      (a.position === 'ST' || a.position === 'CB' ? 6 : 0);
    const bScore =
      b.abilities.physical * 0.52 +
      b.abilities.shooting * 0.28 +
      bAerial * 4.5 +
      (b.position === 'ST' || b.position === 'CB' ? 6 : 0);
    return bScore - aScore;
  })[0];
}

/**
 * Automatically computes the optimal Captain, Playmaker, Penalty Taker, Free Kick Taker,
 * Corner Taker, and Aerial Target Man from the club's active 11 starters.
 */
export function autoAssignOptimalTeamRoles(
  club: Club
): Pick<
  TeamTactics,
  | 'captainId'
  | 'playmakerId'
  | 'penaltyTakerId'
  | 'freeKickTakerId'
  | 'cornerTakerId'
  | 'targetManId'
> {
  const starters = getStartersInOrder(club);
  const outfield = starters.filter((p, idx) => idx > 0 && p.position !== 'GK');
  const pool = outfield.length > 0 ? outfield : starters;

  const captain = [...starters].sort(
    (a, b) =>
      b.overall2015 * 0.48 +
      b.abilities.vision * 0.34 +
      Math.min(34, b.age) * 0.55 -
      (a.overall2015 * 0.48 +
        a.abilities.vision * 0.34 +
        Math.min(34, a.age) * 0.55)
  )[0];

  const playmaker = [...pool].sort(
    (a, b) =>
      b.abilities.vision * 0.52 +
      b.abilities.passing * 0.48 -
      (a.abilities.vision * 0.52 + a.abilities.passing * 0.48)
  )[0];

  const penaltyTaker = pickPenaltyTaker(pool);
  const freeKickTaker = pickFreeKickTaker(pool);
  const cornerTaker = pickCornerTaker(pool);
  const targetMan = pickTargetMan(pool);

  return {
    captainId: captain.id,
    playmakerId: playmaker.id,
    penaltyTakerId: penaltyTaker.id,
    freeKickTakerId: freeKickTaker.id,
    cornerTakerId: cornerTaker.id,
    targetManId: targetMan.id,
  };
}

/**
 * Returns the ordered penalty shootout list for a team's active outfield players,
 * ranked by `penalty_taking`, `shooting`, and `vision` (with designated taker first).
 */
export function getOrderedPenaltyShootoutTakers(
  outfieldPlayers: Player[],
  designatedTakerId?: string
): Player[] {
  const primary =
    designatedTakerId
      ? outfieldPlayers.find((p) => p.id === designatedTakerId)
      : undefined;
  const sortedRest = [...outfieldPlayers]
    .filter((p) => !primary || p.id !== primary.id)
    .sort(
      (a, b) =>
        getPlayerPenaltyTaking(b) * 0.74 +
        b.abilities.shooting * 0.16 +
        b.abilities.vision * 0.1 -
        (getPlayerPenaltyTaking(a) * 0.74 +
          a.abilities.shooting * 0.16 +
          a.abilities.vision * 0.1)
    );
  return primary ? [primary, ...sortedRest] : sortedRest;
}

/**
 * Evaluates a single penalty kick using the kicker's `penalty_taking`, `shooting`, `vision`,
 * condition/morale composure vs the goalkeeper's `defending` and `vision` (anticipation).
 * Produces varied outcomes:
 * - GOAL_TOP_CORNER (Pojok Atas)
 * - GOAL_LOW_CORNER (Mendatar Sudut Bawah)
 * - GOAL_PANENKA (Panenka Cungkil)
 * - GOAL_POWER (Tembakan Keras)
 * - SAVED_BY_GK (Ditepis Kiper)
 * - HIT_WOODWORK (Membentur Tiang / Mistar Gawang)
 * - MISSED_WIDE (Melambung / Melebar)
 */
export function evaluatePenaltyKickOutcome(
  taker: Player,
  goalkeeper: Player | undefined,
  rng: () => number = Math.random,
  isShootout: boolean = false
): PenaltyKickResolution {
  const penAttr = getPlayerPenaltyTaking(taker);
  const sho = taker.abilities.shooting;
  const vis = taker.abilities.vision;
  const takerComposite = penAttr * 0.64 + sho * 0.2 + vis * 0.16;
  const composureBonus =
    ((taker.condition ?? 90) - 75) * 0.06 + ((taker.morale ?? 88) - 80) * 0.05;

  const gkDef = goalkeeper?.abilities.defending ?? 78;
  const gkVis = goalkeeper?.abilities.vision ?? 74;
  const gkComposite = gkDef * 0.68 + gkVis * 0.32;

  const rawGoalProb =
    0.75 +
    (takerComposite + composureBonus - gkComposite) * 0.0054 -
    (isShootout ? 0.025 : 0);
  const goalProb = Math.max(0.54, Math.min(0.9, rawGoalProb));

  const missPool = 1 - goalProb;
  // High penalty_taking players rarely blaze wide; their misses are mostly GK saves or post hits
  const accuracyControl = Math.max(0, Math.min(1, (penAttr - 50) / 45));
  const saveShare = 0.52 + accuracyControl * 0.14;
  const woodworkShare = 0.24 - accuracyControl * 0.03;
  const wideShare = Math.max(0.08, 1 - saveShare - woodworkShare);

  const saveProb = missPool * saveShare;
  const woodworkProb = missPool * woodworkShare;
  const wideProb = missPool * wideShare;

  const outcomeRoll = rng();
  const styleRoll = rng();
  const side = rng() > 0.5 ? 1 : -1;

  if (outcomeRoll < goalProb) {
    // Varied Goal Styles
    if (penAttr >= 84 && vis >= 79 && styleRoll < 0.16) {
      return {
        isGoal: true,
        isOnTarget: true,
        outcome: 'GOAL_PANENKA',
        shotOutcome2D: 'GOAL',
        goalProb,
        saveProb,
        woodworkProb,
        wideProb,
        targetY: 0.5 + side * 0.014,
        peakZ: 0.38,
        curveMag: side * 0.01,
        flightDuration: 0.32,
        styleLabel: 'eksekusi penalti Panenka cungkil dingin ke tengah gawang',
        calloutText: `🎯 PANENKA GOAL! ${getDisplayShortName(taker.name).toUpperCase()}`,
      };
    }
    if (styleRoll < 0.48) {
      return {
        isGoal: true,
        isOnTarget: true,
        outcome: 'GOAL_TOP_CORNER',
        shotOutcome2D: 'GOAL',
        goalProb,
        saveProb,
        woodworkProb,
        wideProb,
        targetY: 0.5 + side * 0.044,
        peakZ: 0.28,
        curveMag: side * 0.022,
        flightDuration: 0.24,
        styleLabel: 'eksekusi penalti akurat ke pojok atas gawang (top corner)',
        calloutText: `⚽ PENALTI POJOK ATAS! ${getDisplayShortName(taker.name).toUpperCase()}`,
      };
    }
    if (styleRoll < 0.8) {
      return {
        isGoal: true,
        isOnTarget: true,
        outcome: 'GOAL_LOW_CORNER',
        shotOutcome2D: 'GOAL',
        goalProb,
        saveProb,
        woodworkProb,
        wideProb,
        targetY: 0.5 + side * 0.043,
        peakZ: 0.09,
        curveMag: side * 0.015,
        flightDuration: 0.22,
        styleLabel: 'tembakan penalti mendatar tajam ke sudut bawah',
        calloutText: `⚽ PENALTI SUDUT BAWAH! ${getDisplayShortName(taker.name).toUpperCase()}`,
      };
    }
    return {
      isGoal: true,
      isOnTarget: true,
      outcome: 'GOAL_POWER',
      shotOutcome2D: 'GOAL',
      goalProb,
      saveProb,
      woodworkProb,
      wideProb,
      targetY: 0.5 + side * 0.035,
      peakZ: 0.21,
      curveMag: side * 0.012,
      flightDuration: 0.2,
      styleLabel: 'eksekusi penalti keras menghujam jala gawang',
      calloutText: `🚀 PENALTI KERAS! ${getDisplayShortName(taker.name).toUpperCase()}`,
    };
  }

  if (outcomeRoll < goalProb + saveProb) {
    return {
      isGoal: false,
      isOnTarget: true,
      outcome: 'SAVED_BY_GK',
      shotOutcome2D: 'SAVE',
      goalProb,
      saveProb,
      woodworkProb,
      wideProb,
      targetY: 0.5 + side * 0.045,
      peakZ: 0.18,
      curveMag: side * 0.015,
      flightDuration: 0.24,
      styleLabel: 'ditepis dengan penyelamatan gemilang oleh kiper',
      calloutText: `🧤 PENALTI DITEPIS! ${goalkeeper ? getDisplayShortName(goalkeeper.name).toUpperCase() : 'GK'}`,
    };
  }

  if (outcomeRoll < goalProb + saveProb + woodworkProb) {
    return {
      isGoal: false,
      isOnTarget: false,
      outcome: 'HIT_WOODWORK',
      shotOutcome2D: 'WOODWORK',
      goalProb,
      saveProb,
      woodworkProb,
      wideProb,
      targetY: 0.5 + side * 0.0538,
      peakZ: 0.27,
      curveMag: side * 0.02,
      flightDuration: 0.24,
      styleLabel: 'membentur tiang gawang dengan keras',
      calloutText: `🔔 PENALTI TIANG GAWANG! ${getDisplayShortName(taker.name).toUpperCase()}`,
    };
  }

  return {
    isGoal: false,
    isOnTarget: false,
    outcome: 'MISSED_WIDE',
    shotOutcome2D: 'MISS',
    goalProb,
    saveProb,
    woodworkProb,
    wideProb,
    targetY: 0.5 + side * 0.088,
    peakZ: 0.42,
    curveMag: side * 0.026,
    flightDuration: 0.25,
    styleLabel: 'melambung dan melebar di luar sasaran gawang',
    calloutText: `💨 PENALTI MELAMBUNG! ${getDisplayShortName(taker.name).toUpperCase()}`,
  };
}

/**
 * Simulates a complete best-of-5 + sudden-death penalty shootout series between two clubs
 * using each club's ordered `penalty_taking` takers and goalkeeper ratings.
 */
export function simulatePenaltyShootoutSeries(
  homeClub: Club,
  awayClub: Club,
  rng: () => number = Math.random
): {
  homePenScore: number;
  awayPenScore: number;
  winner: 'HOME' | 'AWAY';
  rounds: number;
  decisiveTaker: Player;
  summaryNote: string;
} {
  const homeStarters = resolveMatchEligibleStarters(homeClub);
  const awayStarters = resolveMatchEligibleStarters(awayClub);
  const homeGk = homeStarters.find((p) => p.position === 'GK') || homeStarters[0];
  const awayGk = awayStarters.find((p) => p.position === 'GK') || awayStarters[0];
  const homeTakers = getOrderedPenaltyShootoutTakers(
    homeStarters.filter((p) => p.position !== 'GK'),
    homeClub.tactics.freeKickTakerId
  );
  const awayTakers = getOrderedPenaltyShootoutTakers(
    awayStarters.filter((p) => p.position !== 'GK'),
    awayClub.tactics.freeKickTakerId
  );

  let homeScore = 0;
  let awayScore = 0;
  let round = 0;
  let lastScoringTaker: Player = homeTakers[0] || homeStarters[0];

  while (round < 20) {
    round += 1;
    const hTaker = homeTakers[(round - 1) % homeTakers.length] || homeStarters[0];
    const hRes = evaluatePenaltyKickOutcome(hTaker, awayGk, rng, true);
    if (hRes.isGoal) {
      homeScore += 1;
      lastScoringTaker = hTaker;
    }

    // Check if clinched after Home's kick in best-of-5
    if (round <= 5) {
      const hRem = 5 - round;
      const aRem = 5 - (round - 1);
      if (homeScore > awayScore + aRem || awayScore > homeScore + hRem) {
        break;
      }
    }

    const aTaker = awayTakers[(round - 1) % awayTakers.length] || awayStarters[0];
    const aRes = evaluatePenaltyKickOutcome(aTaker, homeGk, rng, true);
    if (aRes.isGoal) {
      awayScore += 1;
      lastScoringTaker = aTaker;
    }

    if (round < 5) {
      const rem = 5 - round;
      if (homeScore > awayScore + rem || awayScore > homeScore + rem) {
        break;
      }
    } else if (homeScore !== awayScore) {
      break;
    }
  }

  // Tie-breaker safeguard after 20 rounds
  if (homeScore === awayScore) {
    if (rng() >= 0.5) {
      homeScore += 1;
      lastScoringTaker = homeTakers[0] || homeStarters[0];
    } else {
      awayScore += 1;
      lastScoringTaker = awayTakers[0] || awayStarters[0];
    }
  }

  const winner: 'HOME' | 'AWAY' = homeScore > awayScore ? 'HOME' : 'AWAY';
  return {
    homePenScore: homeScore,
    awayPenScore: awayScore,
    winner,
    rounds: round,
    decisiveTaker: lastScoringTaker,
    summaryNote: `Menang Adu Penalti (${homeScore}-${awayScore})`,
  };
}

export interface RawLiveMatchStatsCounters {
  homePossTicks: number;
  awayPossTicks: number;
  homeShots: number;
  awayShots: number;
  homeShotsOT: number;
  awayShotsOT: number;
  homeDribbles: number;
  awayDribbles: number;
  homeTackles: number;
  awayTackles: number;
  homePassesAtt: number;
  homePassesComp: number;
  awayPassesAtt: number;
  awayPassesComp: number;
  homeSaves: number;
  awaySaves: number;
  homeOffsides: number;
  awayOffsides: number;
  homeBigChances: number;
  awayBigChances: number;
  homeFouls?: number;
  awayFouls?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeYellowCards?: number;
  awayYellowCards?: number;
  homeRedCards?: number;
  awayRedCards?: number;
}

export interface LiveMatchStatsSnapshot {
  homePoss: number;
  awayPoss: number;
  homeXg: number;
  awayXg: number;
  homeShots: number;
  awayShots: number;
  homeShotsOT: number;
  awayShotsOT: number;
  homeDribbles: number;
  awayDribbles: number;
  homeTackles: number;
  awayTackles: number;
  homePassesAtt: number;
  homePassesComp: number;
  awayPassesAtt: number;
  awayPassesComp: number;
  homePassAcc: number;
  awayPassAcc: number;
  homeSaves: number;
  awaySaves: number;
  homeOffsides: number;
  awayOffsides: number;
  homeBigChances: number;
  awayBigChances: number;
  homeFouls: number;
  awayFouls: number;
  homeCorners: number;
  awayCorners: number;
  homeYellowCards: number;
  awayYellowCards: number;
  homeRedCards: number;
  awayRedCards: number;
}

/**
 * Pure helper that normalizes raw 2D match simulation counters into a real-time
 * live match statistics snapshot (Possession %, Shots, Shots on Target, Fouls,
 * Corners, Yellow/Red Cards, Passes & Pass Accuracy, xG, Saves, Dribbles, Tackles, Offsides).
 */
export function computeLiveMatchStatsSnapshot(
  raw: RawLiveMatchStatsCounters
): LiveMatchStatsSnapshot {
  const hTicks = Math.max(0, Number.isFinite(raw.homePossTicks) ? raw.homePossTicks : 0);
  const aTicks = Math.max(0, Number.isFinite(raw.awayPossTicks) ? raw.awayPossTicks : 0);
  const totalPoss = hTicks + aTicks;
  const homePoss =
    totalPoss > 0
      ? Math.max(1, Math.min(99, Math.round((hTicks / totalPoss) * 100)))
      : 50;
  const awayPoss = 100 - homePoss;

  const homeShots = Math.max(0, Math.round(raw.homeShots || 0));
  const awayShots = Math.max(0, Math.round(raw.awayShots || 0));
  const homeShotsOT = Math.max(0, Math.min(homeShots, Math.round(raw.homeShotsOT || 0)));
  const awayShotsOT = Math.max(0, Math.min(awayShots, Math.round(raw.awayShotsOT || 0)));

  const homePassesComp = Math.max(0, Math.round(raw.homePassesComp || 0));
  const homePassesAtt = Math.max(homePassesComp, Math.round(raw.homePassesAtt || 0));
  const awayPassesComp = Math.max(0, Math.round(raw.awayPassesComp || 0));
  const awayPassesAtt = Math.max(awayPassesComp, Math.round(raw.awayPassesAtt || 0));

  const homePassAcc =
    homePassesAtt > 0
      ? Math.max(0, Math.min(100, Math.round((homePassesComp / homePassesAtt) * 100)))
      : 82;
  const awayPassAcc =
    awayPassesAtt > 0
      ? Math.max(0, Math.min(100, Math.round((awayPassesComp / awayPassesAtt) * 100)))
      : 82;

  const homeXg = Number((homeShots * 0.11 + homeShotsOT * 0.16).toFixed(2));
  const awayXg = Number((awayShots * 0.11 + awayShotsOT * 0.16).toFixed(2));

  return {
    homePoss,
    awayPoss,
    homeXg,
    awayXg,
    homeShots,
    awayShots,
    homeShotsOT,
    awayShotsOT,
    homeDribbles: Math.max(0, Math.round(raw.homeDribbles || 0)),
    awayDribbles: Math.max(0, Math.round(raw.awayDribbles || 0)),
    homeTackles: Math.max(0, Math.round(raw.homeTackles || 0)),
    awayTackles: Math.max(0, Math.round(raw.awayTackles || 0)),
    homePassesAtt,
    homePassesComp,
    awayPassesAtt,
    awayPassesComp,
    homePassAcc,
    awayPassAcc,
    homeSaves: Math.max(0, Math.round(raw.homeSaves || 0)),
    awaySaves: Math.max(0, Math.round(raw.awaySaves || 0)),
    homeOffsides: Math.max(0, Math.round(raw.homeOffsides || 0)),
    awayOffsides: Math.max(0, Math.round(raw.awayOffsides || 0)),
    homeBigChances: Math.max(0, Math.round(raw.homeBigChances || 0)),
    awayBigChances: Math.max(0, Math.round(raw.awayBigChances || 0)),
    homeFouls: Math.max(0, Math.round(raw.homeFouls || 0)),
    awayFouls: Math.max(0, Math.round(raw.awayFouls || 0)),
    homeCorners: Math.max(0, Math.round(raw.homeCorners || 0)),
    awayCorners: Math.max(0, Math.round(raw.awayCorners || 0)),
    homeYellowCards: Math.max(0, Math.round(raw.homeYellowCards || 0)),
    awayYellowCards: Math.max(0, Math.round(raw.awayYellowCards || 0)),
    homeRedCards: Math.max(0, Math.round(raw.homeRedCards || 0)),
    awayRedCards: Math.max(0, Math.round(raw.awayRedCards || 0)),
  };
}

