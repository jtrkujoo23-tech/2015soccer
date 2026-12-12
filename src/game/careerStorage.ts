import { DomesticCupCompetition } from './domesticCups';
import {
  CareerHistoryArchive,
  formatSeasonLabel,
  WorldCupState,
} from './recordsAndWorldCup';
import { calculateStandings } from './rules';
import {
  Club,
  Fixture,
  GameSettings,
  SeasonCalendarWeek,
  TransferLogEntry,
} from './types';

export type ManualSaveSlotId = 'slot_1' | 'slot_2' | 'slot_3';
export type SaveSlotId = 'autosave' | ManualSaveSlotId;

export const MANUAL_SAVE_SLOTS: ManualSaveSlotId[] = [
  'slot_1',
  'slot_2',
  'slot_3',
];
export const ALL_SAVE_SLOTS: SaveSlotId[] = [
  'autosave',
  'slot_1',
  'slot_2',
  'slot_3',
];

export const SAVE_SCHEMA_VERSION = 1 as const;
export const SAVE_APP_ID = 'europa_tactica_2015' as const;
export const SAVE_STORAGE_PREFIX = 'europa_tactica_2015_save_v1_';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface CareerSaveMetadata {
  slotId: SaveSlotId;
  label: string;
  savedAt: string;
  clubId: string;
  clubName: string;
  clubShortName: string;
  primaryColor: string;
  secondaryColor: string;
  managerName: string;
  seasonYear: number;
  seasonLabel: string;
  weekNumber: number;
  totalWeeks: number;
  leagueRank: number;
  leaguePoints: number;
}

export interface CareerSaveState {
  userClubId: string;
  clubs: Club[];
  calendar: SeasonCalendarWeek[];
  fixtures: Fixture[];
  currentWeekIdx: number;
  domesticCups: DomesticCupCompetition[];
  worldCup: WorldCupState;
  careerArchive: CareerHistoryArchive;
  weekSummaryBanner: string | null;
  lastReadInboxWeek: number | null;
  settings: GameSettings;
  transferLog?: TransferLogEntry[];
  shortlistPlayerIds?: string[];
  lastTrainedWeek?: number | null;
}

export interface CareerSavePayload {
  schemaVersion: typeof SAVE_SCHEMA_VERSION;
  appId: typeof SAVE_APP_ID;
  metadata: CareerSaveMetadata;
  careerState: CareerSaveState;
}

export type StorageOpResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function resolveStorage(customStorage?: StorageLike): StorageLike | null {
  if (customStorage) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function getSaveSlotStorageKey(slotId: SaveSlotId): string {
  return `${SAVE_STORAGE_PREFIX}${slotId}`;
}

export function getDefaultSlotLabel(slotId: SaveSlotId): string {
  switch (slotId) {
    case 'autosave':
      return 'Auto-Save Otomatis';
    case 'slot_1':
      return 'Slot Simpan 1';
    case 'slot_2':
      return 'Slot Simpan 2';
    case 'slot_3':
      return 'Slot Simpan 3';
  }
}

export function buildCareerSavePayload(params: {
  slotId: SaveSlotId;
  state: CareerSaveState;
  label?: string;
  savedAt?: string;
}): CareerSavePayload {
  const { slotId, state, label, savedAt } = params;
  const userClub =
    state.clubs.find((c) => c.id === state.userClubId) || state.clubs[0];

  const safeWeekIdx = Math.max(
    0,
    Math.min(
      Math.max(0, state.calendar.length - 1),
      Math.floor(state.currentWeekIdx || 0)
    )
  );
  const currentWeek =
    state.calendar[safeWeekIdx] || state.calendar[state.calendar.length - 1];

  const leagueClubs = userClub
    ? state.clubs.filter((c) => c.leagueId === userClub.leagueId)
    : [];
  const leagueFixtures = userClub
    ? state.fixtures.filter((f) => f.competition === userClub.leagueId)
    : [];
  const standings =
    leagueClubs.length > 0 ? calculateStandings(leagueClubs, leagueFixtures) : [];
  const rankIdx = userClub
    ? standings.findIndex((r) => r.clubId === userClub.id)
    : -1;
  const rank = rankIdx >= 0 ? rankIdx + 1 : 1;
  const points = rankIdx >= 0 ? standings[rankIdx]?.points || 0 : 0;

  const seasonYear = state.careerArchive?.currentSeasonYear || 2015;
  const seasonLabel = formatSeasonLabel(seasonYear);

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    appId: SAVE_APP_ID,
    metadata: {
      slotId,
      label: label?.trim() || getDefaultSlotLabel(slotId),
      savedAt: savedAt || new Date().toISOString(),
      clubId: userClub?.id || state.userClubId,
      clubName: userClub?.name || 'Unknown Club',
      clubShortName: userClub?.shortName || 'CLB',
      primaryColor: userClub?.primaryColor || '#10B981',
      secondaryColor: userClub?.secondaryColor || '#0F172A',
      managerName: userClub?.manager2015 || 'Manager',
      seasonYear,
      seasonLabel,
      weekNumber: currentWeek?.week || 1,
      totalWeeks: state.calendar.length || 20,
      leagueRank: rank,
      leaguePoints: points,
    },
    careerState: {
      ...state,
      currentWeekIdx: safeWeekIdx,
    },
  };
}

