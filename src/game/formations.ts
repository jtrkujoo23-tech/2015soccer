import type {
  FmMasterSlot,
  FmSlotId,
  FormationId,
  FormationSlot,
  Player,
  PositionRole,
  TacticalLineupMap,
} from './types.ts';

/**
 * FM 2024 Master Grid of 20 Fixed Tactical Positions:
 * GK, RB, RCB, CB, LCB, LB, RWB, LWB, CDM, RCM, CM, LCM, RM, LM, RAM, CAM, LAM, RST, ST, LST.
 * Each slot has fixed xPct and yPct (0..100) on the vertical Tactics Board pitch,
 * plus normalized pitchX and pitchY (0..1) for the horizontal 2D Match Engine.
 */
export const FM_MASTER_SLOT_IDS: FmSlotId[] = [
  'GK',
  'RB',
  'RCB',
  'CB',
  'LCB',
  'LB',
  'RWB',
  'RDM',
  'CDM',
  'LDM',
  'LWB',
  'RCM',
  'CM',
  'LCM',
  'RM',
  'LM',
  'RAM',
  'CAM',
  'LAM',
  'RST',
  'ST',
  'LST',
];

export const FM_MASTER_GRID: Record<FmSlotId, FmMasterSlot> = {
  // Goalkeeper (1)
  GK: {
    id: 'GK',
    label: 'GK',
    role: 'GK',
    xPct: 50,
    yPct: 90,
    pitchX: 0.07,
    pitchY: 0.5,
  },

  // Defensive Back Line (5)
  LB: {
    id: 'LB',
    label: 'LB',
    role: 'LB',
    xPct: 12,
    yPct: 76,
    pitchX: 0.23,
    pitchY: 0.14,
  },
  LCB: {
    id: 'LCB',
    label: 'LCB',
    role: 'CB',
    xPct: 31,
    yPct: 76,
    pitchX: 0.2,
    pitchY: 0.34,
  },
  CB: {
    id: 'CB',
    label: 'CB',
    role: 'CB',
    xPct: 50,
    yPct: 77,
    pitchX: 0.19,
    pitchY: 0.5,
  },
  RCB: {
    id: 'RCB',
    label: 'RCB',
    role: 'CB',
    xPct: 69,
    yPct: 76,
    pitchX: 0.2,
    pitchY: 0.66,
  },
  RB: {
    id: 'RB',
    label: 'RB',
    role: 'RB',
    xPct: 88,
    yPct: 76,
    pitchX: 0.23,
    pitchY: 0.86,
  },

  // Wing-Backs & Defensive Midfield Line (5 — Supports Single Pivot CDM or Double Pivot LDM + RDM)
  LWB: {
    id: 'LWB',
    label: 'LWB',
    role: 'LB',
    xPct: 12,
    yPct: 61,
    pitchX: 0.38,
    pitchY: 0.13,
  },
  LDM: {
    id: 'LDM',
    label: 'LDM',
    role: 'CDM',
    xPct: 33,
    yPct: 61,
    pitchX: 0.39,
    pitchY: 0.36,
  },
  CDM: {
    id: 'CDM',
    label: 'CDM',
    role: 'CDM',
    xPct: 50,
    yPct: 62,
    pitchX: 0.38,
    pitchY: 0.5,
  },
  RDM: {
    id: 'RDM',
    label: 'RDM',
    role: 'CDM',
    xPct: 67,
    yPct: 61,
    pitchX: 0.39,
    pitchY: 0.64,
  },
  RWB: {
    id: 'RWB',
    label: 'RWB',
    role: 'RB',
    xPct: 88,
    yPct: 61,
    pitchX: 0.38,
    pitchY: 0.87,
  },

  // Midfield Line (5)
  LM: {
    id: 'LM',
    label: 'LM',
    role: 'LW',
    xPct: 11,
    yPct: 45,
    pitchX: 0.54,
    pitchY: 0.13,
  },
  LCM: {
    id: 'LCM',
    label: 'LCM',
    role: 'CM',
    xPct: 31,
    yPct: 45,
    pitchX: 0.53,
    pitchY: 0.34,
  },
  CM: {
    id: 'CM',
    label: 'CM',
    role: 'CM',
    xPct: 50,
    yPct: 45,
    pitchX: 0.52,
    pitchY: 0.5,
  },
  RCM: {
    id: 'RCM',
    label: 'RCM',
    role: 'CM',
    xPct: 69,
    yPct: 45,
    pitchX: 0.53,
    pitchY: 0.66,
  },
  RM: {
    id: 'RM',
    label: 'RM',
    role: 'RW',
    xPct: 89,
    yPct: 45,
    pitchX: 0.54,
    pitchY: 0.87,
  },

  // Attacking Midfield / Wingers Line (3)
  LAM: {
    id: 'LAM',
    label: 'LAM',
    role: 'LW',
    xPct: 19,
    yPct: 28,
    pitchX: 0.73,
    pitchY: 0.19,
  },
  CAM: {
    id: 'CAM',
    label: 'CAM',
    role: 'CAM',
    xPct: 50,
    yPct: 28,
    pitchX: 0.68,
    pitchY: 0.5,
  },
  RAM: {
    id: 'RAM',
    label: 'RAM',
    role: 'RW',
    xPct: 81,
    yPct: 28,
    pitchX: 0.73,
    pitchY: 0.81,
  },

  // Striker Line (3)
  LST: {
    id: 'LST',
    label: 'LST',
    role: 'ST',
    xPct: 27,
    yPct: 12,
    pitchX: 0.83,
    pitchY: 0.34,
  },
  ST: {
    id: 'ST',
    label: 'ST',
    role: 'ST',
    xPct: 50,
    yPct: 10,
    pitchX: 0.85,
    pitchY: 0.5,
  },
  RST: {
    id: 'RST',
    label: 'RST',
    role: 'ST',
    xPct: 73,
    yPct: 12,
    pitchX: 0.83,
    pitchY: 0.66,
  },
};

