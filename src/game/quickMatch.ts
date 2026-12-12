import {
  loadSavedCustomPlayers,
  mergeCustomPlayersIntoClubs,
} from './customPlayers.ts';
import { createInitialClubs2015 } from './data2015.ts';
import {
  applySlotDrop,
  applySmartFormationSwitch,
  autoFillVacantFormationSlots,
  getClubLineupMap,
  syncPlayersWithLineup,
} from './formations.ts';
import {
  calculateStandings,
  simulateMatchFixture,
} from './rules.ts';
import type {
  Club,
  Fixture,
  FmSlotId,
  FormationId,
  LiveMatchOverridePayload,
  MatchEvent,
  Player,
  PlayerSeasonStats,
  StandingRow,
  TacticalLineupMap,
  TeamTactics,
  UclGroupId,
} from './types.ts';

export type QuickMatchGroupId =
  | 'A'
  | 'B'
  | 'C'
  | 'D'
  | 'E'
  | 'F'
  | 'G'
  | 'H'
  | 'I'
  | 'J'
  | 'K'
  | 'L';
export type QuickMatchTournamentSize = 8 | 16 | 32 | 48;
export type QuickMatchStage = 'GROUP' | 'R16' | 'QF' | 'SF' | 'FINAL';
export type QuickMatchPhase =
  | 'LOBBY'
  | 'GROUP'
  | 'R16_LEG1'
  | 'R16_LEG2'
  | 'QF_LEG1'
  | 'QF_LEG2'
  | 'SF_LEG1'
  | 'SF_LEG2'
  | 'FINAL_LEG1'
  | 'FINAL_LEG2'
  | 'FINISHED';

export const ALL_QUICK_MATCH_GROUP_IDS: QuickMatchGroupId[] = [
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
];

export function normalizeQuickMatchTournamentSize(
  val: unknown
): QuickMatchTournamentSize {
  if (val === 48) return 48;
  if (val === 32) return 32;
  if (val === 16) return 16;
  return 8;
}

export interface QuickMatchParticipant {
  clientId: string;
  uid?: string;
  managerName: string;
  clubId: string;
  isHost: boolean;
  connected: boolean;
  readyInLobby: boolean;
  readyForRound: boolean;
  joinedAt: number;
}

export interface QuickMatchCompactPlayerState {
  id: string;
  isStarter: boolean;
  slotIndex: number;
  assignedSlot?: FmSlotId;
  condition: number;
  morale: number;
  suspendedMatches?: number;
  stats: PlayerSeasonStats;
}

export interface QuickMatchCompactClubState {
  id: string;
  tactics: TeamTactics;
  lineup?: TacticalLineupMap;
  playerStates: QuickMatchCompactPlayerState[];
}

export interface QuickMatchFixture extends Fixture {
  qmStage: QuickMatchStage;
  roundNumber: number;
  groupId?: QuickMatchGroupId;
  tieId?: string;
  leg?: 1 | 2;
  penaltySummary?: string;
}

export interface QuickMatchTie {
  tieId: string;
  stage: 'R16' | 'QF' | 'SF' | 'FINAL';
  label: string;
  teamAId: string; // Higher seed: plays Leg 1 Away, Leg 2 Home
  teamBId: string; // Lower seed: plays Leg 1 Home, Leg 2 Away
  leg1FixtureId: string;
  leg2FixtureId: string;
  aggA: number;
  aggB: number;
  winnerId?: string;
  decidedBy?: 'AGGREGATE' | 'PENALTIES';
  penaltyScoreA?: number;
  penaltyScoreB?: number;
  penaltySummary?: string;
}

export interface QuickMatchFeedItem {
  id: string;
  text: string;
  timestamp: number;
}

export interface QuickMatchRoomState {
  roomCode: string;
  hostClientId: string;
  tournamentSize: QuickMatchTournamentSize;
  maxHumans: number;
  phase: QuickMatchPhase;
  currentRoundNumber: number;
  participants: QuickMatchParticipant[];
  npcClubIds: string[];
  clubs: Club[];
  groups: Partial<Record<QuickMatchGroupId, string[]>>;
  fixtures: QuickMatchFixture[];
  ties: QuickMatchTie[];
  championClubId?: string;
  championManagerName?: string;
  championIsHuman?: boolean;
  championSummary?: string;
  feedLog: QuickMatchFeedItem[];
  version: number;
  updatedAt: number;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const NPC_PREFERRED_CLUB_IDS = [
  'realmadrid',
  'bayern',
  'barcelona',
  'chelsea',
  'juventus',
  'psg',
  'mancity',
  'dortmund',
  'atletico',
  'arsenal',
  'liverpool',
  'manutd',
  'porto',
  'benfica',
  'ajax',
  'galatasaray',
  'roma',
  'napoli',
  'lyon',
  'monaco',
  'psv',
  'fenerbahce',
  'leverkusen',
  'sevilla',
  'valencia',
  'inter',
  'acmilan',
  'sporting',
];

function createSeededRng(seed: number): () => number {
  let t = (seed >>> 0) || 123456789;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateQuickMatchRoomCode(
  existingCodes: Set<string> = new Set()
): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
      code += ROOM_CODE_ALPHABET[idx];
    }
    if (!existingCodes.has(code)) return code;
  }
  return `QM${String(Date.now()).slice(-4)}`;
}