const COMPRESSED_PREFIX = 'ET15Z:';

/**
 * Lossless LZ-based compressor producing safe 15-bit BMP characters (U+0020..U+801F)
 * with zero surrogate pairs so localStorage never corrupts UTF-16 strings.
 * Shrinks a ~1.2 MB JSON save by ~5-6x so Auto-Save + all 3 manual slots fit easily inside 5 MB.
 */
export function compressToUTF16(input: string): string {
  if (input === '') return '';
  const bitsPerChar = 15;
  const dictionary = new Map<string, number>();
  const dictToCreate = new Set<string>();
  let c = '';
  let wc = '';
  let w = '';
  let enlargeIn = 2;
  let dictSize = 3;
  let numBits = 2;
  const data: string[] = [];
  let dataVal = 0;
  let dataPos = 0;

  const pushBit = (bit: number) => {
    dataVal = (dataVal << 1) | bit;
    if (dataPos === bitsPerChar - 1) {
      dataPos = 0;
      data.push(String.fromCharCode(dataVal + 32));
      dataVal = 0;
    } else {
      dataPos++;
    }
  };

  const pushBits = (count: number, val: number) => {
    let value = val;
    for (let i = 0; i < count; i++) {
      pushBit(value & 1);
      value >>= 1;
    }
  };

  const decEnlarge = () => {
    enlargeIn--;
    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  };

  const writeToken = (token: string) => {
    if (dictToCreate.has(token)) {
      const code = token.charCodeAt(0);
      if (code < 256) {
        pushBits(numBits, 0);
        pushBits(8, code);
      } else {
        pushBits(numBits, 1);
        pushBits(16, code);
      }
      decEnlarge();
      dictToCreate.delete(token);
    } else {
      pushBits(numBits, dictionary.get(token)!);
    }
    decEnlarge();
  };

  for (let ii = 0; ii < input.length; ii++) {
    c = input.charAt(ii);
    if (!dictionary.has(c)) {
      dictionary.set(c, dictSize++);
      dictToCreate.add(c);
    }
    wc = w + c;
    if (dictionary.has(wc)) {
      w = wc;
    } else {
      writeToken(w);
      dictionary.set(wc, dictSize++);
      w = c;
    }
  }

  if (w !== '') {
    writeToken(w);
  }

  // End-of-stream marker (2)
  pushBits(numBits, 2);

  while (true) {
    dataVal <<= 1;
    if (dataPos === bitsPerChar - 1) {
      data.push(String.fromCharCode(dataVal + 32));
      break;
    }
    dataPos++;
  }
  return data.join('');
}

