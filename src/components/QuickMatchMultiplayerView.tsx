import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutFirebase } from '../firebase';
import { soundEngine } from '../game/audio';
import {
  loadSavedCustomPlayers,
  mergeCustomPlayersIntoClubs,
} from '../game/customPlayers';
import { createInitialClubs2015, LEAGUE_META } from '../game/data2015';
import { FORMATION_LIST } from '../game/formations';
import {
  computeQuickMatchGroupStandings,
  extractRoomCodeFromInput,
  getActiveHumanClientIdsInCurrentRound,
  type QuickMatchFixture,
  type QuickMatchPhase,
  type QuickMatchRoomState,
  type QuickMatchTie,
  type QuickMatchTournamentSize,
} from '../game/quickMatch';
import {
  createCloudQuickMatchRoom,
  joinCloudQuickMatchRoom,
  mutateCloudQuickMatchRoom,
  QuickMatchCloudValidationError,
  subscribeCloudQuickMatchRoom,
  syncCloudQuickMatchRoom,
} from '../game/quickMatchCloud';
import { calculateTeamStrength } from '../game/rules';
import type {
  AttackFocusStyle,
  Club,
  CornerRoutineStyle,
  DefensiveLine,
  FmSlotId,
  FormationId,
  GameSettings,
  GkDistributionStyle,
  LeagueId,
  LiveMatchOverridePayload,
  Mentality,
  PassingStyle,
  PressingStyle,
  TeamTactics,
  TempoStyle,
} from '../game/types';
import { ClubBadge, LeagueLogo } from './EmblemsAndCards';
import { MatchPitch2D } from './MatchPitch2D';
import { MatchReplayModal } from './MatchReplayModal';
import { SquadAbilitiesView } from './SquadAbilitiesView';
import { TacticsBoardView } from './TacticsBoardView';

interface QuickMatchMultiplayerViewProps {
  onBackToTitle: () => void;
  initialRoomCode?: string;
  initialClubId?: string;
  settings?: GameSettings;
}

const FALLBACK_GAME_SETTINGS: GameSettings = {
  masterVolume: 75,
  muted: false,
  backgroundMusic: true,
  crowdAmbience: true,
  voiceCommentary: true,
  defaultSimSpeed: 1,
  matchDurationPace: 'STANDARD',
  showTacticalMeshLines: true,
  showPlayerNamesOnPitch: true,
  showPassVectorLines: true,
  autoShowWeekToast: true,
  difficulty: 'REALISTIC_2015',
  enableOptional3D: false,
  enableTitle3DBackground: false,
  fmDirectorMode: 'FULL_2D',
};

const SESSION_CLIENT_KEY = 'et2015_qm_client_id';
const SESSION_NAME_KEY = 'et2015_qm_manager_name';
const SESSION_ROOM_KEY = 'et2015_qm_active_room';
const SESSION_TRANSPORT_KEY = 'et2015_qm_active_transport';