export function extractRoomCodeFromInput(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';

  // Match full invite link e.g. https://.../?room=AB12CD
  const urlMatch = trimmed.match(/[?&]room=([a-zA-Z0-9_-]{4,16})/i);
  if (urlMatch && urlMatch[1]) {
    return urlMatch[1].replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
  }

  // Match label prefix e.g. "Kode Room: AB12CD" or "Room AB12CD"
  const labeledMatch = trimmed.match(
    /(?:kode(?:\s*room)?|room)\s*[:#-]?\s*([a-zA-Z0-9]{4,10})\b/i
  );
  if (labeledMatch && labeledMatch[1]) {
    return labeledMatch[1].toUpperCase();
  }

  // Direct code input (strip spaces/hyphens)
  const direct = trimmed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  return direct.slice(0, 10);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export function dehydrateClubsForCloud(
  phase: QuickMatchPhase,
  clubs: Club[],
  participantClubIds?: string[]
): QuickMatchCompactClubState[] {
  const activeIdSet = new Set(participantClubIds || []);
  const sourceClubs =
    phase === 'LOBBY'
      ? activeIdSet.size > 0
        ? clubs.filter((c) => activeIdSet.has(c.id)).slice(0, 4)
        : []
      : clubs.slice(0, 48);

  if (sourceClubs.length === 0) {
    return [];
  }

  return sourceClubs.map((club) => {
    const cleanLineup: TacticalLineupMap = {};
    if (club.lineup) {
      for (const [slotKey, playerId] of Object.entries(club.lineup) as Array<
        [FmSlotId, string | undefined]
      >) {
        if (typeof playerId === 'string' && playerId.length > 0) {
          cleanLineup[slotKey] = playerId;
        }
      }
    }
    const item: QuickMatchCompactClubState = {
      id: club.id,
      tactics: { ...club.tactics },
      playerStates: club.players.map((p) => {
        const ps: QuickMatchCompactPlayerState = {
          id: p.id,
          isStarter: Boolean(p.isStarter),
          slotIndex: Math.trunc(p.slotIndex),
          condition: Math.round(p.condition),
          morale: Math.round(p.morale),
          stats: { ...p.stats },
        };
        if (p.assignedSlot) {
          ps.assignedSlot = p.assignedSlot;
        }
        if (typeof p.suspendedMatches === 'number' && p.suspendedMatches > 0) {
          ps.suspendedMatches = Math.trunc(p.suspendedMatches);
        }
        return ps;
      }),
    };
    if (Object.keys(cleanLineup).length > 0) {
      item.lineup = cleanLineup;
    }
    return item;
  });
}

export function hydrateClubsFromCloud(
  clubsState: QuickMatchCompactClubState[] | undefined,
  baseCatalog: Club[] = mergeCustomPlayersIntoClubs(
    createInitialClubs2015(),
    loadSavedCustomPlayers()
  ),
  phase?: QuickMatchPhase
): Club[] {
  const catalog = cloneClubsList(baseCatalog);
  if (!clubsState || clubsState.length === 0) {
    return catalog;
  }
  const byId = new Map<string, Club>(catalog.map((c) => [c.id, c]));
  const hydrated: Club[] = [];
  for (const compact of clubsState) {
    const base = byId.get(compact.id);
    if (!base) continue;
    const stateByPlayerId = new Map(
      (compact.playerStates || []).map((ps) => [ps.id, ps])
    );
    const mergedPlayers: Player[] = base.players.map((player) => {
      const ps = stateByPlayerId.get(player.id);
      if (!ps) return player;
      return {
        ...player,
        isStarter: ps.isStarter,
        slotIndex: ps.slotIndex,
        assignedSlot: ps.assignedSlot,
        condition: ps.condition,
        morale: ps.morale,
        suspendedMatches: ps.suspendedMatches ?? 0,
        stats: { ...player.stats, ...(ps.stats || {}) },
      };
    });
    const mergedClub: Club = {
      ...base,
      tactics: { ...base.tactics, ...(compact.tactics || {}) },
      lineup: compact.lineup ? { ...compact.lineup } : base.lineup,
      players: mergedPlayers,
    };
    hydrated.push(mergedClub);
    byId.set(mergedClub.id, mergedClub);
  }
  if (phase === 'LOBBY') {
    return catalog.map((c) => byId.get(c.id) || c);
  }
  return hydrated.length > 0 ? hydrated : catalog;
}

function appendFeed(
  room: QuickMatchRoomState,
  text: string
): QuickMatchFeedItem[] {
  const entry: QuickMatchFeedItem = {
    id: `qm-feed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text,
    timestamp: Date.now(),
  };
  return [entry, ...room.feedLog].slice(0, 30);
}

function cloneClubsList(clubs: Club[]): Club[] {
  return clubs.map((c) => ({
    ...c,
    tactics: { ...c.tactics },
    lineup: c.lineup ? { ...c.lineup } : undefined,
    players: c.players.map((p) => ({
      ...p,
      abilities: { ...p.abilities },
      traits: [...p.traits],
      stats: { ...p.stats },
    })),
  }));
}

export function createQuickMatchRoom(params: {
  roomCode: string;
  hostClientId: string;
  hostUid?: string;
  hostManagerName: string;
  hostClubId?: string;
  tournamentSize?: QuickMatchTournamentSize;
}): QuickMatchRoomState {
  const allClubs = cloneClubsList(
    mergeCustomPlayersIntoClubs(
      createInitialClubs2015(),
      loadSavedCustomPlayers()
    )
  );
  const defaultClub =
    allClubs.find((c) => c.id === params.hostClubId) ||
    allClubs.find((c) => c.id === 'barcelona') ||
    allClubs[0];
  const cleanName = params.hostManagerName.trim().slice(0, 24) || 'Manajer 1';
  const size: QuickMatchTournamentSize = normalizeQuickMatchTournamentSize(
    params.tournamentSize
  );

  const hostParticipant: QuickMatchParticipant = {
    clientId: params.hostClientId,
    managerName: cleanName,
    clubId: defaultClub.id,
    isHost: true,
    connected: true,
    readyInLobby: true,
    readyForRound: false,
    joinedAt: Date.now(),
  };
  if (params.hostUid) {
    hostParticipant.uid = params.hostUid;
  }

  const room: QuickMatchRoomState = {
    roomCode: params.roomCode.trim().toUpperCase(),
    hostClientId: params.hostClientId,
    tournamentSize: size,
    maxHumans: 4,
    phase: 'LOBBY',
    currentRoundNumber: 0,
    participants: [hostParticipant],
    npcClubIds: [],
    clubs: allClubs,
    groups: {},
    fixtures: [],
    ties: [],
    feedLog: [],
    version: 1,
    updatedAt: Date.now(),
  };

  room.feedLog = appendFeed(
    room,
    `Room ${room.roomCode} dibuat oleh ${cleanName} (${defaultClub.name}).`
  );
  return room;
}

export function joinQuickMatchRoom(
  room: QuickMatchRoomState,
  params: {
    clientId: string;
    uid?: string;
    managerName: string;
    preferredClubId?: string;
  }
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const cleanName =
    params.managerName.trim().slice(0, 24) ||
    `Manajer ${room.participants.length + 1}`;
  const existing = room.participants.find(
    (p) =>
      p.clientId === params.clientId ||
      (Boolean(params.uid) && p.uid === params.uid)
  );
  if (existing) {
    const nextHostClientId =
      existing.isHost ? params.clientId : room.hostClientId;
    const nextParticipants = room.participants.map((p) =>
      p === existing
        ? {
            ...p,
            clientId: params.clientId,
            connected: true,
            managerName: cleanName || p.managerName,
          }
        : p
    );
    return {
      ok: true,
      room: {
        ...room,
        hostClientId: nextHostClientId,
        participants: nextParticipants,
        version: room.version + 1,
        updatedAt: Date.now(),
      },
    };
  }

  if (room.phase !== 'LOBBY') {
    return {
      ok: false,
      error: 'Turnamen di room ini sudah dimulai dan sedang berlangsung.',
    };
  }

  if (room.participants.length >= room.maxHumans) {
    return {
      ok: false,
      error: `Room ${room.roomCode} sudah penuh (maksimal ${room.maxHumans} pemain).`,
    };
  }

  const takenClubs = new Set(room.participants.map((p) => p.clubId));
  let assignedClub = room.clubs.find(
    (c) => c.id === params.preferredClubId && !takenClubs.has(c.id)
  );
  if (!assignedClub) {
    for (const cid of NPC_PREFERRED_CLUB_IDS) {
      if (!takenClubs.has(cid)) {
        assignedClub = room.clubs.find((c) => c.id === cid);
        if (assignedClub) break;
      }
    }
  }
  if (!assignedClub) {
    assignedClub = room.clubs.find((c) => !takenClubs.has(c.id)) || room.clubs[0];
  }

  const newParticipant: QuickMatchParticipant = {
    clientId: params.clientId,
    managerName: cleanName,
    clubId: assignedClub.id,
    isHost: false,
    connected: true,
    readyInLobby: false,
    readyForRound: false,
    joinedAt: Date.now(),
  };
  if (params.uid) {
    newParticipant.uid = params.uid;
  }

  const nextRoom: QuickMatchRoomState = {
    ...room,
    participants: [...room.participants, newParticipant],
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  nextRoom.feedLog = appendFeed(
    nextRoom,
    `${cleanName} bergabung memilih ${assignedClub.name}.`
  );

  return { ok: true, room: nextRoom };
}

export function selectClubInQuickMatchLobby(
  room: QuickMatchRoomState,
  clientId: string,
  clubId: string
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  if (room.phase !== 'LOBBY') {
    return { ok: false, error: 'Klub tidak bisa diganti setelah turnamen dimulai.' };
  }
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di dalam room.' };
  }
  const club = room.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: 'Klub tidak ditemukan.' };
  }
  const takenByOther = room.participants.some(
    (p) => p.clientId !== clientId && p.clubId === clubId
  );
  if (takenByOther) {
    return { ok: false, error: `${club.name} sudah dipilih pemain lain.` };
  }

  const nextRoom: QuickMatchRoomState = {
    ...room,
    participants: room.participants.map((p) =>
      p.clientId === clientId ? { ...p, clubId } : p
    ),
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  nextRoom.feedLog = appendFeed(
    nextRoom,
    `${participant.managerName} memilih klub ${club.name}.`
  );
  return { ok: true, room: nextRoom };
}

export function updateQuickMatchParticipantName(
  room: QuickMatchRoomState,
  clientId: string,
  managerName: string
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const cleanName = managerName.trim().slice(0, 24);
  if (!cleanName) {
    return { ok: false, error: 'Nama manajer tidak boleh kosong.' };
  }
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di dalam room.' };
  }
  if (participant.managerName === cleanName) {
    return { ok: true, room };
  }
  const prevName = participant.managerName;
  const nextRoom: QuickMatchRoomState = {
    ...room,
    participants: room.participants.map((p) =>
      p.clientId === clientId ? { ...p, managerName: cleanName } : p
    ),
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  nextRoom.feedLog = appendFeed(
    nextRoom,
    `${prevName} mengganti nama manajer menjadi ${cleanName}.`
  );
  return { ok: true, room: nextRoom };
}

export function setQuickMatchTournamentSize(
  room: QuickMatchRoomState,
  hostClientId: string,
  size: QuickMatchTournamentSize
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  if (room.phase !== 'LOBBY') {
    return { ok: false, error: 'Ukuran turnamen hanya bisa diubah di Lobby.' };
  }
  if (room.hostClientId !== hostClientId) {
    return { ok: false, error: 'Hanya Host yang dapat mengubah format turnamen.' };
  }
  const normalizedSize = normalizeQuickMatchTournamentSize(size);
  const nextRoom: QuickMatchRoomState = {
    ...room,
    tournamentSize: normalizedSize,
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  nextRoom.feedLog = appendFeed(
    nextRoom,
    `Format turnamen diubah ke ${nextRoom.tournamentSize} Tim (${nextRoom.tournamentSize / 4} Grup × 4 Tim + Knockout 2 Leg).`
  );
  return { ok: true, room: nextRoom };
}

export function toggleQuickMatchLobbyReady(
  room: QuickMatchRoomState,
  clientId: string,
  ready?: boolean
): QuickMatchRoomState {
  if (room.phase !== 'LOBBY') return room;
  const nextParticipants = room.participants.map((p) =>
    p.clientId === clientId
      ? { ...p, readyInLobby: typeof ready === 'boolean' ? ready : !p.readyInLobby }
      : p
  );
  return {
    ...room,
    participants: nextParticipants,
    version: room.version + 1,
    updatedAt: Date.now(),
  };
}

function buildGroupRoundRobinFixtures(
  groupId: QuickMatchGroupId,
  teamIds: string[]
): QuickMatchFixture[] {
  // 4-team round-robin across 3 matchdays
  const [t0, t1, t2, t3] = teamIds;
  const pairings: Array<{ round: number; home: string; away: string }> = [
    { round: 1, home: t0, away: t3 },
    { round: 1, home: t1, away: t2 },
    { round: 2, home: t0, away: t2 },
    { round: 2, home: t3, away: t1 },
    { round: 3, home: t0, away: t1 },
    { round: 3, home: t2, away: t3 },
  ];

  return pairings.map((pair, idx) => ({
    id: `qm-grp-${groupId}-r${pair.round}-${idx + 1}`,
    calendarWeek: pair.round,
    matchday: pair.round,
    competition: 'UCL_GROUP',
    uclGroup: groupId as UclGroupId,
    stageLabel: `Grup ${groupId} · Matchday ${pair.round}/3`,
    homeClubId: pair.home,
    awayClubId: pair.away,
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
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [],
    qmStage: 'GROUP',
    roundNumber: pair.round,
    groupId,
  }));
}

export function startQuickMatchTournament(
  room: QuickMatchRoomState,
  hostClientId: string,
  seed: number = Date.now(),
  options?: { requireAllGuestsReady?: boolean }
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  if (room.phase !== 'LOBBY') {
    return { ok: false, error: 'Turnamen sudah berjalan.' };
  }
  if (room.hostClientId !== hostClientId) {
    return { ok: false, error: 'Hanya Host yang dapat memulai turnamen.' };
  }
  if (room.participants.length === 0) {
    return { ok: false, error: 'Minimal harus ada 1 pemain manusia.' };
  }
  if (options?.requireAllGuestsReady) {
    const unreadyGuests = room.participants.filter(
      (p) => !p.isHost && p.connected && !p.readyInLobby
    );
    if (unreadyGuests.length > 0) {
      const names = unreadyGuests.map((p) => p.managerName).join(', ');
      return {
        ok: false,
        error: `Tunggu semua pemain selesai mengatur formasi & klik Siap di Lobby (${names}).`,
      };
    }
  }

  const rng = createSeededRng(seed);
  const size = normalizeQuickMatchTournamentSize(room.tournamentSize);
  const groupCount = size / 4;
  const groupKeys: QuickMatchGroupId[] = ALL_QUICK_MATCH_GROUP_IDS.slice(
    0,
    groupCount
  );

  const humanClubIds = room.participants.map((p) => p.clubId);
  const selectedSet = new Set<string>(humanClubIds);

  // Fill remaining slots with top European NPC clubs sorted by reputation
  const npcCandidateIds: string[] = [];
  for (const prefId of NPC_PREFERRED_CLUB_IDS) {
    if (!selectedSet.has(prefId) && room.clubs.some((c) => c.id === prefId)) {
      npcCandidateIds.push(prefId);
      selectedSet.add(prefId);
    }
  }
  const remainingSortedClubs = [...room.clubs]
    .filter((c) => !selectedSet.has(c.id))
    .sort((a, b) => b.reputation2015 - a.reputation2015);
  for (const club of remainingSortedClubs) {
    if (!selectedSet.has(club.id)) {
      npcCandidateIds.push(club.id);
      selectedSet.add(club.id);
    }
  }

  // Lightly shuffle NPC pool top tier so tournaments feel fresh
  const topPool = npcCandidateIds.slice(
    0,
    Math.min(npcCandidateIds.length, size + 8)
  );
  for (let i = topPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [topPool[i], topPool[j]] = [topPool[j], topPool[i]];
  }
  const neededNpcs = size - humanClubIds.length;
  const chosenNpcIds = topPool.slice(0, neededNpcs);

  // Distribute humans evenly across groups first, then fill each group to 4 with NPCs
  const groups: Partial<Record<QuickMatchGroupId, string[]>> = {};
  for (const gk of groupKeys) {
    groups[gk] = [];
  }
  humanClubIds.forEach((cid, idx) => {
    const gk = groupKeys[idx % groupKeys.length];
    groups[gk]!.push(cid);
  });

  let npcCursor = 0;
  for (const gk of groupKeys) {
    while (groups[gk]!.length < 4 && npcCursor < chosenNpcIds.length) {
      groups[gk]!.push(chosenNpcIds[npcCursor++]);
    }
  }

  const activeClubIds = new Set<string>([...humanClubIds, ...chosenNpcIds]);
  const tournamentClubs = cloneClubsList(
    room.clubs.filter((c) => activeClubIds.has(c.id))
  ).map((c) => ({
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

  const fixtures: QuickMatchFixture[] = [];
  for (const gk of groupKeys) {
    fixtures.push(...buildGroupRoundRobinFixtures(gk, groups[gk]!));
  }

  const nextRoom: QuickMatchRoomState = {
    ...room,
    phase: 'GROUP',
    currentRoundNumber: 1,
    npcClubIds: chosenNpcIds,
    clubs: tournamentClubs,
    groups,
    fixtures,
    ties: [],
    championClubId: undefined,
    championManagerName: undefined,
    championIsHuman: undefined,
    championSummary: undefined,
    participants: room.participants.map((p) => ({
      ...p,
      readyInLobby: true,
      readyForRound: false,
    })),
    version: room.version + 1,
    updatedAt: Date.now(),
  };

  nextRoom.feedLog = appendFeed(
    nextRoom,
    `Turnamen dimulai! ${room.participants.length} Pemain + ${chosenNpcIds.length} Klub NPC terbagi dalam ${groupKeys.length} Grup.`
  );
  return { ok: true, room: nextRoom };
}

export function computeQuickMatchGroupStandings(
  room: QuickMatchRoomState
): Record<string, StandingRow[]> {
  const result: Record<string, StandingRow[]> = {};
  const groupEntries = Object.entries(room.groups) as Array<
    [QuickMatchGroupId, string[]]
  >;
  for (const [groupId, clubIds] of groupEntries) {
    if (!clubIds || clubIds.length === 0) continue;
    const groupClubs = room.clubs.filter((c) => clubIds.includes(c.id));
    const groupFixtures = room.fixtures.filter(
      (f) => f.qmStage === 'GROUP' && f.groupId === groupId
    );
    result[groupId] = calculateStandings(groupClubs, groupFixtures);
  }
  return result;
}

function createTwoLeggedTieAndFixtures(params: {
  tieId: string;
  stage: 'R16' | 'QF' | 'SF' | 'FINAL';
  label: string;
  teamAId: string;
  teamBId: string;
  leg1Round: number;
  leg2Round: number;
}): { tie: QuickMatchTie; leg1: QuickMatchFixture; leg2: QuickMatchFixture } {
  const compId =
    params.stage === 'R16'
      ? 'UCL_R16'
      : params.stage === 'QF'
      ? 'UCL_QF'
      : params.stage === 'SF'
      ? 'UCL_SF'
      : 'UCL_FINAL';

  const leg1Id = `qm-${params.tieId}-leg1`;
  const leg2Id = `qm-${params.tieId}-leg2`;

  const baseFixture = {
    competition: compId as Fixture['competition'],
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
    homePassAccuracy: 80,
    awayPassAccuracy: 80,
    homeDribbles: 0,
    awayDribbles: 0,
    homeTackles: 0,
    awayTackles: 0,
    events: [] as MatchEvent[],
    qmStage: params.stage,
    tieId: params.tieId,
  };

  // Leg 1: Team B hosts Team A
  const leg1: QuickMatchFixture = {
    ...baseFixture,
    id: leg1Id,
    calendarWeek: params.leg1Round,
    matchday: params.leg1Round,
    roundNumber: params.leg1Round,
    leg: 1,
    stageLabel: `${params.label} · Leg 1`,
    homeClubId: params.teamBId,
    awayClubId: params.teamAId,
  };

  // Leg 2: Team A hosts Team B
  const leg2: QuickMatchFixture = {
    ...baseFixture,
    id: leg2Id,
    calendarWeek: params.leg2Round,
    matchday: params.leg2Round,
    roundNumber: params.leg2Round,
    leg: 2,
    stageLabel: `${params.label} · Leg 2`,
    homeClubId: params.teamAId,
    awayClubId: params.teamBId,
  };

  const tie: QuickMatchTie = {
    tieId: params.tieId,
    stage: params.stage,
    label: params.label,
    teamAId: params.teamAId,
    teamBId: params.teamBId,
    leg1FixtureId: leg1Id,
    leg2FixtureId: leg2Id,
    aggA: 0,
    aggB: 0,
  };

  return { tie, leg1, leg2 };
}

function runQuickMatchPenaltyShootout(
  clubA: Club,
  clubB: Club,
  seed: number
): {
  scoreA: number;
  scoreB: number;
  winnerId: string;
  summary: string;
} {
  const rng = createSeededRng(seed);
  const pickTakers = (club: Club): Player[] =>
    [...club.players]
      .filter((p) => p.isStarter || p.position !== 'GK')
      .sort(
        (a, b) =>
          (b.abilities.penalty_taking ?? b.abilities.shooting) -
          (a.abilities.penalty_taking ?? a.abilities.shooting)
      );
  const pickGkBonus = (club: Club): number => {
    const gk =
      club.players.find((p) => p.isStarter && p.position === 'GK') ||
      club.players.find((p) => p.position === 'GK') ||
      club.players[0];
    return gk ? (gk.overall2015 - 75) * 0.004 : 0;
  };

  const takersA = pickTakers(clubA);
  const takersB = pickTakers(clubB);
  const gkSaveA = pickGkBonus(clubA);
  const gkSaveB = pickGkBonus(clubB);

  let scoreA = 0;
  let scoreB = 0;

  const kickSuccess = (taker: Player | undefined, oppGkBonus: number): boolean => {
    const penRating = taker
      ? taker.abilities.penalty_taking ?? taker.abilities.shooting
      : 72;
    const prob = Math.max(
      0.48,
      Math.min(0.92, 0.74 + (penRating - 75) * 0.007 - oppGkBonus)
    );
    return rng() < prob;
  };

  for (let round = 0; round < 5; round++) {
    const tA = takersA[round % takersA.length];
    if (kickSuccess(tA, gkSaveB)) scoreA++;
    const remA = 4 - round;
    const remB = 5 - round;
    if (scoreA > scoreB + remB || scoreB > scoreA + remA) break;

    const tB = takersB[round % takersB.length];
    if (kickSuccess(tB, gkSaveA)) scoreB++;
    const remB2 = 4 - round;
    if (scoreA > scoreB + remB2 || scoreB > scoreA + remA) break;
  }

  let sdRound = 5;
  while (scoreA === scoreB && sdRound < 14) {
    const tA = takersA[sdRound % takersA.length];
    const tB = takersB[sdRound % takersB.length];
    const hitA = kickSuccess(tA, gkSaveB);
    const hitB = kickSuccess(tB, gkSaveA);
    if (hitA) scoreA++;
    if (hitB) scoreB++;
    sdRound++;
  }

  if (scoreA === scoreB) {
    if (clubA.reputation2015 >= clubB.reputation2015) scoreA++;
    else scoreB++;
  }

  const winnerClub = scoreA > scoreB ? clubA : clubB;
  return {
    scoreA,
    scoreB,
    winnerId: winnerClub.id,
    summary: `Adu Penalti: ${clubA.shortName} ${scoreA} - ${scoreB} ${clubB.shortName} (${winnerClub.shortName} menang)`,
  };
}

function resolveKnockoutTieFromLegs(
  tie: QuickMatchTie,
  fixtures: QuickMatchFixture[],
  clubs: Club[],
  seed: number
): QuickMatchTie {
  const leg1 = fixtures.find((f) => f.id === tie.leg1FixtureId);
  const leg2 = fixtures.find((f) => f.id === tie.leg2FixtureId);
  if (!leg1 || !leg1.played) return tie;

  // Leg 1 is teamB (home) vs teamA (away)
  const aggAFromLeg1 = leg1.awayGoals;
  const aggBFromLeg1 = leg1.homeGoals;

  if (!leg2 || !leg2.played) {
    return {
      ...tie,
      aggA: aggAFromLeg1,
      aggB: aggBFromLeg1,
    };
  }

  // Leg 2 is teamA (home) vs teamB (away)
  const aggA = aggAFromLeg1 + leg2.homeGoals;
  const aggB = aggBFromLeg1 + leg2.awayGoals;

  if (aggA !== aggB) {
    return {
      ...tie,
      aggA,
      aggB,
      winnerId: aggA > aggB ? tie.teamAId : tie.teamBId,
      decidedBy: 'AGGREGATE',
    };
  }

  // Check if Leg 2 was played in 2D and already resolved via a 2D Penalty Shootout event
  const penEvent = leg2.events.find(
    (e) =>
      e.description.includes('ADU PENALTI!') &&
      (e.teamId === tie.teamAId || e.teamId === tie.teamBId)
  );
  if (penEvent) {
    const scoreMatch = penEvent.description.match(/\((\d+)-(\d+)\s*PEN\)/i);
    // In Leg 2, homeClubId is tie.teamAId and awayClubId is tie.teamBId
    const penA = scoreMatch ? Number(scoreMatch[1]) : penEvent.teamId === tie.teamAId ? 5 : 4;
    const penB = scoreMatch ? Number(scoreMatch[2]) : penEvent.teamId === tie.teamBId ? 5 : 4;
    return {
      ...tie,
      aggA,
      aggB,
      winnerId: penEvent.teamId,
      decidedBy: 'PENALTIES',
      penaltyScoreA: penA,
      penaltyScoreB: penB,
      penaltySummary: penEvent.description,
    };
  }

  const clubA = clubs.find((c) => c.id === tie.teamAId)!;
  const clubB = clubs.find((c) => c.id === tie.teamBId)!;
  const shootout = runQuickMatchPenaltyShootout(clubA, clubB, seed);
  return {
    ...tie,
    aggA,
    aggB,
    winnerId: shootout.winnerId,
    decidedBy: 'PENALTIES',
    penaltyScoreA: shootout.scoreA,
    penaltyScoreB: shootout.scoreB,
    penaltySummary: shootout.summary,
  };
}

export function getActiveHumanClientIdsInCurrentRound(
  room: QuickMatchRoomState
): string[] {
  if (room.phase === 'LOBBY' || room.phase === 'FINISHED') return [];
  const roundFixtures = room.fixtures.filter(
    (f) => f.roundNumber === room.currentRoundNumber && !f.played
  );
  const activeClubIds = new Set<string>();
  for (const fix of roundFixtures) {
    activeClubIds.add(fix.homeClubId);
    activeClubIds.add(fix.awayClubId);
  }
  return room.participants
    .filter((p) => activeClubIds.has(p.clubId))
    .map((p) => p.clientId);
}

export function setQuickMatchRoundReady(
  room: QuickMatchRoomState,
  clientId: string,
  ready?: boolean
): QuickMatchRoomState {
  if (room.phase === 'LOBBY' || room.phase === 'FINISHED') return room;
  const targetParticipant = room.participants.find((p) => p.clientId === clientId);
  const nextReady =
    typeof ready === 'boolean'
      ? ready
      : !(targetParticipant?.readyForRound ?? false);
  const nextParticipants = room.participants.map((p) =>
    p.clientId === clientId
      ? {
          ...p,
          readyForRound: nextReady,
        }
      : p
  );
  const updated: QuickMatchRoomState = {
    ...room,
    participants: nextParticipants,
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  if (targetParticipant) {
    updated.feedLog = appendFeed(
      room,
      nextReady
        ? `${targetParticipant.managerName} telah mengunci formasi & strategi untuk Babak ${room.currentRoundNumber}.`
        : `${targetParticipant.managerName} membuka kembali pengaturan formasi Babak ${room.currentRoundNumber}.`
    );
  }
  return updated;
}

export function updateQuickMatchPlayerTactics(
  room: QuickMatchRoomState,
  clientId: string,
  patch: Partial<TeamTactics>
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di room ini.' };
  }
  const club = room.clubs.find((c) => c.id === participant.clubId);
  if (!club) {
    return { ok: false, error: 'Klub pemain tidak ditemukan.' };
  }

  let updatedClub: Club = {
    ...club,
    tactics: { ...club.tactics, ...patch },
  };
  if (patch.formation && patch.formation !== club.tactics.formation) {
    const switched = applySmartFormationSwitch(
      club,
      patch.formation as FormationId
    );
    updatedClub = {
      ...updatedClub,
      lineup: switched.lineup,
      players: switched.players,
    };
  }

  const nextClubs = room.clubs.map((c) =>
    c.id === updatedClub.id ? updatedClub : c
  );

  return {
    ok: true,
    room: {
      ...room,
      clubs: nextClubs,
      version: room.version + 1,
      updatedAt: Date.now(),
    },
  };
}

export function swapQuickMatchClubPlayers(
  room: QuickMatchRoomState,
  clientId: string,
  playerIdA: string,
  playerIdB: string
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di room.' };
  }
  const club = room.clubs.find((c) => c.id === participant.clubId);
  if (!club) {
    return { ok: false, error: 'Klub tidak ditemukan.' };
  }
  const pA = club.players.find((p) => p.id === playerIdA);
  const pB = club.players.find((p) => p.id === playerIdB);
  if (!pA || !pB || pA.id === pB.id) {
    return { ok: false, error: 'Pemain tidak valid untuk ditukar.' };
  }

  const lineup = { ...getClubLineupMap(club) };
  const slotEntryA = Object.entries(lineup).find(([, pid]) => pid === pA.id);
  const slotEntryB = Object.entries(lineup).find(([, pid]) => pid === pB.id);

  if (slotEntryA && slotEntryB) {
    lineup[slotEntryA[0] as keyof typeof lineup] = pB.id;
    lineup[slotEntryB[0] as keyof typeof lineup] = pA.id;
  } else if (slotEntryA && !slotEntryB) {
    lineup[slotEntryA[0] as keyof typeof lineup] = pB.id;
  } else if (!slotEntryA && slotEntryB) {
    lineup[slotEntryB[0] as keyof typeof lineup] = pA.id;
  }

  const syncedPlayers = syncPlayersWithLineup(
    club.players,
    lineup,
    club.tactics.formation
  );
  const updatedClub: Club = {
    ...club,
    lineup,
    players: syncedPlayers,
  };

  return {
    ok: true,
    room: {
      ...room,
      clubs: room.clubs.map((c) => (c.id === updatedClub.id ? updatedClub : c)),
      version: room.version + 1,
      updatedAt: Date.now(),
    },
  };
}

export function dropQuickMatchPlayerToSlot(
  room: QuickMatchRoomState,
  clientId: string,
  draggedPlayerId: string,
  targetSlotId: FmSlotId
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di room.' };
  }
  const club = room.clubs.find((c) => c.id === participant.clubId);
  if (!club) {
    return { ok: false, error: 'Klub tidak ditemukan.' };
  }
  const playerExists = club.players.some((p) => p.id === draggedPlayerId);
  if (!playerExists) {
    return { ok: false, error: 'Pemain tidak valid untuk dipindahkan ke slot.' };
  }

  const dropped = applySlotDrop(club, draggedPlayerId, targetSlotId);
  const updatedClub: Club = {
    ...club,
    lineup: dropped.lineup,
    players: dropped.players,
  };

  return {
    ok: true,
    room: {
      ...room,
      clubs: room.clubs.map((c) => (c.id === updatedClub.id ? updatedClub : c)),
      version: room.version + 1,
      updatedAt: Date.now(),
    },
  };
}

export function autoFillQuickMatchLineup(
  room: QuickMatchRoomState,
  clientId: string
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  const participant = room.participants.find((p) => p.clientId === clientId);
  if (!participant) {
    return { ok: false, error: 'Pemain tidak ditemukan di room.' };
  }
  const club = room.clubs.find((c) => c.id === participant.clubId);
  if (!club) {
    return { ok: false, error: 'Klub tidak ditemukan.' };
  }

  const filled = autoFillVacantFormationSlots(club);
  const updatedClub: Club = {
    ...club,
    lineup: filled.lineup,
    players: filled.players,
  };

  return {
    ok: true,
    room: {
      ...room,
      clubs: room.clubs.map((c) => (c.id === updatedClub.id ? updatedClub : c)),
      version: room.version + 1,
      updatedAt: Date.now(),
    },
  };
}

export interface QuickMatchLiveOverrideInput {
  clubId: string;
  fixtureId?: string;
  override: LiveMatchOverridePayload;
}

export interface SimulateQuickMatchRoundOptions {
  callerClientId?: string;
  requireAllHumansReady?: boolean;
  waitForOtherHumansOnLiveOverride?: boolean;
}

export function simulateQuickMatchCurrentRound(
  room: QuickMatchRoomState,
  seed: number = Date.now(),
  liveOverrideInput?: QuickMatchLiveOverrideInput,
  options?: SimulateQuickMatchRoundOptions
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  if (room.phase === 'LOBBY') {
    return { ok: false, error: 'Tidak ada babak pertandingan yang aktif.' };
  }

  // If a human player submits a 2D liveOverride for a head-to-head fixture that was already recorded by the other human manager moments ago, accept gracefully without error
  if (liveOverrideInput?.override && liveOverrideInput.fixtureId) {
    const existingFix = room.fixtures.find(
      (f) => f.id === liveOverrideInput.fixtureId
    );
    if (existingFix && existingFix.played) {
      return { ok: true, room };
    }
  }

  if (room.phase === 'FINISHED') {
    return { ok: false, error: 'Tidak ada babak pertandingan yang aktif.' };
  }

  const targetRound = room.currentRoundNumber;
  const roundFixtures = room.fixtures.filter(
    (f) => f.roundNumber === targetRound && !f.played
  );
  if (roundFixtures.length === 0) {
    return { ok: false, error: 'Semua laga babak ini sudah selesai dimainkan.' };
  }

  const connectedHumans = room.participants.filter((p) => p.connected);
  const allHumanClubIds = room.participants.map((p) => p.clubId);

  // Guard 1: When instant-simulating without a 2D liveOverride, verify all other connected humans with unplayed fixtures in this round have marked readyForRound
  if (!liveOverrideInput && options?.requireAllHumansReady) {
    const unreadyHumans = connectedHumans.filter((p) => {
      if (
        options.callerClientId &&
        p.clientId === options.callerClientId &&
        connectedHumans.length === 1
      ) {
        return false;
      }
      const hasUnplayedFix = roundFixtures.some(
        (f) =>
          !f.played &&
          (f.homeClubId === p.clubId || f.awayClubId === p.clubId)
      );
      return hasUnplayedFix && !p.readyForRound;
    });
    if (unreadyHumans.length > 0) {
      const names = unreadyHumans.map((p) => p.managerName).join(', ');
      return {
        ok: false,
        error: `Tunggu semua pemain selesai mengatur formasi & klik Siap terlebih dahulu (${names}).`,
      };
    }
  }

  let nextClubs = cloneClubsList(room.clubs);
  let nextFixtures = room.fixtures.map((f) => ({ ...f }));

  // Guard 2: When a player finishes their 2D live match (liveOverrideInput), if another connected human in this round still has an unplayed 2D match, record ONLY this player's 2D match and wait for the other human player to finish their 2D match!
  if (
    liveOverrideInput?.override &&
    options?.waitForOtherHumansOnLiveOverride !== false
  ) {
    const liveFix = roundFixtures.find((fix) =>
      liveOverrideInput.fixtureId
        ? fix.id === liveOverrideInput.fixtureId
        : fix.homeClubId === liveOverrideInput.clubId ||
          fix.awayClubId === liveOverrideInput.clubId
    );
    if (liveFix) {
      const otherUnreadyHumanFixtures = roundFixtures.filter((fix) => {
        if (fix.id === liveFix.id || fix.played) return false;
        return connectedHumans.some(
          (p) => p.clubId === fix.homeClubId || p.clubId === fix.awayClubId
        );
      });

      if (otherUnreadyHumanFixtures.length > 0) {
        const hClub = nextClubs.find((c) => c.id === liveFix.homeClubId)!;
        const aClub = nextClubs.find((c) => c.id === liveFix.awayClubId)!;
        const simResult = simulateMatchFixture(
          liveFix,
          hClub,
          aClub,
          seed + targetRound * 97 + hClub.reputation2015,
          liveOverrideInput.override,
          allHumanClubIds,
          nextFixtures
        );
        nextFixtures = nextFixtures.map((f) =>
          f.id === liveFix.id
            ? {
                ...f,
                ...simResult.updatedFixture,
                qmStage: liveFix.qmStage,
                roundNumber: liveFix.roundNumber,
                groupId: liveFix.groupId,
                tieId: liveFix.tieId,
                leg: liveFix.leg,
              }
            : f
        );
        nextClubs = nextClubs.map((c) => {
          if (c.id === hClub.id) {
            return {
              ...c,
              players: simResult.updatedHomePlayers.map((p) => ({
                ...p,
                condition: Math.min(100, Math.max(76, p.condition + 14)),
                suspendedMatches: 0,
              })),
            };
          }
          if (c.id === aClub.id) {
            return {
              ...c,
              players: simResult.updatedAwayPlayers.map((p) => ({
                ...p,
                condition: Math.min(100, Math.max(76, p.condition + 14)),
                suspendedMatches: 0,
              })),
            };
          }
          return c;
        });

        const waitingNames = connectedHumans
          .filter((p) =>
            otherUnreadyHumanFixtures.some(
              (f) => f.homeClubId === p.clubId || f.awayClubId === p.clubId
            )
          )
          .map((p) => p.managerName)
          .join(', ');

        const partialFeed = appendFeed(
          room,
          `Laga 2D Selesai: ${hClub.shortName} ${simResult.updatedFixture.homeGoals}-${simResult.updatedFixture.awayGoals} ${aClub.shortName}. Menunggu ${waitingNames || 'pemain lain'} menyelesaikan formasi/laga Babak ${targetRound}.`
        );

        return {
          ok: true,
          room: {
            ...room,
            clubs: nextClubs,
            fixtures: nextFixtures,
            participants: room.participants.map((p) =>
              p.clubId === liveFix.homeClubId || p.clubId === liveFix.awayClubId
                ? { ...p, readyForRound: true }
                : p
            ),
            feedLog: partialFeed,
            version: room.version + 1,
            updatedAt: Date.now(),
          },
        };
      }
    }
  }

  const roundResults: string[] = [];

  roundFixtures.forEach((fix, idx) => {
    const hClub = nextClubs.find((c) => c.id === fix.homeClubId)!;
    const aClub = nextClubs.find((c) => c.id === fix.awayClubId)!;
    const useLiveOverride =
      Boolean(liveOverrideInput?.override) &&
      (liveOverrideInput?.fixtureId
        ? fix.id === liveOverrideInput.fixtureId
        : fix.homeClubId === liveOverrideInput?.clubId ||
          fix.awayClubId === liveOverrideInput?.clubId);
    const simResult = simulateMatchFixture(
      fix,
      hClub,
      aClub,
      seed + targetRound * 97 + idx * 31 + hClub.reputation2015,
      useLiveOverride ? liveOverrideInput!.override : undefined,
      allHumanClubIds,
      nextFixtures
    );

    const fullEvents = simResult.updatedFixture.events;

    nextFixtures = nextFixtures.map((f) =>
      f.id === fix.id
        ? {
            ...f,
            ...simResult.updatedFixture,
            events: fullEvents,
            qmStage: fix.qmStage,
            roundNumber: fix.roundNumber,
            groupId: fix.groupId,
            tieId: fix.tieId,
            leg: fix.leg,
          }
        : f
    );

    nextClubs = nextClubs.map((c) => {
      if (c.id === hClub.id) {
        return {
          ...c,
          players: simResult.updatedHomePlayers.map((p) => ({
            ...p,
            condition: Math.min(100, Math.max(76, p.condition + 14)),
            suspendedMatches: 0,
          })),
        };
      }
      if (c.id === aClub.id) {
        return {
          ...c,
          players: simResult.updatedAwayPlayers.map((p) => ({
            ...p,
            condition: Math.min(100, Math.max(76, p.condition + 14)),
            suspendedMatches: 0,
          })),
        };
      }
      return c;
    });
  });

  // Collect all results from targetRound (including any human fixture played earlier in the same round)
  nextFixtures
    .filter((f) => f.roundNumber === targetRound && f.played)
    .forEach((f) => {
      const hc = nextClubs.find((c) => c.id === f.homeClubId);
      const ac = nextClubs.find((c) => c.id === f.awayClubId);
      if (hc && ac) {
        roundResults.push(`${hc.shortName} ${f.homeGoals}-${f.awayGoals} ${ac.shortName}`);
      }
    });

  // Update existing ties aggregate / resolutions
  let nextTies = room.ties.map((tie) =>
    resolveKnockoutTieFromLegs(
      tie,
      nextFixtures,
      nextClubs,
      seed + targetRound * 503
    )
  );

  // Sync penaltySummary onto leg2 fixture if decided by shootout
  for (const tie of nextTies) {
    if (tie.decidedBy === 'PENALTIES' && tie.penaltySummary) {
      nextFixtures = nextFixtures.map((f) =>
        f.id === tie.leg2FixtureId
          ? { ...f, penaltySummary: tie.penaltySummary }
          : f
      );
    }
  }

  let nextPhase: QuickMatchPhase = room.phase;
  let nextRound = targetRound;
  let nextFeed = appendFeed(
    room,
    `Hasil Babak ${targetRound}: ${roundResults.slice(0, 4).join(' · ')}`
  );
  let championClubId = room.championClubId;
  let championManagerName = room.championManagerName;
  let championIsHuman = room.championIsHuman;
  let championSummary = room.championSummary;

  const size = normalizeQuickMatchTournamentSize(room.tournamentSize);

  if (room.phase === 'GROUP') {
    if (targetRound < 3) {
      nextRound = targetRound + 1;
    } else {
      const standings = computeQuickMatchGroupStandings({
        ...room,
        clubs: nextClubs,
        fixtures: nextFixtures,
      });

      if (size === 32) {
        const pairings: Array<[string, string, string]> = [
          [standings.A[0].clubId, standings.B[1].clubId, 'Babak 16 Besar 1'],
          [standings.B[0].clubId, standings.A[1].clubId, 'Babak 16 Besar 2'],
          [standings.C[0].clubId, standings.D[1].clubId, 'Babak 16 Besar 3'],
          [standings.D[0].clubId, standings.C[1].clubId, 'Babak 16 Besar 4'],
          [standings.E[0].clubId, standings.F[1].clubId, 'Babak 16 Besar 5'],
          [standings.F[0].clubId, standings.E[1].clubId, 'Babak 16 Besar 6'],
          [standings.G[0].clubId, standings.H[1].clubId, 'Babak 16 Besar 7'],
          [standings.H[0].clubId, standings.G[1].clubId, 'Babak 16 Besar 8'],
        ];
        pairings.forEach(([aId, bId, lbl], idx) => {
          const built = createTwoLeggedTieAndFixtures({
            tieId: `r16-${idx + 1}`,
            stage: 'R16',
            label: lbl,
            teamAId: aId,
            teamBId: bId,
            leg1Round: 4,
            leg2Round: 5,
          });
          nextTies.push(built.tie);
          nextFixtures.push(built.leg1, built.leg2);
        });
        nextPhase = 'R16_LEG1';
        nextRound = 4;
        nextFeed = [
          {
            id: `qm-r16-${Date.now()}`,
            text: 'Fase Grup (8 Grup · 32 Tim) selesai! 16 klub terbaik lolos ke Babak 16 Besar (2 Leg).',
            timestamp: Date.now(),
          },
          ...nextFeed,
        ].slice(0, 30);
      } else if (size === 48) {
        const gIds: QuickMatchGroupId[] = ALL_QUICK_MATCH_GROUP_IDS.slice(0, 12);
        const winners = gIds
          .map((gk) => standings[gk]?.[0])
          .filter(Boolean)
          .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
        const runnersUp = gIds
          .map((gk) => standings[gk]?.[1])
          .filter(Boolean)
          .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
        const qualified16 = [
          ...winners.map((r) => r.clubId),
          ...runnersUp.slice(0, 4).map((r) => r.clubId),
        ];
        const pairings: Array<[string, string, string]> = [];
        for (let i = 0; i < 8; i++) {
          pairings.push([
            qualified16[i],
            qualified16[15 - i],
            `Babak 16 Besar ${i + 1}`,
          ]);
        }
        pairings.forEach(([aId, bId, lbl], idx) => {
          const built = createTwoLeggedTieAndFixtures({
            tieId: `r16-${idx + 1}`,
            stage: 'R16',
            label: lbl,
            teamAId: aId,
            teamBId: bId,
            leg1Round: 4,
            leg2Round: 5,
          });
          nextTies.push(built.tie);
          nextFixtures.push(built.leg1, built.leg2);
        });
        nextPhase = 'R16_LEG1';
        nextRound = 4;
        nextFeed = [
          {
            id: `qm-r16-48-${Date.now()}`,
            text: 'Fase Grup (12 Grup · 48 Tim) selesai! 12 Juara Grup + 4 Runner-Up Terbaik lolos ke Babak 16 Besar (2 Leg).',
            timestamp: Date.now(),
          },
          ...nextFeed,
        ].slice(0, 30);
      } else if (size === 16) {
        const pairings: Array<[string, string, string]> = [
          [standings.A[0].clubId, standings.B[1].clubId, 'Perempat Final 1'],
          [standings.B[0].clubId, standings.A[1].clubId, 'Perempat Final 2'],
          [standings.C[0].clubId, standings.D[1].clubId, 'Perempat Final 3'],
          [standings.D[0].clubId, standings.C[1].clubId, 'Perempat Final 4'],
        ];
        pairings.forEach(([aId, bId, lbl], idx) => {
          const built = createTwoLeggedTieAndFixtures({
            tieId: `qf-${idx + 1}`,
            stage: 'QF',
            label: lbl,
            teamAId: aId,
            teamBId: bId,
            leg1Round: 4,
            leg2Round: 5,
          });
          nextTies.push(built.tie);
          nextFixtures.push(built.leg1, built.leg2);
        });
        nextPhase = 'QF_LEG1';
        nextRound = 4;
        nextFeed = [
          {
            id: `qm-qf-${Date.now()}`,
            text: 'Fase Grup selesai! 8 tim lolos ke Perempat Final (2 Leg).',
            timestamp: Date.now(),
          },
          ...nextFeed,
        ].slice(0, 30);
      } else {
        const pairings: Array<[string, string, string]> = [
          [standings.A[0].clubId, standings.B[1].clubId, 'Semifinal 1'],
          [standings.B[0].clubId, standings.A[1].clubId, 'Semifinal 2'],
        ];
        pairings.forEach(([aId, bId, lbl], idx) => {
          const built = createTwoLeggedTieAndFixtures({
            tieId: `sf-${idx + 1}`,
            stage: 'SF',
            label: lbl,
            teamAId: aId,
            teamBId: bId,
            leg1Round: 4,
            leg2Round: 5,
          });
          nextTies.push(built.tie);
          nextFixtures.push(built.leg1, built.leg2);
        });
        nextPhase = 'SF_LEG1';
        nextRound = 4;
        nextFeed = [
          {
            id: `qm-sf-${Date.now()}`,
            text: 'Fase Grup selesai! 4 tim terbaik melaju ke Semifinal (2 Leg).',
            timestamp: Date.now(),
          },
          ...nextFeed,
        ].slice(0, 30);
      }
    }
  } else if (room.phase === 'R16_LEG1') {
    nextPhase = 'R16_LEG2';
    nextRound = targetRound + 1;
  } else if (room.phase === 'R16_LEG2') {
    const r16Winners = nextTies
      .filter((t) => t.stage === 'R16')
      .map((t) => t.winnerId || t.teamAId);
    const qfPairings: Array<[string, string, string]> = [
      [r16Winners[0], r16Winners[1], 'Perempat Final 1'],
      [r16Winners[2], r16Winners[3], 'Perempat Final 2'],
      [r16Winners[4], r16Winners[5], 'Perempat Final 3'],
      [r16Winners[6], r16Winners[7], 'Perempat Final 4'],
    ];
    qfPairings.forEach(([aId, bId, lbl], idx) => {
      const built = createTwoLeggedTieAndFixtures({
        tieId: `qf-${idx + 1}`,
        stage: 'QF',
        label: lbl,
        teamAId: aId,
        teamBId: bId,
        leg1Round: targetRound + 1,
        leg2Round: targetRound + 2,
      });
      nextTies.push(built.tie);
      nextFixtures.push(built.leg1, built.leg2);
    });
    nextPhase = 'QF_LEG1';
    nextRound = targetRound + 1;
    nextFeed = [
      {
        id: `qm-qf-from-r16-${Date.now()}`,
        text: 'Babak 16 Besar selesai! 8 klub melaju ke Perempat Final (2 Leg).',
        timestamp: Date.now(),
      },
      ...nextFeed,
    ].slice(0, 30);
  } else if (room.phase === 'QF_LEG1') {
    nextPhase = 'QF_LEG2';
    nextRound = targetRound + 1;
  } else if (room.phase === 'QF_LEG2') {
    const qfWinners = nextTies
      .filter((t) => t.stage === 'QF')
      .map((t) => t.winnerId || t.teamAId);
    const sfPairings: Array<[string, string, string]> = [
      [qfWinners[0], qfWinners[2], 'Semifinal 1'],
      [qfWinners[1], qfWinners[3], 'Semifinal 2'],
    ];
    sfPairings.forEach(([aId, bId, lbl], idx) => {
      const built = createTwoLeggedTieAndFixtures({
        tieId: `sf-${idx + 1}`,
        stage: 'SF',
        label: lbl,
        teamAId: aId,
        teamBId: bId,
        leg1Round: targetRound + 1,
        leg2Round: targetRound + 2,
      });
      nextTies.push(built.tie);
      nextFixtures.push(built.leg1, built.leg2);
    });
    nextPhase = 'SF_LEG1';
    nextRound = targetRound + 1;
    nextFeed = [
      {
        id: `qm-sf2-${Date.now()}`,
        text: 'Perempat Final selesai! Semifinal 2 Leg siap dimulai.',
        timestamp: Date.now(),
      },
      ...nextFeed,
    ].slice(0, 30);
  } else if (room.phase === 'SF_LEG1') {
    nextPhase = 'SF_LEG2';
    nextRound = targetRound + 1;
  } else if (room.phase === 'SF_LEG2') {
    const sfWinners = nextTies
      .filter((t) => t.stage === 'SF')
      .map((t) => t.winnerId || t.teamAId);
    const finalBuilt = createTwoLeggedTieAndFixtures({
      tieId: 'final',
      stage: 'FINAL',
      label: 'FINAL TURNAMEN · 2 LEG',
      teamAId: sfWinners[0],
      teamBId: sfWinners[1],
      leg1Round: targetRound + 1,
      leg2Round: targetRound + 2,
    });
    nextTies.push(finalBuilt.tie);
    nextFixtures.push(finalBuilt.leg1, finalBuilt.leg2);
    nextPhase = 'FINAL_LEG1';
    nextRound = targetRound + 1;
    const cA = nextClubs.find((c) => c.id === sfWinners[0]);
    const cB = nextClubs.find((c) => c.id === sfWinners[1]);
    nextFeed = [
      {
        id: `qm-final-set-${Date.now()}`,
        text: `Partai Puncak FINAL 2 LEG: ${cA?.name || sfWinners[0]} vs ${cB?.name || sfWinners[1]}!`,
        timestamp: Date.now(),
      },
      ...nextFeed,
    ].slice(0, 30);
  } else if (room.phase === 'FINAL_LEG1') {
    nextPhase = 'FINAL_LEG2';
    nextRound = targetRound + 1;
  } else if (room.phase === 'FINAL_LEG2') {
    nextPhase = 'FINISHED';
    const finalTie = nextTies.find((t) => t.stage === 'FINAL');
    const champId = finalTie?.winnerId || finalTie?.teamAId;
    if (champId) {
      championClubId = champId;
      const champClub = nextClubs.find((c) => c.id === champId);
      const champHuman = room.participants.find((p) => p.clubId === champId);
      championIsHuman = Boolean(champHuman);
      championManagerName =
        champHuman?.managerName || champClub?.manager2015 || 'Pelatih NPC';
      championSummary = finalTie?.penaltySummary
        ? `Agregat ${finalTie.aggA}-${finalTie.aggB} (${finalTie.penaltySummary})`
        : `Menang Agregat Final 2 Leg (${finalTie?.aggA ?? 0}-${finalTie?.aggB ?? 0})`;
      nextFeed = [
        {
          id: `qm-champ-${Date.now()}`,
          text: `🏆 JUARA TURNAMEN: ${champClub?.name || champId} (${championManagerName}) — ${championSummary}!`,
          timestamp: Date.now(),
        },
        ...nextFeed,
      ].slice(0, 30);
    }
  }

  return {
    ok: true,
    room: {
      ...room,
      phase: nextPhase,
      currentRoundNumber: nextRound,
      clubs: nextClubs,
      fixtures: nextFixtures,
      ties: nextTies,
      championClubId,
      championManagerName,
      championIsHuman,
      championSummary,
      participants: room.participants.map((p) => ({
        ...p,
        readyForRound: false,
      })),
      feedLog: nextFeed,
      version: room.version + 1,
      updatedAt: Date.now(),
    },
  };
}

export function resetQuickMatchToLobby(
  room: QuickMatchRoomState,
  hostClientId: string
): { ok: true; room: QuickMatchRoomState } | { ok: false; error: string } {
  if (room.hostClientId !== hostClientId) {
    return { ok: false, error: 'Hanya Host yang dapat mereset turnamen ke Lobby.' };
  }
  const freshClubs = cloneClubsList(
    mergeCustomPlayersIntoClubs(
      createInitialClubs2015(),
      loadSavedCustomPlayers()
    )
  );
  const nextRoom: QuickMatchRoomState = {
    ...room,
    phase: 'LOBBY',
    currentRoundNumber: 0,
    npcClubIds: [],
    clubs: freshClubs,
    groups: {},
    fixtures: [],
    ties: [],
    championClubId: undefined,
    championManagerName: undefined,
    championIsHuman: undefined,
    championSummary: undefined,
    participants: room.participants.map((p) => ({
      ...p,
      readyInLobby: p.isHost,
      readyForRound: false,
    })),
    version: room.version + 1,
    updatedAt: Date.now(),
  };
  nextRoom.feedLog = appendFeed(
    nextRoom,
    'Room direset ke Lobby untuk turnamen baru.'
  );
  return { ok: true, room: nextRoom };
}
