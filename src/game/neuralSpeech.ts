export type NeuralVoiceTier = 'EDGE_NATURAL' | 'NONE';

export type BroadcastVoiceRole =
  | 'HOST'
  | 'PUNDIT_TAKTIK'
  | 'PUNDIT_PRAGMATIS'
  | 'COMMENTATOR';

export interface SpeechVoiceLike {
  name: string;
  lang: string;
  localService?: boolean;
  voiceURI?: string;
}

export interface RankedVoiceResult<T extends SpeechVoiceLike = SpeechVoiceLike> {
  voice: T | null;
  tier: NeuralVoiceTier;
  label: string;
  hasArdi: boolean;
  hasGadis: boolean;
}

function isIndonesianVoice(v: SpeechVoiceLike): boolean {
  const lang = (v.lang || '').toLowerCase();
  const name = (v.name || '').toLowerCase();
  return (
    lang.startsWith('id') ||
    lang.includes('id-id') ||
    lang.includes('id_id') ||
    lang === 'ind' ||
    name.includes('indonesian') ||
    name.includes('bahasa indonesia')
  );
}

/**
 * Only allow Microsoft Edge Online Natural voices (Ardi & Gadis) —
 * strictly reject stiff/robotic local OS voices (Andika, Damayanti, etc.)
 * and fallback browser voices.
 */
export function isEdgeNaturalIndonesianVoice(v: SpeechVoiceLike): boolean {
  if (!isIndonesianVoice(v)) return false;
  const name = (v.name || '').toLowerCase();
  return /\b(ardi|gadis)\b/i.test(name) || /natural|online/i.test(name);
}

export function hasEdgeNaturalVoices(voices: readonly SpeechVoiceLike[]): boolean {
  return voices.some(isEdgeNaturalIndonesianVoice);
}

export function rankAndPickIndonesianVoice<T extends SpeechVoiceLike>(
  voices: readonly T[],
  role: BroadcastVoiceRole = 'HOST'
): RankedVoiceResult<T> {
  if (!voices || voices.length === 0) {
    return {
      voice: null,
      tier: 'NONE',
      label: 'Ardi/Gadis Tidak Aktif',
      hasArdi: false,
      hasGadis: false,
    };
  }

  const naturalVoices = voices.filter(isEdgeNaturalIndonesianVoice);
  if (naturalVoices.length === 0) {
    return {
      voice: null,
      tier: 'NONE',
      label: 'Ardi/Gadis Tidak Aktif',
      hasArdi: false,
      hasGadis: false,
    };
  }

  const ardiVoice =
    naturalVoices.find((v) => /\bardi\b/i.test(v.name)) || null;
  const gadisVoice =
    naturalVoices.find((v) => /\bgadis\b/i.test(v.name)) || null;

  const hasArdi = Boolean(ardiVoice);
  const hasGadis = Boolean(gadisVoice);

  // Pair male (Ardi) and female (Gadis) across studio broadcast dialogue:
  // HOST & PUNDIT_PRAGMATIS & COMMENTATOR prefer Ardi; PUNDIT_TAKTIK prefers Gadis.
  let picked: T | null = null;
  if (role === 'PUNDIT_TAKTIK') {
    picked = gadisVoice || ardiVoice || naturalVoices[0];
  } else {
    picked = ardiVoice || gadisVoice || naturalVoices[0];
  }

  let label = 'Edge Natural';
  if (hasArdi && hasGadis) {
    label = 'Ardi & Gadis (Edge)';
  } else if (hasArdi) {
    label = 'Edge Natural (Ardi)';
  } else if (hasGadis) {
    label = 'Edge Natural (Gadis)';
  }

  return {
    voice: picked,
    tier: 'EDGE_NATURAL',
    label,
    hasArdi,
    hasGadis,
  };
}

export function getSpeakerSpeechParams(
  role: BroadcastVoiceRole,
  _tier: NeuralVoiceTier = 'EDGE_NATURAL'
): { pitch: number; rate: number } {
  if (role === 'HOST') {
    return { pitch: 1.0, rate: 1.04 };
  }
  if (role === 'PUNDIT_TAKTIK') {
    // Gadis sounds clean & natural near 1.0 pitch
    return { pitch: 1.0, rate: 1.02 };
  }
  if (role === 'PUNDIT_PRAGMATIS') {
    // Slight depth difference from HOST when sharing Ardi voice
    return { pitch: 0.91, rate: 1.07 };
  }
  return { pitch: 1.02, rate: 1.06 };
}

export interface EdgeNeuralVoiceProfile {
  shortName: 'id-ID-ArdiNeural' | 'id-ID-GadisNeural';
  pitch: string;
  rate: string;
  speakerLabel: string;
}

export function getEdgeNeuralVoiceProfile(
  role: BroadcastVoiceRole = 'HOST'
): EdgeNeuralVoiceProfile {
  if (role === 'PUNDIT_TAKTIK') {
    return {
      shortName: 'id-ID-GadisNeural',
      pitch: '+2Hz',
      rate: '+3%',
      speakerLabel: 'Gadis (Coach Raka)',
    };
  }
  if (role === 'PUNDIT_PRAGMATIS') {
    return {
      shortName: 'id-ID-ArdiNeural',
      pitch: '-10Hz',
      rate: '+7%',
      speakerLabel: 'Ardi (Bang Marco)',
    };
  }
  if (role === 'COMMENTATOR') {
    return {
      shortName: 'id-ID-ArdiNeural',
      pitch: '+2Hz',
      rate: '+8%',
      speakerLabel: 'Ardi (Komentator)',
    };
  }
  return {
    shortName: 'id-ID-ArdiNeural',
    pitch: '+0Hz',
    rate: '+4%',
    speakerLabel: 'Ardi (Bung Hadi)',
  };
}

export function splitSpeechChunks(rawText: string, maxChars = 175): string[] {
  const cleaned = String(rawText || '')
    .replace(/[*_`#]/g, '')
    .replace(/[⚽🧤🚩🟨🟥🔄🎯🧱💥🚀⚡🏆⏱️🔔📺🛡️💨⚠️★]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const sentences = cleaned.split(/(?<=[.!?])\s+/);
  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(trimmed);
    current = '';
  };

  for (const sentence of sentences) {
    if (!sentence) continue;
    if (sentence.length <= maxChars) {
      if (!current) {
        current = sentence;
      } else if (current.length + 1 + sentence.length <= maxChars) {
        current = `${current} ${sentence}`;
      } else {
        pushCurrent();
        current = sentence;
      }
      continue;
    }

    pushCurrent();
    const clauses = sentence.split(/(?<=[,;:])\s+/);
    for (const clause of clauses) {
      if (!clause) continue;
      if (clause.length <= maxChars) {
        if (!current) {
          current = clause;
        } else if (current.length + 1 + clause.length <= maxChars) {
          current = `${current} ${clause}`;
        } else {
          pushCurrent();
          current = clause;
        }
      } else {
        pushCurrent();
        const words = clause.split(/\s+/);
        for (const w of words) {
          if (!current) {
            current = w;
          } else if (current.length + 1 + w.length <= maxChars) {
            current = `${current} ${w}`;
          } else {
            pushCurrent();
            current = w;
          }
        }
        pushCurrent();
      }
    }
    pushCurrent();
  }

  pushCurrent();
  return chunks;
}
