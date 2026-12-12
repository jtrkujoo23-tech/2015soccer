import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  getEdgeNeuralVoiceProfile,
  splitSpeechChunks,
  type BroadcastVoiceRole,
} from './src/game/neuralSpeech.ts';
import {
  autoFillQuickMatchLineup,
  createQuickMatchRoom,
  dropQuickMatchPlayerToSlot,
  extractRoomCodeFromInput,
  generateQuickMatchRoomCode,
  joinQuickMatchRoom,
  normalizeQuickMatchTournamentSize,
  resetQuickMatchToLobby,
  selectClubInQuickMatchLobby,
  setQuickMatchRoundReady,
  setQuickMatchTournamentSize,
  simulateQuickMatchCurrentRound,
  startQuickMatchTournament,
  swapQuickMatchClubPlayers,
  toggleQuickMatchLobbyReady,
  updateQuickMatchParticipantName,
  updateQuickMatchPlayerTactics,
  type QuickMatchRoomState,
  type QuickMatchTournamentSize,
} from './src/game/quickMatch.ts';
import type { FmSlotId, LiveMatchOverridePayload, TeamTactics } from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const scriptCache = new Map<string, unknown>();
const ttsCache = new Map<string, string>();
const edgeTtsCache = new Map<string, Buffer>();
const edgeTtsInflight = new Map<string, Promise<Buffer>>();
let geminiScriptCooldownUntil = 0;
let geminiTtsCooldownUntil = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
}

function normalizeVoiceRole(raw?: string): BroadcastVoiceRole {
  if (raw === 'PUNDIT_TAKTIK') return 'PUNDIT_TAKTIK';
  if (raw === 'PUNDIT_PRAGMATIS') return 'PUNDIT_PRAGMATIS';
  if (raw === 'COMMENTATOR') return 'COMMENTATOR';
  return 'HOST';
}

function cleanSpeechTextForTts(rawText: string): string {
  return splitSpeechChunks(String(rawText || ''), 480)
    .join(' ')
    .slice(0, 600)
    .trim();
}

async function synthesizeEdgeNeuralOnce(
  text: string,
  role: BroadcastVoiceRole
): Promise<Buffer> {
  const profile = getEdgeNeuralVoiceProfile(role);
  const tts = new MsEdgeTTS();
  await tts.setMetadata(
    profile.shortName,
    OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
  );
  const { audioStream } = tts.toStream(text, {
    pitch: profile.pitch,
    rate: profile.rate,
  });
  return await new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    audioStream.on('data', (chunk: Buffer) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    audioStream.on('end', () => {
      try {
        tts.close();
      } catch {
        // ignore close errors
      }
      const out = Buffer.concat(chunks);
      if (out.length === 0) {
        reject(new Error('Empty audio stream from Edge Neural TTS'));
        return;
      }
      resolve(out);
    });
    audioStream.on('error', (err: unknown) => {
      try {
        tts.close();
      } catch {
        // ignore close errors
      }
      reject(err instanceof Error ? err : new Error(String(err)));
    });
  });
}

async function synthesizeEdgeNeuralMp3(
  rawText: string,
  rawRole?: string
): Promise<Buffer> {
  const role = normalizeVoiceRole(rawRole);
  const text = cleanSpeechTextForTts(rawText);
  if (!text) {
    throw new Error('Teks suara kosong.');
  }
  const cacheKey = `${role}::${text}`;
  const cached = edgeTtsCache.get(cacheKey);
  if (cached) return cached;

  const inflight = edgeTtsInflight.get(cacheKey);
  if (inflight) return inflight;

  const task = (async () => {
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const buf = await withTimeout(
          synthesizeEdgeNeuralOnce(text, role),
          7500,
          'Timeout koneksi Edge Neural TTS.'
        );
        setBoundedCache(edgeTtsCache, cacheKey, buf, 160);
        return buf;
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Gagal sintesis Edge Neural TTS.');
  })().finally(() => {
    edgeTtsInflight.delete(cacheKey);
  });

  edgeTtsInflight.set(cacheKey, task);
  return task;
}