export function decompressFromUTF16(compressed: string): string | null {
  if (!compressed) return '';
  const length = compressed.length;
  const resetValue = 16384; // 1 << 14
  const dictionary: string[] = ['', '', ''];
  let enlargeIn = 4;
  let dictSize = 4;
  let numBits = 3;
  let entry = '';
  const result: string[] = [];

  let dataVal = compressed.charCodeAt(0) - 32;
  let dataPos = resetValue;
  let dataIndex = 1;

  const readBit = (): number => {
    const res = dataVal & dataPos;
    dataPos >>= 1;
    if (dataPos === 0) {
      dataPos = resetValue;
      dataVal = dataIndex < length ? compressed.charCodeAt(dataIndex++) - 32 : 0;
    }
    return res > 0 ? 1 : 0;
  };

  const readBits = (n: number): number => {
    let bits = 0;
    const maxPower = Math.pow(2, n);
    let power = 1;
    while (power !== maxPower) {
      bits |= readBit() * power;
      power <<= 1;
    }
    return bits;
  };

  const next = readBits(2);
  let firstChar: string;
  if (next === 0) {
    firstChar = String.fromCharCode(readBits(8));
  } else if (next === 1) {
    firstChar = String.fromCharCode(readBits(16));
  } else if (next === 2) {
    return '';
  } else {
    return null;
  }

  dictionary[3] = firstChar;
  let w = firstChar;
  result.push(firstChar);

  while (true) {
    if (dataIndex > length) return null;
    let c = readBits(numBits);
    if (c === 0) {
      dictionary[dictSize++] = String.fromCharCode(readBits(8));
      c = dictSize - 1;
      enlargeIn--;
    } else if (c === 1) {
      dictionary[dictSize++] = String.fromCharCode(readBits(16));
      c = dictSize - 1;
      enlargeIn--;
    } else if (c === 2) {
      return result.join('');
    }

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }

    if (dictionary[c] !== undefined) {
      entry = dictionary[c];
    } else if (c === dictSize) {
      entry = w + w.charAt(0);
    } else {
      return null;
    }

    result.push(entry);
    dictionary[dictSize++] = w + entry.charAt(0);
    enlargeIn--;
    w = entry;

    if (enlargeIn === 0) {
      enlargeIn = Math.pow(2, numBits);
      numBits++;
    }
  }
}

