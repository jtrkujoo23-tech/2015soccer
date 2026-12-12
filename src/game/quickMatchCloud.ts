import type { User } from 'firebase/auth';
import {
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type FieldValue,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  autoFillQuickMatchLineup,
  createQuickMatchRoom,
  dehydrateClubsForCloud,
  dropQuickMatchPlayerToSlot,
  extractRoomCodeFromInput,
  generateQuickMatchRoomCode,
  hydrateClubsFromCloud,
  joinQuickMatchRoom,
  normalizeQuickMatchTournamentSize,
  resetQuickMatchToLobby,
  selectClubInQuickMatchLobby,
  setQuickMatchRoundReady,
  setQuickMatchTournamentSize,
  simulateQuickMatchCurrentRound,
  startQuickMatchTournament,
  stripUndefinedDeep,
  swapQuickMatchClubPlayers,
  toggleQuickMatchLobbyReady,
  updateQuickMatchParticipantName,
  updateQuickMatchPlayerTactics,
  type QuickMatchCompactClubState,
  type QuickMatchFeedItem,
  type QuickMatchFixture,
  type QuickMatchGroupId,
  type QuickMatchParticipant,
  type QuickMatchPhase,
  type QuickMatchRoomState,
  type QuickMatchTie,
  type QuickMatchTournamentSize,
} from './quickMatch';
import type { Club, FmSlotId, LiveMatchOverridePayload, TeamTactics } from './types';

export interface CloudQuickMatchRoomResult {
  room: QuickMatchRoomState;
  hostUid: string;
}

export class QuickMatchCloudValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'QuickMatchCloudValidationError';
  }
}

interface FirestoreQuickMatchDoc {
  roomCode: string;
  hostUid: string;
  hostClientId: string;
  tournamentSize: QuickMatchTournamentSize;
  maxHumans: number;
  phase: QuickMatchPhase;
  currentRoundNumber: number;
  participantUids: string[];
  participants: QuickMatchParticipant[];
  npcClubIds: string[];
  clubsState: QuickMatchCompactClubState[];
  groups: Partial<Record<QuickMatchGroupId, string[]>>;
  fixtures: QuickMatchFixture[];
  ties: QuickMatchTie[];
  championClubId?: string;
  championManagerName?: string;
  championIsHuman?: boolean;
  championSummary?: string;
  feedLog: QuickMatchFeedItem[];
  version: number;
  createdAt: Timestamp | FieldValue;
  updatedAt: Timestamp | FieldValue;
}

function getRoomCollectionPath(roomCode: string): string {
  return `quickMatchRooms/${roomCode}`;
}

function toTimestampMillis(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return Date.now();
}

export function hydrateRoomFromCloudDoc(
  raw: Record<string, unknown>,
  baseCatalog?: Club[]
): CloudQuickMatchRoomResult {
  const phase = ((raw.phase as QuickMatchPhase) || 'LOBBY') as QuickMatchPhase;
  const clubsState = Array.isArray(raw.clubsState)
    ? (raw.clubsState as QuickMatchCompactClubState[])
    : [];
  const clubs = hydrateClubsFromCloud(clubsState, baseCatalog, phase);
  const participants = Array.isArray(raw.participants)
    ? (raw.participants as QuickMatchParticipant[])
    : [];
  const room: QuickMatchRoomState = {
    roomCode: String(raw.roomCode || ''),
    hostClientId: String(raw.hostClientId || ''),
    tournamentSize: normalizeQuickMatchTournamentSize(raw.tournamentSize),
    maxHumans: typeof raw.maxHumans === 'number' ? raw.maxHumans : 4,
    phase,
    currentRoundNumber:
      typeof raw.currentRoundNumber === 'number' ? raw.currentRoundNumber : 0,
    participants,
    npcClubIds: Array.isArray(raw.npcClubIds)
      ? (raw.npcClubIds as string[])
      : [],
    clubs,
    groups:
      raw.groups && typeof raw.groups === 'object'
        ? (raw.groups as Partial<Record<QuickMatchGroupId, string[]>>)
        : {},
    fixtures: Array.isArray(raw.fixtures)
      ? (raw.fixtures as QuickMatchFixture[])
      : [],
    ties: Array.isArray(raw.ties) ? (raw.ties as QuickMatchTie[]) : [],
    championClubId:
      typeof raw.championClubId === 'string' ? raw.championClubId : undefined,
    championManagerName:
      typeof raw.championManagerName === 'string'
        ? raw.championManagerName
        : undefined,
    championIsHuman:
      typeof raw.championIsHuman === 'boolean'
        ? raw.championIsHuman
        : undefined,
    championSummary:
      typeof raw.championSummary === 'string' ? raw.championSummary : undefined,
    feedLog: Array.isArray(raw.feedLog)
      ? (raw.feedLog as QuickMatchFeedItem[])
      : [],
    version: typeof raw.version === 'number' ? raw.version : 1,
    updatedAt: toTimestampMillis(raw.updatedAt),
  };

  return {
    room,
    hostUid: String(raw.hostUid || ''),
  };
}

