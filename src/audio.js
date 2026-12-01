// Tiny chiptune engine on the Web Audio API: original looping tracks + SFX.
// Each song token is one step (an 8th note). "-" holds the previous note, "." is a rest.

const NOTE_IDX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
function freq(note, transpose = 0) {
  const m = /^([A-G]#?)(\d)$/.exec(note);
  if (!m) return null;
  const midi = 12 * (Number(m[2]) + 1) + NOTE_IDX[m[1]] + transpose;
  return 440 * Math.pow(2, (midi - 69) / 12);
}
const seq = (s) => s.trim().split(/\s+/).filter((t) => t !== '|');

const OVERWORLD = {
  bpm: 132,
  lead: seq(`E5 . G5 C6 B5 G5 E5 . | F5 . A5 C6 B5 A5 G5 - | E5 . G5 C6 D6 C6 B5 G5 | A5 - G5 - E5 - . . |
             F5 . A5 D6 C6 A5 F5 . | G5 . B5 D6 C6 B5 A5 - | E5 G5 C6 E6 D6 C6 B5 D6 | C6 - - - . . G5 .`),
  bass: seq(`C3 . G3 . C3 . G3 . | F2 . C3 . F2 . C3 . | C3 . G3 . C3 . G3 . | A2 . E3 . A2 . E3 . |
             F2 . C3 . F2 . C3 . | G2 . D3 . G2 . D3 . | C3 . G3 . E3 . G3 . | C3 . G2 . C3 . . .`),
  drums: seq('k . h . s . h . '.repeat(8)),
};

const BATTLE = {
  bpm: 168,
  lead: seq(`A4 C5 E5 A5 G5 E5 C5 E5 | F4 A4 C5 F5 E5 C5 A4 C5 | G4 B4 D5 G5 F5 D5 B4 D5 | E5 - E5 - G#5 - B5 - |
             A5 . A5 G5 A5 . C6 . | F5 . F5 E5 F5 . A5 . | G5 F5 E5 D5 E5 D5 C5 B4 | A4 - E5 - A5 - . .`),
  bass: seq(`A2 A2 A3 A2 A2 A2 A3 A2 | F2 F2 F3 F2 F2 F2 F3 F2 | G2 G2 G3 G2 G2 G2 G3 G2 | E2 E2 E3 E2 E2 E2 G#2 B2 |
             A2 A2 A3 A2 A2 A2 A3 A2 | F2 F2 F3 F2 F2 F2 F3 F2 | G2 G2 G3 G2 G2 G2 G3 G2 | A2 A2 E2 A2 . . . .`),
  drums: seq('k h s h k k s h '.repeat(8)),
};

const TITLE = {
  bpm: 96,
  lead: seq(`C5 E5 G5 B5 A5 G5 E5 G5 | F5 A5 C6 A5 G5 E5 D5 E5 | C5 E5 G5 C6 B5 G5 A5 B5 | C6 - G5 - E5 - . . `),
  bass: seq(`C3 - - - G2 - - - | F2 - - - C3 - - - | A2 - - - E2 - - - | F2 - G2 - C3 - - -`),
  drums: seq('k . . . h . . . '.repeat(4)),
};

export const SONGS = {
  title: { ...TITLE, leadWave: 'triangle' },
  meadow: { ...OVERWORLD, leadWave: 'square' },
  forest: { ...OVERWORLD, bpm: 116, transpose: -5, leadWave: 'triangle' },
  desert: { ...OVERWORLD, bpm: 124, transpose: 2, leadWave: 'sawtooth' },
  castle: { ...BATTLE, bpm: 120, transpose: -3, leadWave: 'triangle', drums: seq('k . . . s . . . '.repeat(8)) },
  battle: { ...BATTLE, leadWave: 'square' },
  boss: { ...BATTLE, bpm: 184, transpose: -2, leadWave: 'sawtooth' },
};

class ChipAudio {
  constructor() {
    this.ctx = null;
    this.music = null;
    this.sfx = null;
    this.musicVol = 0.5;
    this.sfxVol = 0.7;
    this.current = null;
    this.timer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.music.connect(this.master);
      this.sfx.connect(this.master);
      this.setVolumes(this.musicVol, this.sfxVol);
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setVolumes(music, sfx) {
    this.musicVol = music;
    this.sfxVol = sfx;
    if (this.music) {
      this.music.gain.value = music;
      this.sfx.gain.value = sfx;
    }
  }

  tone(f, t, dur, wave, vol, dest, slideTo) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  drum(kind, t, dest) {
    if (kind === 'k') {
      this.tone(150, t, 0.12, 'sine', 0.9, dest, 40);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = kind === 'h' ? 'highpass' : 'bandpass';
    f.frequency.value = kind === 'h' ? 7000 : 1800;
    const g = this.ctx.createGain();
    const dur = kind === 'h' ? 0.04 : 0.12;
    g.gain.setValueAtTime(kind === 'h' ? 0.25 : 0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(name) {
    if (this.current === name) return;
    this.stop();
    this.current = name;
    if (!this.ctx || !SONGS[name]) return;
    const song = SONGS[name];
    const step = 60 / song.bpm / 2;
    const len = Math.max(song.lead.length, song.bass.length);
    let i = 0;
    let next = this.ctx.currentTime + 0.1;
    const durOf = (track, idx) => {
      let n = 1;
      while (track[(idx + n) % track.length] === '-' && n < 8) n++;
      return n * step;
    };
    const tick = () => {
      while (next < this.ctx.currentTime + 0.2) {
        const tr = song.transpose || 0;
        const l = song.lead[i % song.lead.length];
        const fl = freq(l, tr);
        if (fl) this.tone(fl, next, durOf(song.lead, i % song.lead.length) * 0.95, song.leadWave || 'square', 0.18, this.music);
        const b = song.bass[i % song.bass.length];
        const fb = freq(b, tr);
        if (fb) this.tone(fb, next, durOf(song.bass, i % song.bass.length) * 0.9, 'triangle', 0.35, this.music);
        const d = song.drums[i % song.drums.length];
        if (d && d !== '.') this.drum(d, next, this.music);
        next += step;
        i = (i + 1) % len;
      }
    };
    tick();
    this.timer = setInterval(tick, 50);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.current = null;
  }

  jingle(notes, step = 0.09, wave = 'square') {
    if (!this.ctx) return;
    let t = this.ctx.currentTime + 0.02;
    for (const n of notes) {
      const f = freq(n);
      if (f) this.tone(f, t, step * 1.6, wave, 0.25, this.sfx);
      t += step;
    }
  }

  sfxPlay(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    switch (name) {
      case 'select': this.tone(880, t, 0.05, 'square', 0.15, this.sfx); break;
      case 'confirm': this.jingle(['E6', 'B6'], 0.05); break;
      case 'correct': this.jingle(['C6', 'E6', 'G6'], 0.06); break;
      case 'wrong': this.tone(220, t, 0.3, 'sawtooth', 0.25, this.sfx, 90); break;
      case 'hit': this.drum('s', t, this.sfx); this.tone(300, t, 0.1, 'square', 0.2, this.sfx, 80); break;
      case 'crit': this.drum('s', t, this.sfx); this.jingle(['G6', 'C7'], 0.04, 'sawtooth'); break;
      case 'hurt': this.tone(160, t, 0.2, 'square', 0.3, this.sfx, 60); break;
      case 'heal': this.jingle(['C5', 'E5', 'G5', 'C6', 'E6'], 0.05, 'triangle'); break;
      case 'encounter': this.jingle(['C5', 'C6', 'C5', 'C6', 'G6'], 0.05); break;
      case 'victory': this.jingle(['C5', 'E5', 'G5', 'C6', '.', 'G5', 'C6', 'E6'], 0.1); break;
      case 'levelup': this.jingle(['C5', 'D5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'], 0.07); break;
      case 'defeat': this.jingle(['G4', 'F4', 'E4', 'D4', 'C4'], 0.15, 'triangle'); break;
      case 'gate': this.tone(100, t, 0.25, 'square', 0.2, this.sfx); break;
      case 'coin': this.jingle(['B5', 'E6'], 0.05); break;
    }
  }
}

export const audio = new ChipAudio();