function getOrCreateTabClientId(): string {
  const randomId = () =>
    `qm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  if (typeof window === 'undefined') return randomId();
  try {
    const existing = window.sessionStorage.getItem(SESSION_CLIENT_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) return existing;
    const next = randomId();
    window.sessionStorage.setItem(SESSION_CLIENT_KEY, next);
    return next;
  } catch {
    return randomId();
  }
}

function getSavedManagerName(): string {
  if (typeof window === 'undefined') return 'Pelatih';
  try {
    return window.sessionStorage.getItem(SESSION_NAME_KEY) || 'Pelatih 1';
  } catch {
    return 'Pelatih 1';
  }
}

function saveManagerName(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_NAME_KEY, name);
  } catch {
    // ignore storage failures
  }
}

function getSavedActiveRoomCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_ROOM_KEY);
    const clean = extractRoomCodeFromInput(raw || '');
    return clean.length >= 4 ? clean : null;
  } catch {
    return null;
  }
}

function getSavedActiveTransport(): 'CLOUD' | 'LOCAL' {
  if (typeof window === 'undefined') return 'LOCAL';
  try {
    return window.sessionStorage.getItem(SESSION_TRANSPORT_KEY) === 'CLOUD'
      ? 'CLOUD'
      : 'LOCAL';
  } catch {
    return 'LOCAL';
  }
}

function saveActiveRoomSession(
  roomCode: string | null,
  transport: 'CLOUD' | 'LOCAL' = 'LOCAL'
): void {
  if (typeof window === 'undefined') return;
  try {
    if (roomCode && roomCode.trim().length >= 4) {
      window.sessionStorage.setItem(
        SESSION_ROOM_KEY,
        extractRoomCodeFromInput(roomCode)
      );
      window.sessionStorage.setItem(SESSION_TRANSPORT_KEY, transport);
    } else {
      window.sessionStorage.removeItem(SESSION_ROOM_KEY);
      window.sessionStorage.removeItem(SESSION_TRANSPORT_KEY);
    }
  } catch {
    // ignore storage failures
  }
}

function formatCloudErrorMessage(error: unknown): string {
  if (error instanceof QuickMatchCloudValidationError) {
    return error.message;
  }
  const raw = error instanceof Error ? error.message : String(error || '');
  if (
    raw.includes('Quota exceeded') ||
    raw.includes('RESOURCE_EXHAUSTED')
  ) {
    return 'Kuota baca/tulis Firestore harian sementara penuh dan akan reset besok.';
  }
  if (
    raw.includes('Missing or insufficient permissions') ||
    raw.includes('permission-denied')
  ) {
    return 'Akses Cloud ditolak oleh aturan keamanan atau sesi Google Anda perlu masuk ulang.';
  }
  if (raw.includes('offline') || raw.includes('network')) {
    return 'Koneksi ke Firebase Cloud terputus. Periksa internet Anda dan coba lagi.';
  }
  return 'Terjadi kendala saat menyinkronkan room ke Cloud Firestore.';
}

function getPhaseTitle(phase: QuickMatchPhase, roundNumber: number): string {
  switch (phase) {
    case 'LOBBY':
      return 'Lobby Room · Persiapan Turnamen';
    case 'GROUP':
      return `Fase Grup · Pekan ${roundNumber} dari 3`;
    case 'R16_LEG1':
      return 'Babak 16 Besar · Leg 1';
    case 'R16_LEG2':
      return 'Babak 16 Besar · Leg 2 (Penentuan Agregat)';
    case 'QF_LEG1':
      return 'Perempat Final · Leg 1';
    case 'QF_LEG2':
      return 'Perempat Final · Leg 2 (Penentuan Agregat)';
    case 'SF_LEG1':
      return 'Semifinal · Leg 1';
    case 'SF_LEG2':
      return 'Semifinal · Leg 2 (Penentuan Finalis)';
    case 'FINAL_LEG1':
      return 'FINAL TURNAMEN · LEG 1';
    case 'FINAL_LEG2':
      return 'FINAL TURNAMEN · LEG 2 (Penentuan Juara)';
    case 'FINISHED':
      return 'Turnamen Selesai · Juara Ditetapkan';
    default:
      return 'Quick Match Multiplayer';
  }
}

function getLeagueOrder(): LeagueId[] {
  return [
    'LA_LIGA',
    'PREMIER_LEAGUE',
    'SERIE_A',
    'BUNDESLIGA',
    'EURO_ELITE',
    'PRIMEIRA_LIGA',
    'EREDIVISIE',
    'SUPER_LIG',
  ];
}

export function QuickMatchMultiplayerView({
  onBackToTitle,
  initialRoomCode,
  initialClubId,
  settings,
}: QuickMatchMultiplayerViewProps) {
  const effectiveSettings = settings || FALLBACK_GAME_SETTINGS;
  const clientIdRef = useRef<string>(getOrCreateTabClientId());
  const clientId = clientIdRef.current;

  const catalogClubs = useMemo(
    () =>
      mergeCustomPlayersIntoClubs(
        createInitialClubs2015(),
        loadSavedCustomPlayers()
      ),
    []
  );
  const leagueList = useMemo(() => getLeagueOrder(), []);

  const [cloudUser, setCloudUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isAuthBusy, setIsAuthBusy] = useState<boolean>(false);
  const [activeTransport, setActiveTransport] = useState<'LOCAL' | 'CLOUD'>(() =>
    getSavedActiveTransport()
  );
  const [cloudRoomHostUid, setCloudRoomHostUid] = useState<string | null>(null);
  const [cloudNotFoundHintCode, setCloudNotFoundHintCode] = useState<string | null>(
    null
  );

  const [managerName, setManagerName] = useState<string>(() =>
    getSavedManagerName()
  );
  const [preRoomTab, setPreRoomTab] = useState<'CREATE' | 'JOIN'>(
    initialRoomCode ? 'JOIN' : 'CREATE'
  );
  const [tournamentSizeInput, setTournamentSizeInput] =
    useState<QuickMatchTournamentSize>(32);
  const [selectedInitialClubId, setSelectedInitialClubId] = useState<string>(
    () => initialClubId || 'barcelona'
  );
  const [clubPickerLeague, setClubPickerLeague] = useState<LeagueId>('LA_LIGA');
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() =>
    extractRoomCodeFromInput(initialRoomCode || '')
  );

  const [room, setRoom] = useState<QuickMatchRoomState | null>(null);
  const [wsStatus, setWsStatus] = useState<
    'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED'
  >('CONNECTING');
  const [httpSyncOk, setHttpSyncOk] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'CODE' | 'LINK' | null>(null);

  const [lobbyPanelTab, setLobbyPanelTab] = useState<'CLUBS' | 'TACTICS'>(
    'CLUBS'
  );
  const [hubTab, setHubTab] = useState<
    'PITCH_2D' | 'TACTICS' | 'SQUAD' | 'STANDINGS' | 'BRACKET' | 'FIXTURES'
  >('PITCH_2D');
  const [lastPlayedMatchFixtureId, setLastPlayedMatchFixtureId] = useState<
    string | null
  >(null);
  const [replayFixture, setReplayFixture] = useState<QuickMatchFixture | null>(
    null
  );
  const [chatInput, setChatInput] = useState<string>('');

  const wsRef = useRef<WebSocket | null>(null);
  const activeRoomCodeRef = useRef<string | null>(null);
  const lastTriedJoinCodeRef = useRef<string | null>(null);
  const cloudUserRef = useRef<User | null>(cloudUser);
  cloudUserRef.current = cloudUser;
  const roomVersionRef = useRef<number>(0);
  const reconnectAttemptRef = useRef<number>(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef<boolean>(false);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (user?.displayName) {
        setManagerName((prev) =>
          prev === 'Pelatih 1' || prev === 'Pelatih' || !prev.trim()
            ? user.displayName!.slice(0, 24)
            : prev
        );
      }
    });
    return () => unsub();
  }, []);

  const applyIncomingRoom = useCallback(
    (
      nextRoom: QuickMatchRoomState,
      transport: 'LOCAL' | 'CLOUD' = 'LOCAL',
      hostUid?: string
    ) => {
      activeRoomCodeRef.current = nextRoom.roomCode;
      setActiveTransport(transport);
      if (hostUid) {
        setCloudRoomHostUid(hostUid);
      } else if (transport === 'LOCAL') {
        setCloudRoomHostUid(null);
      }
      saveActiveRoomSession(nextRoom.roomCode, transport);
      setCloudNotFoundHintCode(null);
      setRoom((prev) => {
        if (
          !prev ||
          prev.roomCode !== nextRoom.roomCode ||
          nextRoom.version >= prev.version
        ) {
          roomVersionRef.current = nextRoom.version;
          return nextRoom;
        }
        return prev;
      });
    },
    []
  );

  const sendAction = useCallback(
    async (
      payload: Record<string, unknown>,
      options?: {
        preferHttp?: boolean;
        silentNotFound?: boolean;
        ignoreFinishedOnRestore?: boolean;
      }
    ): Promise<boolean> => {
      const targetTransport =
        activeTransport === 'CLOUD' && cloudUser ? 'CLOUD' : 'LOCAL';

      if (targetTransport === 'CLOUD' && cloudUser) {
        const targetRoomCode = String(
          payload.roomCode || activeRoomCodeRef.current || ''
        );
        try {
          const res = await mutateCloudQuickMatchRoom({
            user: cloudUser,
            clientId,
            roomCode: targetRoomCode,
            payload,
          });
          if (res.result) {
            applyIncomingRoom(res.result.room, 'CLOUD', res.result.hostUid);
          }
          setErrorBanner(null);
          return true;
        } catch (err) {
          setErrorBanner(formatCloudErrorMessage(err));
          return false;
        }
      }

      const ws = wsRef.current;
      if (
        !options?.preferHttp &&
        payload.type === 'room:sync' &&
        ws &&
        ws.readyState === WebSocket.OPEN
      ) {
        ws.send(JSON.stringify(payload));
        setErrorBanner(null);
        return true;
      }

      try {
        const res = await fetch('/api/quick-match/action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          room?: QuickMatchRoomState;
          error?: string;
        } | null;

        if (!res.ok || !data?.ok) {
          if (options?.silentNotFound && res.status === 404) {
            saveActiveRoomSession(null);
            activeRoomCodeRef.current = null;
            return false;
          }
          if (res.status === 404 && payload.type === 'room:join' && !cloudUser) {
            const triedCode = extractRoomCodeFromInput(
              String(payload.roomCode || '')
            );
            setCloudNotFoundHintCode(triedCode || null);
          }
          setErrorBanner(
            data?.error || 'Permintaan multiplayer gagal diproses.'
          );
          return false;
        }

        setHttpSyncOk(true);
        if (data.room) {
          if (options?.ignoreFinishedOnRestore && data.room.phase === 'FINISHED') {
            saveActiveRoomSession(null);
            activeRoomCodeRef.current = null;
            return false;
          }
          applyIncomingRoom(data.room, 'LOCAL');
        }
        setErrorBanner(null);
        return true;
      } catch {
        setHttpSyncOk(false);
        if (!options?.silentNotFound) {
          setErrorBanner(
            'Tidak dapat terhubung ke server multiplayer. Pastikan koneksi internet aktif dan server berjalan.'
          );
        }
        return false;
      }
    },
    [activeTransport, cloudUser, clientId, applyIncomingRoom]
  );

  // Restore saved room session on mount (unless opening a different invite ?room=CODE)
  useEffect(() => {
    if (!authReady) return;
    const savedRoom = getSavedActiveRoomCode();
    const savedTransport = getSavedActiveTransport();
    if (!savedRoom) return;
    const normalizedInitial = initialRoomCode
      ? extractRoomCodeFromInput(initialRoomCode)
      : '';
    if (normalizedInitial && normalizedInitial !== savedRoom) {
      saveActiveRoomSession(null);
      return;
    }

    if (savedTransport === 'CLOUD') {
      if (!cloudUser) return;
      activeRoomCodeRef.current = savedRoom;
      void syncCloudQuickMatchRoom({
        user: cloudUser,
        clientId,
        roomCode: savedRoom,
      })
        .then((res) => {
          if (res && (res.room.phase !== 'FINISHED' || Boolean(normalizedInitial))) {
            applyIncomingRoom(res.room, 'CLOUD', res.hostUid);
          } else {
            saveActiveRoomSession(null);
            activeRoomCodeRef.current = null;
          }
        })
        .catch(() => {
          saveActiveRoomSession(null);
          activeRoomCodeRef.current = null;
        });
      return;
    }

    activeRoomCodeRef.current = savedRoom;
    void sendAction(
      {
        type: 'room:sync',
        roomCode: savedRoom,
        clientId,
      },
      {
        preferHttp: true,
        silentNotFound: true,
        ignoreFinishedOnRestore: !normalizedInitial,
      }
    );
  }, [authReady, cloudUser, clientId, initialRoomCode, applyIncomingRoom, sendAction]);

  // Cloud Firestore real-time room subscription when authenticated and in CLOUD room
  useEffect(() => {
    if (
      !authReady ||
      !cloudUser ||
      activeTransport !== 'CLOUD' ||
      !room?.roomCode
    ) {
      return;
    }

    const unsubscribe = subscribeCloudQuickMatchRoom({
      roomCode: room.roomCode,
      onRoomUpdate: (result) => {
        applyIncomingRoom(result.room, 'CLOUD', result.hostUid);
        setErrorBanner(null);
      },
      onRoomMissing: () => {
        saveActiveRoomSession(null);
        activeRoomCodeRef.current = null;
        setRoom(null);
        setErrorBanner('Room Cloud telah ditutup oleh Host.');
      },
      onPermissionOrSyncError: (err) => {
        setErrorBanner(formatCloudErrorMessage(err));
      },
    });

    return () => {
      unsubscribe();
    };
  }, [authReady, cloudUser, activeTransport, room?.roomCode, applyIncomingRoom]);

  // Primary WebSocket connection with automatic reconnect
  useEffect(() => {
    unmountedRef.current = false;

    const connect = () => {
      if (unmountedRef.current || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/quick-match`;

      setWsStatus(
        reconnectAttemptRef.current > 0 ? 'RECONNECTING' : 'CONNECTING'
      );

      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setWsStatus('DISCONNECTED');
        return;
      }
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        setWsStatus('CONNECTED');

        if (
          activeRoomCodeRef.current &&
          getSavedActiveTransport() === 'LOCAL'
        ) {
          ws.send(
            JSON.stringify({
              type: 'room:sync',
              roomCode: activeRoomCodeRef.current,
              clientId,
            })
          );
        }
      };

      ws.onmessage = (ev) => {
        if (unmountedRef.current) return;
        try {
          const data = JSON.parse(String(ev.data || '{}')) as {
            type?: string;
            room?: QuickMatchRoomState;
            message?: string;
          };
          if (data.type === 'room:state' && data.room) {
            lastTriedJoinCodeRef.current = null;
            applyIncomingRoom(data.room, 'LOCAL');
            setErrorBanner(null);
          } else if (data.type === 'room:error' && data.message) {
            if (
              !cloudUserRef.current &&
              lastTriedJoinCodeRef.current &&
              data.message.toLowerCase().includes('tidak ditemukan')
            ) {
              setCloudNotFoundHintCode(lastTriedJoinCodeRef.current);
            }
            setErrorBanner(data.message);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (unmountedRef.current) return;
        wsRef.current = null;
        setWsStatus('RECONNECTING');
        const delay = Math.min(
          5000,
          800 * Math.pow(1.4, reconnectAttemptRef.current)
        );
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // handled by onclose retry
      };
    };

    connect();

    const heartbeat = setInterval(() => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping' }));
      }
    }, 25000);

    return () => {
      unmountedRef.current = true;
      clearInterval(heartbeat);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // ignore close error
        }
      }
    };
  }, [clientId, applyIncomingRoom]);

  // Keep WebSocket registered to active LOCAL room and run lightweight HTTP sinceVersion sync
  useEffect(() => {
    const activeCode = room?.roomCode;
    if (!activeCode || activeTransport === 'CLOUD') {
      return;
    }

    if (wsStatus === 'CONNECTED' && wsRef.current?.readyState === WebSocket.OPEN) {
      try {
        wsRef.current.send(
          JSON.stringify({
            type: 'room:sync',
            roomCode: activeCode,
            clientId,
          })
        );
      } catch {
        // ignore ws send error
      }
    }

    let cancelled = false;
    const pollState = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(
          `/api/quick-match/rooms/${encodeURIComponent(activeCode)}/state?clientId=${encodeURIComponent(clientId)}&sinceVersion=${roomVersionRef.current}`
        );
        if (cancelled) return;
        if (res.status === 404) {
          saveActiveRoomSession(null);
          activeRoomCodeRef.current = null;
          setRoom(null);
          setErrorBanner('Room tidak ditemukan atau sudah kedaluwarsa.');
          return;
        }
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          unchanged?: boolean;
          room?: QuickMatchRoomState;
        } | null;
        if (res.ok && data?.ok) {
          setHttpSyncOk(true);
          if (data.room) {
            applyIncomingRoom(data.room, 'LOCAL');
          }
        }
      } catch {
        if (!cancelled) setHttpSyncOk(false);
      }
    };

    const initialTimer = setTimeout(() => {
      void pollState();
    }, 350);
    const interval = setInterval(
      () => {
        void pollState();
      },
      wsStatus === 'CONNECTED' ? 2200 : 1200
    );

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [room?.roomCode, activeTransport, wsStatus, clientId, applyIncomingRoom]);

  const myParticipant = useMemo(
    () =>
      room?.participants.find(
        (p) =>
          p.clientId === clientId ||
          (activeTransport === 'CLOUD' &&
            Boolean(cloudUser?.uid) &&
            p.uid === cloudUser?.uid)
      ) || null,
    [room, clientId, activeTransport, cloudUser?.uid]
  );

  const isHost = Boolean(
    room &&
      (activeTransport === 'CLOUD'
        ? Boolean(cloudRoomHostUid && cloudUser?.uid === cloudRoomHostUid)
        : room.hostClientId === clientId)
  );

  const clubMap = useMemo(() => {
    const map = new Map<string, Club>();
    const list = room?.clubs || catalogClubs;
    for (const c of list) {
      map.set(c.id, c);
    }
    return map;
  }, [room?.clubs, catalogClubs]);

  const participantByClubId = useMemo(() => {
    const map = new Map<string, { managerName: string; isHost: boolean; isMe: boolean; index: number }>();
    if (!room) return map;
    room.participants.forEach((p, idx) => {
      const isMe =
        p.clientId === clientId ||
        (activeTransport === 'CLOUD' &&
          Boolean(cloudUser?.uid) &&
          p.uid === cloudUser?.uid);
      map.set(p.clubId, {
        managerName: p.managerName,
        isHost: p.isHost,
        isMe,
        index: idx + 1,
      });
    });
    return map;
  }, [room, clientId, activeTransport, cloudUser?.uid]);

  const myClub = useMemo(
    () => (myParticipant ? clubMap.get(myParticipant.clubId) || null : null),
    [myParticipant, clubMap]
  );

  const groupStandings = useMemo(
    () => (room && room.phase !== 'LOBBY' ? computeQuickMatchGroupStandings(room) : {}),
    [room]
  );

  const activeHumanIds = useMemo(
    () => (room ? getActiveHumanClientIdsInCurrentRound(room) : []),
    [room]
  );

  const myCurrentRoundFixture = useMemo(() => {
    if (!room || !myClub || room.phase === 'LOBBY' || room.phase === 'FINISHED') {
      return null;
    }
    return (
      room.fixtures.find(
        (f) =>
          f.roundNumber === room.currentRoundNumber &&
          (f.homeClubId === myClub.id || f.awayClubId === myClub.id)
      ) || null
    );
  }, [room, myClub]);

  const myNextOpponentClub = useMemo(() => {
    if (!myCurrentRoundFixture || !myClub) return null;
    const oppId =
      myCurrentRoundFixture.homeClubId === myClub.id
        ? myCurrentRoundFixture.awayClubId
        : myCurrentRoundFixture.homeClubId;
    return clubMap.get(oppId) || null;
  }, [myCurrentRoundFixture, myClub, clubMap]);

  const currentRoundFixtures = useMemo(() => {
    if (!room) return [];
    return room.fixtures.filter((f) => f.roundNumber === room.currentRoundNumber);
  }, [room]);

  const leagueClubs = useMemo(
    () =>
      (room?.clubs || catalogClubs)
        .filter((c) => c.leagueId === clubPickerLeague)
        .sort((a, b) => b.reputation2015 - a.reputation2015),
    [room?.clubs, catalogClubs, clubPickerLeague]
  );

  const groupedFixturesByRound = useMemo(() => {
    if (!room) return [];
    const map = new Map<number, QuickMatchFixture[]>();
    for (const f of room.fixtures) {
      const list = map.get(f.roundNumber) || [];
      list.push(f);
      map.set(f.roundNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0] - a[0]);
  }, [room]);

  const displayedMatchFixture = useMemo(() => {
    if (!room || room.phase === 'LOBBY') return null;
    if (lastPlayedMatchFixtureId) {
      const prevFix = room.fixtures.find(
        (f) => f.id === lastPlayedMatchFixtureId
      );
      if (prevFix) return prevFix;
    }
    return myCurrentRoundFixture || null;
  }, [
    room,
    lastPlayedMatchFixtureId,
    myCurrentRoundFixture,
  ]);

  const prevPhaseRef = useRef<QuickMatchPhase | null>(null);
  const prevRoundRef = useRef<number>(0);
  const lastPlayedFixtureIdRef = useRef<string | null>(null);
  lastPlayedFixtureIdRef.current = lastPlayedMatchFixtureId;

  // Switch automatically to 2D Pitch when tournament starts from Lobby, or Bracket when FINISHED (unless inspecting just-completed 2D match stats)
  useEffect(() => {
    if (!room) {
      prevPhaseRef.current = null;
      prevRoundRef.current = 0;
      return;
    }
    const prevPhase = prevPhaseRef.current;
    const prevRound = prevRoundRef.current;
    prevPhaseRef.current = room.phase;
    prevRoundRef.current = room.currentRoundNumber;

    if (room.phase === 'LOBBY') {
      setLastPlayedMatchFixtureId(null);
      return;
    }
    if (prevPhase === 'LOBBY') {
      setLastPlayedMatchFixtureId(null);
      setHubTab('PITCH_2D');
      return;
    }
    if (room.phase === 'FINISHED') {
      if (!lastPlayedFixtureIdRef.current) {
        setHubTab('BRACKET');
      }
      return;
    }
    if (prevRound > 0 && room.currentRoundNumber !== prevRound) {
      // Preserve lastPlayedMatchFixtureId if the user just finished a 2D live match so Full-Time statistics never reset!
      if (!lastPlayedFixtureIdRef.current) {
        setHubTab((prev) => (prev === 'TACTICS' ? 'TACTICS' : 'PITCH_2D'));
      }
    }
  }, [room?.phase, room?.currentRoundNumber]);

  const handleCopyText = useCallback(
    async (text: string, type: 'CODE' | 'LINK') => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedType(type);
        setTimeout(() => setCopiedType(null), 2000);
      } catch {
        setErrorBanner(
          `Salin manual: ${text}`
        );
      }
    },
    []
  );

  const handleGoogleSignIn = async (
    afterLoginAction?: { type: 'JOIN'; roomCode: string } | { type: 'CREATE' }
  ) => {
    if (isAuthBusy) return;
    soundEngine.playUiClick();
    setIsAuthBusy(true);
    setErrorBanner(null);
    try {
      const user = await signInWithGooglePopup();
      setCloudUser(user);
      setActiveTransport('CLOUD');
      const cleanName =
        managerName.trim() || user.displayName?.slice(0, 24) || 'Pelatih';
      saveManagerName(cleanName);
      if (afterLoginAction?.type === 'JOIN') {
        const joined = await joinCloudQuickMatchRoom({
          user,
          clientId,
          roomCodeInput: afterLoginAction.roomCode,
          managerName: cleanName,
          preferredClubId: selectedInitialClubId,
        });
        applyIncomingRoom(joined.room, 'CLOUD', joined.hostUid);
      } else if (afterLoginAction?.type === 'CREATE') {
        const created = await createCloudQuickMatchRoom({
          user,
          clientId,
          managerName: cleanName,
          clubId: selectedInitialClubId,
          tournamentSize: tournamentSizeInput,
        });
        applyIncomingRoom(created.room, 'CLOUD', created.hostUid);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || '');
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        setErrorBanner('Login Google dibatalkan sebelum selesai.');
      } else if (msg.includes('popup-blocked')) {
        setErrorBanner(
          'Pop-up login Google diblokir browser. Izinkan pop-up untuk situs ini atau buka aplikasi di tab browser penuh lalu coba lagi.'
        );
      } else if (msg.includes('unauthorized-domain')) {
        const host =
          typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
        setErrorBanner(
          `Domain (${host}) belum diizinkan pada Firebase Auth Authorized Domains.`
        );
      } else if (
        err instanceof QuickMatchCloudValidationError ||
        msg.includes('Firestore Error:')
      ) {
        setErrorBanner(formatCloudErrorMessage(err));
      } else {
        setErrorBanner(
          'Gagal masuk dengan Google. Pastikan pop-up diizinkan lalu coba lagi.'
        );
      }
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleGoogleSignOut = async () => {
    if (isAuthBusy) return;
    soundEngine.playUiClick();
    setIsAuthBusy(true);
    try {
      await signOutFirebase();
      setCloudUser(null);
      if (activeTransport === 'CLOUD') {
        saveActiveRoomSession(null);
        activeRoomCodeRef.current = null;
        setRoom(null);
        setActiveTransport('LOCAL');
      }
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleCreateRoom = async () => {
    if (isSubmitting) return;
    soundEngine.playUiClick();
    const cleanName = managerName.trim() || 'Pelatih 1';
    saveManagerName(cleanName);
    setErrorBanner(null);
    setCloudNotFoundHintCode(null);
    setIsSubmitting(true);
    try {
      if (cloudUser) {
        const created = await createCloudQuickMatchRoom({
          user: cloudUser,
          clientId,
          managerName: cleanName,
          clubId: selectedInitialClubId,
          tournamentSize: tournamentSizeInput,
        });
        applyIncomingRoom(created.room, 'CLOUD', created.hostUid);
      } else {
        setActiveTransport('LOCAL');
        await sendAction({
          type: 'room:create',
          clientId,
          managerName: cleanName,
          clubId: selectedInitialClubId,
          tournamentSize: tournamentSizeInput,
        });
      }
    } catch (err) {
      setErrorBanner(formatCloudErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSubmitting) return;
    soundEngine.playUiClick();
    const code = extractRoomCodeFromInput(joinCodeInput);
    if (code.length < 4) {
      setErrorBanner(
        'Masukkan Kode Room atau Link Undangan yang valid (contoh: AB12CD).'
      );
      return;
    }
    const cleanName = managerName.trim() || 'Pelatih';
    saveManagerName(cleanName);
    setErrorBanner(null);
    setCloudNotFoundHintCode(null);
    lastTriedJoinCodeRef.current = code;
    setIsSubmitting(true);
    try {
      if (cloudUser) {
        try {
          const joined = await joinCloudQuickMatchRoom({
            user: cloudUser,
            clientId,
            roomCodeInput: code,
            managerName: cleanName,
            preferredClubId: selectedInitialClubId,
          });
          applyIncomingRoom(joined.room, 'CLOUD', joined.hostUid);
          return;
        } catch (cloudErr) {
          if (!(cloudErr instanceof QuickMatchCloudValidationError)) {
            setErrorBanner(formatCloudErrorMessage(cloudErr));
            return;
          }
          if (!cloudErr.message.toLowerCase().includes('tidak ditemukan')) {
            setErrorBanner(cloudErr.message);
            return;
          }
          // If not in Cloud, allow fallback check on same-origin local server
          const localRes = await fetch('/api/quick-match/action', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'room:join',
              clientId,
              roomCode: code,
              managerName: cleanName,
              preferredClubId: selectedInitialClubId,
            }),
          }).catch(() => null);
          if (localRes && localRes.ok) {
            const localData = (await localRes.json().catch(() => null)) as {
              ok?: boolean;
              room?: QuickMatchRoomState;
            } | null;
            if (localData?.ok && localData.room) {
              applyIncomingRoom(localData.room, 'LOCAL');
              return;
            }
          }
          setErrorBanner(
            `Kode Room "${code}" tidak ditemukan di Cloud maupun server lokal (atau sudah ditutup).`
          );
          return;
        }
      }

      await sendAction({
        type: 'room:join',
        clientId,
        roomCode: code,
        managerName: cleanName,
        preferredClubId: selectedInitialClubId,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLeaveRoom = () => {
    soundEngine.playUiClick();
    if (room) {
      void sendAction({
        type: 'room:leave',
        clientId,
        roomCode: room.roomCode,
      });
    }
    saveActiveRoomSession(null);
    activeRoomCodeRef.current = null;
    roomVersionRef.current = 0;
    setCloudRoomHostUid(null);
    setActiveTransport(cloudUser ? 'CLOUD' : 'LOCAL');
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has('room')
    ) {
      window.history.replaceState(null, '', window.location.pathname);
    }
    setRoom(null);
    setReplayFixture(null);
    setLastPlayedMatchFixtureId(null);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !chatInput.trim()) return;
    void sendAction({
      type: 'room:send_chat',
      clientId,
      roomCode: room.roomCode,
      message: chatInput.trim(),
    });
    setChatInput('');
  };

  const handleUpdateTactics = useCallback(
    (patch: Partial<TeamTactics>) => {
      if (!room) return;
      soundEngine.playUiClick();
      void sendAction({
        type: 'room:update_tactics',
        clientId,
        roomCode: room.roomCode,
        tactics: patch,
      });
    },
    [room, clientId, sendAction]
  );

  const handleSwapPlayers = useCallback(
    (playerAId: string, playerBId: string) => {
      if (!room) return;
      soundEngine.playUiClick();
      void sendAction({
        type: 'room:swap_players',
        clientId,
        roomCode: room.roomCode,
        playerIdA: playerAId,
        playerIdB: playerBId,
      });
    },
    [room, clientId, sendAction]
  );

  const handleDropPlayerToSlot = useCallback(
    (draggedPlayerId: string, targetSlotId: FmSlotId) => {
      if (!room) return;
      soundEngine.playUiClick();
      void sendAction({
        type: 'room:drop_player_to_slot',
        clientId,
        roomCode: room.roomCode,
        draggedPlayerId,
        targetSlotId,
      });
    },
    [room, clientId, sendAction]
  );

  const handleAutoFillLineup = useCallback(() => {
    if (!room) return;
    soundEngine.playUiClick();
    void sendAction({
      type: 'room:auto_fill_lineup',
      clientId,
      roomCode: room.roomCode,
    });
  }, [room, clientId, sendAction]);

  const handleComplete2DMatch = useCallback(
    (liveOverride?: LiveMatchOverridePayload) => {
      if (!room || !displayedMatchFixture || displayedMatchFixture.played) {
        return;
      }
      setLastPlayedMatchFixtureId(displayedMatchFixture.id);
      void sendAction({
        type: 'room:simulate_round',
        clientId,
        roomCode: room.roomCode,
        fixtureId: displayedMatchFixture.id,
        liveOverride,
      });
    },
    [room, displayedMatchFixture, clientId, sendAction]
  );

  const renderClubOwnerChip = (clubId: string) => {
    const owner = participantByClubId.get(clubId);
    if (!owner) {
      return (
        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-[9px] font-mono font-bold text-slate-400">
          NPC
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${
          owner.isMe
            ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
            : 'bg-sky-500/20 border-sky-400/50 text-sky-300'
        }`}
      >
        {owner.isMe ? 'ANDA' : `P${owner.index}`} · {owner.managerName}
      </span>
    );
  };

  const renderConnectionBadge = () => {
    if (activeTransport === 'CLOUD' && cloudUser) {
      return (
        <span
          data-testid="qm-ws-status"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border bg-emerald-500/15 border-emerald-400/45 text-emerald-300"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          CLOUD LINTAS PERANGKAT
        </span>
      );
    }
    const isWsOpen = wsStatus === 'CONNECTED';
    const isHttpLive = !isWsOpen && httpSyncOk;
    return (
      <span
        data-testid="qm-ws-status"
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold border ${
          isWsOpen
            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
            : isHttpLive
            ? 'bg-sky-500/15 border-sky-400/40 text-sky-300'
            : wsStatus === 'RECONNECTING' || wsStatus === 'CONNECTING'
            ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
            : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
        }`}
      >
        <span
          className={`w-2 h-2 rounded-full ${
            isWsOpen
              ? 'bg-emerald-400 animate-pulse'
              : isHttpLive
              ? 'bg-sky-400 animate-pulse'
              : wsStatus === 'RECONNECTING' || wsStatus === 'CONNECTING'
              ? 'bg-amber-400 animate-pulse'
              : 'bg-rose-400'
          }`}
        />
        {isWsOpen
          ? 'LIVE WS TERHUBUNG'
          : isHttpLive
          ? 'LIVE SYNC HTTP'
          : wsStatus === 'RECONNECTING'
          ? 'MENYAMBUNG ULANG...'
          : wsStatus === 'CONNECTING'
          ? 'MENGHUBUNGKAN...'
          : 'TERPUTUS'}
      </span>
    );
  };

  // ==================== HEADER BAR ====================
  const headerBar = (
    <header className="sticky top-0 z-30 bg-[#060D1A]/95 backdrop-blur-md border-b border-white/[0.08] px-3 sm:px-6 py-3">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            data-testid="qm-back-to-title-btn"
            onClick={() => {
              if (room) {
                handleLeaveRoom();
              }
              onBackToTitle();
            }}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            ← Menu Utama
          </button>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
              QUICK MATCH MULTIPLAYER · HINGGA 4 PEMAIN + NPC
            </div>
            <h1 className="font-display text-base sm:text-xl font-bold text-white leading-tight">
              {room
                ? getPhaseTitle(room.phase, room.currentRoundNumber)
                : 'Turnamen Kode Room (Fase Grup → Final 2 Leg)'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cloudUser ? (
            <span
              data-testid="qm-header-account-badge"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono bg-slate-900 border border-slate-700 text-slate-200 max-w-[200px] truncate"
              title={cloudUser.email || cloudUser.displayName || 'Akun Google'}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
              <span className="truncate">
                {cloudUser.email || cloudUser.displayName || 'Google Cloud'}
              </span>
            </span>
          ) : (
            <button
              type="button"
              data-testid="qm-header-signin-btn"
              disabled={isAuthBusy}
              onClick={() => void handleGoogleSignIn()}
              className="min-h-[34px] px-3 py-1 rounded-lg bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-bold shadow cursor-pointer"
            >
              {isAuthBusy ? 'Menghubungkan...' : 'Masuk Gmail'}
            </button>
          )}
          {renderConnectionBadge()}
          {room && (
            <button
              type="button"
              data-testid="qm-leave-room-btn"
              onClick={handleLeaveRoom}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-semibold cursor-pointer"
            >
              Keluar Room
            </button>
          )}
        </div>
      </div>
    </header>
  );

  // ==================== 1. PRE-ROOM VIEW (CREATE OR JOIN) ====================
  if (!room) {
    return (
      <div
        data-testid="qm-scroll-root"
        className="w-full h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain bg-[#050A14] text-slate-100"
      >
        {headerBar}
        <main className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-6 pb-12 space-y-6">
          {errorBanner && (
            <div
              data-testid="qm-error-banner"
              className={`p-3.5 rounded-xl border text-sm font-medium flex flex-wrap items-center justify-between gap-3 ${
                cloudNotFoundHintCode && !cloudUser
                  ? 'bg-amber-500/15 border-amber-400/50 text-amber-100'
                  : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
              }`}
            >
              <div className="space-y-1 max-w-2xl">
                <div>
                  ⚠{' '}
                  {cloudNotFoundHintCode && !cloudUser
                    ? `Kode Room "${cloudNotFoundHintCode}" tidak ditemukan di server lokal ini.`
                    : errorBanner}
                </div>
                {cloudNotFoundHintCode && !cloudUser && (
                  <div className="text-xs text-amber-200/90 leading-relaxed">
                    Jika teman Anda membuat room dengan <strong>Login Google (Mode Cloud)</strong> atau dari link aplikasi lain (misal <code>ais-dev</code> / <code>ais-pre</code> / HP), Anda harus <strong>Masuk Google</strong> terlebih dahulu agar dapat membaca room Cloud tersebut.
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {cloudNotFoundHintCode && !cloudUser && (
                  <button
                    type="button"
                    data-testid="qm-retry-cloud-join-btn"
                    disabled={isAuthBusy}
                    onClick={() =>
                      void handleGoogleSignIn({
                        type: 'JOIN',
                        roomCode: cloudNotFoundHintCode,
                      })
                    }
                    className="min-h-[34px] text-xs px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer"
                  >
                    {isAuthBusy
                      ? 'Menghubungkan...'
                      : `Masuk Google & Cek Room ${cloudNotFoundHintCode} di Cloud`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setErrorBanner(null);
                    setCloudNotFoundHintCode(null);
                  }}
                  className="min-h-[32px] text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          )}

          {/* Cloud Firestore Cross-Device Sync Bar */}
          <section className="bg-gradient-to-r from-[#0A172B] via-[#0D1E36] to-[#0A172B] border border-sky-400/30 rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-sky-300 font-bold">
                  SINKRONISASI LINTAS LINK &amp; PERANGKAT (FIREBASE CLOUD)
                </span>
                {cloudUser && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300">
                    CLOUD AKTIF
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {cloudUser ? (
                  <>
                    Masuk sebagai{' '}
                    <strong className="text-white">
                      {cloudUser.displayName || cloudUser.email}
                    </strong>
                    . Semua Room yang dibuat/digabung tersimpan di Cloud Firestore dan bisa dimasuki teman dari link maupun perangkat berbeda.
                  </>
                ) : (
                  <>
                    Ingin main bareng antar perangkat berbeda (HP, laptop, atau link <code>ais-dev</code> / <code>ais-pre</code>)?{' '}
                    <strong className="text-emerald-300">Masuk dengan Google</strong> agar kode room tersinkron global via Cloud Firestore.
                  </>
                )}
              </p>
            </div>
            <div className="shrink-0 flex items-center gap-2">
              {cloudUser ? (
                <button
                  type="button"
                  data-testid="qm-google-signout-btn"
                  disabled={isAuthBusy}
                  onClick={() => void handleGoogleSignOut()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  Keluar Akun Google
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="qm-google-signin-btn"
                  disabled={isAuthBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-900 text-xs font-bold shadow cursor-pointer flex items-center gap-2"
                >
                  <span>{isAuthBusy ? 'Menghubungkan...' : 'Masuk Google (Mode Cloud)'}</span>
                </button>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Column: Mode Intro & Create / Join Card */}
            <div className="lg:col-span-5 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-5 shadow-2xl space-y-5">
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                  FORMAT TURNAMEN MULTIPLAYER · CLOUD &amp; LOKAL
                </div>
                <h2 className="font-display text-2xl font-bold text-white">
                  Main Bareng Pakai Kode Room
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Undang hingga <strong className="text-white">4 manajer manusia</strong> via Cloud Google (lintas link &amp; perangkat) atau mode lokal (satu link yang sama). Slot tersisa otomatis diisi <strong className="text-emerald-300">klub elit Eropa NPC</strong> hingga <strong className="text-amber-300">Final 2 Leg</strong>.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="qm-manager-name"
                  className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold"
                >
                  Nama Manajer Anda
                </label>
                <input
                  id="qm-manager-name"
                  data-testid="qm-manager-name-input"
                  type="text"
                  maxLength={24}
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  placeholder="Contoh: Coach Budi"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-sm focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Tab Switch: Buat Room vs Gabung Room */}
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  data-testid="qm-tab-create"
                  onClick={() => setPreRoomTab('CREATE')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    preRoomTab === 'CREATE'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Buat Room Baru
                </button>
                <button
                  type="button"
                  data-testid="qm-tab-join"
                  onClick={() => setPreRoomTab('JOIN')}
                  className={`min-h-[40px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    preRoomTab === 'JOIN'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Gabung Kode Room
                </button>
              </div>

              {preRoomTab === 'CREATE' ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                      Ukuran Turnamen (8 / 16 / 32 / 48 Tim)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        data-testid="qm-size-8-btn"
                        onClick={() => setTournamentSizeInput(8)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tournamentSizeInput === 8
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-display text-sm font-bold">
                          8 Tim · Cepat
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          2 Grup → Semifinal 2 Leg → Final 2 Leg
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="qm-size-16-btn"
                        onClick={() => setTournamentSizeInput(16)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tournamentSizeInput === 16
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-display text-sm font-bold">
                          16 Tim · Akbar
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          4 Grup → QF 2 Leg → SF 2 Leg → Final 2 Leg
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="qm-size-32-btn"
                        onClick={() => setTournamentSizeInput(32)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tournamentSizeInput === 32
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold">
                            32 Tim · UCL Penuh
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-mono font-bold text-emerald-300">
                            30+ TIM
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          8 Grup (A–H) → 16 Besar 2 Leg → QF → SF → Final
                        </div>
                      </button>
                      <button
                        type="button"
                        data-testid="qm-size-48-btn"
                        onClick={() => setTournamentSizeInput(48)}
                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                          tournamentSizeInput === 48
                            ? 'bg-emerald-500/15 border-emerald-400 text-white'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display text-sm font-bold">
                            48 Tim · Super Eropa
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] font-mono font-bold text-amber-300">
                            MEGA
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          12 Grup (A–L) → 16 Besar 2 Leg → QF → SF → Final
                        </div>
                      </button>
                    </div>
                  </div>

                  {!cloudUser && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-100 leading-relaxed space-y-2">
                      <div>
                        <strong>Main beda HP atau link lain?</strong> Gunakan{' '}
                        <span className="text-emerald-300 font-semibold">Mode Cloud Google</span> agar kode room bisa dibuka teman dari mana saja.
                      </div>
                      <button
                        type="button"
                        data-testid="qm-create-cloud-btn"
                        disabled={isAuthBusy || isSubmitting}
                        onClick={() => void handleGoogleSignIn({ type: 'CREATE' })}
                        className="w-full min-h-[42px] py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-display text-sm font-bold tracking-wide cursor-pointer"
                      >
                        {isAuthBusy
                          ? 'MENGHUBUNGKAN GOOGLE...'
                          : 'MASUK GOOGLE & BUAT ROOM CLOUD'}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    data-testid="qm-create-room-btn"
                    disabled={isSubmitting}
                    onClick={handleCreateRoom}
                    className={`w-full min-h-[48px] py-3 rounded-xl disabled:opacity-50 font-display text-base sm:text-lg font-bold tracking-wide shadow-lg cursor-pointer ${
                      cloudUser
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                        : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-sm sm:text-base'
                    }`}
                  >
                    {isSubmitting
                      ? 'MEMBUAT ROOM...'
                      : cloudUser
                      ? 'BUAT ROOM CLOUD & KODE UNIK'
                      : 'Buat Room Lokal (Hanya 1 Link)'}
                  </button>
                </div>
              ) : (
                <form onSubmit={handleJoinRoom} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="qm-join-code"
                      className="block text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold"
                    >
                      Masukkan Kode Room atau Tempel Link Undangan
                    </label>
                    <input
                      id="qm-join-code"
                      data-testid="qm-join-code-input"
                      type="text"
                      maxLength={200}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value)}
                      placeholder="AB12CD atau https://.../?room=AB12CD"
                      className="w-full min-h-[48px] px-4 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white font-mono text-base sm:text-lg tracking-wider text-center focus:outline-none focus:border-sky-400"
                    />
                    {joinCodeInput.trim().length > 0 && (
                      <div
                        data-testid="qm-extracted-code-preview"
                        className="text-[11px] font-mono text-sky-300 text-center"
                      >
                        Kode terdeteksi:{' '}
                        <strong className="text-white">
                          {extractRoomCodeFromInput(joinCodeInput) || '-'}
                        </strong>
                      </div>
                    )}
                  </div>

                  {!cloudUser && (
                    <button
                      type="button"
                      data-testid="qm-join-cloud-btn"
                      disabled={isAuthBusy || isSubmitting}
                      onClick={() => {
                        const code = extractRoomCodeFromInput(joinCodeInput);
                        if (code.length >= 4) {
                          void handleGoogleSignIn({
                            type: 'JOIN',
                            roomCode: code,
                          });
                        } else {
                          void handleGoogleSignIn();
                        }
                      }}
                      className="w-full min-h-[44px] py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-display text-sm sm:text-base font-bold tracking-wide shadow-lg cursor-pointer"
                    >
                      {isAuthBusy
                        ? 'MENGHUBUNGKAN GOOGLE...'
                        : 'MASUK GOOGLE & GABUNG ROOM CLOUD'}
                    </button>
                  )}

                  <button
                    type="submit"
                    data-testid="qm-join-room-btn"
                    disabled={isSubmitting}
                    className={`w-full min-h-[48px] py-3 rounded-xl disabled:opacity-50 font-display tracking-wide shadow-lg cursor-pointer ${
                      cloudUser
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 text-base sm:text-lg font-bold'
                        : 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-sm sm:text-base font-bold'
                    }`}
                  >
                    {isSubmitting
                      ? 'MENGGABUNGKAN...'
                      : cloudUser
                      ? 'GABUNG ROOM CLOUD'
                      : 'GABUNG KE ROOM (CEK LOKAL)'}
                  </button>
                </form>
              )}
            </div>

            {/* Right Column: Initial Club Selector */}
            <div className="lg:col-span-7 bg-[#0A1324] border border-white/[0.08] rounded-2xl p-5 shadow-2xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-sky-400 font-bold">
                    PILIH KLUB AWAL ANDA (8 LIGA EROPA)
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">
                    {clubMap.get(selectedInitialClubId)?.name || 'FC Barcelona'}
                  </h3>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  Bisa diganti lagi di Lobby Room
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {leagueList.map((lg) => {
                  const meta = LEAGUE_META[lg];
                  const active = clubPickerLeague === lg;
                  return (
                    <button
                      key={lg}
                      type="button"
                      onClick={() => setClubPickerLeague(lg)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                      }`}
                    >
                      <LeagueLogo competitionId={lg} size="xs" />
                      <span>{meta.name.replace(' 14/15', '')}</span>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                {leagueClubs.map((club) => {
                  const isSelected = selectedInitialClubId === club.id;
                  const str = calculateTeamStrength(club);
                  return (
                    <button
                      key={club.id}
                      type="button"
                      data-testid={`qm-pre-club-${club.id}`}
                      onClick={() => setSelectedInitialClubId(club.id)}
                      className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-500/15 border-emerald-400 shadow-md'
                          : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <ClubBadge club={club} size="md" interactive={false} />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-white truncate">
                          {club.name}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center gap-2">
                          <span>OVR {str.overall}</span>
                          <span>·</span>
                          <span className="truncate">{club.tactics.formation}</span>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="text-xs font-mono font-bold text-emerald-300">
                          ✓
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==================== 2. LOBBY VIEW ====================
  if (room.phase === 'LOBBY') {
    const npcSlotsCount = Math.max(
      0,
      room.tournamentSize - room.participants.length
    );
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?room=${room.roomCode}`
        : `?room=${room.roomCode}`;

    return (
      <div
        data-testid="qm-scroll-root"
        className="w-full h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain bg-[#050A14] text-slate-100"
      >
        {headerBar}
        <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 pb-12 space-y-5">
          {errorBanner && (
            <div
              data-testid="qm-error-banner"
              className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/50 text-rose-200 text-sm font-medium"
            >
              ⚠ {errorBanner}
            </div>
          )}

          {/* Top Room Code Banner */}
          <section className="bg-gradient-to-r from-[#0B172B] via-[#0E1E38] to-[#0B172B] border border-emerald-400/35 rounded-2xl p-4 sm:p-5 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 font-bold">
                BAGIKAN KODE ROOM KE TEMAN (MAKS 4 PEMAIN)
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <div
                  data-testid="qm-room-code"
                  className="px-4 py-2 rounded-xl bg-slate-950 border border-emerald-400/50 font-mono text-2xl sm:text-3xl font-bold tracking-[0.25em] text-emerald-300"
                >
                  {room.roomCode}
                </div>
                <button
                  type="button"
                  data-testid="qm-copy-code-btn"
                  onClick={() => handleCopyText(room.roomCode, 'CODE')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                >
                  {copiedType === 'CODE' ? '✓ Kode Disalin!' : 'Salin Kode'}
                </button>
                <button
                  type="button"
                  data-testid="qm-copy-link-btn"
                  onClick={() => handleCopyText(inviteUrl, 'LINK')}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-sky-500/40 text-xs font-semibold text-sky-300 cursor-pointer"
                >
                  {copiedType === 'LINK' ? '✓ Link Disalin!' : 'Salin Link Undangan'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {isHost ? (
                <>
                  <div className="inline-flex flex-wrap rounded-xl bg-slate-950 border border-slate-800 p-1 gap-1">
                    <button
                      type="button"
                      data-testid="qm-lobby-size-8"
                      onClick={() =>
                        void sendAction({
                          type: 'room:set_size',
                          clientId,
                          roomCode: room.roomCode,
                          size: 8,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        room.tournamentSize === 8
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      8 Tim (2 Grup)
                    </button>
                    <button
                      type="button"
                      data-testid="qm-lobby-size-16"
                      onClick={() =>
                        void sendAction({
                          type: 'room:set_size',
                          clientId,
                          roomCode: room.roomCode,
                          size: 16,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        room.tournamentSize === 16
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      16 Tim (4 Grup)
                    </button>
                    <button
                      type="button"
                      data-testid="qm-lobby-size-32"
                      onClick={() =>
                        void sendAction({
                          type: 'room:set_size',
                          clientId,
                          roomCode: room.roomCode,
                          size: 32,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        room.tournamentSize === 32
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      32 Tim (8 Grup · UCL)
                    </button>
                    <button
                      type="button"
                      data-testid="qm-lobby-size-48"
                      onClick={() =>
                        void sendAction({
                          type: 'room:set_size',
                          clientId,
                          roomCode: room.roomCode,
                          size: 48,
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        room.tournamentSize === 48
                          ? 'bg-emerald-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      48 Tim (12 Grup · Super)
                    </button>
                  </div>

                  <button
                    type="button"
                    data-testid="qm-start-tournament-btn"
                    onClick={() => {
                      soundEngine.playWhistle(false);
                      void sendAction({
                        type: 'room:start_tournament',
                        clientId,
                        roomCode: room.roomCode,
                      });
                    }}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-base font-bold tracking-wide shadow-lg cursor-pointer"
                  >
                    MULAI TURNAMEN (+{npcSlotsCount} NPC)
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-testid="qm-lobby-ready-btn"
                  onClick={() =>
                    void sendAction({
                      type: 'room:lobby_ready',
                      clientId,
                      roomCode: room.roomCode,
                    })
                  }
                  className={`min-h-[44px] px-5 py-2.5 rounded-xl font-display text-base font-bold tracking-wide cursor-pointer border ${
                    myParticipant?.readyInLobby
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-amber-500 hover:bg-amber-400 border-amber-400 text-slate-950'
                  }`}
                >
                  {myParticipant?.readyInLobby
                    ? '✓ SUDAH SIAP (Menunggu Host)'
                    : 'TANDAI SIAP'}
                </button>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Slots 1-4 + NPC auto-fill info */}
            <div
              className={`${
                lobbyPanelTab === 'TACTICS' ? 'lg:col-span-12 order-2' : 'lg:col-span-5'
              } space-y-4`}
            >
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-white">
                    Slot Manajer ({room.participants.length}/4 Pemain)
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/35 text-[11px] font-mono font-bold text-emerald-300">
                    +{npcSlotsCount} Klub NPC Otomatis
                  </span>
                </div>

                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((slotIdx) => {
                    const part = room.participants[slotIdx];
                    if (!part) {
                      return (
                        <div
                          key={`empty-slot-${slotIdx}`}
                          data-testid={`qm-human-slot-${slotIdx + 1}-empty`}
                          className="p-3 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 flex items-center justify-between"
                        >
                          <div className="text-xs text-slate-500 font-medium">
                            Slot Pemain {slotIdx + 1} · Menunggu Kode Room...
                          </div>
                          <span className="text-[10px] font-mono text-slate-500">
                            Jika kosong → NPC
                          </span>
                        </div>
                      );
                    }
                    const pClub = clubMap.get(part.clubId);
                    const isMe =
                      part.clientId === clientId ||
                      (activeTransport === 'CLOUD' &&
                        Boolean(cloudUser?.uid) &&
                        part.uid === cloudUser?.uid);
                    return (
                      <div
                        key={part.clientId}
                        data-testid={`qm-human-slot-${slotIdx + 1}`}
                        className={`p-3 rounded-xl border flex items-center gap-3 ${
                          isMe
                            ? 'bg-emerald-500/10 border-emerald-400/50'
                            : 'bg-slate-900/80 border-slate-800'
                        }`}
                      >
                        {pClub && (
                          <ClubBadge club={pClub} size="md" interactive={false} />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-sm text-white truncate">
                              {part.managerName}
                            </span>
                            {part.isHost && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-[9px] font-mono font-bold text-amber-300">
                                HOST
                              </span>
                            )}
                            {isMe && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-mono font-bold text-emerald-300">
                                ANDA
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-300 truncate">
                            {pClub?.name || part.clubId}
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <div
                            className={`text-[10px] font-mono font-bold ${
                              part.connected ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {part.connected ? '● ONLINE' : '○ OFFLINE'}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {part.isHost || part.readyInLobby ? 'SIAP' : 'PILIH TIM'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800 text-[11px] text-slate-300 leading-relaxed">
                  Total peserta turnamen: <strong className="text-white">{room.tournamentSize} klub ({room.tournamentSize / 4} Grup)</strong> ({room.participants.length} Pemain Manusia + <strong className="text-emerald-300">{npcSlotsCount} Klub NPC Eropa</strong>). Sistem berlanjut dari Fase Grup → {room.tournamentSize >= 32 ? 'Babak 16 Besar 2 Leg → Perempat Final 2 Leg → ' : room.tournamentSize === 16 ? 'Perempat Final 2 Leg → ' : ''}Semifinal 2 Leg → <strong className="text-amber-300">Final 2 Leg</strong>.
                </div>
              </div>

              {/* Feed & Chat */}
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Aktivitas &amp; Obrolan Room
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    type="text"
                    data-testid="qm-chat-input"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Kirim pesan ke teman..."
                    maxLength={120}
                    className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    data-testid="qm-chat-send-btn"
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Kirim
                  </button>
                </form>
                <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                  {room.feedLog.map((item) => (
                    <div
                      key={item.id}
                      className="text-xs text-slate-300 bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-white/[0.04]"
                    >
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Lobby Club Picker & 2D Tactics Board */}
            <div
              className={`${
                lobbyPanelTab === 'TACTICS' ? 'lg:col-span-12 order-1' : 'lg:col-span-7'
              } bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3.5`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.07] pb-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {myClub && <ClubBadge club={myClub} size="md" />}
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-sky-400 font-bold">
                      PERSIAPAN KLUB &amp; TAKTIK 2D DI LOBBY
                    </div>
                    <h3 className="font-display text-lg font-bold text-white truncate">
                      {myClub?.name || '-'} · Formasi {myClub?.tactics.formation || '4-3-3'}
                    </h3>
                  </div>
                </div>

                {/* Lobby Switcher: Pilih Klub vs Papan Taktik & Formasi 2D */}
                <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                  <button
                    type="button"
                    data-testid="qm-lobby-clubs-tab-btn"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setLobbyPanelTab('CLUBS');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      lobbyPanelTab === 'CLUBS'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    🏟️ 1. Pilih Klub (80)
                  </button>
                  <button
                    type="button"
                    data-testid="qm-lobby-tactics-tab-btn"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setLobbyPanelTab('TACTICS');
                    }}
                    className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      lobbyPanelTab === 'TACTICS'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    📋 2. Taktik &amp; Formasi 2D ({myClub?.tactics.formation || '4-3-3'})
                  </button>
                </div>
              </div>

              {lobbyPanelTab === 'CLUBS' ? (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {leagueList.map((lg) => {
                      const meta = LEAGUE_META[lg];
                      const active = clubPickerLeague === lg;
                      return (
                        <button
                          key={lg}
                          type="button"
                          onClick={() => setClubPickerLeague(lg)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                              : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white'
                          }`}
                        >
                          <LeagueLogo competitionId={lg} size="xs" />
                          <span>{meta.name.replace(' 14/15', '')}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {leagueClubs.map((club) => {
                      const owner = participantByClubId.get(club.id);
                      const isMine = owner?.isMe;
                      const takenByOther = Boolean(owner && !owner.isMe);
                      const str = calculateTeamStrength(club);
                      return (
                        <button
                          key={club.id}
                          type="button"
                          disabled={takenByOther}
                          data-testid={`qm-lobby-club-${club.id}`}
                          onClick={() => {
                            soundEngine.playUiClick();
                            void sendAction({
                              type: 'room:select_club',
                              clientId,
                              roomCode: room.roomCode,
                              clubId: club.id,
                            });
                          }}
                          className={`p-3 rounded-xl border text-left flex items-center gap-3 transition-all ${
                            isMine
                              ? 'bg-emerald-500/15 border-emerald-400'
                              : takenByOther
                              ? 'bg-slate-950/60 border-slate-800/70 opacity-60 cursor-not-allowed'
                              : 'bg-slate-900/75 border-slate-800 hover:border-slate-600 cursor-pointer'
                          }`}
                        >
                          <ClubBadge club={club} size="md" interactive={false} />
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold text-sm text-white truncate">
                              {club.name}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              OVR {str.overall} · {club.tactics.formation}
                            </div>
                          </div>
                          {isMine ? (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                              DIPILIH
                            </span>
                          ) : takenByOther && owner ? (
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 text-[10px] font-mono font-bold">
                              {owner.managerName}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-1 flex items-center justify-between gap-2 border-t border-white/[0.06]">
                    <span className="text-xs text-slate-300">
                      Ingin mengatur formasi lapangan 2D, Starting XI, dan instruksi taktik sebelum turnamen dimulai?
                    </span>
                    <button
                      type="button"
                      data-testid="qm-lobby-open-tactics-cta"
                      onClick={() => {
                        soundEngine.playUiClick();
                        setLobbyPanelTab('TACTICS');
                      }}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                    >
                      📋 Buka Papan Taktik 2D →
                    </button>
                  </div>
                </>
              ) : (
                myClub && (
                  <div
                    data-testid="qm-lobby-tactics-board"
                    className="space-y-3"
                  >
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="text-xs text-slate-200">
                        <strong className="text-emerald-300">
                          ✅ Mode Persiapan Formasi &amp; Strategi Lobby:
                        </strong>{' '}
                        Turnamen belum dimulai dan akan menunggu Anda selesai mengatur formasi 2D, peran kapten/eksekutor, serta strategi tim.
                      </div>
                      <div className="flex items-center gap-2">
                        {!isHost ? (
                          <button
                            type="button"
                            data-testid="qm-lobby-tactics-ready-btn"
                            onClick={() =>
                              void sendAction({
                                type: 'room:lobby_ready',
                                clientId,
                                roomCode: room.roomCode,
                                ready: true,
                              })
                            }
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer ${
                              myParticipant?.readyInLobby
                                ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-300'
                                : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                            }`}
                          >
                            {myParticipant?.readyInLobby
                              ? '✓ Formasi Siap (Menunggu Host)'
                              : '✓ Selesai Atur Formasi — Tandai Siap'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid="qm-lobby-tactics-start-btn"
                            onClick={() => {
                              soundEngine.playWhistle(false);
                              void sendAction({
                                type: 'room:start_tournament',
                                clientId,
                                roomCode: room.roomCode,
                              });
                            }}
                            className="px-4 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer shadow"
                          >
                            🚀 Selesai Atur Formasi · Mulai Turnamen
                          </button>
                        )}
                      </div>
                    </div>

                    <TacticsBoardView
                      club={myClub}
                      onUpdateTactics={handleUpdateTactics}
                      onSwapPlayers={handleSwapPlayers}
                      onDropPlayerToSlot={handleDropPlayerToSlot}
                      onAutoFillLineup={handleAutoFillLineup}
                    />
                  </div>
                )
              )}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==================== 3. TOURNAMENT HUB VIEW ====================
  const championClub = room.championClubId
    ? clubMap.get(room.championClubId)
    : undefined;
  const readyActiveCount = activeHumanIds.filter(
    (cid) => room.participants.find((p) => p.clientId === cid)?.readyForRound
  ).length;

  const renderTieCard = (tie: QuickMatchTie) => {
    const clubA = clubMap.get(tie.teamAId);
    const clubB = clubMap.get(tie.teamBId);
    const leg1 = room.fixtures.find((f) => f.id === tie.leg1FixtureId);
    const leg2 = room.fixtures.find((f) => f.id === tie.leg2FixtureId);
    const isFinal = tie.stage === 'FINAL';

    return (
      <div
        key={tie.tieId}
        data-testid={`qm-tie-card-${tie.tieId}`}
        className={`rounded-2xl border p-4 space-y-3 ${
          isFinal
            ? 'bg-gradient-to-br from-amber-500/15 via-[#0C172B] to-emerald-500/10 border-amber-400/50 shadow-xl'
            : 'bg-[#0A1324] border-white/[0.08]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`text-[11px] font-mono uppercase tracking-wider font-bold ${
              isFinal ? 'text-amber-300' : 'text-sky-400'
            }`}
          >
            {tie.label}
          </span>
          {tie.winnerId ? (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-[10px] font-mono font-bold text-emerald-300">
              LOLOS: {clubMap.get(tie.winnerId)?.shortName || tie.winnerId}{' '}
              {tie.decidedBy === 'PENALTIES' ? '(PENALTI)' : '(AGREGAT)'}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-300">
              2 LEG HOME &amp; AWAY
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center bg-slate-950/65 rounded-xl p-3 border border-white/[0.05]">
          <div className="flex items-center gap-2.5 min-w-0">
            {clubA && <ClubBadge club={clubA} size="md" />}
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">
                {clubA?.name || tie.teamAId}
              </div>
              {renderClubOwnerChip(tie.teamAId)}
            </div>
          </div>

          <div className="text-center">
            <div className="text-[10px] font-mono uppercase text-slate-400">
              SKOR AGREGAT
            </div>
            <div
              data-testid={`qm-tie-agg-${tie.tieId}`}
              className="font-mono text-2xl font-bold text-white"
            >
              {tie.aggA} - {tie.aggB}
            </div>
            {tie.penaltySummary && (
              <div className="text-[10px] text-amber-300 font-semibold mt-0.5">
                {tie.penaltySummary}
              </div>
            )}
          </div>

          <div className="flex items-center sm:justify-end gap-2.5 min-w-0">
            <div className="min-w-0 sm:text-right">
              <div className="text-sm font-bold text-white truncate">
                {clubB?.name || tie.teamBId}
              </div>
              {renderClubOwnerChip(tie.teamBId)}
            </div>
            {clubB && <ClubBadge club={clubB} size="md" />}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {[leg1, leg2].map((legFix, idx) => {
            if (!legFix) return null;
            const hClub = clubMap.get(legFix.homeClubId);
            const aClub = clubMap.get(legFix.awayClubId);
            return (
              <div
                key={legFix.id}
                className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-slate-400">
                    Leg {idx + 1} ({hClub?.shortName} kandang)
                  </div>
                  <div className="font-semibold text-white truncate">
                    {hClub?.shortName}{' '}
                    {legFix.played
                      ? `${legFix.homeGoals} - ${legFix.awayGoals}`
                      : 'vs'}{' '}
                    {aClub?.shortName}
                  </div>
                </div>
                {legFix.played ? (
                  <button
                    type="button"
                    data-testid={`qm-tie-replay-btn-${legFix.id}`}
                    onClick={() => setReplayFixture(legFix)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[11px] font-semibold cursor-pointer shrink-0"
                  >
                    ▶ Replay
                  </button>
                ) : (
                  <span className="text-[10px] font-mono text-slate-500">
                    Belum Main
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      data-testid="qm-scroll-root"
      className="w-full h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain bg-[#050A14] text-slate-100"
    >
      {headerBar}
      <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 pb-12 space-y-5">
        {errorBanner && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/50 text-rose-200 text-sm">
            ⚠ {errorBanner}
          </div>
        )}

        {/* Champion Banner when FINISHED */}
        {room.phase === 'FINISHED' && championClub && (
          <section
            data-testid="qm-champion-banner"
            className="p-5 rounded-2xl bg-gradient-to-r from-amber-500/25 via-[#101C33] to-emerald-500/20 border border-amber-400/60 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4">
              <ClubBadge club={championClub} size="xl" />
              <div>
                <div className="text-[11px] font-mono uppercase tracking-widest text-amber-300 font-bold">
                  🏆 JUARA TURNAMEN QUICK MATCH MULTIPLAYER
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">
                  {championClub.name}
                </h2>
                <div className="text-xs sm:text-sm text-slate-200 mt-0.5">
                  Manajer: <strong>{room.championManagerName}</strong>{' '}
                  ({room.championIsHuman ? 'PEMAIN MANUSIA' : 'KLUB NPC'}) ·{' '}
                  {room.championSummary}
                </div>
              </div>
            </div>

            {isHost && (
              <button
                type="button"
                data-testid="qm-reset-lobby-btn"
                onClick={() =>
                  void sendAction({
                    type: 'room:reset_lobby',
                    clientId,
                    roomCode: room.roomCode,
                  })
                }
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base font-bold cursor-pointer shrink-0"
              >
                MAIN LAGI (KEMBALI KE LOBBY)
              </button>
            )}
          </section>
        )}

        {/* Career & Timnas Style 6-Tab Navigation Strip */}
        <div className="bg-[#08101E] border border-white/[0.08] rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2 shadow-xl">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'PITCH_2D', label: '⚽ Laga 2D' },
                {
                  id: 'TACTICS',
                  label: `📋 Taktik & Strategi (${myClub?.tactics.formation || '4-3-3'})`,
                },
                { id: 'SQUAD', label: '👕 Skuad & Stats' },
                { id: 'STANDINGS', label: '📊 Klasemen Grup' },
                {
                  id: 'BRACKET',
                  label: `🏆 Bagan Knockout (${room.ties.length})`,
                },
                {
                  id: 'FIXTURES',
                  label: `📅 Jadwal & Replay 2D (${room.fixtures.length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`qm-hub-tab-${t.id.toLowerCase()}`}
                onClick={() => {
                  soundEngine.playUiClick();
                  setHubTab(t.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                  hubTab === t.id
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow'
                    : 'bg-[#0A1324] text-slate-300 border-white/[0.08] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {room.phase !== 'FINISHED' && (
            <div className="flex flex-wrap items-center gap-1.5">
              {myClub && (
                <button
                  type="button"
                  data-testid="qm-open-tactics-2d-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setHubTab('TACTICS');
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-display text-xs font-bold tracking-wide cursor-pointer"
                >
                  📋 Taktik 2D ({myClub.tactics.formation})
                </button>
              )}

              {myParticipant && activeHumanIds.includes(myParticipant.clientId) && (
                <button
                  type="button"
                  data-testid="qm-round-ready-btn"
                  onClick={() => {
                    soundEngine.playUiClick();
                    void sendAction({
                      type: 'room:round_ready',
                      clientId,
                      roomCode: room.roomCode,
                    });
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl font-display text-xs font-bold border cursor-pointer ${
                    myParticipant.readyForRound
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                  }`}
                >
                  {myParticipant.readyForRound
                    ? '✓ Formasi Siap'
                    : '✓ Kunci Formasi'}
                </button>
              )}

              {displayedMatchFixture && (
                <button
                  type="button"
                  data-testid="qm-play-2d-match-btn"
                  onClick={() => {
                    soundEngine.playWhistle(false);
                    setLastPlayedMatchFixtureId(null);
                    setHubTab('PITCH_2D');
                  }}
                  className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-xs font-bold tracking-wide shadow cursor-pointer"
                >
                  ⚽ Mainkan Laga 2D
                </button>
              )}

              {isHost && activeHumanIds.length === 0 && !myCurrentRoundFixture && (
                <button
                  type="button"
                  data-testid="qm-advance-npc-round-btn"
                  onClick={() => {
                    soundEngine.playWhistle(false);
                    setLastPlayedMatchFixtureId(null);
                    void sendAction({
                      type: 'room:simulate_round',
                      clientId,
                      roomCode: room.roomCode,
                    });
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/50 text-amber-300 font-display text-xs font-bold tracking-wide cursor-pointer"
                >
                  ⏭️ Lanjutkan Babak NPC →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Compact Career/Timnas-Style Matchday Context Ribbon */}
        {room.phase !== 'FINISHED' && (
          <section className="bg-[#081224] border border-white/[0.08] rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px] text-emerald-300 font-bold">
                ROOM {room.roomCode}
              </span>
              <span className="text-slate-600">·</span>
              <span className="font-mono text-[11px] text-amber-300 font-bold">
                Babak ke-{room.currentRoundNumber}
              </span>
              <span className="text-slate-600">·</span>
              {myCurrentRoundFixture ? (
                (() => {
                  const hC = clubMap.get(myCurrentRoundFixture.homeClubId);
                  const aC = clubMap.get(myCurrentRoundFixture.awayClubId);
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-white">
                      {hC && <ClubBadge club={hC} size="xs" />}
                      <span>{hC?.shortName || hC?.name}</span>
                      {renderClubOwnerChip(myCurrentRoundFixture.homeClubId)}
                      <span className="text-emerald-300 font-mono px-1">
                        {myCurrentRoundFixture.played
                          ? `${myCurrentRoundFixture.homeGoals} - ${myCurrentRoundFixture.awayGoals}`
                          : 'VS'}
                      </span>
                      {aC && <ClubBadge club={aC} size="xs" />}
                      <span>{aC?.shortName || aC?.name}</span>
                      {renderClubOwnerChip(myCurrentRoundFixture.awayClubId)}
                    </div>
                  );
                })()
              ) : (
                <span className="text-slate-300">
                  Klub Anda ({myClub?.shortName}) tidak bertanding di babak ini
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">
                {readyActiveCount}/{activeHumanIds.length || room.participants.length} Kunci Formasi
              </span>
              {myCurrentRoundFixture && !myCurrentRoundFixture.played && (
                <span
                  data-testid="qm-prematch-readiness-guide"
                  className="text-[11px] text-emerald-300 font-medium"
                >
                  {myParticipant?.readyForRound
                    ? '✓ Formasi terkunci — klik Kick-Off di lapangan 2D'
                    : '⚙️ Atur taktik atau langsung Kick-Off di lapangan 2D'}
                </span>
              )}
            </div>
          </section>
        )}

        {/* Full-Width 2D Live Match Arena — Kept mounted so switching to TACTICS mid-match pauses clock & preserves match! */}
        <section
          data-testid="qm-pitch-2d-panel"
          className={hubTab === 'PITCH_2D' ? 'w-full space-y-2.5 block' : 'hidden'}
        >
          {displayedMatchFixture &&
            lastPlayedMatchFixtureId === displayedMatchFixture.id &&
            displayedMatchFixture.played && (
              <div
                data-testid="qm-postmatch-summary-banner"
                className="bg-emerald-500/15 border border-emerald-400/40 rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2 text-emerald-200">
                  <span className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold">
                    FT 90&apos; · LAGA SELESAI
                  </span>
                  <span className="font-semibold text-white">
                    {displayedMatchFixture.stageLabel}:{' '}
                    {clubMap.get(displayedMatchFixture.homeClubId)?.shortName}{' '}
                    {displayedMatchFixture.homeGoals} -{' '}
                    {displayedMatchFixture.awayGoals}{' '}
                    {clubMap.get(displayedMatchFixture.awayClubId)?.shortName}
                  </span>
                  <span className="text-slate-300 hidden sm:inline">
                    · Statistik akhir laga, Rating XI, &amp; Klasemen tersimpan lengkap di bawah.
                  </span>
                </div>
                {room.phase !== 'FINISHED' &&
                room.currentRoundNumber === displayedMatchFixture.roundNumber ? (
                  <span
                    data-testid="qm-waiting-other-humans-badge"
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 font-mono text-[11px] font-semibold"
                  >
                    ⏳ Menunggu pemain lain menyelesaikan laga Babak ke-
                    {displayedMatchFixture.roundNumber}...
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid="qm-next-round-from-banner-btn"
                    onClick={() => {
                      soundEngine.playUiClick();
                      setLastPlayedMatchFixtureId(null);
                      if (room.phase === 'FINISHED') {
                        setHubTab('BRACKET');
                      }
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-xs font-bold tracking-wide shadow cursor-pointer"
                  >
                    {room.phase === 'FINISHED'
                      ? '🏆 Lihat Podium Juara & Bagan →'
                      : `⏭️ Lanjut ke Laga Babak ke-${room.currentRoundNumber} →`}
                  </button>
                )}
              </div>
            )}

          {displayedMatchFixture &&
          clubMap.get(displayedMatchFixture.homeClubId) &&
          clubMap.get(displayedMatchFixture.awayClubId) ? (
            <div className="w-full h-[calc(100dvh-195px)] min-h-[550px] rounded-2xl overflow-hidden border border-white/[0.08] bg-[#060C17] shadow-2xl">
              <MatchPitch2D
                fixture={displayedMatchFixture}
                homeClub={clubMap.get(displayedMatchFixture.homeClubId)!}
                awayClub={clubMap.get(displayedMatchFixture.awayClubId)!}
                clubs={room.clubs}
                allFixtures={room.fixtures}
                userClubId={
                  myClub &&
                  (displayedMatchFixture.homeClubId === myClub.id ||
                    displayedMatchFixture.awayClubId === myClub.id)
                    ? myClub.id
                    : displayedMatchFixture.homeClubId
                }
                humanClubIds={room.participants.map((p) => p.clubId)}
                settings={effectiveSettings}
                seasonLabel={`Room ${room.roomCode} · Babak ${displayedMatchFixture.roundNumber}`}
                isTabActive={hubTab === 'PITCH_2D'}
                onUpdateUserTactics={handleUpdateTactics}
                onCompleteMatchday={(liveOverride) => {
                  handleComplete2DMatch(liveOverride);
                }}
                onAdvanceToNextWeek={() => {
                  if (
                    room.phase !== 'FINISHED' &&
                    room.currentRoundNumber === displayedMatchFixture.roundNumber
                  ) {
                    return;
                  }
                  setLastPlayedMatchFixtureId(null);
                  if (room.phase === 'FINISHED') {
                    setHubTab('BRACKET');
                  }
                }}
                onOpenTacticsModal={() => setHubTab('TACTICS')}
                completedActionLabel={
                  room.phase === 'FINISHED'
                    ? '🏆 Lihat Podium Juara & Bagan →'
                    : room.currentRoundNumber === displayedMatchFixture.roundNumber
                    ? `⏳ Menunggu Pemain Lain (Babak ${displayedMatchFixture.roundNumber})...`
                    : `Lanjut ke Babak ke-${room.currentRoundNumber} →`
                }
              />
            </div>
          ) : (
            <div
              data-testid="qm-non-participating-card"
              className="bg-[#0A1324] border border-amber-400/35 rounded-2xl p-6 sm:p-8 text-center space-y-4 max-w-3xl mx-auto"
            >
              <div className="space-y-1.5">
                <div className="text-[11px] font-mono font-bold text-amber-400 uppercase tracking-wider">
                  {room.phase === 'FINISHED'
                    ? 'TURNAMEN MULTIPLAYER SELESAI'
                    : `BABAK KE-${room.currentRoundNumber} · ${myClub?.name.toUpperCase() || 'KLUB ANDA'} TIDAK BERTANDING`}
                </div>
                <div className="font-display text-xl sm:text-2xl font-bold text-white">
                  {room.phase === 'FINISHED'
                    ? 'Seluruh Laga Turnamen Telah Selesai'
                    : `${myClub?.name || 'Klub Anda'} Tidak Bertanding di Babak Ini`}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 max-w-xl mx-auto">
                  {room.phase === 'FINISHED'
                    ? 'Anda dapat melihat hasil lengkap di tab Knockout & Final 2 Leg atau menonton ulang lewat Jadwal & Replay 2D.'
                    : 'Klub Anda tidak terjadwal di babak gugur ini. Anda tidak dipaksa mengendalikan laga tim lain — pantau hasil pertandingan babak ini atau tonton Replay 2D di bawah.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {isHost && activeHumanIds.length === 0 && room.phase !== 'FINISHED' && (
                  <button
                    type="button"
                    data-testid="qm-card-advance-npc-round-btn"
                    onClick={() => {
                      soundEngine.playWhistle(false);
                      setLastPlayedMatchFixtureId(null);
                      void sendAction({
                        type: 'room:simulate_round',
                        clientId,
                        roomCode: room.roomCode,
                      });
                    }}
                    className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold tracking-wide cursor-pointer shadow"
                  >
                    ⏭️ Simulasikan Babak NPC Ini →
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setHubTab('BRACKET');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  🏆 Lihat Bagan Knockout
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playUiClick();
                    setHubTab('FIXTURES');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer"
                >
                  🎬 Jadwal &amp; Replay 2D
                </button>
              </div>

              {currentRoundFixtures.length > 0 && (
                <div className="pt-3 border-t border-white/[0.07] space-y-2 text-left">
                  <div className="text-[11px] font-mono text-slate-400 uppercase">
                    Jadwal &amp; Hasil Pertandingan Lain (Babak {room.currentRoundNumber})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {currentRoundFixtures.map((fx) => {
                      const h = clubMap.get(fx.homeClubId);
                      const a = clubMap.get(fx.awayClubId);
                      return (
                        <div
                          key={fx.id}
                          className="px-2.5 py-1.5 rounded-lg bg-[#060C17] border border-white/[0.06] flex items-center justify-between text-[11px] gap-2"
                        >
                          <span className="text-slate-200 truncate font-medium">
                            {h?.shortName} vs {a?.shortName}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`font-mono font-bold ${
                                fx.played ? 'text-emerald-400' : 'text-slate-500'
                              }`}
                            >
                              {fx.played
                                ? `${fx.homeGoals} - ${fx.awayGoals}`
                                : 'VS'}
                            </span>
                            {fx.played && (
                              <button
                                type="button"
                                onClick={() => setReplayFixture(fx)}
                                className="px-1.5 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[10px] font-mono font-bold text-emerald-300 cursor-pointer"
                              >
                                🎬 Replay 2D
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Full-Width 2D Tactics, 22-Slot FM Formation Board & Complete Strategy Suite */}
        {hubTab === 'TACTICS' && myClub && (
          <section
            data-testid="qm-tactics-2d-panel"
            className="w-full space-y-3"
          >
            <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ClubBadge club={myClub} size="md" />
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                      PAPAN TAKTIK, FORMASI 2D &amp; STRATEGI LENGKAP (DRAG &amp; DROP PEMAIN DI LAPANGAN)
                    </div>
                    <div className="text-sm font-bold text-white">
                      {myClub.name} · OVR {calculateTeamStrength(myClub).overall} · Formasi {myClub.tactics.formation}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {myParticipant && activeHumanIds.includes(myParticipant.clientId) && (
                    <button
                      type="button"
                      data-testid="qm-tactics-lock-ready-btn"
                      onClick={() => {
                        soundEngine.playUiClick();
                        void sendAction({
                          type: 'room:round_ready',
                          clientId,
                          roomCode: room.roomCode,
                          ready: !myParticipant.readyForRound,
                        });
                      }}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-extrabold border cursor-pointer ${
                        myParticipant.readyForRound
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                          : 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950'
                      }`}
                    >
                      {myParticipant.readyForRound
                        ? '✓ Formasi & Strategi Terkunci'
                        : '✓ Kunci Formasi & Siap Laga'}
                    </button>
                  )}

                  {displayedMatchFixture && (
                    <button
                      type="button"
                      data-testid="qm-tactics-go-pitch-btn"
                      onClick={() => {
                        soundEngine.playWhistle(false);
                        setHubTab('PITCH_2D');
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer shadow"
                    >
                      ⚽ Masuk / Lanjutkan Laga 2D Live →
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Strategy Bar: 9 Core Tactical & Set-Piece Controls */}
              <div
                data-testid="qm-quick-strategy-bar"
                className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 pt-2 border-t border-white/[0.06]"
              >
                <select
                  aria-label="Formasi Cepat"
                  data-testid="qm-tactic-formation"
                  value={myClub.tactics.formation}
                  onChange={(e) =>
                    handleUpdateTactics({
                      formation: e.target.value as FormationId,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  {FORMATION_LIST.map((f) => (
                    <option key={f} value={f}>
                      Formasi {f}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Mentalitas Cepat"
                  data-testid="qm-tactic-mentality"
                  value={myClub.tactics.mentality}
                  onChange={(e) =>
                    handleUpdateTactics({
                      mentality: e.target.value as Mentality,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  <option value="DEFENSIVE">Mental: Bertahan</option>
                  <option value="BALANCED">Mental: Seimbang</option>
                  <option value="ATTACKING">Mental: Menyerang</option>
                  <option value="ALL_OUT_ATTACK">Mental: Total Football</option>
                </select>

                <select
                  aria-label="Gaya Umpan"
                  data-testid="qm-tactic-passing"
                  value={myClub.tactics.passingStyle}
                  onChange={(e) =>
                    handleUpdateTactics({
                      passingStyle: e.target.value as PassingStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  <option value="TIKI_TAKA_SHORT">Umpan: Tiki-Taka</option>
                  <option value="MIXED">Umpan: Kombinasi</option>
                  <option value="DIRECT_COUNTER">Umpan: Direct Counter</option>
                </select>

                <select
                  aria-label="Intensitas Pressing"
                  data-testid="qm-tactic-pressing"
                  value={myClub.tactics.pressing}
                  onChange={(e) =>
                    handleUpdateTactics({
                      pressing: e.target.value as PressingStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  <option value="LOW_BLOCK">Press: Low Block</option>
                  <option value="MID_BLOCK">Press: Mid Block</option>
                  <option value="GEGENPRESS">Press: Gegenpress</option>
                </select>

                <select
                  aria-label="Tempo Permainan"
                  data-testid="qm-tactic-tempo"
                  value={myClub.tactics.tempo}
                  onChange={(e) =>
                    handleUpdateTactics({
                      tempo: e.target.value as TempoStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  <option value="SLOW_CONTROL">Tempo: Lambat</option>
                  <option value="STANDARD">Tempo: Normal</option>
                  <option value="FAST_INTENSE">Tempo: Cepat</option>
                </select>

                <select
                  aria-label="Garis Pertahanan"
                  data-testid="qm-tactic-defline"
                  value={myClub.tactics.defensiveLine}
                  onChange={(e) =>
                    handleUpdateTactics({
                      defensiveLine: e.target.value as DefensiveLine,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white font-semibold"
                >
                  <option value="DEEP">Bek: Garis Dalam</option>
                  <option value="STANDARD">Bek: Normal</option>
                  <option value="HIGH_LINE">Bek: High Line</option>
                </select>

                <select
                  aria-label="Fokus Serangan"
                  data-testid="qm-tactic-attack-focus"
                  value={myClub.tactics.attackFocus || 'BALANCED'}
                  onChange={(e) =>
                    handleUpdateTactics({
                      attackFocus: e.target.value as AttackFocusStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-emerald-500/40 text-[11px] text-emerald-300 font-semibold"
                >
                  <option value="LEFT_WING">Fokus: Sayap Kiri</option>
                  <option value="BALANCED">Fokus: Seimbang</option>
                  <option value="CENTRAL">Fokus: Tengah</option>
                  <option value="RIGHT_WING">Fokus: Sayap Kanan</option>
                </select>

                <select
                  aria-label="Skema Sepak Pojok"
                  data-testid="qm-tactic-corner"
                  value={myClub.tactics.cornerRoutine || 'NEAR_POST'}
                  onChange={(e) =>
                    handleUpdateTactics({
                      cornerRoutine: e.target.value as CornerRoutineStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-amber-500/40 text-[11px] text-amber-300 font-semibold"
                >
                  <option value="NEAR_POST">Corner: Tiang Dekat</option>
                  <option value="FAR_POST">Corner: Tiang Jauh</option>
                  <option value="SHORT_CORNER">Corner: Pendek</option>
                </select>

                <select
                  aria-label="Distribusi Kiper"
                  data-testid="qm-tactic-gk-dist"
                  value={myClub.tactics.gkDistribution || 'SHORT_BUILD'}
                  onChange={(e) =>
                    handleUpdateTactics({
                      gkDistribution: e.target.value as GkDistributionStyle,
                    })
                  }
                  className="px-2 py-1.5 rounded-lg bg-slate-900 border border-sky-500/40 text-[11px] text-sky-300 font-semibold"
                >
                  <option value="SHORT_BUILD">GK: Build-Up Pendek</option>
                  <option value="FAST_COUNTER">GK: Counter Cepat</option>
                  <option value="LONG_TARGET">GK: Umpan Jauh</option>
                </select>
              </div>
            </div>

            <TacticsBoardView
              club={myClub}
              opponentClub={myNextOpponentClub}
              opponentStageLabel={myCurrentRoundFixture?.stageLabel}
              onUpdateTactics={handleUpdateTactics}
              onSwapPlayers={handleSwapPlayers}
              onDropPlayerToSlot={handleDropPlayerToSlot}
              onAutoFillLineup={handleAutoFillLineup}
              onPlayMatch2D={
                displayedMatchFixture ? () => setHubTab('PITCH_2D') : undefined
              }
            />
          </section>
        )}

        {/* Full-Width Squad & Player Abilities View (Identical to Career & Timnas Mode) */}
        {hubTab === 'SQUAD' && myClub && (
          <section
            data-testid="qm-squad-panel"
            className="w-full h-[calc(100dvh-195px)] min-h-[550px] rounded-2xl overflow-hidden border border-white/[0.08] bg-[#060C17]"
          >
            <SquadAbilitiesView
              clubs={room.clubs}
              userClubId={myClub.id}
              fixtures={room.fixtures}
            />
          </section>
        )}

        {hubTab !== 'PITCH_2D' && hubTab !== 'TACTICS' && hubTab !== 'SQUAD' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Main Hub Panel */}
            <div className="lg:col-span-8 space-y-4">
              {hubTab === 'STANDINGS' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {Object.entries(groupStandings).map(([groupId, rows]) => (
                    <div
                      key={groupId}
                      data-testid={`qm-group-table-${groupId}`}
                      className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-base font-bold text-white">
                          Grup {groupId}
                        </h3>
                        <span className="text-[10px] font-mono text-emerald-400">
                          {room.tournamentSize === 48
                            ? 'Juara Grup + 4 Runner-Up Terbaik Lolos 16 Besar'
                            : 'Top 2 Lolos Knockout'}
                        </span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-slate-400 border-b border-white/[0.06] text-[10px] font-mono">
                              <th className="text-left py-1.5 pr-2">#</th>
                              <th className="text-left py-1.5">Klub</th>
                              <th className="text-center py-1.5 px-1">M</th>
                              <th className="text-center py-1.5 px-1">SG</th>
                              <th className="text-right py-1.5 pl-1">Poin</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r, idx) => {
                              const cObj = clubMap.get(r.clubId);
                              const qualifies = idx < 2;
                              return (
                                <tr
                                  key={r.clubId}
                                  className={`border-b border-white/[0.04] last:border-0 ${
                                    qualifies ? 'bg-emerald-500/[0.05]' : ''
                                  }`}
                                >
                                  <td className="py-2 pr-2 font-mono text-slate-400">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                      {cObj && (
                                        <ClubBadge club={cObj} size="xs" />
                                      )}
                                      <div className="min-w-0">
                                        <div className="font-semibold text-white truncate">
                                          {r.shortName}
                                        </div>
                                        <div className="mt-0.5">
                                          {renderClubOwnerChip(r.clubId)}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-2 px-1 text-center font-mono text-slate-300">
                                    {r.played}
                                  </td>
                                  <td className="py-2 px-1 text-center font-mono text-slate-300">
                                    {r.gd >= 0 ? `+${r.gd}` : r.gd}
                                  </td>
                                  <td className="py-2 pl-1 text-right font-mono font-bold text-white">
                                    {r.points}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Group Matches & 2D Replay (Parity with Timnas & Career) */}
                      {(() => {
                        const grpFixtures = room.fixtures.filter(
                          (f) => f.qmStage === 'GROUP' && f.groupId === groupId
                        );
                        if (grpFixtures.length === 0) return null;
                        return (
                          <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {grpFixtures.map((gf) => {
                              const h = clubMap.get(gf.homeClubId);
                              const a = clubMap.get(gf.awayClubId);
                              const isMyMatch =
                                myClub &&
                                (gf.homeClubId === myClub.id ||
                                  gf.awayClubId === myClub.id);
                              return (
                                <div
                                  key={gf.id}
                                  className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1.5 text-[11px] ${
                                    isMyMatch
                                      ? 'bg-emerald-500/12 border-emerald-500/40'
                                      : 'bg-[#060C17] border-white/[0.05]'
                                  }`}
                                >
                                  <span className="text-slate-200 font-medium truncate">
                                    {h?.shortName} vs {a?.shortName}
                                  </span>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <span
                                      className={`font-mono font-bold ${
                                        gf.played
                                          ? 'text-emerald-400'
                                          : 'text-slate-500'
                                      }`}
                                    >
                                      {gf.played
                                        ? `${gf.homeGoals} - ${gf.awayGoals}`
                                        : `MD ${gf.roundNumber}`}
                                    </span>
                                    {gf.played && (
                                      <button
                                        type="button"
                                        data-testid={`qm-group-replay-${gf.id}`}
                                        onClick={() => setReplayFixture(gf)}
                                        className="px-1.5 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-mono font-extrabold text-[10px] cursor-pointer"
                                      >
                                        🎬 Replay
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        );
                      })()}
                    </div>
                  ))}
                </div>
              )}

              {hubTab === 'BRACKET' && (
                <div className="space-y-4">
                  {room.ties.length === 0 ? (
                    <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-6 text-center text-sm text-slate-300">
                      Bagan Knockout &amp; Final 2 Leg akan otomatis terbentuk setelah 3 pekan Fase Grup selesai.
                    </div>
                  ) : (
                    <>
                      {room.ties
                        .filter((t) => t.stage === 'FINAL')
                        .map(renderTieCard)}
                      {room.ties
                        .filter((t) => t.stage === 'SF')
                        .map(renderTieCard)}
                      {room.ties
                        .filter((t) => t.stage === 'QF')
                        .map(renderTieCard)}
                      {room.ties
                        .filter((t) => t.stage === 'R16')
                        .map(renderTieCard)}
                    </>
                  )}
                </div>
              )}

              {hubTab === 'FIXTURES' && (
                <div className="space-y-4">
                  {groupedFixturesByRound.map(([roundNum, list]) => (
                    <div
                      key={`round-${roundNum}`}
                      className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-display text-sm font-bold text-white">
                          Pekan / Babak {roundNum}
                        </h3>
                        {roundNum === room.currentRoundNumber &&
                          room.phase !== 'FINISHED' && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-mono font-bold">
                              BABAK AKTIF
                            </span>
                          )}
                      </div>
                      <div className="space-y-2">
                        {list.map((fix) => {
                          const hC = clubMap.get(fix.homeClubId);
                          const aC = clubMap.get(fix.awayClubId);
                          return (
                            <div
                              key={fix.id}
                              className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="text-[10px] font-mono text-slate-400">
                                  {fix.stageLabel}
                                </div>
                                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-white">
                                  {hC && <ClubBadge club={hC} size="xs" />}
                                  <span>{hC?.name || fix.homeClubId}</span>
                                  {renderClubOwnerChip(fix.homeClubId)}
                                  <span className="px-2 py-0.5 rounded bg-slate-950 font-mono font-bold text-emerald-300">
                                    {fix.played
                                      ? `${fix.homeGoals} - ${fix.awayGoals}`
                                      : 'VS'}
                                  </span>
                                  {aC && <ClubBadge club={aC} size="xs" />}
                                  <span>{aC?.name || fix.awayClubId}</span>
                                  {renderClubOwnerChip(fix.awayClubId)}
                                </div>
                                {fix.penaltySummary && (
                                  <div className="text-[11px] text-amber-300">
                                    {fix.penaltySummary}
                                  </div>
                                )}
                                {fix.played && (
                                  <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-2 pt-0.5">
                                    <span>
                                      Poss {fix.homePossession}%-{fix.awayPossession}%
                                    </span>
                                    <span>·</span>
                                    <span>
                                      xG {fix.homeXg}-{fix.awayXg}
                                    </span>
                                    <span>·</span>
                                    <span>
                                      Shots {fix.homeShots}({fix.homeShotsOnTarget})-{fix.awayShots}({fix.awayShotsOnTarget})
                                    </span>
                                    <span>·</span>
                                    <span>
                                      Pass {fix.homePassAccuracy}%-{fix.awayPassAccuracy}%
                                    </span>
                                  </div>
                                )}
                              </div>

                              {fix.played ? (
                                <button
                                  type="button"
                                  data-testid={`qm-replay-btn-${fix.id}`}
                                  onClick={() => setReplayFixture(fix)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-semibold cursor-pointer"
                                >
                                  🎬 Replay 2D
                                </button>
                              ) : (
                                roundNum === room.currentRoundNumber &&
                                myClub &&
                                (fix.homeClubId === myClub.id ||
                                  fix.awayClubId === myClub.id) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      soundEngine.playWhistle(false);
                                      setLastPlayedMatchFixtureId(null);
                                      setHubTab('PITCH_2D');
                                    }}
                                    className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                                  >
                                    ⚽ Main 2D
                                  </button>
                                )
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Right Sidebar: Players Presence + Current Round Matches + Live Feed & Chat */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-2.5">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Peserta Manusia ({room.participants.length}/4) · {room.npcClubIds.length} NPC
                </div>
                <div className="space-y-2">
                  {room.participants.map((p) => {
                    const pClub = clubMap.get(p.clubId);
                    return (
                      <div
                        key={p.clientId}
                        className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {pClub && <ClubBadge club={pClub} size="sm" />}
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-white truncate">
                              {p.managerName} {p.clientId === clientId ? '(Anda)' : ''}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {pClub?.shortName || p.clubId}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`text-[10px] font-mono font-bold ${
                              !p.connected
                                ? 'text-rose-400'
                                : room.phase === 'FINISHED'
                                ? p.clubId === room.championClubId
                                  ? 'text-amber-300'
                                  : 'text-slate-400'
                                : p.readyForRound
                                ? 'text-emerald-300'
                                : 'text-slate-400'
                            }`}
                          >
                            {!p.connected
                              ? 'OFFLINE'
                              : room.phase === 'FINISHED'
                              ? p.clubId === room.championClubId
                                ? 'JUARA 🏆'
                                : 'SELESAI'
                              : p.readyForRound
                              ? 'SIAP ✓'
                              : 'MENUNGGU'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {currentRoundFixtures.length > 0 && (
                <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-mono uppercase tracking-wider text-sky-400 font-bold">
                    Laga Babak {room.currentRoundNumber}
                  </div>
                  <div className="space-y-1.5">
                    {currentRoundFixtures.map((fix) => {
                      const hC = clubMap.get(fix.homeClubId);
                      const aC = clubMap.get(fix.awayClubId);
                      return (
                        <div
                          key={fix.id}
                          className="p-2 rounded-lg bg-slate-900/60 border border-white/[0.04] text-xs flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-slate-200">
                            {hC?.shortName} vs {aC?.shortName}
                          </span>
                          <span className="font-mono text-slate-400 shrink-0">
                            {fix.played ? `${fix.homeGoals}-${fix.awayGoals}` : fix.stageLabel.split('·')[0]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="bg-[#0A1324] border border-white/[0.08] rounded-2xl p-4 space-y-3">
                <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-bold">
                  Live Feed &amp; Chat Room
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    type="text"
                    data-testid="qm-chat-input"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Chat manajer..."
                    maxLength={120}
                    className="flex-1 min-h-[36px] px-3 py-1 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white focus:outline-none focus:border-emerald-400"
                  />
                  <button
                    type="submit"
                    data-testid="qm-chat-send-btn"
                    className="px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    Kirim
                  </button>
                </form>
                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {room.feedLog.map((item) => (
                    <div
                      key={item.id}
                      className="text-xs text-slate-300 bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-white/[0.04]"
                    >
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {replayFixture &&
        clubMap.get(replayFixture.homeClubId) &&
        clubMap.get(replayFixture.awayClubId) && (
          <MatchReplayModal
            fixture={replayFixture}
            homeClub={clubMap.get(replayFixture.homeClubId)!}
            awayClub={clubMap.get(replayFixture.awayClubId)!}
            enableOptional3D={Boolean(effectiveSettings.enableOptional3D)}
            onClose={() => setReplayFixture(null)}
          />
        )}
    </div>
  );
}
