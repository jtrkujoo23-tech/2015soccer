import { getSpeakerSpeechParams, rankAndPickIndonesianVoice } from './neuralSpeech';

export type CompetitionMusicTheme =
  | 'NONE'
  | 'CAREER_LOUNGE'
  | 'UCL'
  | 'WORLD_CUP'
  | 'DOMESTIC_CUP';
export type CrowdReactionKind = 'GOAL' | 'NEAR_MISS' | 'SAVE' | 'FOUL' | 'OFFSIDE';

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted: boolean = false;
  public volume: number = 0.75; // 0..1
  public musicEnabled: boolean = true;
  public crowdEnabled: boolean = true;
  public voiceCommentaryEnabled: boolean = true;
  private lastSpokenAt: number = 0;

  // Crowd ambience nodes
  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private crowdNoiseBuffer: AudioBuffer | null = null;
  private crowdActive: boolean = false;
  private crowdExcitement: number = 0.3;

  // Competition background music sequencer & Hall Reverb bus state
  private activeTheme: CompetitionMusicTheme = 'NONE';
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private musicStep: number = 0;
  private musicGain: GainNode | null = null;
  private musicBusInput: BiquadFilterNode | null = null;

  // Match commentary AudioBuffer cache & active node (Edge Neural Ardi fallback)
  private commentaryAudioCache: Map<string, AudioBuffer> = new Map();
  private commentaryFetchId: number = 0;
  private activeCommentarySource: AudioBufferSourceNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || this.volume <= 0.01) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getOrUnlockContext(): AudioContext | null {
    return this.ensureContext();
  }

  public unlockAudio(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.activeTheme !== 'NONE' && this.musicEnabled && !this.musicTimer) {
      this.startThemeLoop(this.activeTheme);
    }
    if (this.crowdActive && this.crowdEnabled) {
      this.setCrowdAmbience(true, this.crowdExcitement);
    }
  }

  public setVolume(vol0to100: number): void {
    this.volume = Math.max(0, Math.min(1, vol0to100 / 100));
    this.syncContinuousGains();
  }

  public stopCommentary(): void {
    this.commentaryFetchId += 1;
    if (this.activeCommentarySource) {
      try {
        this.activeCommentarySource.stop();
        this.activeCommentarySource.disconnect();
      } catch {
        // already stopped
      }
      this.activeCommentarySource = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis errors
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopCommentary();
    }
    this.syncContinuousGains();
  }

  public setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (!enabled) {
      this.stopThemeLoopOnly();
    } else if (this.activeTheme !== 'NONE') {
      this.startThemeLoop(this.activeTheme);
    }
  }

  public setCrowdEnabled(enabled: boolean): void {
    this.crowdEnabled = enabled;
    this.syncContinuousGains();
  }

  public setVoiceCommentaryEnabled(enabled: boolean): void {
    this.voiceCommentaryEnabled = enabled;
    if (!enabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speech synthesis errors
      }
    }
  }

  public toggleVoiceCommentary(): boolean {
    this.setVoiceCommentaryEnabled(!this.voiceCommentaryEnabled);
    return this.voiceCommentaryEnabled;
  }

  public speakCommentary(text: string, priority = false): void {
    if (this.muted || !this.voiceCommentaryEnabled || this.volume <= 0.02) return;
    if (typeof window === 'undefined') return;
    const now = Date.now();
    if (!priority && now - this.lastSpokenAt < 2600) return;

    const cleanText = text
      .replace(/[⚽🧤🚩🟨🟥🔄🎯🧱💥🚀⚡🏆⏱️🔔📺🛡️💨⚠️★]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanText) return;

    try {
      const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
      const voices = synth ? synth.getVoices() : [];
      const ranked = rankAndPickIndonesianVoice(voices, 'COMMENTATOR');

      if (synth && ranked.voice) {
        if (priority) {
          this.stopCommentary();
        } else if (synth.speaking || this.activeCommentarySource) {
          return;
        }
        const utter = new SpeechSynthesisUtterance(cleanText);
        const params = getSpeakerSpeechParams('COMMENTATOR', ranked.tier);
        utter.lang = 'id-ID';
        utter.rate = priority ? Math.min(1.16, params.rate + 0.06) : params.rate;
        utter.pitch = priority ? Math.min(1.12, params.pitch + 0.05) : params.pitch;
        utter.volume = Math.max(0.1, Math.min(1, this.volume));
        utter.voice = ranked.voice;
        this.lastSpokenAt = now;
        synth.speak(utter);
        return;
      }

      // Universal Edge Neural Ardi audio fallback (Android Edge, Chrome, Safari)
      if (!priority && this.activeCommentarySource) return;
      if (priority) {
        this.stopCommentary();
      }
      this.lastSpokenAt = now;
      const fetchToken = ++this.commentaryFetchId;
      void (async () => {
        const ctx = this.ensureContext();
        if (!ctx) return;
        let audioBuf = this.commentaryAudioCache.get(cleanText);
        if (!audioBuf) {
          const url = `/api/tv-broadcast/edge-tts?role=COMMENTATOR&text=${encodeURIComponent(cleanText.slice(0, 220))}`;
          const res = await fetch(url);
          if (!res.ok) return;
          const arr = await res.arrayBuffer();
          if (fetchToken !== this.commentaryFetchId || this.muted || !this.voiceCommentaryEnabled) {
            return;
          }
          audioBuf = await ctx.decodeAudioData(arr);
          if (this.commentaryAudioCache.size >= 24) {
            const oldest = this.commentaryAudioCache.keys().next().value;
            if (oldest !== undefined) this.commentaryAudioCache.delete(oldest);
          }
          this.commentaryAudioCache.set(cleanText, audioBuf);
        }
        if (fetchToken !== this.commentaryFetchId || this.muted || !this.voiceCommentaryEnabled) {
          return;
        }
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        if (this.activeCommentarySource) {
          try {
            this.activeCommentarySource.stop();
          } catch {
            // ignore
          }
        }
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = Math.max(0.05, Math.min(1, this.volume));
        src.buffer = audioBuf;
        src.connect(gain);
        gain.connect(ctx.destination);
        this.activeCommentarySource = src;
        src.onended = () => {
          if (this.activeCommentarySource === src) {
            this.activeCommentarySource = null;
          }
        };
        src.start();
      })().catch(() => {
        // ignore network/decode errors
      });
    } catch {
      // ignore browser speech restrictions
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    this.syncContinuousGains();
    return this.muted;
  }

  private syncContinuousGains(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.crowdGain) {
      const targetCrowd =
        this.muted || !this.crowdEnabled || !this.crowdActive
          ? 0.0001
          : (0.025 + this.crowdExcitement * 0.045) * this.volume;
      this.crowdGain.gain.setTargetAtTime(targetCrowd, now, 0.14);
    }
    if (this.musicGain) {
      const musicScale = this.crowdActive && this.crowdEnabled ? 0.018 : 0.12;
      const targetMusic =
        this.muted || !this.musicEnabled || this.activeTheme === 'NONE'
          ? 0.0001
          : musicScale * this.volume;
      this.musicGain.gain.setTargetAtTime(targetMusic, now, 0.25);
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.crowdNoiseBuffer && this.crowdNoiseBuffer.sampleRate === ctx.sampleRate) {
      return this.crowdNoiseBuffer;
    }
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Warm pink/brown-ish stadium murmur texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.08) * 1.4));
    }
    this.crowdNoiseBuffer = buf;
    return buf;
  }

  public setCrowdAmbience(active: boolean, excitement = 0.3): void {
    this.crowdActive = active;
    this.crowdExcitement = Math.max(0, Math.min(1, excitement));

    if (!active || !this.crowdEnabled || this.muted || this.volume <= 0.01) {
      if (this.ctx && this.crowdGain) {
        this.crowdGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.12);
      }
      this.syncContinuousGains();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.crowdSource || !this.crowdGain || !this.crowdFilter) {
      const src = ctx.createBufferSource();
      src.buffer = this.getNoiseBuffer(ctx);
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 520;
      filter.Q.value = 0.65;

      const gain = ctx.createGain();
      gain.gain.value = 0.0001;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start();

      this.crowdSource = src;
      this.crowdFilter = filter;
      this.crowdGain = gain;
    }

    const now = ctx.currentTime;
    const targetVol = (0.028 + this.crowdExcitement * 0.052) * this.volume;
    this.crowdGain.gain.setTargetAtTime(targetVol, now, 0.22);
    this.crowdFilter.frequency.setTargetAtTime(
      460 + this.crowdExcitement * 420,
      now,
      0.25
    );
    this.syncContinuousGains();
  }

  public playCrowdReaction(kind: CrowdReactionKind, isHomeTeam = true): void {
    if (!this.crowdEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';

    const gain = ctx.createGain();

    if (kind === 'GOAL') {
      if (isHomeTeam) {
        // Deafening Home Stadium Roar
        filter.frequency.setValueAtTime(720, now);
        filter.frequency.exponentialRampToValueAtTime(1250, now + 0.35);
        filter.frequency.exponentialRampToValueAtTime(540, now + 1.9);
        filter.Q.value = 0.52;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.26 * this.volume, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.95);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + 2.0);
      } else {
        // Away Goal: Smaller visiting section cheer + stunned home murmur
        filter.frequency.setValueAtTime(480, now);
        filter.frequency.exponentialRampToValueAtTime(360, now + 0.45);
        filter.frequency.exponentialRampToValueAtTime(260, now + 1.25);
        filter.Q.value = 1.05;
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.13 * this.volume, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start(now);
        src.stop(now + 1.35);
      }
    } else if (kind === 'SAVE' || kind === 'NEAR_MISS') {
      filter.frequency.setValueAtTime(kind === 'SAVE' ? 860 : 640, now);
      filter.frequency.exponentialRampToValueAtTime(340, now + 0.85);
      filter.Q.value = 1.4;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14 * this.volume, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.92);
    } else {
      // FOUL / OFFSIDE crowd jeer / murmur
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.linearRampToValueAtTime(310, now + 0.55);
      filter.Q.value = 1.1;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.1 * this.volume, now + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + 0.6);
    }
  }

  private stopThemeLoopOnly(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.25);
    }
  }

  public getActiveMusicTheme(): CompetitionMusicTheme {
    return this.activeTheme;
  }

  public setMusicTheme(theme: CompetitionMusicTheme): void {
    if (theme === this.activeTheme) {
      if (
        theme !== 'NONE' &&
        this.musicEnabled &&
        !this.muted &&
        !this.musicTimer &&
        this.ctx?.state === 'running'
      ) {
        this.startThemeLoop(theme);
      }
      return;
    }
    this.activeTheme = theme;
    this.musicStep = 0;
    this.stopThemeLoopOnly();
    if (theme !== 'NONE' && this.musicEnabled && !this.muted) {
      this.startThemeLoop(theme);
    }
  }

  /**
   * Builds a warm Stereo Concert-Hall Reverb + Analog Lowpass Mastering Bus
   * so all orchestral strings, sub-bass, and felt-piano chords sound lush and cinematic (never 8-bit/retro).
   */
  private ensureMusicBus(ctx: AudioContext): AudioNode {
    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      const musicScale = this.crowdActive && this.crowdEnabled ? 0.018 : 0.12;
      this.musicGain.gain.value = musicScale * this.volume;
      this.musicGain.connect(ctx.destination);
    }
    if (!this.musicBusInput) {
      const masterLowpass = ctx.createBiquadFilter();
      masterLowpass.type = 'lowpass';
      masterLowpass.frequency.value = 1280;
      masterLowpass.Q.value = 0.55;

      // Dry path
      masterLowpass.connect(this.musicGain);

      // Lush Dual-Tap Hall Reverb network
      const delayA = ctx.createDelay(1.0);
      delayA.delayTime.value = 0.29;
      const delayB = ctx.createDelay(1.0);
      delayB.delayTime.value = 0.43;

      const dampFilter = ctx.createBiquadFilter();
      dampFilter.type = 'lowpass';
      dampFilter.frequency.value = 820;

      const fbGain = ctx.createGain();
      fbGain.gain.value = 0.34;

      const wetGain = ctx.createGain();
      wetGain.gain.value = 0.38;

      masterLowpass.connect(delayA);
      delayA.connect(delayB);
      delayB.connect(dampFilter);
      dampFilter.connect(fbGain);
      fbGain.connect(delayA);
      dampFilter.connect(wetGain);
      wetGain.connect(this.musicGain);

      this.musicBusInput = masterLowpass;
    }
    return this.musicBusInput;
  }

  /**
   * Lush Multi-Voice Detuned Symphonic String / Warm Broadcast Pad Chord
   * Slow 0.9s attack + 3.4s sustain/release eliminates any chiptune/staccato feel.
   */
  private playSymphonicPadChord(
    ctx: AudioContext,
    freqs: number[],
    durationSec: number,
    gainScale = 0.16
  ): void {
    const bus = this.ensureMusicBus(ctx);
    const now = ctx.currentTime;

    for (const freq of freqs) {
      for (const detuneCents of [-7, 7]) {
        const osc = ctx.createOscillator();
        const voiceFilter = ctx.createBiquadFilter();
        const env = ctx.createGain();

        osc.type = detuneCents < 0 ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.detune.setValueAtTime(detuneCents, now);

        voiceFilter.type = 'lowpass';
        voiceFilter.frequency.setValueAtTime(420, now);
        voiceFilter.frequency.linearRampToValueAtTime(
          860,
          now + durationSec * 0.45
        );
        voiceFilter.frequency.linearRampToValueAtTime(
          460,
          now + durationSec
        );

        const perVoiceGain = gainScale / Math.max(3, freqs.length * 1.6);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(
          perVoiceGain,
          now + Math.min(0.95, durationSec * 0.3)
        );
        env.gain.setValueAtTime(
          perVoiceGain * 0.88,
          now + durationSec * 0.68
        );
        env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

        osc.connect(voiceFilter);
        voiceFilter.connect(env);
        env.connect(bus);

        osc.start(now);
        osc.stop(now + durationSec + 0.08);
      }
    }
  }

  /**
   * Deep Orchestral Contrabass / Warm Sub-Bass Foundation
   */
  private playWarmSubBass(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    gainScale = 0.24
  ): void {
    const bus = this.ensureMusicBus(ctx);
    const now = ctx.currentTime;
    const subOsc = ctx.createOscillator();
    const bodyOsc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(freq, now);

    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq * 2, now);

    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.22;

    filter.type = 'lowpass';
    filter.frequency.value = 210;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainScale, now + 0.35);
    env.gain.setValueAtTime(gainScale * 0.8, now + durationSec * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    subOsc.connect(filter);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(filter);
    filter.connect(env);
    env.connect(bus);

    subOsc.start(now);
    bodyOsc.start(now);
    subOsc.stop(now + durationSec + 0.06);
    bodyOsc.stop(now + durationSec + 0.06);
  }

  /**
   * Expressive Felt Piano / Rhodes Harmonic Note (Warm, Mellow Broadcast Tone)
   */
  private playFeltPianoNote(
    ctx: AudioContext,
    freq: number,
    durationSec: number,
    gainScale = 0.14,
    delaySec = 0
  ): void {
    const bus = this.ensureMusicBus(ctx);
    const now = ctx.currentTime + delaySec;

    const mainOsc = ctx.createOscillator();
    const overtoneOsc = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    mainOsc.type = 'sine';
    mainOsc.frequency.setValueAtTime(freq, now);

    overtoneOsc.type = 'triangle';
    overtoneOsc.frequency.setValueAtTime(freq * 2, now);
    overtoneGain.gain.setValueAtTime(0.14, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(980, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + durationSec * 0.8);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainScale, now + 0.035);
    env.gain.exponentialRampToValueAtTime(
      gainScale * 0.28,
      now + durationSec * 0.4
    );
    env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    mainOsc.connect(filter);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(bus);

    mainOsc.start(now);
    overtoneOsc.start(now);
    mainOsc.stop(now + durationSec + 0.05);
    overtoneOsc.stop(now + durationSec + 0.05);
  }

  /**
   * Deep Cinematic Timpani / Stadium Heartbeat Swell
   */
  private playCinematicTimpani(
    ctx: AudioContext,
    delaySec = 0,
    gainScale = 0.18
  ): void {
    const bus = this.ensureMusicBus(ctx);
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(68, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.42);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(gainScale, now + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);

    osc.connect(env);
    env.connect(bus);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  private startThemeLoop(theme: CompetitionMusicTheme): void {
    this.stopThemeLoopOnly();
    if (theme === 'NONE' || !this.musicEnabled || this.muted) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    this.ensureMusicBus(ctx);
    this.syncContinuousGains();

    // 1. UCL: Grand European Night Symphonic Anthem (Dm9 -> Bbmaj7 -> Gm9 -> A7sus4 -> A7 -> Dmaj9)
    const uclBars: {
      bass: number;
      pad: number[];
      motif: [number, number][]; // [freq, delaySec]
    }[] = [
      {
        bass: 73.42, // D2
        pad: [146.83, 220.0, 293.66, 349.23, 440.0], // Dm
        motif: [
          [440.0, 0.0],
          [587.33, 1.35],
        ],
      },
      {
        bass: 58.27, // Bb1
        pad: [116.54, 174.61, 233.08, 293.66, 440.0], // Bbmaj7
        motif: [
          [523.25, 0.0],
          [440.0, 1.4],
        ],
      },
      {
        bass: 98.0, // G2
        pad: [196.0, 233.08, 293.66, 349.23, 440.0], // Gm9
        motif: [
          [392.0, 0.0],
          [466.16, 1.35],
        ],
      },
      {
        bass: 55.0, // A1
        pad: [110.0, 164.81, 220.0, 293.66, 329.63], // Asus4 -> A
        motif: [
          [440.0, 0.0],
          [369.99, 1.4],
        ],
      },
    ];

    // 2. WORLD_CUP: Global Broadcast Stadium Suite (Cmaj9 -> Am9 -> Fmaj9 -> G13sus4)
    const worldCupBars = [
      {
        bass: 65.41, // C2
        pad: [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
        motif: [
          [392.0, 0.0],
          [523.25, 0.9],
          [659.25, 1.75],
        ],
      },
      {
        bass: 55.0, // A1
        pad: [110.0, 164.81, 196.0, 246.94, 329.63], // Am9
        motif: [
          [587.33, 0.0],
          [523.25, 1.25],
        ],
      },
      {
        bass: 87.31, // F2
        pad: [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
        motif: [
          [440.0, 0.0],
          [523.25, 0.95],
          [587.33, 1.8],
        ],
      },
      {
        bass: 98.0, // G2
        pad: [196.0, 261.63, 293.66, 349.23, 440.0], // G13sus4
        motif: [
          [493.88, 0.0],
          [392.0, 1.3],
        ],
      },
    ];

    // 3. DOMESTIC_CUP: Royal Final Cinematic Suite (Em9 -> Cmaj7 -> Am9 -> B7sus4)
    const cupBars = [
      {
        bass: 82.41, // E2
        pad: [164.81, 246.94, 293.66, 369.99, 493.88], // Em9
        motif: [
          [493.88, 0.0],
          [587.33, 1.35],
        ],
      },
      {
        bass: 65.41, // C2
        pad: [130.81, 196.0, 246.94, 329.63, 392.0], // Cmaj7
        motif: [
          [523.25, 0.0],
          [493.88, 1.35],
        ],
      },
      {
        bass: 55.0, // A1
        pad: [110.0, 164.81, 220.0, 261.63, 329.63], // Am7
        motif: [
          [440.0, 0.0],
          [392.0, 1.35],
        ],
      },
      {
        bass: 61.74, // B1
        pad: [123.47, 185.0, 220.0, 293.66, 369.99], // B7sus4
        motif: [
          [369.99, 0.0],
          [493.88, 1.35],
        ],
      },
    ];

    // 4. CAREER_LOUNGE: FM Tactical Lounge Ambient (Am9 -> Fmaj7 -> Dm9 -> E7sus4)
    const careerBars = [
      {
        bass: 55.0, // A1
        pad: [110.0, 164.81, 196.0, 246.94, 329.63], // Am9
        motif: [
          [329.63, 0.2],
          [493.88, 1.6],
        ],
      },
      {
        bass: 87.31, // F2
        pad: [174.61, 220.0, 261.63, 329.63, 440.0], // Fmaj7
        motif: [
          [392.0, 0.2],
          [329.63, 1.65],
        ],
      },
      {
        bass: 73.42, // D2
        pad: [146.83, 220.0, 261.63, 329.63, 440.0], // Dm9
        motif: [
          [440.0, 0.2],
          [349.23, 1.6],
        ],
      },
      {
        bass: 82.41, // E2
        pad: [164.81, 220.0, 246.94, 293.66, 392.0], // Em7/E7sus4
        motif: [
          [329.63, 0.2],
          [293.66, 1.65],
        ],
      },
    ];

    const bars =
      theme === 'UCL'
        ? uclBars
        : theme === 'WORLD_CUP'
          ? worldCupBars
          : theme === 'DOMESTIC_CUP'
            ? cupBars
            : careerBars;

    const barDurationMs = 2800;
    const chordSustainSec = 3.5;

    const triggerBar = () => {
      if (this.muted || !this.musicEnabled || this.activeTheme !== theme) return;
      const curCtx = this.ctx;
      if (!curCtx || curCtx.state !== 'running') return;

      const bar = bars[this.musicStep++ % bars.length];
      this.playSymphonicPadChord(curCtx, bar.pad, chordSustainSec, 0.17);
      this.playWarmSubBass(curCtx, bar.bass, chordSustainSec * 0.9, 0.22);
      for (const [mFreq, delay] of bar.motif) {
        this.playFeltPianoNote(curCtx, mFreq, 2.1, 0.11, delay);
      }
      if (theme !== 'CAREER_LOUNGE') {
        this.playCinematicTimpani(curCtx, 0, 0.16);
        this.playCinematicTimpani(curCtx, 1.4, 0.09);
      }
    };

    if (ctx.state === 'running') {
      triggerBar();
    }
    this.musicTimer = setInterval(triggerBar, barDurationMs);
  }

  public playUiClick(pitchMultiplier = 1): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * pitchMultiplier, now);
    osc.frequency.exponentialRampToValueAtTime(180 * pitchMultiplier, now + 0.045);
    gain.gain.setValueAtTime(0.08 * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playKick(heavy = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const pitchVar = 0.92 + Math.random() * 0.16;
    osc.type = 'sine';
    osc.frequency.setValueAtTime((heavy ? 165 : 130) * pitchVar, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.11 : 0.07));
    gain.gain.setValueAtTime((heavy ? 0.22 : 0.11) * this.volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.12 : 0.075));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (heavy ? 0.13 : 0.08));
  }

  public playWhistle(doubleTweet = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const triggerTweet = (offset: number, duration: number) => {
      const now = ctx.currentTime + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2750, now);
      osc.frequency.linearRampToValueAtTime(2920, now + duration * 0.5);
      osc.frequency.linearRampToValueAtTime(2680, now + duration);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.12 * this.volume, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.01);
    };

    if (doubleTweet) {
      triggerTweet(0, 0.16);
      triggerTweet(0.22, 0.32);
    } else {
      triggerTweet(0, 0.22);
    }
  }

  public playPostClang(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Metallic resonant dual-oscillator clang ("CLANG!") when ball hits post or crossbar
    const freqs = [880, 1345, 2120];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.94, now + 0.36);
      gain.gain.setValueAtTime((idx === 0 ? 0.16 : 0.09) * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    });
  }

  public playGoalFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [261.63, 329.63, 392.0, 523.25];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.09 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    });
  }
}

export const soundEngine = new SoundEngine();