/**
 * Each formation is a list of 11 active positions from the 22-position FM Master Grid.
 */
export const FORMATION_ACTIVE_SLOTS: Record<FormationId, FmSlotId[]> = {
  '4-3-3': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'CDM',
    'LCM',
    'RCM',
    'LAM',
    'ST',
    'RAM',
  ],
  '4-2-3-1': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'LDM',
    'RDM',
    'LAM',
    'CAM',
    'RAM',
    'ST',
  ],
  '4-4-2': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'LM',
    'LCM',
    'RCM',
    'RM',
    'LST',
    'RST',
  ],
  '4-2-2-2': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'LDM',
    'RDM',
    'LAM',
    'RAM',
    'LST',
    'RST',
  ],
  '3-4-2-1': [
    'GK',
    'LCB',
    'CB',
    'RCB',
    'LWB',
    'LDM',
    'RDM',
    'RWB',
    'LAM',
    'RAM',
    'ST',
  ],
  '3-5-2': [
    'GK',
    'LCB',
    'CB',
    'RCB',
    'LWB',
    'CDM',
    'LCM',
    'RCM',
    'RWB',
    'LST',
    'RST',
  ],
  '4-1-4-1': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'CDM',
    'LM',
    'LCM',
    'RCM',
    'RM',
    'ST',
  ],
  '4-3-1-2': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'CDM',
    'LCM',
    'RCM',
    'CAM',
    'LST',
    'RST',
  ],
  '5-3-2': [
    'GK',
    'LWB',
    'LCB',
    'CB',
    'RCB',
    'RWB',
    'CDM',
    'LCM',
    'RCM',
    'LST',
    'RST',
  ],
  '4-2-4': [
    'GK',
    'LB',
    'LCB',
    'RCB',
    'RB',
    'LDM',
    'RDM',
    'LAM',
    'LST',
    'RST',
    'RAM',
  ],
  '3-4-3': [
    'GK',
    'LCB',
    'CB',
    'RCB',
    'LM',
    'LCM',
    'RCM',
    'RM',
    'LAM',
    'ST',
    'RAM',
  ],
  '5-4-1': [
    'GK',
    'LWB',
    'LCB',
    'CB',
    'RCB',
    'RWB',
    'LM',
    'LCM',
    'RCM',
    'RM',
    'ST',
  ],
};