function buildSanitizedFeed(feedLog: QuickMatchFeedItem[]): QuickMatchFeedItem[] {
  return feedLog.slice(0, 30).map((item) => ({
    id: String(item.id || `feed-${Date.now()}`).slice(0, 80),
    text: String(item.text || '').slice(0, 220),
    timestamp:
      typeof item.timestamp === 'number' ? Math.trunc(item.timestamp) : Date.now(),
  }));
}

function buildSanitizedParticipants(
  participants: QuickMatchParticipant[]
): QuickMatchParticipant[] {
  return participants.slice(0, 4).map((p) => {
    const clean: QuickMatchParticipant = {
      clientId: String(p.clientId).slice(0, 128),
      managerName: String(p.managerName || 'Manajer').slice(0, 24),
      clubId: String(p.clubId || 'barcelona').slice(0, 64),
      isHost: Boolean(p.isHost),
      connected: Boolean(p.connected),
      readyInLobby: Boolean(p.readyInLobby),
      readyForRound: Boolean(p.readyForRound),
      joinedAt:
        typeof p.joinedAt === 'number' ? Math.trunc(p.joinedAt) : Date.now(),
    };
    if (p.uid) {
      clean.uid = String(p.uid).slice(0, 128);
    }
    return clean;
  });
}

function extractParticipantUids(
  participants: QuickMatchParticipant[],
  fallbackUid: string
): string[] {
  return participants
    .slice(0, 4)
    .map((p) => String(p.uid || fallbackUid).slice(0, 128));
}

function resolveActingClientId(
  room: QuickMatchRoomState,
  uid: string,
  clientId: string
): string {
  const byUid = room.participants.find((p) => p.uid === uid);
  if (byUid) return byUid.clientId;
  return clientId;
}

function sanitizeCloudClientId(rawClientId: string): string {
  const cleaned = String(rawClientId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 128);
  return cleaned.length > 0 ? cleaned : `qm-${Date.now().toString(36)}`;
}

