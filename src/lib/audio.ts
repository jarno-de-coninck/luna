import type { AlarmTone } from './sleep';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private keepAlive: HTMLAudioElement | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private alarmTimer: number | null = null;
  private vibeTimer: number | null = null;
  public noiseActive = false;

  private ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private getKeepAlive(): HTMLAudioElement {
    if (this.keepAlive) return this.keepAlive;
    const sampleRate = 8000;
    const numSamples = 8000;
    const buf = new ArrayBuffer(44 + numSamples * 2);
    const v = new DataView(buf);
    const write = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i));
    };
    write(0, 'RIFF');
    v.setUint32(4, 36 + numSamples * 2, true);
    write(8, 'WAVE');
    write(12, 'fmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    write(36, 'data');
    v.setUint32(40, numSamples * 2, true);
    for (let i = 0; i < numSamples; i++) {
      v.setInt16(44 + i * 2, i & 1 ? 1 : -1, true);
    }
    const audio = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })));
    audio.loop = true;
    audio.volume = 0.01;
    this.keepAlive = audio;
    return audio;
  }

  unlock(): void {
    this.ensureContext();
    this.playPattern('chimes', 0.001);
  }

  startKeepAlive(label: string, info: string): void {
    const audio = this.getKeepAlive();
    audio.play().catch(() => {});
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: `Alarm ${label}`,
          artist: 'luna',
          album: info
        });
        navigator.mediaSession.playbackState = 'playing';
      } catch {
        // Ignore browsers without full MediaSession support
      }
    }
  }

  stopKeepAlive(): void {
    if (this.keepAlive) {
      this.keepAlive.pause();
      this.keepAlive.currentTime = 0;
    }
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.playbackState = 'none';
      } catch {
        // Ignore
      }
    }
  }

  toggleBrownNoise(forceOff = false): boolean {
    const ctx = this.ensureContext();
    if (this.noiseActive || forceOff || !ctx) {
      if (this.noiseSource) {
        try {
          this.noiseSource.stop();
        } catch {
          // Ignore
        }
        this.noiseSource = null;
      }
      this.noiseActive = false;
      return false;
    }

    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;
    const gain = ctx.createGain();
    gain.gain.value = 0.22;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    this.noiseSource = src;
    this.noiseActive = true;
    return true;
  }

  playPattern(tone: AlarmTone, vol: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime;

    const note = (freq: number, delay: number, dur: number, type: OscillatorType, mult: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t + delay);
      gain.gain.setValueAtTime(0.0001, t + delay);
      gain.gain.linearRampToValueAtTime(Math.max(0.001, vol * mult), t + delay + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + delay);
      osc.stop(t + delay + dur + 0.02);
    };

    if (tone === 'chimes') {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.24, 0.9, 'sine', 0.42));
    } else if (tone === 'pulse') {
      note(440, 0, 0.45, 'triangle', 0.42);
      note(554.37, 0.5, 0.45, 'triangle', 0.42);
    } else {
      for (let i = 0; i < 4; i++) note(987.77, i * 0.2, 0.14, 'square', 0.22);
    }
  }

  startAlarm(tone: AlarmTone, ramp: boolean): void {
    this.toggleBrownNoise(true);
    this.stopKeepAlive();
    const startMs = Date.now();
    const fire = () => {
      const elapsed = (Date.now() - startMs) / 1000;
      const vol = ramp ? Math.min(1, 0.15 + (elapsed / 25) * 0.85) : 0.92;
      this.playPattern(tone, vol);
    };
    fire();
    this.stopAlarmTimers();
    this.alarmTimer = window.setInterval(fire, 1650);
    if (navigator.vibrate) {
      navigator.vibrate([400, 250, 400]);
      this.vibeTimer = window.setInterval(() => navigator.vibrate([400, 250, 400]), 1800);
    }
  }

  stopAlarmTimers(): void {
    if (this.alarmTimer !== null) {
      clearInterval(this.alarmTimer);
      this.alarmTimer = null;
    }
    if (this.vibeTimer !== null) {
      clearInterval(this.vibeTimer);
      this.vibeTimer = null;
    }
    if (navigator.vibrate) navigator.vibrate(0);
  }
}

export const soundEngine = new SoundEngine();