function setBoundedCache<T>(map: Map<string, T>, key: string, value: T, max = 40): void {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  if (map.size > max) {
    const oldestKey = map.keys().next().value;
    if (oldestKey !== undefined) map.delete(oldestKey);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const SPEAKER_META = {
  HOST: {
    name: 'Bung Hadi',
    voiceName: 'Charon',
    style:
      'Authoritative, charismatic Indonesian sports TV studio anchor with crisp diction and broadcast pacing',
  },
  PUNDIT_TAKTIK: {
    name: 'Coach Raka',
    voiceName: 'Aoede',
    style:
      'Sharp, analytical female Indonesian football tactician speaking clearly with insightful emphasis',
  },
  PUNDIT_PRAGMATIS: {
    name: 'Bang Marco',
    voiceName: 'Fenrir',
    style:
      'Passionate, candid former football player pundit with lively debate energy',
  },
} as const;

const BROADCAST_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    continuitySummary: { type: Type.STRING },
    tickerItems: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    segments: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          title: { type: Type.STRING },
          boardMode: { type: Type.STRING },
          primaryPundit: { type: Type.STRING },
          keySummary: { type: Type.STRING },
          lines: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                speaker: { type: Type.STRING },
                emotion: { type: Type.STRING },
                text: { type: Type.STRING },
              },
              required: ['speaker', 'emotion', 'text'],
            },
          },
        },
        required: ['id', 'title', 'boardMode', 'primaryPundit', 'keySummary', 'lines'],
      },
    },
  },
  required: ['headline', 'continuitySummary', 'tickerItems', 'segments'],
};

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const aiConfigured = Boolean(getAiClient());
    res.json({ ok: true, aiConfigured });
  });

  app.post('/api/tv-broadcast/script', async (req, res) => {
    const body = req.body as {
      cacheKey?: string;
      dossier?: Record<string, unknown>;
      topic?: string;
      managerQuestion?: string;
      quickQaOnly?: boolean;
    };

    if (!body || !body.dossier || typeof body.dossier !== 'object') {
      res.status(400).json({ ok: false, error: 'Dossier pertandingan tidak lengkap.' });
      return;
    }

    const ai = getAiClient();
    if (!ai || Date.now() < geminiScriptCooldownUntil) {
      res.json({
        ok: false,
        fallback: 'deterministic',
        reason: !ai
          ? 'GEMINI_API_KEY belum dikonfigurasi di environment server.'
          : 'Kuota Gemini sedang cooldown, memakai naskah taktik instan.',
      });
      return;
    }

    const cacheKey = body.cacheKey?.trim();
    if (cacheKey && !body.managerQuestion && scriptCache.has(cacheKey)) {
      res.json({ ok: true, cached: true, rawEpisode: scriptCache.get(cacheKey) });
      return;
    }

    const isQuickQa = Boolean(body.quickQaOnly && body.managerQuestion?.trim());
    const systemInstruction = isQuickQa
      ? [
          'Anda adalah produser acara talkshow sepak bola TV Indonesia "Europa Tactica Sports TV" (era musim 2014/15).',
          'Buat TEPAT 1 segmen dialog mendalam (3-4 baris percakapan) yang menjawab pertanyaan manajer klub secara langsung, tajam, dan berbasis data xG/taktik dari dossier.',
          'Gunakan speaker "HOST" (Bung Hadi) dan primaryPundit "PUNDIT_TAKTIK" (Coach Raka) atau "PUNDIT_PRAGMATIS" (Bang Marco).',
          'Nilai boardMode harus salah satu dari: HEADLINES, MATCH_STATS, TACTICS_CLASH, STANDINGS, NEXT_FIXTURE.',
          'Nilai emotion harus salah satu dari: CALM, EXCITED, ANALYTICAL, DEBATE.',
          'Bahasa Indonesia natural ala siaran TV olahraga profesional, tanpa emoji, tanpa markdown.',
        ].join(' ')
      : [
          'Anda adalah produser acara talkshow sepak bola TV Indonesia "Europa Tactica Sports TV" (era musim 2014/15).',
          'Buat naskah siaran TV mendalam terdiri dari 5 segmen berurutan (masing-masing 3-4 dialog bertukar antara HOST dan 1 Pundit aktif per segmen) sehingga total acara panjang, mengalir, dan penuh debat taktis.',
          'Pembagian segmen:',
          '1) Pembukaan & Headline Pekan (boardMode: HEADLINES, primaryPundit: PUNDIT_TAKTIK)',
          '2) Bedah Laga Klub User & Data xG (boardMode: MATCH_STATS, primaryPundit: PUNDIT_TAKTIK)',
          '3) Debat Filosofi Pelatih & Benturan Taktik 2015 (boardMode: TACTICS_CLASH, primaryPundit: PUNDIT_PRAGMATIS)',
          '4) Peta Klasemen, Liga Champions & Top Skor Ballon dOr (boardMode: STANDINGS, primaryPundit: PUNDIT_PRAGMATIS)',
          '5) Pratinjau Big Match Pekan Depan & Penutup (boardMode: NEXT_FIXTURE, primaryPundit: PUNDIT_TAKTIK)',
          'ATURAN KETAT: Dalam 1 segmen hanya boleh ada 2 pembicara yaitu "HOST" dan nilai "primaryPundit" segmen tersebut.',
          'Bahasa Indonesia natural, cerdas, berdebat seru mengutip nama pemain, skor, angka xG, formasi, dan gaya unik pelatih dari dossier. Tanpa emoji dan tanpa format markdown.',
        ].join(' ');

    const userPrompt = JSON.stringify({
      topic: body.topic || 'WEEK_REVIEW',
      managerQuestion: body.managerQuestion || null,
      dossier: body.dossier,
    });

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Susun naskah siaran TV olahraga berdasarkan data karier berikut:\n${userPrompt}`,
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: BROADCAST_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        10000,
        'Batas waktu AI Studio TV terlewati, memakai naskah taktik instan.'
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.json({
          ok: false,
          fallback: 'deterministic',
          reason: 'Respon AI kosong.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      if (cacheKey && !body.managerQuestion) {
        setBoundedCache(scriptCache, cacheKey, parsed);
      }
      res.json({ ok: true, cached: false, rawEpisode: parsed });
    } catch (err) {
      if (isQuotaError(err)) {
        geminiScriptCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      const message = err instanceof Error ? err.message : 'Gagal menghubungi Gemini API.';
      res.json({
        ok: false,
        fallback: 'deterministic',
        reason: message,
      });
    }
  });

  // Real Microsoft Edge Neural Voices (id-ID-ArdiNeural & id-ID-GadisNeural) — free & universal across all browsers/devices
  app.get('/api/tv-broadcast/edge-tts', async (req, res) => {
    const text = typeof req.query.text === 'string' ? req.query.text : '';
    const role = typeof req.query.role === 'string' ? req.query.role : 'HOST';
    if (!cleanSpeechTextForTts(text)) {
      res.status(400).json({ ok: false, error: 'Teks kosong.' });
      return;
    }
    try {
      const buf = await synthesizeEdgeNeuralMp3(text, role);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buf);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Edge Neural TTS gagal.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.post('/api/tv-broadcast/edge-tts', async (req, res) => {
    const body = req.body as { text?: string; role?: string };
    const text = body?.text || '';
    const role = body?.role || 'HOST';
    if (!cleanSpeechTextForTts(text)) {
      res.status(400).json({ ok: false, error: 'Teks kosong.' });
      return;
    }
    try {
      const buf = await synthesizeEdgeNeuralMp3(text, role);
      res.json({
        ok: true,
        mimeType: 'audio/mpeg',
        engine: 'edge-neural',
        base64Audio: buf.toString('base64'),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Edge Neural TTS gagal.';
      res.status(502).json({ ok: false, error: message });
    }
  });

  app.post('/api/tv-broadcast/tts', async (req, res) => {
    const body = req.body as {
      cacheKey?: string;
      primaryPundit?: 'PUNDIT_TAKTIK' | 'PUNDIT_PRAGMATIS';
      lines?: Array<{ speaker: string; text: string }>;
    };

    if (!body || !Array.isArray(body.lines) || body.lines.length === 0) {
      res.status(400).json({ ok: false, error: 'Baris dialog untuk TTS kosong.' });
      return;
    }

    const ai = getAiClient();
    if (!ai || Date.now() < geminiTtsCooldownUntil) {
      res.json({
        ok: false,
        fallback: 'edge-neural',
        reason: !ai
          ? 'GEMINI_API_KEY belum dikonfigurasi.'
          : 'Kuota Gemini TTS cooldown, beralih ke Edge Neural Ardi/Gadis.',
      });
      return;
    }

    const cacheKey = body.cacheKey?.trim();
    if (cacheKey && ttsCache.has(cacheKey)) {
      res.json({
        ok: true,
        cached: true,
        mimeType: 'audio/wav',
        base64Audio: ttsCache.get(cacheKey),
      });
      return;
    }

    const punditKey =
      body.primaryPundit === 'PUNDIT_PRAGMATIS'
        ? 'PUNDIT_PRAGMATIS'
        : 'PUNDIT_TAKTIK';
    const hostMeta = SPEAKER_META.HOST;
    const punditMeta = SPEAKER_META[punditKey];

    const parts = body.lines.slice(0, 8).map((line) => {
      const isHost = line.speaker === 'HOST';
      const meta = isHost ? hostMeta : punditMeta;
      const cleanLine = String(line.text || '')
        .replace(/[*_`#]/g, '')
        .trim();
      return {
        text: `${meta.name}: ${cleanLine}`,
        speechMetadata: {
          speaker: meta.name,
          style: meta.style,
        },
      };
    });

    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model: 'gemini-3.8-flash-tts',
          contents: [
            {
              role: 'user',
              parts,
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              multiSpeakerVoiceConfig: {
                speakerVoiceConfigs: [
                  {
                    speaker: hostMeta.name,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: hostMeta.voiceName },
                    },
                  },
                  {
                    speaker: punditMeta.name,
                    voiceConfig: {
                      prebuiltVoiceConfig: { voiceName: punditMeta.voiceName },
                    },
                  },
                ],
              },
            },
          },
        }),
        14000,
        'Batas waktu TTS AI terlewati, beralih ke suara browser.'
      );

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.json({
          ok: false,
          fallback: 'webspeech',
          reason: 'Audio TTS tidak tersedia pada respons model.',
        });
        return;
      }

      if (cacheKey) {
        setBoundedCache(ttsCache, cacheKey, base64Audio);
      }

      res.json({
        ok: true,
        cached: false,
        mimeType: 'audio/wav',
        base64Audio,
      });
    } catch (err) {
      if (isQuotaError(err)) {
        geminiTtsCooldownUntil = Date.now() + 5 * 60 * 1000;
      }
      const message = err instanceof Error ? err.message : 'Gagal menghasilkan audio TTS.';
      res.json({
        ok: false,
        fallback: 'edge-neural',
        reason: message,
      });
    }
  });

  const ROOMS_PERSIST_PATH = path.join(os.tmpdir(), 'et2015-quick-match-rooms.json');
  const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
  const HTTP_CLIENT_TTL_MS = 8000;

  const quickMatchRooms = new Map<string, QuickMatchRoomState>();
  const socketRegistry = new Map<
    WebSocket,
    { roomCode: string; clientId: string }
  >();
  const httpPresence = new Map<string, number>();

  let persistChain: Promise<void> = Promise.resolve();
  function schedulePersistRooms() {
    const snapshot = Array.from(quickMatchRooms.values());
    persistChain = persistChain
      .then(async () => {
        await fs.promises.writeFile(
          ROOMS_PERSIST_PATH,
          JSON.stringify(snapshot),
          'utf8'
        );
      })
      .catch(() => {
        // ignore disk persistence failures
      });
  }

  // Restore active non-expired rooms if server restarts
  try {
    if (fs.existsSync(ROOMS_PERSIST_PATH)) {
      const raw = fs.readFileSync(ROOMS_PERSIST_PATH, 'utf8');
      const parsed = JSON.parse(raw) as QuickMatchRoomState[];
      if (Array.isArray(parsed)) {
        const cutoff = Date.now() - ROOM_TTL_MS;
        for (const r of parsed) {
          if (r && typeof r.roomCode === 'string' && r.updatedAt >= cutoff) {
            quickMatchRooms.set(r.roomCode, {
              ...r,
              participants: Array.isArray(r.participants)
                ? r.participants.map((p) => ({ ...p, connected: false }))
                : [],
            });
          }
        }
      }
    }
  } catch {
    // ignore corrupt persisted room cache
  }

  function hasActiveWsForClient(roomCode: string, clientId: string): boolean {
    for (const meta of socketRegistry.values()) {
      if (meta.roomCode === roomCode && meta.clientId === clientId) {
        return true;
      }
    }
    return false;
  }

  function hasActiveHttpForClient(roomCode: string, clientId: string): boolean {
    const last = httpPresence.get(`${roomCode}:${clientId}`);
    return typeof last === 'number' && Date.now() - last < HTTP_CLIENT_TTL_MS;
  }

  function markHttpClientSeen(roomCode: string, clientId: string): boolean {
    httpPresence.set(`${roomCode}:${clientId}`, Date.now());
    const room = quickMatchRooms.get(roomCode);
    if (!room) return false;
    const part = room.participants.find((p) => p.clientId === clientId);
    if (part && !part.connected) {
      const updated: QuickMatchRoomState = {
        ...room,
        participants: room.participants.map((p) =>
          p.clientId === clientId ? { ...p, connected: true } : p
        ),
        version: room.version + 1,
        updatedAt: Date.now(),
      };
      quickMatchRooms.set(roomCode, updated);
      schedulePersistRooms();
      broadcastRoomState(updated);
      return true;
    }
    return false;
  }

  function sendWsJson(ws: WebSocket, payload: unknown) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastRoomState(room: QuickMatchRoomState) {
    const payload = JSON.stringify({ type: 'room:state', room });
    for (const [sock, meta] of socketRegistry.entries()) {
      if (meta.roomCode === room.roomCode && sock.readyState === sock.OPEN) {
        sock.send(payload);
      }
    }
  }

  type QuickMatchActionResult =
    | { ok: true; room?: QuickMatchRoomState; left?: boolean }
    | { ok: false; status: number; error: string };

  function executeQuickMatchAction(
    msg: Record<string, unknown>,
    ws?: WebSocket
  ): QuickMatchActionResult {
    const type = String(msg.type || '');
    const clientId = String(msg.clientId || '').trim();
    const roomCode = extractRoomCodeFromInput(String(msg.roomCode || ''));

    if (!clientId) {
      return { ok: false, status: 400, error: 'Client ID tidak valid.' };
    }

    if (type === 'room:create') {
      const replaceCode =
        typeof msg.replaceRoomCode === 'string'
          ? msg.replaceRoomCode.trim().toUpperCase()
          : '';
      if (replaceCode) {
        const oldRoom = quickMatchRooms.get(replaceCode);
        if (oldRoom && oldRoom.phase === 'LOBBY') {
          const remaining = oldRoom.participants.filter(
            (p) => p.clientId !== clientId
          );
          if (remaining.length === 0) {
            quickMatchRooms.delete(replaceCode);
          } else {
            const newHostId =
              oldRoom.hostClientId === clientId
                ? remaining[0].clientId
                : oldRoom.hostClientId;
            const patchedOld: QuickMatchRoomState = {
              ...oldRoom,
              hostClientId: newHostId,
              participants: remaining.map((p) => ({
                ...p,
                isHost: p.clientId === newHostId,
              })),
              version: oldRoom.version + 1,
              updatedAt: Date.now(),
            };
            quickMatchRooms.set(replaceCode, patchedOld);
            broadcastRoomState(patchedOld);
          }
          httpPresence.delete(`${replaceCode}:${clientId}`);
        }
      }

      const existingCodes = new Set(quickMatchRooms.keys());
      const newCode = generateQuickMatchRoomCode(existingCodes);
      const created = createQuickMatchRoom({
        roomCode: newCode,
        hostClientId: clientId,
        hostManagerName: String(msg.managerName || 'Manajer 1'),
        hostClubId: typeof msg.clubId === 'string' ? msg.clubId : undefined,
        tournamentSize: normalizeQuickMatchTournamentSize(msg.tournamentSize),
      });
      quickMatchRooms.set(newCode, created);
      if (ws) {
        socketRegistry.set(ws, { roomCode: newCode, clientId });
      } else {
        httpPresence.set(`${newCode}:${clientId}`, Date.now());
      }
      schedulePersistRooms();
      broadcastRoomState(created);
      return { ok: true, room: created };
    }

    if (type === 'room:join') {
      const target = quickMatchRooms.get(roomCode);
      if (!target) {
        return {
          ok: false,
          status: 404,
          error: `Kode Room "${roomCode}" tidak ditemukan atau sudah kedaluwarsa.`,
        };
      }
      const joined = joinQuickMatchRoom(target, {
        clientId,
        managerName: String(msg.managerName || 'Manajer'),
        preferredClubId:
          typeof msg.preferredClubId === 'string'
            ? msg.preferredClubId
            : undefined,
      });
      if (!joined.ok) {
        return { ok: false, status: 400, error: joined.error };
      }
      quickMatchRooms.set(roomCode, joined.room);
      if (ws) {
        socketRegistry.set(ws, { roomCode, clientId });
      } else {
        httpPresence.set(`${roomCode}:${clientId}`, Date.now());
      }
      schedulePersistRooms();
      broadcastRoomState(joined.room);
      return { ok: true, room: joined.room };
    }

    const room = quickMatchRooms.get(roomCode);
    if (!room) {
      return {
        ok: false,
        status: 404,
        error: `Room ${roomCode || ''} tidak aktif atau sudah kedaluwarsa.`,
      };
    }

    if (ws) {
      socketRegistry.set(ws, { roomCode, clientId });
    } else if (type !== 'room:leave') {
      httpPresence.set(`${roomCode}:${clientId}`, Date.now());
    }

    if (type === 'room:sync') {
      const part = room.participants.find((p) => p.clientId === clientId);
      if (!part) {
        return {
          ok: false,
          status: 404,
          error: `Sesi Anda tidak terdaftar di Room ${roomCode}.`,
        };
      }
      const needsFlip = !part.connected;
      const patched: QuickMatchRoomState = needsFlip
        ? {
            ...room,
            participants: room.participants.map((p) =>
              p.clientId === clientId ? { ...p, connected: true } : p
            ),
            version: room.version + 1,
            updatedAt: Date.now(),
          }
        : room;
      if (needsFlip) {
        quickMatchRooms.set(roomCode, patched);
        schedulePersistRooms();
        broadcastRoomState(patched);
      } else if (ws) {
        sendWsJson(ws, { type: 'room:state', room: patched });
      }
      return { ok: true, room: patched };
    }

    if (type === 'room:select_club') {
      const res = selectClubInQuickMatchLobby(
        room,
        clientId,
        String(msg.clubId || '')
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:update_name') {
      const res = updateQuickMatchParticipantName(
        room,
        clientId,
        String(msg.managerName || '')
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:set_size') {
      const res = setQuickMatchTournamentSize(
        room,
        clientId,
        normalizeQuickMatchTournamentSize(msg.size)
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:lobby_ready') {
      const next = toggleQuickMatchLobbyReady(
        room,
        clientId,
        typeof msg.ready === 'boolean' ? msg.ready : undefined
      );
      quickMatchRooms.set(roomCode, next);
      schedulePersistRooms();
      broadcastRoomState(next);
      return { ok: true, room: next };
    }

    if (type === 'room:start_tournament') {
      const res = startQuickMatchTournament(room, clientId, Date.now(), {
        requireAllGuestsReady: true,
      });
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:update_tactics') {
      const res = updateQuickMatchPlayerTactics(
        room,
        clientId,
        (msg.tactics || {}) as Partial<TeamTactics>
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:swap_players') {
      const res = swapQuickMatchClubPlayers(
        room,
        clientId,
        String(msg.playerIdA || ''),
        String(msg.playerIdB || '')
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:drop_player_to_slot') {
      const res = dropQuickMatchPlayerToSlot(
        room,
        clientId,
        String(msg.draggedPlayerId || ''),
        String(msg.targetSlotId || 'ST') as FmSlotId
      );
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:auto_fill_lineup') {
      const res = autoFillQuickMatchLineup(room, clientId);
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:round_ready') {
      const updated = setQuickMatchRoundReady(
        room,
        clientId,
        typeof msg.ready === 'boolean' ? msg.ready : undefined
      );
      quickMatchRooms.set(roomCode, updated);
      schedulePersistRooms();
      broadcastRoomState(updated);
      return { ok: true, room: updated };
    }

    if (type === 'room:simulate_round') {
      const actingPart = room.participants.find((p) => p.clientId === clientId);
      const rawOverride = msg.liveOverride as
        | LiveMatchOverridePayload
        | undefined;
      if (room.hostClientId !== clientId && !rawOverride) {
        return {
          ok: false,
          status: 403,
          error: 'Hanya Host yang dapat memicu simulasi langsung.',
        };
      }
      const simRes = simulateQuickMatchCurrentRound(
        room,
        Date.now(),
        rawOverride && actingPart
          ? {
              clubId: actingPart.clubId,
              fixtureId:
                typeof msg.fixtureId === 'string' ? msg.fixtureId : undefined,
              override: rawOverride,
            }
          : undefined,
        {
          callerClientId: clientId,
          requireAllHumansReady: !rawOverride,
          waitForOtherHumansOnLiveOverride: true,
        }
      );
      if (!simRes.ok) {
        return { ok: false, status: 400, error: simRes.error };
      }
      quickMatchRooms.set(roomCode, simRes.room);
      schedulePersistRooms();
      broadcastRoomState(simRes.room);
      return { ok: true, room: simRes.room };
    }

    if (type === 'room:reset_lobby') {
      const res = resetQuickMatchToLobby(room, clientId);
      if (!res.ok) {
        return { ok: false, status: 400, error: res.error };
      }
      quickMatchRooms.set(roomCode, res.room);
      schedulePersistRooms();
      broadcastRoomState(res.room);
      return { ok: true, room: res.room };
    }

    if (type === 'room:send_chat') {
      const text = String(msg.message || '').trim().slice(0, 120);
      if (!text) {
        return { ok: false, status: 400, error: 'Pesan chat kosong.' };
      }
      const sender = room.participants.find((p) => p.clientId === clientId);
      if (!sender) {
        return { ok: false, status: 400, error: 'Pengirim tidak berada di room.' };
      }
      const updated: QuickMatchRoomState = {
        ...room,
        feedLog: [
          {
            id: `qm-chat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            text: `💬 ${sender.managerName}: ${text}`,
            timestamp: Date.now(),
          },
          ...room.feedLog,
        ].slice(0, 30),
        version: room.version + 1,
        updatedAt: Date.now(),
      };
      quickMatchRooms.set(roomCode, updated);
      schedulePersistRooms();
      broadcastRoomState(updated);
      return { ok: true, room: updated };
    }

    if (type === 'room:leave') {
      if (ws) socketRegistry.delete(ws);
      httpPresence.delete(`${roomCode}:${clientId}`);
      if (room.phase === 'LOBBY') {
        const remaining = room.participants.filter(
          (p) => p.clientId !== clientId
        );
        if (remaining.length === 0) {
          quickMatchRooms.delete(roomCode);
          schedulePersistRooms();
          return { ok: true, left: true };
        }
        const newHostId =
          room.hostClientId === clientId
            ? remaining[0].clientId
            : room.hostClientId;
        const updated: QuickMatchRoomState = {
          ...room,
          hostClientId: newHostId,
          participants: remaining.map((p) => ({
            ...p,
            isHost: p.clientId === newHostId,
          })),
          version: room.version + 1,
          updatedAt: Date.now(),
        };
        quickMatchRooms.set(roomCode, updated);
        schedulePersistRooms();
        broadcastRoomState(updated);
        return { ok: true, left: true, room: updated };
      } else {
        const updated: QuickMatchRoomState = {
          ...room,
          participants: room.participants.map((p) =>
            p.clientId === clientId ? { ...p, connected: false } : p
          ),
          version: room.version + 1,
          updatedAt: Date.now(),
        };
        quickMatchRooms.set(roomCode, updated);
        schedulePersistRooms();
        broadcastRoomState(updated);
        return { ok: true, left: true, room: updated };
      }
    }

    return { ok: false, status: 400, error: `Aksi multiplayer tidak dikenal: ${type}` };
  }

  // Cleanup abandoned rooms older than 6 hours
  const cleanupInterval = setInterval(() => {
    const cutoff = Date.now() - ROOM_TTL_MS;
    let changed = false;
    for (const [code, r] of quickMatchRooms.entries()) {
      if (r.updatedAt < cutoff) {
        quickMatchRooms.delete(code);
        changed = true;
      }
    }
    if (changed) schedulePersistRooms();
  }, 15 * 60 * 1000);
  cleanupInterval.unref();

  // Sweep expired HTTP-only presence heartbeats
  const presenceSweepInterval = setInterval(() => {
    const now = Date.now();
    for (const [key, lastSeen] of httpPresence.entries()) {
      if (now - lastSeen < HTTP_CLIENT_TTL_MS) continue;
      httpPresence.delete(key);
      const sepIdx = key.indexOf(':');
      if (sepIdx <= 0) continue;
      const roomCode = key.slice(0, sepIdx);
      const clientId = key.slice(sepIdx + 1);
      if (hasActiveWsForClient(roomCode, clientId)) continue;
      const room = quickMatchRooms.get(roomCode);
      if (!room) continue;
      const part = room.participants.find((p) => p.clientId === clientId);
      if (part && part.connected) {
        const updated: QuickMatchRoomState = {
          ...room,
          participants: room.participants.map((p) =>
            p.clientId === clientId ? { ...p, connected: false } : p
          ),
          version: room.version + 1,
          updatedAt: Date.now(),
        };
        quickMatchRooms.set(roomCode, updated);
        schedulePersistRooms();
        broadcastRoomState(updated);
      }
    }
  }, 4000);
  presenceSweepInterval.unref();

  app.get('/api/quick-match/rooms/:code', (req, res) => {
    const code = extractRoomCodeFromInput(String(req.params.code || ''));
    const room = quickMatchRooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'Room tidak ditemukan.' });
      return;
    }
    res.json({
      ok: true,
      roomCode: room.roomCode,
      phase: room.phase,
      humansCount: room.participants.length,
      maxHumans: room.maxHumans,
      tournamentSize: room.tournamentSize,
    });
  });

  app.get('/api/quick-match/rooms/:code/state', (req, res) => {
    const code = extractRoomCodeFromInput(String(req.params.code || ''));
    const clientId = typeof req.query.clientId === 'string' ? req.query.clientId.trim() : '';
    const sinceVersion = Number(req.query.sinceVersion);
    const room = quickMatchRooms.get(code);
    if (!room) {
      res.status(404).json({ ok: false, error: 'Room tidak ditemukan atau sudah kedaluwarsa.' });
      return;
    }
    if (clientId && room.participants.some((p) => p.clientId === clientId)) {
      markHttpClientSeen(code, clientId);
    }
    const latestRoom = quickMatchRooms.get(code) || room;
    if (Number.isFinite(sinceVersion) && sinceVersion === latestRoom.version) {
      res.json({ ok: true, unchanged: true, version: latestRoom.version });
      return;
    }
    res.json({ ok: true, room: latestRoom });
  });

  app.post('/api/quick-match/action', (req, res) => {
    const body = req.body as Record<string, unknown>;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ ok: false, error: 'Payload aksi tidak valid.' });
      return;
    }
    const result = executeQuickMatchAction(body);
    if (!result.ok) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.json({
      ok: true,
      room: result.room,
      left: Boolean(result.left),
    });
  });

  // Serve a self-cleaning Service Worker so any browser that cached an older PWA build automatically purges its cache and reloads fresh
  const SELF_CLEANING_SW_JS = `
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      } catch (e) {}
      try {
        await self.registration.unregister();
      } catch (e) {}
      try {
        const clients = await self.clients.matchAll({ type: 'window' });
        for (const client of clients) {
          client.navigate(client.url);
        }
      } catch (e) {}
    })()
  );
});
`.trim();

  app.get('/sw.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(SELF_CLEANING_SW_JS);
  });

  app.get('/registerSW.js', (_req, res) => {
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send('// Service worker disabled to prevent stale game cache');
  });

  app.get(['/api/play', '/api/update', '/api/reset'], (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.send(`<!doctype html>
<html lang="id" style="background:#060C18;color:#F1F5F9;font-family:system-ui,sans-serif">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Memuat Update Europa Tactica 2015...</title></head>
<body style="display:flex;align-items:center;justify-content:center;min-height:100dvh;margin:0">
<div style="text-align:center;padding:24px">
  <div style="color:#10B981;font-weight:700;font-size:14px">EUROPA TACTICA 2015</div>
  <div style="margin-top:8px;font-size:18px;font-weight:700">Memperbarui Cache & Memuat Versi 2D Terbaru...</div>
</div>
<script>
(async function() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map(r => r.unregister().catch(() => {})));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k).catch(() => {})));
    }
    try { sessionStorage.removeItem('et2015_qm_active_room'); } catch (e) {}
  } catch (e) {}
  window.location.replace('/?v=' + Date.now());
})();
</script>
</body>
</html>`);
  });

  const distDir = path.resolve(__dirname, 'dist');
  if (
    process.env.NODE_ENV !== 'production' ||
    !fs.existsSync(path.join(distDir, 'index.html'))
  ) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('registerSW.js') ||
            filePath.endsWith('.webmanifest')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (
        req.path.startsWith('/assets/') ||
        req.path.startsWith('/logos/') ||
        /\.(js|css|mjs|map|png|svg|ico|webp|woff2?|json)$/i.test(req.path)
      ) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/quick-match',
  });

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw || '')) as Record<string, unknown>;
      } catch {
        sendWsJson(ws, { type: 'room:error', message: 'Format pesan WebSocket tidak valid.' });
        return;
      }

      if (String(msg.type || '') === 'ping') {
        sendWsJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      const result = executeQuickMatchAction(msg, ws);
      if (!result.ok) {
        sendWsJson(ws, { type: 'room:error', message: result.error });
      }
    });

    ws.on('close', () => {
      const meta = socketRegistry.get(ws);
      socketRegistry.delete(ws);
      if (!meta) return;
      const room = quickMatchRooms.get(meta.roomCode);
      if (!room) return;
      // Only mark disconnected if neither another WS nor recent HTTP poll holds this clientId
      const stillActive =
        hasActiveWsForClient(meta.roomCode, meta.clientId) ||
        hasActiveHttpForClient(meta.roomCode, meta.clientId);
      if (!stillActive) {
        const updated: QuickMatchRoomState = {
          ...room,
          participants: room.participants.map((p) =>
            p.clientId === meta.clientId ? { ...p, connected: false } : p
          ),
          version: room.version + 1,
          updatedAt: Date.now(),
        };
        quickMatchRooms.set(meta.roomCode, updated);
        schedulePersistRooms();
        broadcastRoomState(updated);
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Europa Tactica 2015 server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start Europa Tactica server:', err);
  process.exit(1);
});
