import { ACT3_BEAT_SEC } from './constants';

export type MusicMood = 'title' | 'intro' | 'act1' | 'act2' | 'act3' | 'climax' | 'victory' | 'defeat';

/**
 * Pure Web Audio API procedural synthesizer for "Medianoche en el Teatro".
 * Synthesizes an original dynamic soundtrack (music-box waltz -> strings/orchestra ->
 * 128 BPM choir climax -> dawn resolution) plus weight-scaled combat SFX.
 * Zero external audio files.
 */
export class TheatreAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private volume = 0.72;
  private muted = false;
  private paused = false;
  private mood: MusicMood = 'title';

  // Lookahead sequencer state
  private schedulerTimer: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private act3StartAudioTime = 0;

  // Original musical material in D minor (haunting theatrical waltz -> orchestral storm)
  // Frequencies in Hz
  private readonly NOTE = {
    D2: 73.42, F2: 87.31, G2: 98.0, A2: 110.0, Bb2: 116.54, C3: 130.81, Cs3: 138.59,
    D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63, Cs4: 277.18,
    D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, A4: 440.0, Bb4: 466.16, C5: 523.25, Cs5: 554.37,
    D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.0, Bb5: 932.33, D6: 1174.66,
  } as const;

  // 24-step 3/4 waltz music-box melody (4 bars of 6 eighth notes)
  private readonly WALTZ_MELODY: Array<number | null> = [
    587.33, null, 698.46, 659.25, 587.33, 554.37, // Dm: D5 . F5 E5 D5 C#5
    587.33, null, 880.0, 783.99, 698.46, 659.25,  // Dm/F: D5 . A5 G5 F5 E5
    466.16, null, 587.33, 698.46, 659.25, 587.33, // Bb: Bb4 . D5 F5 E5 D5
    554.37, null, 440.0, 554.37, 659.25, null,    // A7: C#5 . A4 C#5 E5 .
    587.33, null, 880.0, 932.33, 880.0, 698.46,   // Dm: D5 . A5 Bb5 A5 F5
    783.99, null, 698.46, 659.25, 587.33, 440.0,  // Gm: G5 . F5 E5 D5 A4
    466.16, 587.33, 698.46, 659.25, 587.33, 554.37, // Bb -> A7
    587.33, null, null, 440.0, null, null,        // Resolve D5
  ];

  private readonly WALTZ_BASS: number[] = [
    73.42, 73.42, 116.54, 110.0, // Bars 1-4: D2, D2, Bb2, A2
    73.42, 98.0, 116.54, 73.42,  // Bars 5-8: D2, G2, Bb2, D2
  ];

  private readonly WALTZ_CHORDS: Array<[number, number, number]> = [
    [293.66, 349.23, 440.0],   // Dm
    [293.66, 349.23, 440.0],   // Dm
    [233.08, 293.66, 349.23],  // Bb
    [220.0, 277.18, 329.63],   // A
    [293.66, 349.23, 440.0],   // Dm
    [196.0, 233.08, 293.66],   // Gm
    [233.08, 293.66, 349.23],  // Bb
    [220.0, 277.18, 329.63],   // A7
  ];

  // Act 3 driving 4/4 orchestral choir motif (16 eighth-notes = 2 bars at 128 BPM)
  private readonly ACT3_LEAD: Array<number | null> = [
    587.33, 587.33, 698.46, 880.0, 783.99, 698.46, 659.25, 587.33,
    466.16, 466.16, 587.33, 698.46, 659.25, 554.37, 440.0, 554.37,
    587.33, 698.46, 880.0, 932.33, 880.0, 783.99, 698.46, 659.25,
    783.99, 698.46, 659.25, 587.33, 554.37, 659.25, 880.0, null,
  ];

  private readonly ACT3_CHOIR_CHORDS: Array<[number, number, number]> = [
    [293.66, 349.23, 440.0],  // Dm
    [233.08, 293.66, 349.23], // Bb
    [196.0, 233.08, 293.66],  // Gm
    [220.0, 277.18, 329.63],  // A
  ];

  private readonly VICTORY_ARP: number[] = [
    293.66, 369.99, 440.0, 587.33, 739.99, 880.0, 739.99, 587.33, // D major luminous dawn
    246.94, 293.66, 369.99, 493.88, 587.33, 739.99, 587.33, 440.0, // Bm7
    196.0, 246.94, 293.66, 392.0, 493.88, 587.33, 493.88, 392.0,   // Gmaj
    220.0, 277.18, 329.63, 440.0, 554.37, 659.25, 554.37, 440.0,   // A
  ];

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 0.7;

      this.musicGain.connect(this.musicFilter);
      this.musicFilter.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Pre-generate 1.5s white noise buffer for silk swishes, scissors, and percussion
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 1.5);
      this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this.applyGain();
      this.startSequencer();
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    this.applyGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyGain();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyGain();
  }

  setMood(nextMood: MusicMood): void {
    if (this.mood === nextMood) return;
    const prevMood = this.mood;
    this.mood = nextMood;

    if (this.ctx && this.musicFilter) {
      const now = this.ctx.currentTime;
      if (nextMood === 'climax') {
        // Dramatic underwater/time-slow sweep
        this.musicFilter.frequency.cancelScheduledValues(now);
        this.musicFilter.frequency.setTargetAtTime(480, now, 0.14);
      } else if (nextMood === 'title' || nextMood === 'intro') {
        this.musicFilter.frequency.cancelScheduledValues(now);
        this.musicFilter.frequency.setTargetAtTime(5200, now, 0.25);
      } else {
        this.musicFilter.frequency.cancelScheduledValues(now);
        this.musicFilter.frequency.setTargetAtTime(16000, now, 0.22);
      }

      if (nextMood === 'act3' && prevMood !== 'act3') {
        this.act3StartAudioTime = now;
        this.stepIndex = 0;
      }
    }
  }

  /**
   * Returns current musical time for Act 3 beat synchronization.
   */
  getAct3SongTime(fallbackSimTime: number): number {
    if (!this.ctx || this.mood !== 'act3') return fallbackSimTime;
    return Math.max(0, this.ctx.currentTime - this.act3StartAudioTime);
  }

  private applyGain(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const effective = this.muted || this.paused ? 0 : this.volume;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(effective, now, 0.04);
    this.musicGain.gain.setTargetAtTime(0.46, now, 0.08);
    this.sfxGain.gain.setTargetAtTime(0.75, now, 0.04);
  }

  private startSequencer(): void {
    if (!this.ctx || this.schedulerTimer !== null) return;
    this.nextNoteTime = this.ctx.currentTime + 0.08;
    this.schedulerTimer = window.setInterval(() => this.scheduleAhead(), 40);
  }

  destroy(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private getStepDuration(): number {
    switch (this.mood) {
      case 'title':
      case 'intro':
        return 0.30; // Delicate 100 BPM waltz eighth-note feel
      case 'act1':
        return 0.25; // Crisp 120 BPM theatrical waltz
      case 'act2':
        return 0.225; // Urgent 133 BPM grand waltz
      case 'act3':
        return ACT3_BEAT_SEC / 2; // Exact 128 BPM eighth-note sync
      case 'climax':
        return 0.48; // Slow-motion suspended heartbeat
      case 'victory':
        return 0.24; // Radiant flowing harp
      case 'defeat':
        return 0.45; // Lonely fading music box
    }
  }

  private scheduleAhead(): void {
    if (!this.ctx || this.paused || this.muted || this.ctx.state !== 'running') return;
    const lookahead = 0.14;
    // Prevent runaway scheduling after tab backgrounding
    if (this.nextNoteTime < this.ctx.currentTime - 0.35) {
      this.nextNoteTime = this.ctx.currentTime + 0.05;
    }

    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.scheduleStep(this.stepIndex, this.nextNoteTime);
      this.nextNoteTime += this.getStepDuration();
      this.stepIndex++;
    }
  }

  private scheduleStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain) return;

    if (this.mood === 'climax') {
      if (step % 2 === 0) {
        this.playSubHeartbeat(time);
      }
      if (step % 4 === 0) {
        this.playMusicBoxNote(this.NOTE.D5, time, 0.7, 0.16);
      }
      return;
    }

    if (this.mood === 'victory') {
      const freq = this.VICTORY_ARP[step % this.VICTORY_ARP.length];
      this.playMusicBoxNote(freq, time, 0.75, 0.16);
      if (step % 8 === 0) {
        const chordIdx = Math.floor((step % 32) / 8);
        const padRoots = [146.83, 123.47, 98.0, 110.0];
        this.playStringPad(padRoots[chordIdx] * 2, time, 1.85, 0.11);
        this.playStringPad(padRoots[chordIdx] * 3, time, 1.85, 0.07);
      }
      return;
    }

    if (this.mood === 'defeat') {
      const mourn = [587.33, null, 523.25, null, 466.16, null, 440.0, null];
      const f = mourn[step % mourn.length];
      if (f) this.playMusicBoxNote(f, time, 0.85, 0.14);
      return;
    }

    if (this.mood === 'act3') {
      // Driving 4/4 orchestral + formant choir synced to 128 BPM
      const barStep = step % 8; // 8 eighth-notes per 4/4 bar
      const phraseStep = step % this.ACT3_LEAD.length;
      const chordIndex = Math.floor(phraseStep / 8) % this.ACT3_CHOIR_CHORDS.length;
      const chord = this.ACT3_CHOIR_CHORDS[chordIndex];

      // Kick on beats 1 and 3 (steps 0, 4); snare/timpani on 2 and 4 (steps 2, 6)
      if (barStep === 0 || barStep === 4) {
        this.playOrchestralKick(time, 0.34);
      }
      if (barStep === 2 || barStep === 6) {
        this.playSnareRim(time, 0.18);
      }
      // Subtle metallic beat tick on every quarter note so player feels rhythm intuitively
      if (barStep % 2 === 0) {
        this.playTick(time, barStep === 0 ? 0.11 : 0.06, barStep === 0 ? 1500 : 1050);
      }

      // Driving ostinato bass
      const bassNote = chord[0] * 0.5;
      this.playCelloBass(bassNote, time, 0.18, barStep % 2 === 0 ? 0.22 : 0.13);

      // Lead violin / music box hybrid
      const lead = this.ACT3_LEAD[phraseStep];
      if (lead) {
        this.playLeadString(lead, time, 0.21, 0.15);
        if (barStep % 2 === 0) {
          this.playMusicBoxNote(lead * 2, time, 0.26, 0.07);
        }
      }

      // Synthesized Formant Choir sustaining each bar!
      if (barStep === 0) {
        const dur = ACT3_BEAT_SEC * 3.85;
        this.playFormantChoir(chord[0], time, dur, 0.09);
        this.playFormantChoir(chord[1], time, dur, 0.08);
        this.playFormantChoir(chord[2], time, dur, 0.085);
      }
      return;
    }

    // Waltz modes: title, intro, act1, act2 (6 eighth-notes per 3/4 bar)
    const waltzStep = step % this.WALTZ_MELODY.length;
    const barIndex = Math.floor(waltzStep / 6) % this.WALTZ_BASS.length;
    const beatInBar = waltzStep % 6; // 0 = Beat 1, 2 = Beat 2, 4 = Beat 3
    const chord = this.WALTZ_CHORDS[barIndex];
    const bassFreq = this.WALTZ_BASS[barIndex];

    // Music-box melody (present across Title, Intro, Act 1, Act 2)
    const melody = this.WALTZ_MELODY[waltzStep];
    if (melody) {
      const boxVol = this.mood === 'title' ? 0.17 : this.mood === 'act1' ? 0.16 : 0.14;
      this.playMusicBoxNote(melody, time, 0.55, boxVol);
    }

    // Subtle mechanical clockwork tick in title/intro
    if ((this.mood === 'title' || this.mood === 'intro') && beatInBar % 2 === 0) {
      this.playTick(time, beatInBar === 0 ? 0.05 : 0.025, 1800);
    }

    // Act 1 adds contrabass, pizzicato waltz accompaniment, and cello swells
    if (this.mood === 'act1' || this.mood === 'act2') {
      if (beatInBar === 0) {
        this.playCelloBass(bassFreq, time, 0.46, this.mood === 'act2' ? 0.26 : 0.2);
        if (this.mood === 'act2') {
          this.playOrchestralKick(time, 0.22);
        }
      } else if (beatInBar === 2 || beatInBar === 4) {
        // Waltz "oom-pah-pah" pizzicato chord
        this.playPizzicato(chord[0], time, 0.11);
        this.playPizzicato(chord[1], time, 0.09);
        this.playPizzicato(chord[2], time, 0.09);
      }

      // Warm bowed string pad on bar start
      if (beatInBar === 0 && barIndex % 2 === 0) {
        this.playStringPad(chord[0], time, 1.45, this.mood === 'act2' ? 0.11 : 0.075);
        this.playStringPad(chord[2], time, 1.45, this.mood === 'act2' ? 0.095 : 0.06);
      }
    }

    // Act 2 adds dramatic orchestral brass/choir accent and counter-melody
    if (this.mood === 'act2') {
      if (beatInBar === 0) {
        this.playFormantChoir(chord[1], time, 1.25, 0.055);
      }
      if (beatInBar === 4) {
        this.playSnareRim(time, 0.1);
      }
      if (melody && beatInBar % 2 === 0) {
        this.playLeadString(melody * 0.5, time, 0.34, 0.11);
      }
    }
  }

  // --- Synthesized Instruments ---

  private playMusicBoxNote(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    // Subtle music-box crystalline overtone (slightly sharp 3rd harmonic)
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 3.004, time);

    const overGain = this.ctx.createGain();
    overGain.gain.setValueAtTime(0.16, time);
    overGain.gain.exponentialRampToValueAtTime(0.001, time + dur * 0.35);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(gain);
    overtone.connect(overGain);
    overGain.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    overtone.start(time);
    osc.stop(time + dur + 0.02);
    overtone.stop(time + dur + 0.02);
  }

  private playCelloBass(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, time);
    filter.frequency.exponentialRampToValueAtTime(190, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playPizzicato(freq: number, time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);
    filter.frequency.exponentialRampToValueAtTime(340, time + 0.14);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playStringPad(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.997, time);
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.linearRampToValueAtTime(1450, time + dur * 0.5);
    filter.frequency.linearRampToValueAtTime(750, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.25);
    gain.gain.setValueAtTime(vol, time + dur - 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.04);
    osc2.stop(time + dur + 0.04);
  }

  private playLeadString(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 2.4), time);
    filter.Q.value = 1.4;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  /**
   * Formant-filtered dual-saw choir voice ("Aah/Ooh" gothic theatrical chorus).
   */
  private playFormantChoir(freq: number, time: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const f1 = this.ctx.createBiquadFilter();
    const f2 = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    // Vowel "Ah/Oh" dual formant peaks (~650Hz & ~1150Hz)
    f1.type = 'bandpass';
    f1.frequency.setValueAtTime(640, time);
    f1.Q.value = 4.2;

    f2.type = 'bandpass';
    f2.frequency.setValueAtTime(1180, time);
    f2.Q.value = 5.0;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.18);
    gain.gain.setValueAtTime(vol * 0.9, time + Math.max(0.22, dur - 0.25));
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(f1);
    osc.connect(f2);
    f1.connect(gain);
    f2.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  private playOrchestralKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.14);

    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.18);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private playSnareRim(time: number, vol: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, time);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.12);
  }

  private playTick(time: number, vol: number, freq: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.03);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.035);
  }

  private playSubHeartbeat(time: number): void {
    if (!this.ctx || !this.musicGain) return;
    this.playOrchestralKick(time, 0.32);
    this.playOrchestralKick(time + 0.18, 0.2);
  }

  // --- Procedural Combat & Theatrical SFX ---

  playJump(isDouble: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const jitter = 0.95 + Math.random() * 0.1;

    osc.type = isDouble ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime((isDouble ? 440 : 280) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime((isDouble ? 960 : 580) * jitter, now + 0.14);

    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playDash(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(3200, now + 0.08);
    filter.frequency.exponentialRampToValueAtTime(700, now + 0.18);
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.2);
  }

  playSlash(comboStep: 1 | 2 | 3): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const baseFreq = comboStep === 1 ? 520 : comboStep === 2 ? 640 : 820;

    // Luminous ribbon shimmer
    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq * 1.4, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.14);
    oGain.gain.setValueAtTime(comboStep === 3 ? 0.22 : 0.15, now);
    oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oGain);
    oGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);

    // Whip air slice
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1600, now);
    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(comboStep === 3 ? 0.24 : 0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.12);
  }

  playHitImpact(heavy: boolean): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(54, now + (heavy ? 0.16 : 0.09));

    gain.gain.setValueAtTime(heavy ? 0.34 : 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.18 : 0.1));

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);

    // Porcelain crack overtone
    const crack = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    crack.type = 'sine';
    crack.frequency.setValueAtTime(heavy ? 1850 : 1420, now);
    crack.frequency.exponentialRampToValueAtTime(720, now + 0.07);
    cGain.gain.setValueAtTime(heavy ? 0.16 : 0.09, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    crack.connect(cGain);
    cGain.connect(this.sfxGain);
    crack.start(now);
    crack.stop(now + 0.09);
  }

  playParryStance(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 0.09);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Signature satisfying Parry sound: crisp thread snip + crystalline bell + sub-bass freeze punch!
   */
  playParrySuccess(isClimax = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Sub-bass time-freeze punch
    const sub = this.ctx.createOscillator();
    const sGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + (isClimax ? 0.55 : 0.24));
    sGain.gain.setValueAtTime(isClimax ? 0.5 : 0.38, now);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + (isClimax ? 0.58 : 0.26));
    sub.connect(sGain);
    sGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.6);

    // 2. Resonant twin-bell chord (D6 + A6)
    const freqs = isClimax ? [1174.66, 1479.98, 1760.0, 2349.32] : [1174.66, 1760.0];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const bell = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(f, now + idx * 0.015);
      bGain.gain.setValueAtTime(0.22 / freqs.length + 0.08, now + idx * 0.015);
      bGain.gain.exponentialRampToValueAtTime(0.0008, now + (isClimax ? 1.2 : 0.55));
      bell.connect(bGain);
      bGain.connect(this.sfxGain);
      bell.start(now + idx * 0.015);
      bell.stop(now + 1.25);
    });

    // 3. Thread snap metallic ping
    const snap = this.ctx.createOscillator();
    const snGain = this.ctx.createGain();
    snap.type = 'triangle';
    snap.frequency.setValueAtTime(2400, now);
    snap.frequency.exponentialRampToValueAtTime(620, now + 0.06);
    snGain.gain.setValueAtTime(0.28, now);
    snGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    snap.connect(snGain);
    snGain.connect(this.sfxGain);
    snap.start(now);
    snap.stop(now + 0.08);
  }

  playTelegraph(kind: 'scissors' | 'hand' | 'spotlight' | 'crowd' | 'rhythm'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (kind === 'scissors') {
      // Sharp metallic blade scrape rising
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1250, now);
      osc.frequency.linearRampToValueAtTime(2550, now + 0.16);
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 2200;
      hp.Q.value = 6;
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(hp);
      hp.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    if (kind === 'hand') {
      // Wooden puppet creak + deep rumble
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.linearRampToValueAtTime(92, now + 0.24);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.28);
      return;
    }

    if (kind === 'spotlight') {
      // Electric filament buzz + wire snap
      osc.type = 'square';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.06);
      osc.frequency.exponentialRampToValueAtTime(280, now + 0.16);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    // Crowd / rhythm chime cue
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(kind === 'rhythm' ? 880 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(kind === 'rhythm' ? 1174.66 : 740, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playSpecialFinal(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Ascending radiant light-ribbon arpeggio + beam swell
    const notes = [440, 554.37, 659.25, 880, 1174.66, 1318.5, 1760];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.042;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }

  playTransformChime(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((f, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.075;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  playCurtainOpen(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.linearRampToValueAtTime(220, now + 0.9);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 1.0);
  }
}