export function validateAndParseSavePayload(
  raw: string | unknown,
  overrideSlotId?: SaveSlotId
): StorageOpResult<CareerSavePayload> {
  let parsed: unknown = raw;
  if (typeof raw === 'string') {
    const jsonSource = raw.startsWith(COMPRESSED_PREFIX)
      ? decompressFromUTF16(raw.slice(COMPRESSED_PREFIX.length))
      : raw;
    if (!jsonSource) {
      return {
        ok: false,
        error: 'Data save terkompresi rusak atau tidak dapat didekode.',
      };
    }
    try {
      parsed = JSON.parse(jsonSource);
    } catch {
      return {
        ok: false,
        error: 'Format file bukan JSON yang valid atau file telah rusak.',
      };
    }
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      error: 'Struktur data save tidak dikenali.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.appId !== SAVE_APP_ID) {
    return {
      ok: false,
      error: 'File bukan data karier Europa Tactica 2015.',
    };
  }
  if (obj.schemaVersion !== SAVE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versi file save (${String(obj.schemaVersion)}) tidak kompatibel.`,
    };
  }

  const cs = obj.careerState as Record<string, unknown> | undefined;
  const meta = obj.metadata as Record<string, unknown> | undefined;
  if (!cs || typeof cs !== 'object' || !meta || typeof meta !== 'object') {
    return {
      ok: false,
      error: 'Data karier atau metadata slot tidak lengkap.',
    };
  }

  if (!Array.isArray(cs.clubs) || cs.clubs.length === 0) {
    return {
      ok: false,
      error: 'Daftar klub di dalam file save kosong atau rusak.',
    };
  }
  const hasValidClubs = cs.clubs.every(
    (c) =>
      c &&
      typeof c === 'object' &&
      typeof (c as Club).id === 'string' &&
      typeof (c as Club).name === 'string' &&
      Array.isArray((c as Club).players)
  );
  if (!hasValidClubs) {
    return {
      ok: false,
      error: 'Data skuad klub di dalam file save tidak valid.',
    };
  }

  if (!Array.isArray(cs.calendar) || cs.calendar.length === 0) {
    return {
      ok: false,
      error: 'Data kalender musim tidak ditemukan.',
    };
  }
  if (!Array.isArray(cs.fixtures)) {
    return {
      ok: false,
      error: 'Data jadwal pertandingan tidak valid.',
    };
  }
  if (!Array.isArray(cs.domesticCups)) {
    return {
      ok: false,
      error: 'Data Piala Domestik tidak valid.',
    };
  }
  if (
    !cs.worldCup ||
    typeof cs.worldCup !== 'object' ||
    !Array.isArray((cs.worldCup as WorldCupState).teams)
  ) {
    return {
      ok: false,
      error: 'Data Mode Piala Dunia tidak valid.',
    };
  }
  if (
    !cs.careerArchive ||
    typeof cs.careerArchive !== 'object' ||
    typeof (cs.careerArchive as CareerHistoryArchive).currentSeasonYear !==
      'number'
  ) {
    return {
      ok: false,
      error: 'Data Arsip Rekor & Ballon d’Or tidak valid.',
    };
  }
  if (!cs.settings || typeof cs.settings !== 'object') {
    return {
      ok: false,
      error: 'Data pengaturan permainan tidak lengkap.',
    };
  }

  const clubs = cs.clubs as Club[];
  const userClubId =
    typeof cs.userClubId === 'string' && clubs.some((c) => c.id === cs.userClubId)
      ? cs.userClubId
      : clubs[0].id;

  const targetSlotId: SaveSlotId =
    overrideSlotId ||
    (meta.slotId === 'autosave' ||
    meta.slotId === 'slot_1' ||
    meta.slotId === 'slot_2' ||
    meta.slotId === 'slot_3'
      ? (meta.slotId as SaveSlotId)
      : 'slot_1');

  const rebuilt = buildCareerSavePayload({
    slotId: targetSlotId,
    label:
      typeof meta.label === 'string' && meta.label.trim().length > 0
        ? meta.label
        : getDefaultSlotLabel(targetSlotId),
    savedAt:
      typeof meta.savedAt === 'string' && meta.savedAt.length > 0
        ? meta.savedAt
        : new Date().toISOString(),
    state: {
      userClubId,
      clubs,
      calendar: cs.calendar as SeasonCalendarWeek[],
      fixtures: cs.fixtures as Fixture[],
      currentWeekIdx:
        typeof cs.currentWeekIdx === 'number' ? cs.currentWeekIdx : 0,
      domesticCups: cs.domesticCups as DomesticCupCompetition[],
      worldCup: cs.worldCup as WorldCupState,
      careerArchive: cs.careerArchive as CareerHistoryArchive,
      weekSummaryBanner:
        typeof cs.weekSummaryBanner === 'string' ? cs.weekSummaryBanner : null,
      lastReadInboxWeek:
        typeof cs.lastReadInboxWeek === 'number' ? cs.lastReadInboxWeek : null,
      settings: cs.settings as GameSettings,
      transferLog: Array.isArray(cs.transferLog)
        ? (cs.transferLog as TransferLogEntry[])
        : [],
      shortlistPlayerIds: Array.isArray(cs.shortlistPlayerIds)
        ? (cs.shortlistPlayerIds as string[])
        : [],
      lastTrainedWeek:
        typeof cs.lastTrainedWeek === 'number' ? cs.lastTrainedWeek : null,
    },
  });

  return { ok: true, data: rebuilt };
}

export function saveCareerToSlot(
  slotId: SaveSlotId,
  state: CareerSaveState,
  options?: {
    label?: string;
    savedAt?: string;
    storage?: StorageLike;
  }
): StorageOpResult<CareerSavePayload> {
  const storage = resolveStorage(options?.storage);
  if (!storage) {
    return {
      ok: false,
      error: 'Penyimpanan browser (localStorage) tidak tersedia.',
    };
  }

  const payload = buildCareerSavePayload({
    slotId,
    state,
    label: options?.label,
    savedAt: options?.savedAt,
  });

  try {
    const serialized = JSON.stringify(payload);
    const compressed = `${COMPRESSED_PREFIX}${compressToUTF16(serialized)}`;
    storage.setItem(getSaveSlotStorageKey(slotId), compressed);
    return { ok: true, data: payload };
  } catch (err) {
    const isQuota =
      err instanceof Error &&
      (err.name === 'QuotaExceededError' ||
        err.message.toLowerCase().includes('quota'));
    return {
      ok: false,
      error: isQuota
        ? 'Memori penyimpanan browser penuh. Hapus salah satu slot lama atau gunakan Export .JSON.'
        : 'Gagal menulis data save ke penyimpanan browser.',
    };
  }
}

export function loadCareerFromSlot(
  slotId: SaveSlotId,
  storage?: StorageLike
): StorageOpResult<CareerSavePayload> {
  const store = resolveStorage(storage);
  if (!store) {
    return {
      ok: false,
      error: 'Penyimpanan browser (localStorage) tidak tersedia.',
    };
  }

  try {
    const raw = store.getItem(getSaveSlotStorageKey(slotId));
    if (!raw) {
      return {
        ok: false,
        error: `${getDefaultSlotLabel(slotId)} masih kosong.`,
      };
    }
    return validateAndParseSavePayload(raw, slotId);
  } catch {
    return {
      ok: false,
      error: 'Gagal membaca data slot dari penyimpanan browser.',
    };
  }
}

export function deleteCareerSlot(
  slotId: SaveSlotId,
  storage?: StorageLike
): boolean {
  const store = resolveStorage(storage);
  if (!store) return false;
  try {
    store.removeItem(getSaveSlotStorageKey(slotId));
    return true;
  } catch {
    return false;
  }
}

export function listCareerSaveSlots(
  storage?: StorageLike
): Record<SaveSlotId, CareerSavePayload | null> {
  const result: Record<SaveSlotId, CareerSavePayload | null> = {
    autosave: null,
    slot_1: null,
    slot_2: null,
    slot_3: null,
  };
  for (const id of ALL_SAVE_SLOTS) {
    const loaded = loadCareerFromSlot(id, storage);
    result[id] = loaded.ok ? loaded.data : null;
  }
  return result;
}

export function getMostRecentSaveSlot(
  storage?: StorageLike
): CareerSavePayload | null {
  const slots = listCareerSaveSlots(storage);
  const occupied = ALL_SAVE_SLOTS.map((id) => slots[id]).filter(
    (item): item is CareerSavePayload => item !== null
  );
  if (occupied.length === 0) return null;

  occupied.sort((a, b) => {
    const tA = Date.parse(a.metadata.savedAt) || 0;
    const tB = Date.parse(b.metadata.savedAt) || 0;
    if (tB !== tA) return tB - tA;
    return a.metadata.slotId === 'autosave' ? -1 : 1;
  });
  return occupied[0];
}

export function buildExportFilename(payload: CareerSavePayload): string {
  const clubSlug = (payload.metadata.clubShortName || 'club')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
  const seasonSlug = (payload.metadata.seasonLabel || '2014-15')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  return `europa-tactica-${clubSlug}-${seasonSlug}-pkn-${payload.metadata.weekNumber}.json`;
}

export function formatSavedTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Waktu tidak diketahui';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return d.toISOString().slice(0, 16).replace('T', ' ');
  }
}