function buildFormationSlots(activeIds: FmSlotId[]): FormationSlot[] {
  return activeIds.map((slotId, idx) => {
    const master = FM_MASTER_GRID[slotId];
    return {
      slotIndex: idx,
      role: master.role,
      label: master.label,
      x: master.pitchX,
      y: master.pitchY,
    };
  });
}

export const FORMATIONS: Record<FormationId, FormationSlot[]> = {
  '4-3-3': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-3-3']),
  '4-2-3-1': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-2-3-1']),
  '4-4-2': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-4-2']),
  '4-2-2-2': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-2-2-2']),
  '3-4-2-1': buildFormationSlots(FORMATION_ACTIVE_SLOTS['3-4-2-1']),
  '3-5-2': buildFormationSlots(FORMATION_ACTIVE_SLOTS['3-5-2']),
  '4-1-4-1': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-1-4-1']),
  '4-3-1-2': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-3-1-2']),
  '5-3-2': buildFormationSlots(FORMATION_ACTIVE_SLOTS['5-3-2']),
  '4-2-4': buildFormationSlots(FORMATION_ACTIVE_SLOTS['4-2-4']),
  '3-4-3': buildFormationSlots(FORMATION_ACTIVE_SLOTS['3-4-3']),
  '5-4-1': buildFormationSlots(FORMATION_ACTIVE_SLOTS['5-4-1']),
};

export const FORMATION_LIST: FormationId[] = [
  '4-3-3',
  '4-2-3-1',
  '4-4-2',
  '4-2-2-2',
  '3-4-2-1',
  '3-5-2',
  '4-1-4-1',
  '4-3-1-2',
  '5-3-2',
  '4-2-4',
  '3-4-3',
  '5-4-1',
];

/**
 * Dynamically detects the tactical formation shape (e.g. "4-2-3-1", "4-2-1-3", "3-2-4-1")
 * from ANY 11 slots occupied on the 22-position FM Master Grid.
 */
export function detectFormationShapeFromLineup(
  lineup: TacticalLineupMap,
  fallbackFormation: FormationId = '4-3-3'
): {
  label: string;
  shortLabel: string;
  isCustom: boolean;
  matchedPreset: FormationId | null;
} {
  const occupied = FM_MASTER_SLOT_IDS.filter((s) => Boolean(lineup[s]));
  const occupiedSet = new Set<FmSlotId>(occupied);

  // Check if occupied slots exactly match one of the 12 preset formations
  for (const preset of FORMATION_LIST) {
    const presetSlots = FORMATION_ACTIVE_SLOTS[preset];
    if (
      occupied.length === 11 &&
      presetSlots.every((s) => occupiedSet.has(s))
    ) {
      return {
        label: preset,
        shortLabel: preset,
        isCustom: false,
        matchedPreset: preset,
      };
    }
  }

  const outfield = occupied.filter((s) => s !== 'GK');
  if (outfield.length === 0) {
    return {
      label: fallbackFormation,
      shortLabel: fallbackFormation,
      isCustom: false,
      matchedPreset: fallbackFormation,
    };
  }

  const defSlots: FmSlotId[] = ['LB', 'LCB', 'CB', 'RCB', 'RB'];
  const wbSlots: FmSlotId[] = ['LWB', 'RWB'];
  const dmSlots: FmSlotId[] = ['LDM', 'CDM', 'RDM'];
  const cmSlots: FmSlotId[] = ['LM', 'LCM', 'CM', 'RCM', 'RM'];
  const amSlots: FmSlotId[] = ['LAM', 'CAM', 'RAM'];
  const stSlots: FmSlotId[] = ['LST', 'ST', 'RST'];

  let defCount = outfield.filter((s) => defSlots.includes(s)).length;
  const wbCount = outfield.filter((s) => wbSlots.includes(s)).length;
  let dmCount = outfield.filter((s) => dmSlots.includes(s)).length;
  const cmCount = outfield.filter((s) => cmSlots.includes(s)).length;
  const amCount = outfield.filter((s) => amSlots.includes(s)).length;
  const stCount = outfield.filter((s) => stSlots.includes(s)).length;

  // If back line has <= 2 pure defenders and wingbacks are used, count wingbacks in defense
  if (defCount <= 2 && wbCount > 0) {
    defCount += wbCount;
  } else if (wbCount > 0) {
    dmCount += wbCount;
  }

  const rawLines = [defCount, dmCount, cmCount, amCount, stCount].filter(
    (n) => n > 0
  );
  // If all 5 lines have players (e.g. 4-1-2-2-1), combine CM+AM or DM+CM into 4 lines if needed
  let lines = rawLines;
  if (rawLines.length === 5) {
    lines = [defCount, dmCount + cmCount, amCount, stCount].filter(
      (n) => n > 0
    );
  }
  const shapeStr = lines.length >= 2 ? lines.join('-') : fallbackFormation;

  return {
    label: `${shapeStr} (Bebas)`,
    shortLabel: shapeStr,
    isCustom: true,
    matchedPreset: null,
  };
}

