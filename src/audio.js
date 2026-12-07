// Lo-fi music engine on the Web Audio API: chord progressions with soft keys, pads, round bass,
// swung drums and tape echo. Melodies are composed from each song's chords with a
// fixed seed, so every song is always the same tune, but changes from section to section.
import { mulberry32 } from './util.js';

const NOTE_IDX = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
const midiOf = (note) => { const m = /^([A-G]#?)(-?\d)$/.exec(note); return m ? 12 * (Number(m[2]) + 1) + NOTE_IDX[m[1]] : null; };
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
function freq(note, transpose = 0) { const m = midiOf(note); return m == null ? null : hz(m + transpose); }

const QUAL = {
  maj7: [0, 4, 7, 11], maj9: [0, 4, 7, 11, 14], m7: [0, 3, 7, 10], m9: [0, 3, 7, 10, 14], 7: [0, 4, 7, 10], 9: [0, 4, 7, 10, 14],
  '7sus': [0, 5, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], m: [0, 3, 7], M: [0, 4, 7], add9: [0, 4, 7, 14], dim: [0, 3, 6, 9],
};
const SCALES = { majpent: [0, 2, 4, 7, 9], minpent: [0, 3, 5, 7, 10], major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygdom: [0, 1, 4, 5, 7, 8, 10], harmmin: [0, 2, 3, 5, 7, 8, 11] };
const pat = (str) => str.replace(/\s+/g, '').split('');

/**
 * Songs. prog: one chord per bar. Sections play the progression `reps` times each with a different arrangement
 * (p=pad k=keys b=bass d=drums l=lead A/B melody). keys: arp | comp | kalimba | arp16. bassStyle: lofi | walk | drive | pedal.
 */
export const SONGS = {
  title: { bpm: 72, swing: 0.6, key: 'C', scale: 'majpent', prog: [['F2', 'maj9'], ['E2', 'm7'], ['D2', 'm9'], ['C2', 'add9']],
    keys: 'arp', lead: 'bell', density: 0.32, bassStyle: 'pedal', crackle: 0.5, cutoff: 3800,
    drums: { k: 'x.........x.....', s: '....o.......o...', h: '..x...x...x...x.' },
    sections: [['pk', 1], ['pkb', 1], ['pkbdlA', 2], ['pkbdlB', 1], ['pkl A', 1]] },
  meadow: { bpm: 84, swing: 0.6, key: 'C', scale: 'majpent', prog: [['C3', 'maj7'], ['A2', 'm7'], ['D3', 'm9'], ['G2', '7sus']],
    keys: 'comp', lead: 'soft', density: 0.5, bassStyle: 'lofi', crackle: 0.35, cutoff: 5200,
    drums: { k: 'x.....x...x.....', s: '....x.......x..o', h: 'x.x.x.x.x.x.x.xx' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkb', 1], ['pkbdlA', 1]] },
  forest: { bpm: 76, swing: 0.62, key: 'A', scale: 'minpent', prog: [['A2', 'm9'], ['F2', 'maj7'], ['C3', 'maj7'], ['G2', '6']],
    keys: 'kalimba', lead: 'flute', density: 0.38, bassStyle: 'lofi', crackle: 0.4, cutoff: 4200,
    drums: { k: 'x.......x.x.....', s: '........r.......', h: '..x...x...x..xx.' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 1], ['pkl B', 1]] },
  desert: { bpm: 90, swing: 0.56, key: 'D', scale: 'phrygdom', prog: [['D3', 'm'], ['C3', 'M'], ['A#2', 'maj7'], ['A2', '7']],
    keys: 'arp', lead: 'pluck', density: 0.55, bassStyle: 'walk', crackle: 0.25, cutoff: 5000,
    drums: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pbdlB', 1], ['pkbdlB', 1], ['pkbd', 1]] },
  castle: { bpm: 68, swing: 0.55, key: 'C', scale: 'minor', prog: [['C3', 'm9'], ['G#2', 'maj7'], ['F2', 'm9'], ['G2', '7']],
    keys: 'comp', lead: 'bell', density: 0.3, bassStyle: 'pedal', crackle: 0.3, cutoff: 3200,
    drums: { k: 'x...............', s: '........x.......', h: '....x.......x...' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 1]] },
  // Act II
  coast: { bpm: 92, swing: 0.58, key: 'F', scale: 'major', prog: [['F2', 'maj9'], ['D2', 'm7'], ['A#2', 'maj7'], ['C3', '7sus']],
    keys: 'kalimba', lead: 'soft', density: 0.5, bassStyle: 'walk', cutoff: 5600,
    drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.xxx.x.x.xxx.x.' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkbd', 1]] },
  frost: { bpm: 70, swing: 0.6, key: 'E', scale: 'dorian', prog: [['E2', 'm9'], ['C3', 'maj7'], ['G2', 'maj7'], ['D3', '6']],
    keys: 'arp', lead: 'bell', density: 0.34, bassStyle: 'pedal', cutoff: 3600,
    drums: { k: 'x.......x.......', s: '........x.......', h: '..x...x...x...x.' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 1], ['pkl B', 1]] },
  ember: { bpm: 96, swing: 0.54, key: 'E', scale: 'phrygdom', prog: [['E2', 'm'], ['F2', 'M'], ['D2', 'm7'], ['E2', '7']],
    keys: 'comp', lead: 'pluck', density: 0.56, bassStyle: 'drive', cutoff: 4800,
    drums: { k: 'x..x..x.x..x....', s: '....x.......x..o', h: 'x.x.x.x.x.x.x.x.' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pbd', 1]] },
  astral: { bpm: 74, swing: 0.6, key: 'B', scale: 'major', prog: [['B2', 'maj9'], ['G#2', 'm9'], ['E2', 'maj7'], ['F#2', '7sus']],
    keys: 'arp', lead: 'bell', density: 0.4, bassStyle: 'lofi', cutoff: 4600,
    drums: { k: 'x.........x.....', s: '....o.......x...', h: 'x...x.x.x...x.x.' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkl A', 1]] },
  // Act III: Cipher City (synthier, more driving)
  neon: { bpm: 104, swing: 0.5, key: 'F#', scale: 'minor', prog: [['F#2', 'm9'], ['D2', 'maj7'], ['A2', 'maj7'], ['E2', '6']],
    keys: 'arp16', lead: 'saw', density: 0.5, bassStyle: 'drive', cutoff: 5200,
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' },
    sections: [['pkb', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkbd', 1]] },
  server: { bpm: 86, swing: 0.52, key: 'C#', scale: 'dorian', prog: [['C#2', 'm9'], ['A1', 'maj7'], ['B1', '6'], ['G#1', '7sus']],
    keys: 'arp', lead: 'pluck', density: 0.42, bassStyle: 'pedal', cutoff: 3400,
    drums: { k: 'x.......x.x.....', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 1], ['pkbd', 1]] },
  skyline: { bpm: 96, swing: 0.58, key: 'E', scale: 'major', prog: [['E2', 'maj9'], ['C#2', 'm9'], ['A2', 'maj7'], ['B2', '7sus']],
    keys: 'comp', lead: 'bell', density: 0.48, bassStyle: 'walk', cutoff: 5600,
    drums: { k: 'x.....x...x.....', s: '....x.......x..o', h: 'x.x.x.x.x.x.x.x.' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkb', 1]] },
  mainframe: { bpm: 112, swing: 0.5, key: 'D', scale: 'harmmin', prog: [['D2', 'm'], ['A#1', 'maj7'], ['G1', 'm9'], ['A1', '7']],
    keys: 'arp16', lead: 'saw', density: 0.56, bassStyle: 'drive', cutoff: 4600,
    drums: { k: 'x..x..x...x..x..', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
    sections: [['pk', 1], ['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pbd', 1]] },
  battle: { bpm: 140, swing: 0.5, key: 'A', scale: 'minor', prog: [['A2', 'm7'], ['F2', 'maj7'], ['G2', '6'], ['E2', '7']],
    keys: 'arp16', lead: 'saw', density: 0.66, bassStyle: 'drive', cutoff: 8000, intense: true,
    drums: { k: 'x...x...x...x.x.', s: '....x..o....x..o', h: 'xxx.xxx.xxx.xxxx' },
    sections: [['kbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pkbd', 1], ['pkbdlA', 1]] },
  boss: { bpm: 136, swing: 0.52, key: 'D', scale: 'harmmin', prog: [['D2', 'm'], ['A#1', 'maj7'], ['C2', 'M'], ['A1', '7']],
    keys: 'arp16', lead: 'saw', density: 0.7, bassStyle: 'drive', cutoff: 7500, intense: true,
    drums: { k: 'x..xx.x.x..x..x.', s: '....x..o....x.oo', h: 'xxxxxxxxxxxxxxxx' },
    sections: [['pkbd', 1], ['pkbdlA', 2], ['pkbdlB', 2], ['pbd', 1]] },
};

// rhythm templates for the melody (16 steps per bar; 1 = a new note)
const RHYTHMS = [
  '1000001000100000', '1000100010000000', '0010001000101000', '1000000010000000', '1010001000000000',
  '0000100010100000', '1000001000001000', '0010000010000000', '1001000010000000',
].map((r) => r.split('').map(Number));
const CADENCE = '1000000000000000'.split('').map(Number);

/** Compose a melody for one pass of the progression: motif, answer, motif again over new chords, cadence. */
function compose(song, seed) {
  const rng = mulberry32(seed);
  const root = NOTE_IDX[song.key];
  const sc = SCALES[song.scale];
  const pool = [];
  for (let m = 60; m <= 86; m++) if (sc.includes((m - root + 120) % 12)) pool.push(m);
  const bars = song.prog.length, out = [];
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];
  const thin = (r) => r.map((v) => (v && rng() < 0.5 + song.density * 0.6 ? 1 : 0));
  const motif = thin(pick(RHYTHMS)), answer = thin(pick(RHYTHMS));
  let prev = pool[Math.floor(pool.length / 2)];
  let shape = null;
  for (let b = 0; b < bars; b++) {
    const [cr, q] = song.prog[b];
    const chordPcs = QUAL[q].map((i) => (midiOf(cr) + i) % 12);
    const rhythm = b === bars - 1 ? CADENCE : b % 2 === 0 ? motif : answer;
    const steps = [];
    let k = 0;
    for (let st = 0; st < 16; st++) {
      if (!rhythm[st]) continue;
      let note;
      if (b === 2 && shape && shape[k] != null) {
        // bar 3 echoes bar 1's contour, moved onto the new chord
        const idx = Math.max(0, Math.min(pool.length - 1, pool.indexOf(nearest(pool, prev)) + shape[k]));
        note = pool[idx];
      } else {
        const strong = st % 4 === 0;
        const cands = pool.filter((m) => Math.abs(m - prev) <= (strong ? 7 : 4) && (!strong || chordPcs.includes(m % 12)));
        note = cands.length ? pick(cands) : nearest(pool, prev);
        if (b === bars - 1) note = nearest(pool.filter((m) => m % 12 === chordPcs[0] || m % 12 === chordPcs[2]), prev);
      }
      if (b === 0) (shape ||= []).push(pool.indexOf(note) - pool.indexOf(nearest(pool, prev)));
      steps.push([st, note]);
      prev = note; k++;
    }
    // each note lasts until the next one (or a beat and a half at most)
    out.push(steps.map(([st, n], i) => [st, n, Math.min(((steps[i + 1]?.[0] ?? 16) - st), 6)]));
  }
  return out;
}
const nearest = (pool, m) => pool.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), pool[0]);

/** Close voicing of a chord around middle C so the pad and keys move smoothly from chord to chord. */
function voicing(rootNote, q, lo = 55) {
  const r = midiOf(rootNote);
  return QUAL[q].map((i) => { let m = r + i; while (m < lo) m += 12; while (m >= lo + 14) m -= 12; return m; }).sort((a, b) => a - b);
}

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
      // a gentle limiter so stacked notes never clip into crunchy static
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -10; this.limiter.knee.value = 8; this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
      this.master.connect(this.limiter); this.limiter.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.sfx = this.ctx.createGain();
      this.music.connect(this.master);
      this.sfx.connect(this.master);
      this.setVolumes(this.musicVol, this.sfxVol);
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.current) { const n = this.current; this.current = null; this.play(n); }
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

  // ------------------------------------------------------------------ instruments
  env(t, a, peak, d, dest) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setTargetAtTime(0.0001, t + a, d / 3);
    g.connect(dest);
    return g;
  }
  /** Electric-piano tine: sine carrier with a decaying FM bell on top. */
  epiano(m, t, dur, vol, dest) {
    const f = hz(m), c = this.ctx;
    const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain();
    car.frequency.value = f; mod.frequency.value = f * 2;
    mg.gain.setValueAtTime(f * 1.4, t); mg.gain.setTargetAtTime(0, t, 0.12);
    mod.connect(mg); mg.connect(car.frequency);
    const g = this.env(t, 0.006, vol, dur + 0.5, dest);
    car.connect(g);
    for (const o of [car, mod]) { o.start(t); o.stop(t + 0.006 + (dur + 0.5) * 2.6 + 0.3); }
  }
  pad(ms, t, dur, vol, dest) {
    const c = this.ctx, lp = c.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.4;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + Math.min(0.6, dur / 3));
    g.gain.setValueAtTime(vol, t + dur - 0.05); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
    lp.connect(g); g.connect(dest);
    for (const m of ms) for (const det of [-7, 7]) {
      const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(m); o.detune.value = det;
      o.connect(lp); o.start(t); o.stop(t + dur + 0.7);
    }
  }
  bassNote(m, t, dur, vol, dest, punch = false) {
    const c = this.ctx, o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter();
    o.type = 'sine'; o2.type = 'triangle'; o.frequency.value = hz(m); o2.frequency.value = hz(m);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(punch ? 900 : 500, t); lp.frequency.setTargetAtTime(280, t, 0.1);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.setTargetAtTime(vol * 0.6, t + 0.05, 0.2); g.gain.setTargetAtTime(0.0001, t + dur, 0.05);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(dest);
    for (const x of [o, o2]) { x.start(t); x.stop(t + dur + 0.3); }
  }
  leadNote(kind, m, t, dur, vol, dest) {
    const c = this.ctx, f = hz(m);
    if (kind === 'bell') { this.epiano(m + 12, t, dur, vol * 0.8, dest); return; }
    const o = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain();
    o.type = { soft: 'triangle', flute: 'sine', pluck: 'triangle', saw: 'sawtooth' }[kind] || 'triangle';
    o.frequency.value = f;
    lp.type = 'lowpass';
    if (kind === 'pluck' || kind === 'saw') { lp.frequency.setValueAtTime(kind === 'saw' ? 2600 : 3200, t); lp.frequency.setTargetAtTime(700, t, 0.12); lp.Q.value = 2; }
    else lp.frequency.value = 2400;
    // gentle vibrato that fades in on held notes
    if (kind === 'soft' || kind === 'flute') {
      const lfo = c.createOscillator(), lg = c.createGain();
      lfo.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(dur, 0.5));
      lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + dur + 0.4);
    }
    const atk = kind === 'flute' ? 0.06 : 0.01;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + atk);
    if (kind === 'pluck' || kind === 'saw') g.gain.setTargetAtTime(0.0001, t + atk, 0.18);
    else { g.gain.setTargetAtTime(vol * 0.7, t + atk, 0.2); g.gain.setTargetAtTime(0.0001, t + dur, 0.08); }
    o.connect(lp); lp.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.6);
  }
  kick(t, vol, dest) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.35);
  }
  noiseHit(t, vol, dur, type, f, q, dest) {
    const c = this.ctx, src = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
    src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
    fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(dest);
    src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
  }
  snare(t, vol, dest, rim = false) {
    if (rim) { this.tone(820, t, 0.04, 'triangle', vol * 0.5, dest); return; }
    this.noiseHit(t, vol, 0.2, 'bandpass', 1700, 0.7, dest);
    this.tone(190, t, 0.09, 'triangle', vol * 0.5, dest);
  }
  hat(t, vol, dest) { this.noiseHit(t, vol, 0.035, 'highpass', 7500, 0.5, dest); }
  crackle(t, dur, amount, dest) {
    const n = Math.floor(amount * 7 * Math.random());
    for (let i = 0; i < n; i++) this.noiseHit(t + Math.random() * dur, 0.03 + Math.random() * 0.05, 0.006, 'highpass', 3000, 0.4, dest);
  }

  // drum() is still used by sound effects
  drum(kind, t, dest) {
    if (kind === 'k') return this.kick(t, 0.9, dest);
    if (kind === 'h') return this.hat(t, 0.25, dest);
    return this.snare(t, 0.5, dest);
  }

  play(name) {
    if (this.current === name) return;
    this.stop();
    this.current = name;
    if (!this.ctx || !SONGS[name]) return;
    const song = SONGS[name], c = this.ctx;
    // per-song bus: warm low-pass, then a tape-style echo send; faded out when the song changes
    const bus = c.createGain(), warm = c.createBiquadFilter(), out = c.createGain();
    warm.type = 'lowpass'; warm.frequency.value = song.cutoff || 5000; warm.Q.value = 0.3;
    bus.connect(warm); warm.connect(out); out.connect(this.music);
    const echo = c.createDelay(1.5), fb = c.createGain(), wet = c.createGain(), etone = c.createBiquadFilter();
    const beat = 60 / song.bpm;
    echo.delayTime.value = beat * 0.75; fb.gain.value = 0.32; wet.gain.value = 0.22;
    etone.type = 'lowpass'; etone.frequency.value = 2200;
    const send = c.createGain(); send.connect(echo); echo.connect(etone); etone.connect(fb); fb.connect(echo); etone.connect(wet); wet.connect(out);
    out.gain.setValueAtTime(0.0001, c.currentTime); out.gain.linearRampToValueAtTime(1, c.currentTime + 1.2);
    this.bus = { out, nodes: [bus, warm, out, echo, fb, wet, etone, send] };

    // arrangement: expand sections into a list of bars
    const melodies = { A: compose(song, 1000 + name.length * 77), B: compose(song, 2000 + name.length * 131) };
    const bars = [];
    for (const [arr, reps] of song.sections) for (let r = 0; r < reps; r++) song.prog.forEach((ch, bi) => bars.push({ ch, bi, arr, mel: /lA/.test(arr) ? 'A' : /lB/.test(arr) ? 'B' : /l ?A/.test(arr) ? 'A' : /l ?B/.test(arr) ? 'B' : null, lead: arr.includes('l'), rep: r }));
    const s16 = beat / 4;
    const dk = pat(song.drums.k), ds = pat(song.drums.s), dh = pat(song.drums.h);
    let barIdx = 0, step = 0, next = c.currentTime + 0.15;
    const tick = () => {
      while (next < c.currentTime + 0.25) {
        const bar = bars[barIdx], [cr, q] = bar.ch, arr = bar.arr;
        const t = next + (step % 2 === 1 ? (song.swing - 0.5) * 2 * s16 : 0); // swing the off-16ths
        const v = voicing(cr, q);
        const vel = () => 0.85 + Math.random() * 0.3;
        if (step === 0) {
          if (arr.includes('p')) this.pad(v, t, beat * 4, 0.045, bus);
        }
        // keys
        if (arr.includes('k')) {
          const K = song.keys;
          if (K === 'comp' && (step === 0 || step === 6 || step === 10)) v.forEach((m, i) => this.epiano(m, t + i * 0.012, step === 0 ? beat * 1.5 : beat * 0.7, 0.05 * vel(), bus));
          if (K === 'arp' && step % 2 === 0) { const up = [...v, v[1] + 12, v[2] + 12]; this.epiano(up[(step / 2) % up.length], t, beat, 0.06 * vel(), send), this.epiano(up[(step / 2) % up.length], t, beat, 0.06 * vel(), bus); }
          if (K === 'arp16') { const up = [v[0], v[1], v[2], v[3] ?? v[0] + 12, v[0] + 12, v[3] ?? v[1] + 12, v[2], v[1]]; this.leadNote('pluck', up[step % 8], t, s16 * 1.5, 0.035, bus); }
          if (K === 'kalimba' && step % 2 === 0 && Math.random() < 0.55) { const m = v[Math.floor(Math.random() * v.length)] + 12; this.epiano(m, t, beat * 0.6, 0.05 * vel(), bus); this.epiano(m, t, beat * 0.6, 0.04, send); }
        }
        // bass
        if (arr.includes('b')) {
          const r = midiOf(cr) - (midiOf(cr) >= 48 ? 12 : 0), fifth = r + 7;
          const B = song.bassStyle;
          if (B === 'lofi') { if (step === 0) this.bassNote(r, t, beat * 1.4, 0.32, bus); if (step === 10) this.bassNote(fifth, t, beat * 0.5, 0.24, bus); if (step === 14) this.bassNote(r + 12, t, beat * 0.4, 0.18, bus); }
          if (B === 'pedal' && step === 0) this.bassNote(r, t, beat * 3.8, 0.3, bus);
          if (B === 'walk' && step % 4 === 0) this.bassNote([r, r + 3 + (q.startsWith('m') ? 0 : 1), fifth, r + 10][step / 4], t, beat * 0.9, 0.28, bus);
          if (B === 'drive' && step % 2 === 0) this.bassNote(step % 8 === 6 ? r + 12 : r, t, s16 * 1.6, 0.26, bus, true);
        }
        // battle intensity: power stabs, a crash on every new phrase, snare rolls into the next one
        if (song.intense && arr.includes('d')) {
          if (step === 0 && bar.bi === 0) this.noiseHit(t, 0.16, 1.1, 'highpass', 5000, 0.3, bus);
          if ([0, 3, 6, 10].includes(step)) v.slice(0, 3).forEach((m) => this.leadNote('saw', m + 12, t, s16 * 1.2, 0.02, bus));
          if (bar.bi === song.prog.length - 1 && step >= 12) this.snare(t, 0.12 + (step - 12) * 0.05, bus);
        }
        // drums
        if (arr.includes('d')) {
          if (dk[step] === 'x') this.kick(t, 0.75 * vel(), bus);
          if (ds[step] === 'x') this.snare(t, 0.28 * vel(), bus);
          if (ds[step] === 'o') this.snare(t, 0.12, bus);
          if (ds[step] === 'r') this.snare(t, 0.25, bus, true);
          if (dh[step] === 'x') this.hat(t, (step % 4 === 2 ? 0.12 : 0.07) * vel(), bus);
        }
        // melody
        if (bar.lead && bar.mel) {
          const ev = melodies[bar.mel][bar.bi].find((e) => e[0] === step);
          if (ev) {
            const oct = bar.rep % 2 === 1 && song.lead !== 'bell' ? 12 : 0; // second time round, up an octave
            this.leadNote(song.lead, ev[1] + oct - (song.lead === 'saw' || song.lead === 'pluck' ? 0 : 0), t, ev[2] * s16 * 0.95, song.lead === 'saw' ? 0.06 : 0.09, bus);
            this.leadNote(song.lead, ev[1] + oct, t, ev[2] * s16 * 0.9, 0.035, send);
          }
        }
        next += s16;
        step = (step + 1) % 16;
        if (step === 0) barIdx = (barIdx + 1) % bars.length;
      }
    };
    tick();
    this.timer = setInterval(tick, 50);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.current = null;
    if (this.bus && this.ctx) {
      const { out, nodes } = this.bus, t = this.ctx.currentTime;
      out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0.0001, t + 0.5);
      setTimeout(() => nodes.forEach((n) => { try { n.disconnect(); } catch {} }), 1500);
      this.bus = null;
    }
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

  /** StudyQuest's own victory fanfare: a bright brass-style tune with harmony, bass and a drum roll finish. */
  /** Use a sound file the player picked (an ArrayBuffer) for victories, or null for the built-in fanfare. */
  async setCustomVictory(data) {
    this.customVictory = null;
    if (!data) return null;
    if (!this.ctx) { this.pendingVictory = data; return null; }
    this.customVictory = await this.ctx.decodeAudioData(data.slice(0));
    return this.customVictory;
  }

  fanfare() {
    if (!this.ctx) return;
    if (!this.customVictory && this.pendingVictory) { const d = this.pendingVictory; this.pendingVictory = null; this.setCustomVictory(d).then(() => this.fanfare()).catch(() => {}); return; }
    if (this.customVictory) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.customVictory;
      src.connect(this.sfx);
      src.start();
      src.stop(this.ctx.currentTime + Math.min(this.customVictory.duration, 15));
      return;
    }
    const u = 0.13, t0 = this.ctx.currentTime + 0.03;
    const play = (line, wave, vol, transpose = 0) => {
      let t = t0;
      for (const [n, len] of line) {
        const f = freq(n, transpose);
        if (f) this.tone(f, t, len * u * 0.92, wave, vol, this.sfx);
        t += len * u;
      }
    };
    // melody: a leap up, a little turn, and a big held finish
    play([['G4', 1], ['D5', 1], ['G5', 2], ['F#5', 1], ['G5', 1], ['A5', 2], ['B5', 1], ['A5', 1], ['G5', 1], ['A5', 1], ['D6', 3], ['.', 1], ['B5', 1], ['C6', 1], ['D6', 6]], 'square', 0.16);
    play([['.', 2], ['B4', 2], ['D5', 2], ['F#5', 2], ['G5', 2], ['F#5', 2], ['.', 2], ['G5', 2], ['A5', 2], ['B5', 6]], 'triangle', 0.14);
    play([['G3', 2], ['G3', 2], ['D3', 2], ['D3', 2], ['E3', 2], ['C3', 2], ['D3', 2], ['D3', 2], ['D3', 2], ['G2', 6]], 'triangle', 0.22);
    for (let i = 0; i < 8; i++) this.drum(i < 6 ? 'h' : 's', t0 + i * 2 * u, this.sfx);
    for (let i = 0; i < 6; i++) this.drum('s', t0 + 16 * u + i * u * 0.33, this.sfx);
    this.drum('k', t0 + 18 * u, this.sfx);
  }

  sfxPlay(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    switch (name) {
      case 'select': this.tone(880, t, 0.06, 'triangle', 0.18, this.sfx); break;
      case 'confirm': this.jingle(['E6', 'B6'], 0.05); break;
      case 'correct': this.jingle(['C6', 'E6', 'G6'], 0.06); break;
      case 'wrong': this.tone(260, t, 0.3, 'triangle', 0.3, this.sfx, 120); break;
      case 'hit': this.drum('s', t, this.sfx); this.tone(300, t, 0.1, 'square', 0.2, this.sfx, 80); break;
      case 'crit': this.drum('s', t, this.sfx); this.jingle(['G6', 'C7'], 0.04, 'sawtooth'); break;
      case 'hurt': this.tone(160, t, 0.2, 'square', 0.3, this.sfx, 60); break;
      case 'heal': this.jingle(['C5', 'E5', 'G5', 'C6', 'E6'], 0.05, 'triangle'); break;
      case 'encounter': this.jingle(['C5', 'C6', 'C5', 'C6', 'G6'], 0.05); break;
      case 'fanfare': this.fanfare(); break;
      case 'victory': this.jingle(['C5', 'E5', 'G5', 'C6', '.', 'G5', 'C6', 'E6'], 0.1); break;
      case 'levelup': this.jingle(['C5', 'D5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'], 0.07); break;
      case 'defeat': this.jingle(['G4', 'F4', 'E4', 'D4', 'C4'], 0.15, 'triangle'); break;
      case 'gate': this.tone(100, t, 0.25, 'square', 0.2, this.sfx); break;
      case 'draw': this.noiseHit(t, 0.18, 0.16, 'highpass', 4500, 0.6, this.sfx); this.tone(1400, t + 0.02, 0.09, 'triangle', 0.08, this.sfx, 2600); break;
      case 'sheathe': this.tone(2100, t, 0.05, 'triangle', 0.12, this.sfx); this.tone(3100, t + 0.04, 0.12, 'sine', 0.08, this.sfx); break;
      case 'shot': this.noiseHit(t, 0.35, 0.07, 'bandpass', 2400, 1.2, this.sfx); this.tone(520, t, 0.06, 'square', 0.12, this.sfx, 180); break;
      case 'bow': this.tone(180, t, 0.12, 'triangle', 0.25, this.sfx, 90); this.noiseHit(t + 0.02, 0.12, 0.15, 'highpass', 3000, 0.5, this.sfx); break;
      case 'coin': this.jingle(['B5', 'E6'], 0.05); break;
    }
  }
}

export const audio = new ChipAudio();
