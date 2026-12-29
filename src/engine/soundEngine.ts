import { SceneSoundCue, SceneVoiceSettings, StudioScene, VoiceRole } from '../types/studio';

export function getVoicePresetForRole(role?: VoiceRole): SceneVoiceSettings {
  switch (role) {
    case 'usher_whisper':
      return { voice: 'leo', rate: '-12%', pitch: '-10Hz' };
    case 'elder_male':
      return { voice: 'rex', rate: '-6%', pitch: '-4Hz' };
    case 'doctor_female':
      return { voice: 'ara', rate: '-4%', pitch: '0Hz' };
    case 'friend_female':
      return { voice: 'sal', rate: '0%', pitch: '+2Hz' };
    case 'narrator':
    default:
      return { voice: 'eve', rate: '0%', pitch: '0Hz' };
  }
}

class StudioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;

  private droneOsc1: OscillatorNode | null = null;
  private droneOsc2: OscillatorNode | null = null;
  private droneGain: GainNode | null = null;
  private pianoIntervalId: number | null = null;

  private activeNarrationSource: AudioBufferSourceNode | null = null;
  private activeSegmentSources: AudioBufferSourceNode[] = [];
  private decodedNarrationBuffer: AudioBuffer | null = null;
  private decodedUrl: string | null = null;
  private sceneBuffers = new Map<string, { dataUrl: string; buffer: AudioBuffer }>();
  private muted = false;

  private ensureContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.92;
      this.masterGain.connect(this.ctx.destination);

      this.streamDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.streamDest);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public getRecordingAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.streamDest?.stream ?? null;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.92, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted() {
    return this.muted;
  }

  public async loadNarrationDataUrl(dataUrl: string): Promise<number> {
    const ctx = this.ensureContext();
    if (this.decodedUrl === dataUrl && this.decodedNarrationBuffer) {
      return this.decodedNarrationBuffer.duration;
    }
    const res = await fetch(dataUrl);
    const arrayBuffer = await res.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    this.decodedNarrationBuffer = audioBuffer;
    this.decodedUrl = dataUrl;
    return audioBuffer.duration;
  }

  public async loadSceneAudioSegments(
    segments: Array<{ sceneId: string; dataUrl: string }>
  ): Promise<Record<string, number>> {
    const ctx = this.ensureContext();
    const durations: Record<string, number> = {};

    for (const seg of segments) {
      const cached = this.sceneBuffers.get(seg.sceneId);
      if (cached && cached.dataUrl === seg.dataUrl) {
        durations[seg.sceneId] = cached.buffer.duration;
        continue;
      }
      const res = await fetch(seg.dataUrl);
      const ab = await res.arrayBuffer();
      const buffer = await ctx.decodeAudioData(ab);
      this.sceneBuffers.set(seg.sceneId, { dataUrl: seg.dataUrl, buffer });
      durations[seg.sceneId] = buffer.duration;
    }

    return durations;
  }

  public clearSceneAudioSegments() {
    this.sceneBuffers.clear();
  }

  private playTensionPianoNote(freq: number, volume = 0.085) {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);
    gain.connect(this.masterGain);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 2.1);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.25;

    osc1.connect(filter);
    osc2.connect(harmonicGain);
    harmonicGain.connect(filter);
    filter.connect(gain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 2.45);
    osc2.stop(now + 2.45);
  }

  public startAmbienceAndNarration(offsetSeconds = 0, scenes?: StudioScene[]) {
    const ctx = this.ensureContext();
    this.stopAll();

    // Clean, subdued low ambient bed (low-passed sine/triangle)
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0.001, ctx.currentTime);
    droneGain.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 1.0);
    droneGain.connect(this.masterGain!);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 55;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.41;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 140;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(droneGain);

    osc1.start();
    osc2.start();

    this.droneOsc1 = osc1;
    this.droneOsc2 = osc2;
    this.droneGain = droneGain;

    // Minimalist suspense piano motif (C4 -> Db4 -> C4 -> G3 sparse minor-2nd tension)
    const notes = [261.63, 277.18, 261.63, 196.0, 220.0, 233.08];
    let step = Math.floor(offsetSeconds / 1.8) % notes.length;
    this.playTensionPianoNote(notes[step], 0.065);
    this.pianoIntervalId = window.setInterval(() => {
      step = (step + 1) % notes.length;
      this.playTensionPianoNote(notes[step], 0.06);
    }, 1850);

    // Priority 1: Per-scene multi-voice synthesized buffers synced tightly to scene startTime
    let usedPerScene = false;
    if (scenes && scenes.length > 0 && this.sceneBuffers.size > 0) {
      const baseAudioTime = ctx.currentTime;
      for (const sc of scenes) {
        const entry = this.sceneBuffers.get(sc.id);
        if (!entry) continue;
        usedPerScene = true;

        const segEnd = sc.startTime + entry.buffer.duration;
        if (segEnd <= offsetSeconds) continue;

        const src = ctx.createBufferSource();
        src.buffer = entry.buffer;
        const voiceGain = ctx.createGain();
        voiceGain.gain.value = 1.0;
        src.connect(voiceGain);
        voiceGain.connect(this.masterGain!);

        if (offsetSeconds <= sc.startTime) {
          const delay = sc.startTime - offsetSeconds;
          src.start(baseAudioTime + delay, 0);
        } else {
          const intraOffset = Math.max(0, offsetSeconds - sc.startTime);
          src.start(baseAudioTime, intraOffset);
        }
        this.activeSegmentSources.push(src);
      }
    }

    // Priority 2: Legacy single narration buffer
    if (
      !usedPerScene &&
      this.decodedNarrationBuffer &&
      offsetSeconds < this.decodedNarrationBuffer.duration
    ) {
      const src = ctx.createBufferSource();
      src.buffer = this.decodedNarrationBuffer;
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 1.0;
      src.connect(voiceGain);
      voiceGain.connect(this.masterGain!);
      src.start(0, Math.max(0, offsetSeconds));
      this.activeNarrationSource = src;
    }
  }

  private sfxBuffers = new Map<string, AudioBuffer>();
  private sfxInFlight = new Map<string, Promise<AudioBuffer | null>>();

  private resolveSfxFile(cue: SceneSoundCue): { file: string; gainDb: number } | null {
    switch (cue) {
      case 'whoosh':
        return { file: 'whoosh.wav', gainDb: -5 };
      case 'poof':
      case 'pop_poof':
        return { file: 'poof.wav', gainDb: -5 };
      case 'boom':
      case 'impact_thud':
        return { file: 'boom.wav', gainDb: -3 };
      case 'gasp':
      case 'stinger':
        return { file: 'gasp.wav', gainDb: -5 };
      case 'bonk':
        return { file: 'bonk.wav', gainDb: -4 };
      case 'ding':
        return { file: 'ding.wav', gainDb: -6 };
      case 'sparkle':
        return { file: 'sparkle.wav', gainDb: -6 };
      case 'rise':
        return { file: 'rise.wav', gainDb: -6 };
      case 'glitch':
        return { file: 'glitch.wav', gainDb: -6 };
      case 'sneeze':
        return { file: 'sneeze.wav', gainDb: -5 };
      case 'door_slam':
        return { file: 'door.wav', gainDb: -4 };
      case 'knock':
        return { file: 'thud.wav', gainDb: -4 };
      case 'footsteps':
        return { file: 'footsteps.wav', gainDb: -5 };
      case 'pause_freeze':
        return { file: 'pop.wav', gainDb: -5 };
      case 'ambient_loop':
        return { file: 'wind.wav', gainDb: -10 };
      case 'none':
      default:
        return null;
    }
  }

  private async loadKitSfxBuffer(file: string): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers.get(file);
    if (cached) return cached;

    const pending = this.sfxInFlight.get(file);
    if (pending) return pending;

    const promise = (async () => {
      try {
        const ctx = this.ensureContext();
        const res = await fetch(`/kit-assets/sfx/${file}`);
        if (!res.ok) return null;
        const ab = await res.arrayBuffer();
        const buf = await ctx.decodeAudioData(ab);
        this.sfxBuffers.set(file, buf);
        return buf;
      } catch {
        return null;
      } finally {
        this.sfxInFlight.delete(file);
      }
    })();

    this.sfxInFlight.set(file, promise);
    return promise;
  }

  public preloadKitSfx(scenes?: StudioScene[]) {
    const files = new Set<string>(['whoosh.wav', 'poof.wav', 'boom.wav', 'gasp.wav', 'pop.wav']);
    if (scenes) {
      for (const sc of scenes) {
        if (sc.soundCue && sc.soundCue !== 'none') {
          const mapped = this.resolveSfxFile(sc.soundCue);
          if (mapped) files.add(mapped.file);
        }
      }
    }
    files.forEach((f) => {
      void this.loadKitSfxBuffer(f);
    });
  }

  private playKitWav(cue: SceneSoundCue) {
    if (this.muted || cue === 'none') return;
    const spec = this.resolveSfxFile(cue);
    if (!spec) return;

    const ctx = this.ensureContext();
    if (!this.masterGain) return;

    const playBuf = (buf: AudioBuffer) => {
      if (!this.masterGain || this.muted) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.value = Math.min(0.65, Math.pow(10, spec.gainDb / 20) * 0.65);
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
    };

    const cached = this.sfxBuffers.get(spec.file);
    if (cached) {
      playBuf(cached);
    } else {
      void this.loadKitSfxBuffer(spec.file).then((buf) => {
        if (buf) playBuf(buf);
      });
    }
  }

  public triggerSoundCue(cue?: SceneSoundCue) {
    if (!cue || cue === 'none' || this.muted) return;
    this.playKitWav(cue);
  }

  public previewSoundCue(cue: SceneSoundCue) {
    if (cue === 'none') return;
    this.playKitWav(cue);
  }

  public triggerHorrorStinger() {
    this.playKitWav('gasp');
  }

  public stopAll() {
    if (this.pianoIntervalId !== null) {
      clearInterval(this.pianoIntervalId);
      this.pianoIntervalId = null;
    }

    try {
      if (this.activeNarrationSource) {
        this.activeNarrationSource.stop();
        this.activeNarrationSource.disconnect();
      }
    } catch {
      // ignore
    }
    this.activeNarrationSource = null;

    for (const src of this.activeSegmentSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSegmentSources = [];

    try {
      if (this.droneOsc1) {
        this.droneOsc1.stop();
        this.droneOsc1.disconnect();
      }
      if (this.droneOsc2) {
        this.droneOsc2.stop();
        this.droneOsc2.disconnect();
      }
      if (this.droneGain) {
        this.droneGain.disconnect();
      }
    } catch {
      // ignore
    }
    this.droneOsc1 = null;
    this.droneOsc2 = null;
    this.droneGain = null;
  }

  public speakBrowserFallback(text: string, rate = 0.96, pitch = 0.92) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = rate;
    utter.pitch = pitch;
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find(
        (v) =>
          /jenny|aria|guy|natural|samantha|daniel/i.test(v.name) && v.lang.startsWith('en')
      ) || voices.find((v) => v.lang.startsWith('en'));
    if (preferred) utter.voice = preferred;
    window.speechSynthesis.speak(utter);
  }

  public stopBrowserFallback() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }
}

export const soundEngine = new StudioSoundEngine();