const COMPATIBLE_ROLES: Record<PositionRole, PositionRole[]> = {
  GK: ['GK'],
  LB: ['LB', 'CB', 'LW'],
  CB: ['CB', 'CDM', 'LB', 'RB'],
  RB: ['RB', 'CB', 'RW'],
  CDM: ['CDM', 'CM', 'CB'],
  CM: ['CM', 'CDM', 'CAM'],
  CAM: ['CAM', 'CM', 'LW', 'RW', 'ST'],
  LW: ['LW', 'RW', 'CAM', 'ST', 'LB'],
  RW: ['RW', 'LW', 'CAM', 'ST', 'RB'],
  ST: ['ST', 'LW', 'RW', 'CAM'],
};

export function getRoleCompatibilityMultiplier(
  playerPosition: PositionRole,
  slotRole: PositionRole
): number {
  if (playerPosition === slotRole) return 1.0;
  if (playerPosition === 'GK' || slotRole === 'GK') return 0.45;
  const compat = COMPATIBLE_ROLES[playerPosition] || [];
  if (compat.includes(slotRole)) return 0.94;
  return 0.82;
}

/**
 * Builds the initial slot-based lineup map `{ [slotId]: playerId }` for a club's starting 11.
 */
export function buildInitialLineupForClub(
  formation: FormationId,
  players: Player[]
): TacticalLineupMap {
  const activeSlots =
    FORMATION_ACTIVE_SLOTS[formation] || FORMATION_ACTIVE_SLOTS['4-3-3'];
  const starters = players
    .filter((p) => p.isStarter)
    .sort((a, b) => a.slotIndex - b.slotIndex);
  const chosen = starters.length === 11 ? starters : players.slice(0, 11);

  const lineup: TacticalLineupMap = {};
  activeSlots.forEach((slotId, idx) => {
    const p = chosen[idx];
    if (p) {
      lineup[slotId] = p.id;
    }
  });
  return lineup;
}

/**
 * Ensures we always have a valid TacticalLineupMap for a club.
 */
