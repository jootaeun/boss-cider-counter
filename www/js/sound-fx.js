// ============================================================================
// [BOSS] Procedural Web Audio API SFX Synthesizer (100% Offline, Zero Assets)
// ============================================================================
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  init() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  _tone(freq, endFreq, duration, type = "sine", volume = 0.16, delay = 0) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  _noise(duration = 0.08, volume = 0.12) {
    if (this.muted) return;
    this.init();
    if (!this.ctx) return;

    const bufferSize = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start();
  }

  playHit(grade, combo = 1) {
    const pitchBoost = Math.min(1.6, 1 + combo * 0.04);
    if (grade === "PERFECT") {
      this._tone(180, 60, 0.14, "triangle", 0.25);
      this._tone(520 * pitchBoost, 960 * pitchBoost, 0.15, "sawtooth", 0.11, 0.02);
      this._tone(780 * pitchBoost, 1320 * pitchBoost, 0.18, "sine", 0.12, 0.05);
      this._noise(0.11, 0.14);
    } else if (grade === "GOOD") {
      this._tone(150, 75, 0.11, "triangle", 0.18);
      this._tone(380 * pitchBoost, 520 * pitchBoost, 0.1, "sine", 0.11, 0.01);
    } else {
      this._tone(190, 95, 0.18, "sawtooth", 0.12);
    }
  }

  playFever() {
    this._noise(0.2, 0.16);
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      this._tone(f, f * 1.05, 0.16, "triangle", 0.13, idx * 0.05);
    });
  }

  playBossAttack() {
    this._tone(240, 110, 0.2, "square", 0.12);
    this._tone(170, 80, 0.22, "sawtooth", 0.1, 0.08);
  }

  playStageClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      this._tone(f, f, 0.18, "triangle", 0.16, idx * 0.08);
    });
    this._noise(0.16, 0.1);
  }

  playClick() {
    this._tone(620, 480, 0.05, "sine", 0.08);
  }

  playUpgrade() {
    this._tone(440, 660, 0.1, "triangle", 0.13);
    this._tone(660, 880, 0.14, "triangle", 0.14, 0.08);
  }
}

window.SoundFX = new SoundFX();