export async function createCloudQuickMatchRoom(params: {
  user: User;
  clientId: string;
  managerName: string;
  clubId?: string;
  tournamentSize?: QuickMatchTournamentSize;
}): Promise<CloudQuickMatchRoomResult> {
  if (!params.user.emailVerified) {
    throw new QuickMatchCloudValidationError(
      'Akun Google Anda belum terverifikasi email.'
    );
  }

  const safeClientId = sanitizeCloudClientId(params.clientId);

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateQuickMatchRoomCode();
    const path = getRoomCollectionPath(roomCode);
    const roomRef = doc(db, 'quickMatchRooms', roomCode);

    const room = createQuickMatchRoom({
      roomCode,
      hostClientId: safeClientId,
      hostUid: params.user.uid,
      hostManagerName: params.managerName,
      hostClubId: params.clubId,
      tournamentSize: params.tournamentSize,
    });

    const docBase = stripUndefinedDeep({
      roomCode: room.roomCode,
      hostUid: params.user.uid,
      hostClientId: safeClientId,
      tournamentSize: normalizeQuickMatchTournamentSize(room.tournamentSize),
      maxHumans: 4,
      phase: 'LOBBY' as const,
      currentRoundNumber: 0,
      participantUids: [params.user.uid],
      participants: buildSanitizedParticipants(room.participants),
      npcClubIds: [] as string[],
      clubsState: [] as QuickMatchCompactClubState[],
      groups: {} as Partial<Record<QuickMatchGroupId, string[]>>,
      fixtures: [] as QuickMatchFixture[],
      ties: [] as QuickMatchTie[],
      feedLog: buildSanitizedFeed(room.feedLog),
      version: 1,
    });

    const docPayload: FirestoreQuickMatchDoc = {
      ...docBase,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      const created = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (snap.exists()) {
          return false;
        }
        tx.set(roomRef, docPayload);
        return true;
      });
      if (created) {
        return { room, hostUid: params.user.uid };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  }

  throw new QuickMatchCloudValidationError(
    'Gagal membuat kode room unik. Silakan coba lagi.'
  );
}