export function getClubLineupMap(
  clubOrFormation:
    | {
        tactics: { formation: FormationId };
        players: Player[];
        lineup?: TacticalLineupMap;
      }
    | FormationId,
  maybePlayers?: Player[],
  maybeExistingLineup?: TacticalLineupMap
): TacticalLineupMap {
  const formation: FormationId =
    typeof clubOrFormation === 'string'
      ? clubOrFormation
      : clubOrFormation.tactics.formation;
  const players: Player[] =
    typeof clubOrFormation === 'string'
      ? maybePlayers || []
      : clubOrFormation.players;
  const existingLineup: TacticalLineupMap | undefined =
    typeof clubOrFormation === 'string'
      ? maybeExistingLineup
      : clubOrFormation.lineup;

  if (existingLineup && Object.keys(existingLineup).length > 0) {
    // Filter out any stale playerIds that no longer belong to the club
    const validIds = new Set(players.map((p) => p.id));
    const cleaned: TacticalLineupMap = {};
    const seenPlayers = new Set<string>();
    for (const slotId of FM_MASTER_SLOT_IDS) {
      const pid = existingLineup[slotId];
      if (pid && validIds.has(pid) && !seenPlayers.has(pid)) {
        cleaned[slotId] = pid;
        seenPlayers.add(pid);
      }
    }
    // Automatically migrate legacy 4-2-3-1 saves that used CDM+CM to true 2 DM (LDM+RDM)
    if (
      formation === '4-2-3-1' &&
      cleaned.CDM &&
      cleaned.CM &&
      !cleaned.LDM &&
      !cleaned.RDM
    ) {
      cleaned.LDM = cleaned.CDM;
      cleaned.RDM = cleaned.CM;
      delete cleaned.CDM;
      delete cleaned.CM;
    }
    if (Object.keys(cleaned).length > 0) {
      return cleaned;
    }
  }
  return buildInitialLineupForClub(formation, players);
}

/**
 * Synchronizes `players` array (`isStarter`, `slotIndex`, `assignedSlot`) with a `TacticalLineupMap`.
 */
export function syncPlayersWithLineup(
  players: Player[],
  lineup: TacticalLineupMap,
  formation: FormationId
): Player[] {
  const activeSlots =
    FORMATION_ACTIVE_SLOTS[formation] || FORMATION_ACTIVE_SLOTS['4-3-3'];

  // Order occupied slots: active formation slots first, then any custom master grid slots
  const occupiedSlotsOrder: FmSlotId[] = [
    ...activeSlots.filter((s) => Boolean(lineup[s])),
    ...FM_MASTER_SLOT_IDS.filter(
      (s) => !activeSlots.includes(s) && Boolean(lineup[s])
    ),
  ];

  const playerToSlot = new Map<string, { slotId: FmSlotId; slotIdx: number }>();
  occupiedSlotsOrder.forEach((slotId, idx) => {
    const pid = lineup[slotId];
    if (pid) {
      playerToSlot.set(pid, { slotId, slotIdx: idx });
    }
  });

  let benchCounter = 11;
  return players.map((p) => {
    const assigned = playerToSlot.get(p.id);
    if (assigned) {
      return {
        ...p,
        isStarter: true,
        slotIndex: assigned.slotIdx,
        assignedSlot: assigned.slotId,
      };
    }
    return {
      ...p,
      isStarter: false,
      slotIndex: benchCounter++,
      assignedSlot: undefined,
    };
  });
}

/**
 * Rule 2: When switching formation, active slots change to the 11 positions of `newFormation`.
 * Players in slots that are NOT in `newFormation` are removed from `lineup` and moved to the bench (cadangan).
 */
export function applyFormationChangeToLineup(
  club: {
    tactics: { formation: FormationId };
    players: Player[];
    lineup?: TacticalLineupMap;
  },
  newFormation: FormationId
): { lineup: TacticalLineupMap; players: Player[] } {
  const currentLineup = getClubLineupMap(club);
  const activeSet = new Set<FmSlotId>(
    FORMATION_ACTIVE_SLOTS[newFormation] || FORMATION_ACTIVE_SLOTS['4-3-3']
  );
  const nextLineup: TacticalLineupMap = {};

  for (const slotId of FM_MASTER_SLOT_IDS) {
    const pid = currentLineup[slotId];
    if (pid && activeSet.has(slotId)) {
      nextLineup[slotId] = pid;
    }
  }

  const nextPlayers = syncPlayersWithLineup(
    club.players,
    nextLineup,
    newFormation
  );
  return { lineup: nextLineup, players: nextPlayers };
}