export async function joinCloudQuickMatchRoom(params: {
  user: User;
  clientId: string;
  roomCodeInput: string;
  managerName: string;
  preferredClubId?: string;
}): Promise<CloudQuickMatchRoomResult> {
  const code = extractRoomCodeFromInput(params.roomCodeInput);
  if (!/^[A-Z0-9]{4,10}$/.test(code)) {
    throw new QuickMatchCloudValidationError(
      'Format kode room tidak valid. Gunakan 4–10 huruf/angka (contoh: AB12CD).'
    );
  }
  const path = getRoomCollectionPath(code);
  const roomRef = doc(db, 'quickMatchRooms', code);

  const safeClientId = sanitizeCloudClientId(params.clientId);

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new QuickMatchCloudValidationError(
          `Room ${code} tidak ditemukan atau sudah ditutup.`
        );
      }
      const raw = snap.data() as Record<string, unknown>;
      const existingUids = Array.isArray(raw.participantUids)
        ? (raw.participantUids as string[])
        : [];
      const wasParticipant = existingUids.includes(params.user.uid);
      const { room, hostUid } = hydrateRoomFromCloudDoc(raw);

      const joined = joinQuickMatchRoom(room, {
        clientId: safeClientId,
        uid: params.user.uid,
        managerName: params.managerName,
        preferredClubId: params.preferredClubId,
      });

      if (!joined.ok) {
        throw new QuickMatchCloudValidationError(joined.error);
      }

      const nextParticipants = buildSanitizedParticipants(
        joined.room.participants
      );
      const nextUids = extractParticipantUids(
        joined.room.participants,
        params.user.uid
      );

      if (!wasParticipant) {
        tx.update(roomRef, {
          participants: stripUndefinedDeep(nextParticipants),
          participantUids: nextUids,
          feedLog: buildSanitizedFeed(joined.room.feedLog),
          version: Math.trunc(joined.room.version),
          updatedAt: serverTimestamp(),
        });
      } else if (room.phase !== 'FINISHED') {
        const updateData: Record<string, unknown> = {
          participants: stripUndefinedDeep(nextParticipants),
          version: Math.trunc(joined.room.version),
          updatedAt: serverTimestamp(),
        };
        if (hostUid === params.user.uid) {
          updateData.hostClientId = joined.room.hostClientId.slice(0, 128);
        }
        tx.update(roomRef, updateData);
      }

      return { room: joined.room, hostUid };
    });
  } catch (error) {
    if (error instanceof QuickMatchCloudValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncCloudQuickMatchRoom(params: {
  user: User;
  clientId: string;
  roomCode: string;
}): Promise<CloudQuickMatchRoomResult | null> {
  const code = extractRoomCodeFromInput(params.roomCode);
  if (!/^[A-Z0-9]{4,10}$/.test(code)) return null;
  const path = getRoomCollectionPath(code);
  const roomRef = doc(db, 'quickMatchRooms', code);

  const safeClientId = sanitizeCloudClientId(params.clientId);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    const hydrated = hydrateRoomFromCloudDoc(raw);
    const existingPart = hydrated.room.participants.find(
      (p) => p.uid === params.user.uid || p.clientId === safeClientId
    );
    if (!existingPart) return null;

    if (
      hydrated.room.phase !== 'FINISHED' &&
      (!existingPart.connected || existingPart.clientId !== safeClientId)
    ) {
      return await runTransaction(db, async (tx) => {
        const freshSnap = await tx.get(roomRef);
        if (!freshSnap.exists()) return null;
        const freshRaw = freshSnap.data() as Record<string, unknown>;
        const fresh = hydrateRoomFromCloudDoc(freshRaw);
        if (fresh.room.phase === 'FINISHED') return fresh;
        const target = fresh.room.participants.find(
          (p) => p.uid === params.user.uid || p.clientId === safeClientId
        );
        if (!target) return null;
        const nextParticipants = fresh.room.participants.map((p) =>
          p === target
            ? {
                ...p,
                clientId: safeClientId,
                connected: true,
              }
            : p
        );
        const nextVersion = fresh.room.version + 1;
        const updateData: Record<string, unknown> = {
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(nextParticipants)
          ),
          version: Math.trunc(nextVersion),
          updatedAt: serverTimestamp(),
        };
        if (fresh.hostUid === params.user.uid) {
          updateData.hostClientId = safeClientId;
        }
        tx.update(roomRef, updateData);
        return {
          room: {
            ...fresh.room,
            hostClientId:
              fresh.hostUid === params.user.uid
                ? safeClientId
                : fresh.room.hostClientId,
            participants: nextParticipants,
            version: nextVersion,
            updatedAt: Date.now(),
          },
          hostUid: fresh.hostUid,
        };
      });
    }

    return hydrated;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeCloudQuickMatchRoom(params: {
  roomCode: string;
  onRoomUpdate: (result: CloudQuickMatchRoomResult) => void;
  onRoomMissing: () => void;
  onPermissionOrSyncError: (err: unknown) => void;
}): Unsubscribe {
  const code = extractRoomCodeFromInput(params.roomCode);
  const path = getRoomCollectionPath(code);
  const roomRef = doc(db, 'quickMatchRooms', code);

  return onSnapshot(
    roomRef,
    (snap) => {
      if (!snap.exists()) {
        params.onRoomMissing();
        return;
      }
      const raw = snap.data() as Record<string, unknown>;
      params.onRoomUpdate(hydrateRoomFromCloudDoc(raw));
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrappedErr) {
        params.onPermissionOrSyncError(wrappedErr);
      }
    }
  );
}

export async function mutateCloudQuickMatchRoom(params: {
  user: User;
  clientId: string;
  roomCode: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: true; left?: boolean; result?: CloudQuickMatchRoomResult }> {
  const code = extractRoomCodeFromInput(params.roomCode);
  const path = getRoomCollectionPath(code);
  const roomRef = doc(db, 'quickMatchRooms', code);
  const type = String(params.payload.type || '');
  const safeClientId = sanitizeCloudClientId(params.clientId);

  try {
    if (type === 'room:leave') {
      const outcome = await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) {
          return { deleted: true } as const;
        }
        const raw = snap.data() as Record<string, unknown>;
        const { room, hostUid } = hydrateRoomFromCloudDoc(raw);
        const actingId = resolveActingClientId(
          room,
          params.user.uid,
          safeClientId
        );

        if (room.phase === 'LOBBY') {
          const remaining = room.participants.filter(
            (p) => p.uid !== params.user.uid && p.clientId !== actingId
          );
          if (remaining.length === 0) {
            return { deleteAlone: hostUid === params.user.uid } as const;
          }
          const remainingUids = extractParticipantUids(
            remaining,
            params.user.uid
          );
          if (hostUid === params.user.uid) {
            const newHost = remaining[0];
            const newHostUid = String(newHost.uid || remainingUids[0]);
            const nextParticipants = buildSanitizedParticipants(
              remaining.map((p, idx) => ({ ...p, isHost: idx === 0 }))
            );
            const nextFeed = buildSanitizedFeed([
              {
                id: `qm-host-left-${Date.now()}`,
                text: `Host berpindah ke ${newHost.managerName}.`,
                timestamp: Date.now(),
              },
              ...room.feedLog,
            ]);
            tx.update(roomRef, {
              hostUid: newHostUid,
              hostClientId: newHost.clientId.slice(0, 128),
              participants: stripUndefinedDeep(nextParticipants),
              participantUids: remainingUids,
              feedLog: nextFeed,
              version: Math.trunc(room.version + 1),
              updatedAt: serverTimestamp(),
            });
          } else {
            const leaver = room.participants.find(
              (p) => p.uid === params.user.uid || p.clientId === actingId
            );
            const nextParticipants = buildSanitizedParticipants(remaining);
            const nextFeed = buildSanitizedFeed([
              {
                id: `qm-left-${Date.now()}`,
                text: `${leaver?.managerName || 'Pemain'} keluar dari room.`,
                timestamp: Date.now(),
              },
              ...room.feedLog,
            ]);
            tx.update(roomRef, {
              participants: stripUndefinedDeep(nextParticipants),
              participantUids: remainingUids,
              feedLog: nextFeed,
              version: Math.trunc(room.version + 1),
              updatedAt: serverTimestamp(),
            });
          }
          return { deleted: false } as const;
        } else if (room.phase !== 'FINISHED') {
          const nextParticipants = buildSanitizedParticipants(
            room.participants.map((p) =>
              p.uid === params.user.uid || p.clientId === actingId
                ? { ...p, connected: false }
                : p
            )
          );
          tx.update(roomRef, {
            participants: stripUndefinedDeep(nextParticipants),
            version: Math.trunc(room.version + 1),
            updatedAt: serverTimestamp(),
          });
          return { deleted: false } as const;
        } else {
          return { deleted: false } as const;
        }
      });

      if ('deleteAlone' in outcome && outcome.deleteAlone) {
        try {
          await deleteDoc(roomRef);
        } catch (delErr) {
          handleFirestoreError(delErr, OperationType.DELETE, path);
        }
      }
      return { ok: true, left: true };
    }

    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new QuickMatchCloudValidationError(
          `Room ${code} tidak ditemukan atau sudah berakhir.`
        );
      }
      const raw = snap.data() as Record<string, unknown>;
      const { room, hostUid } = hydrateRoomFromCloudDoc(raw);
      const actingId = resolveActingClientId(
        room,
        params.user.uid,
        safeClientId
      );
      const isCloudHost = hostUid === params.user.uid;
      const normalizedRoom: QuickMatchRoomState = isCloudHost
        ? { ...room, hostClientId: actingId }
        : room;

      if (type === 'room:select_club') {
        const res = selectClubInQuickMatchLobby(
          normalizedRoom,
          actingId,
          String(params.payload.clubId || '')
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        tx.update(roomRef, {
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(res.room.participants)
          ),
          feedLog: buildSanitizedFeed(res.room.feedLog),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:update_name') {
        const res = updateQuickMatchParticipantName(
          normalizedRoom,
          actingId,
          String(params.payload.managerName || '')
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        tx.update(roomRef, {
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(res.room.participants)
          ),
          feedLog: buildSanitizedFeed(res.room.feedLog),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:set_size') {
        const res = setQuickMatchTournamentSize(
          normalizedRoom,
          actingId,
          normalizeQuickMatchTournamentSize(params.payload.size)
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        tx.update(roomRef, {
          tournamentSize: normalizeQuickMatchTournamentSize(
            res.room.tournamentSize
          ),
          feedLog: buildSanitizedFeed(res.room.feedLog),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:lobby_ready') {
        const next = toggleQuickMatchLobbyReady(
          normalizedRoom,
          actingId,
          typeof params.payload.ready === 'boolean'
            ? params.payload.ready
            : undefined
        );
        tx.update(roomRef, {
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(next.participants)
          ),
          version: Math.trunc(next.version),
          updatedAt: serverTimestamp(),
        });
        return { room: next, hostUid };
      }

      if (type === 'room:start_tournament') {
        const res = startQuickMatchTournament(
          normalizedRoom,
          actingId,
          Date.now(),
          { requireAllGuestsReady: true }
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        tx.update(roomRef, {
          phase: res.room.phase,
          currentRoundNumber: Math.trunc(res.room.currentRoundNumber),
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(res.room.participants)
          ),
          npcClubIds: res.room.npcClubIds,
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(res.room.phase, res.room.clubs, [
              ...res.room.participants.map((p) => p.clubId),
              ...res.room.npcClubIds,
            ])
          ),
          groups: stripUndefinedDeep(res.room.groups),
          fixtures: stripUndefinedDeep(res.room.fixtures),
          ties: stripUndefinedDeep(res.room.ties),
          feedLog: buildSanitizedFeed(res.room.feedLog),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:update_tactics') {
        const res = updateQuickMatchPlayerTactics(
          normalizedRoom,
          actingId,
          (params.payload.tactics || {}) as Partial<TeamTactics>
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        const partClubIds = [
          ...res.room.participants.map((p) => p.clubId),
          ...res.room.npcClubIds,
        ];
        tx.update(roomRef, {
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(res.room.phase, res.room.clubs, partClubIds)
          ),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:swap_players') {
        const res = swapQuickMatchClubPlayers(
          normalizedRoom,
          actingId,
          String(params.payload.playerIdA || ''),
          String(params.payload.playerIdB || '')
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        const partClubIds = [
          ...res.room.participants.map((p) => p.clubId),
          ...res.room.npcClubIds,
        ];
        tx.update(roomRef, {
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(res.room.phase, res.room.clubs, partClubIds)
          ),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:drop_player_to_slot') {
        const res = dropQuickMatchPlayerToSlot(
          normalizedRoom,
          actingId,
          String(params.payload.draggedPlayerId || ''),
          String(params.payload.targetSlotId || 'ST') as FmSlotId
        );
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        const partClubIds = [
          ...res.room.participants.map((p) => p.clubId),
          ...res.room.npcClubIds,
        ];
        tx.update(roomRef, {
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(res.room.phase, res.room.clubs, partClubIds)
          ),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:auto_fill_lineup') {
        const res = autoFillQuickMatchLineup(normalizedRoom, actingId);
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        const partClubIds = [
          ...res.room.participants.map((p) => p.clubId),
          ...res.room.npcClubIds,
        ];
        tx.update(roomRef, {
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(res.room.phase, res.room.clubs, partClubIds)
          ),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:round_ready') {
        const updated = setQuickMatchRoundReady(
          normalizedRoom,
          actingId,
          typeof params.payload.ready === 'boolean'
            ? params.payload.ready
            : undefined
        );
        const updatePayload: Record<string, unknown> = {
          phase: updated.phase,
          currentRoundNumber: Math.trunc(updated.currentRoundNumber),
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(updated.participants)
          ),
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(updated.phase, updated.clubs, [
              ...updated.participants.map((p) => p.clubId),
              ...updated.npcClubIds,
            ])
          ),
          fixtures: stripUndefinedDeep(updated.fixtures),
          ties: stripUndefinedDeep(updated.ties),
          feedLog: buildSanitizedFeed(updated.feedLog),
          version: Math.trunc(updated.version),
          updatedAt: serverTimestamp(),
        };
        tx.update(roomRef, updatePayload);
        return { room: updated, hostUid };
      }

      if (type === 'room:simulate_round') {
        const actingPart = normalizedRoom.participants.find(
          (p) => p.clientId === actingId || p.uid === params.user.uid
        );
        const rawOverride = params.payload.liveOverride as
          | LiveMatchOverridePayload
          | undefined;
        if (!isCloudHost && !rawOverride) {
          throw new QuickMatchCloudValidationError(
            'Hanya Host yang dapat memicu simulasi langsung.'
          );
        }
        const simRes = simulateQuickMatchCurrentRound(
          normalizedRoom,
          Date.now(),
          rawOverride && actingPart
            ? {
                clubId: actingPart.clubId,
                fixtureId:
                  typeof params.payload.fixtureId === 'string'
                    ? params.payload.fixtureId
                    : undefined,
                override: rawOverride,
              }
            : undefined,
          {
            callerClientId: actingId,
            requireAllHumansReady: !rawOverride,
            waitForOtherHumansOnLiveOverride: true,
          }
        );
        if (!simRes.ok) throw new QuickMatchCloudValidationError(simRes.error);
        const updated = simRes.room;
        const updatePayload: Record<string, unknown> = {
          phase: updated.phase,
          currentRoundNumber: Math.trunc(updated.currentRoundNumber),
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(updated.participants)
          ),
          clubsState: stripUndefinedDeep(
            dehydrateClubsForCloud(updated.phase, updated.clubs, [
              ...updated.participants.map((p) => p.clubId),
              ...updated.npcClubIds,
            ])
          ),
          fixtures: stripUndefinedDeep(updated.fixtures),
          ties: stripUndefinedDeep(updated.ties),
          feedLog: buildSanitizedFeed(updated.feedLog),
          version: Math.trunc(updated.version),
          updatedAt: serverTimestamp(),
        };
        if (updated.championClubId) {
          updatePayload.championClubId = updated.championClubId.slice(0, 64);
        }
        if (updated.championManagerName) {
          updatePayload.championManagerName =
            updated.championManagerName.slice(0, 64);
        }
        if (typeof updated.championIsHuman === 'boolean') {
          updatePayload.championIsHuman = updated.championIsHuman;
        }
        if (updated.championSummary) {
          updatePayload.championSummary = updated.championSummary.slice(0, 240);
        }
        tx.update(roomRef, updatePayload);
        return { room: updated, hostUid };
      }

      if (type === 'room:reset_lobby') {
        const res = resetQuickMatchToLobby(normalizedRoom, actingId);
        if (!res.ok) throw new QuickMatchCloudValidationError(res.error);
        tx.update(roomRef, {
          phase: 'LOBBY',
          currentRoundNumber: 0,
          participants: stripUndefinedDeep(
            buildSanitizedParticipants(res.room.participants)
          ),
          npcClubIds: [],
          clubsState: [],
          groups: {},
          fixtures: [],
          ties: [],
          championClubId: deleteField(),
          championManagerName: deleteField(),
          championIsHuman: deleteField(),
          championSummary: deleteField(),
          feedLog: buildSanitizedFeed(res.room.feedLog),
          version: Math.trunc(res.room.version),
          updatedAt: serverTimestamp(),
        });
        return { room: res.room, hostUid };
      }

      if (type === 'room:send_chat') {
        const text = String(params.payload.message || '')
          .trim()
          .slice(0, 120);
        if (!text) {
          throw new QuickMatchCloudValidationError('Pesan chat kosong.');
        }
        const sender = normalizedRoom.participants.find(
          (p) => p.uid === params.user.uid || p.clientId === actingId
        );
        if (!sender) {
          throw new QuickMatchCloudValidationError(
            'Pengirim tidak berada di room.'
          );
        }
        const nextFeed = buildSanitizedFeed([
          {
            id: `qm-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: `💬 ${sender.managerName}: ${text}`,
            timestamp: Date.now(),
          },
          ...normalizedRoom.feedLog,
        ]);
        const nextVersion = normalizedRoom.version + 1;
        tx.update(roomRef, {
          feedLog: nextFeed,
          version: Math.trunc(nextVersion),
          updatedAt: serverTimestamp(),
        });
        return {
          room: {
            ...normalizedRoom,
            feedLog: nextFeed,
            version: nextVersion,
            updatedAt: Date.now(),
          },
          hostUid,
        };
      }

      throw new QuickMatchCloudValidationError(
        `Aksi cloud multiplayer tidak dikenal: ${type}`
      );
    });

    return { ok: true, result };
  } catch (error) {
    if (error instanceof QuickMatchCloudValidationError) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