/**
 * Auto-fills any vacant active slots in the current formation using the best compatible bench players.
 */
export function autoFillVacantFormationSlots(club: {
  tactics: { formation: FormationId };
  players: Player[];
  lineup?: TacticalLineupMap;
}): { lineup: TacticalLineupMap; players: Player[] } {
  const formation = club.tactics.formation;
  const currentLineup = getClubLineupMap(club);
  const activeSlots =
    FORMATION_ACTIVE_SLOTS[formation] || FORMATION_ACTIVE_SLOTS['4-3-3'];
  const nextLineup: TacticalLineupMap = { ...currentLineup };

  const usedPlayerIds = new Set<string>(
    Object.values(nextLineup).filter((v): v is string => Boolean(v))
  );

  for (const slotId of activeSlots) {
    if (nextLineup[slotId]) continue;
    if (usedPlayerIds.size >= 11) break;

    const targetRole = FM_MASTER_GRID[slotId].role;
    const candidates = club.players
      .filter((p) => !usedPlayerIds.has(p.id))
      .sort((a, b) => {
        const scoreA =
          a.overall2015 *
          getRoleCompatibilityMultiplier(a.position, targetRole);
        const scoreB =
          b.overall2015 *
          getRoleCompatibilityMultiplier(b.position, targetRole);
        return scoreB - scoreA;
      });

    if (candidates[0]) {
      nextLineup[slotId] = candidates[0].id;
      usedPlayerIds.add(candidates[0].id);
    }
  }

  const nextPlayers = syncPlayersWithLineup(
    club.players,
    nextLineup,
    formation
  );
  return { lineup: nextLineup, players: nextPlayers };
}

/**
 * Smart Formation Switch for UI:
 * Keeps all 11 current starters on the pitch when switching to `newFormation`,
 * automatically mapping players from old slots into the new formation's open slots
 * by best role compatibility (and filling from bench if < 11 were on pitch).
 */
export function applySmartFormationSwitch(
  club: {
    tactics: { formation: FormationId };
    players: Player[];
    lineup?: TacticalLineupMap;
  },
  newFormation: FormationId
): { lineup: TacticalLineupMap; players: Player[] } {
  const currentLineup = getClubLineupMap(club);
  const targetSlots =
    FORMATION_ACTIVE_SLOTS[newFormation] || FORMATION_ACTIVE_SLOTS['4-3-3'];
  const targetSet = new Set<FmSlotId>(targetSlots);
  const nextLineup: TacticalLineupMap = {};
  const usedPlayerIds = new Set<string>();

  // 1. Keep players whose current slot is already part of newFormation
  const displacedPlayers: Player[] = [];
  const playerMap = new Map(club.players.map((p) => [p.id, p]));

  for (const slotId of FM_MASTER_SLOT_IDS) {
    const pid = currentLineup[slotId];
    if (!pid) continue;
    const p = playerMap.get(pid);
    if (!p) continue;
    if (targetSet.has(slotId)) {
      nextLineup[slotId] = pid;
      usedPlayerIds.add(pid);
    } else {
      displacedPlayers.push(p);
    }
  }

  // 2. Map displaced starters into the newly opened slots of newFormation by best compatibility
  const openTargetSlots = targetSlots.filter((s) => !nextLineup[s]);
  for (const slotId of openTargetSlots) {
    const targetRole = FM_MASTER_GRID[slotId].role;
    const availableDisplaced = displacedPlayers
      .filter((p) => !usedPlayerIds.has(p.id))
      .sort((a, b) => {
        const scoreA =
          a.overall2015 *
          getRoleCompatibilityMultiplier(a.position, targetRole);
        const scoreB =
          b.overall2015 *
          getRoleCompatibilityMultiplier(b.position, targetRole);
        return scoreB - scoreA;
      });
    if (availableDisplaced[0]) {
      nextLineup[slotId] = availableDisplaced[0].id;
      usedPlayerIds.add(availableDisplaced[0].id);
    }
  }

  // 3. If fewer than 11 players were on the pitch, fill any remaining open slots from bench
  for (const slotId of targetSlots) {
    if (nextLineup[slotId]) continue;
    if (usedPlayerIds.size >= 11) break;
    const targetRole = FM_MASTER_GRID[slotId].role;
    const benchCandidate = club.players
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
    if (benchCandidate) {
      nextLineup[slotId] = benchCandidate.id;
      usedPlayerIds.add(benchCandidate.id);
    }
  }

  const nextPlayers = syncPlayersWithLineup(
    club.players,
    nextLineup,
    newFormation
  );
  return { lineup: nextLineup, players: nextPlayers };
}

/**
 * Rules 3 & 4: Slot-based Drop Logic
 * - Drop onto empty slot (`!lineup[targetSlotId]`): move player to `targetSlotId`.
 * - Drop onto occupied slot (`lineup[targetSlotId]` exists): swap (`tukeran`).
 * - 1 slot strictly holds at most 1 player (never stacks).
 * - Players can be dragged to ANY of the 22 positions in the Master Grid, even outside the current formation.
 */
export function applySlotDrop(
  club: {
    tactics: { formation: FormationId };
    players: Player[];
    lineup?: TacticalLineupMap;
  },
  draggedPlayerId: string,
  targetSlotId: FmSlotId
): { lineup: TacticalLineupMap; players: Player[] } {
  const formation = club.tactics.formation;
  const nextLineup: TacticalLineupMap = { ...getClubLineupMap(club) };

  // Find if draggedPlayerId is currently assigned to a slot on the pitch
  let sourceSlotId: FmSlotId | undefined;
  for (const slotId of FM_MASTER_SLOT_IDS) {
    if (nextLineup[slotId] === draggedPlayerId) {
      sourceSlotId = slotId;
      break;
    }
  }

  if (sourceSlotId === targetSlotId) {
    return {
      lineup: nextLineup,
      players: syncPlayersWithLineup(club.players, nextLineup, formation),
    };
  }

  const occupantPlayerId = nextLineup[targetSlotId];

  if (!occupantPlayerId) {
    // Target slot is EMPTY -> Move player into targetSlotId
    if (sourceSlotId) {
      delete nextLineup[sourceSlotId];
      nextLineup[targetSlotId] = draggedPlayerId;
    } else {
      // Dragging from bench onto an empty slot on the pitch
      const currentOccupiedSlots = FM_MASTER_SLOT_IDS.filter((s) =>
        Boolean(nextLineup[s])
      );
      if (currentOccupiedSlots.length >= 11) {
        // Keep max 11 players on pitch by replacing the non-GK starter with the closest role to targetSlotId
        const targetRole = FM_MASTER_GRID[targetSlotId].role;
        const nonGkSlots = currentOccupiedSlots.filter((s) => s !== 'GK');
        const sameRoleSlot = nonGkSlots.find(
          (s) => FM_MASTER_GRID[s].role === targetRole
        );
        const slotToVacate =
          sameRoleSlot || nonGkSlots[nonGkSlots.length - 1];
        if (slotToVacate) {
          delete nextLineup[slotToVacate];
        }
      }
      nextLineup[targetSlotId] = draggedPlayerId;
    }
  } else {
    // Target slot is OCCUPIED -> Swap (tukeran)
    if (sourceSlotId) {
      nextLineup[sourceSlotId] = occupantPlayerId;
      nextLineup[targetSlotId] = draggedPlayerId;
    } else {
      // Dragged from bench onto occupied pitch slot -> bench player takes slot, occupant goes to bench
      nextLineup[targetSlotId] = draggedPlayerId;
    }
  }

  const nextPlayers = syncPlayersWithLineup(
    club.players,
    nextLineup,
    formation
  );
  return { lineup: nextLineup, players: nextPlayers };
}
