import { TRACKS, renderTrack, defaultTrackFor, MUSIC_RATE } from './music.js';
// Synthétiseur chiptune procédural + musique de fond (port de RetroAudioPlayer.kt).
// Aucun fichier audio : tout est généré à la volée, donc 0 octet à télécharger et 100 % hors-ligne.

const SAMPLE_RATE = 22050;
const PI = Math.PI;
const TAU = Math.PI * 2;
const MUTE_KEY = 'sebgame.muted';
const MUSIC_KEY = 'sebgame.music.v1';

const toInt16 = (v) => Math.max(-32767, Math.min(32767, Math.trunc(v)));
const rnd = Math.random;

// ---------------------------------------------------------------- générateurs (Int16 → Float32)
function genSquare(durationSec, f0, f1, duty = 0.5, decay = true) {
  const n = Math.trunc(SAMPLE_RATE * durationSec);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const freq = f0 + (f1 - f0) * progress;
    phase += (TAU * freq) / SAMPLE_RATE;
    if (phase > TAU) phase -= TAU;
    const raw = phase / TAU < duty ? 1 : -1;
    const volume = decay ? 1 - progress * 0.8 : 1;
    buf[i] = toInt16(raw * volume * 22000);
  }
  return buf;
}

const genJump = () => genSquare(0.16, 160, 580, 0.5, true);

function genCoin() {
  const n = Math.trunc(SAMPLE_RATE * 0.32);
  const buf = new Int16Array(n);
  const split = Math.trunc(SAMPLE_RATE * 0.08);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const freq = i < split ? 987.77 : 1318.51;
    phase += (TAU * freq) / SAMPLE_RATE;
    if (phase > TAU) phase -= TAU;
    const raw = phase / TAU < 0.5 ? 1 : -1;
    const volume = 1 - (i / n) * 0.7;
    buf[i] = toInt16(raw * volume * 24000);
  }
  return buf;
}

function genStomp() {
  const n = Math.trunc(SAMPLE_RATE * 0.12);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (440 - 320 * progress)) / SAMPLE_RATE;
    const raw = Math.sin(phase) > 0 ? 1 : -1;
    buf[i] = toInt16(raw * (1 - progress) * 26000);
  }
  return buf;
}

function genBump() {
  const n = Math.trunc(SAMPLE_RATE * 0.08);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (120 - 40 * progress)) / SAMPLE_RATE;
    const raw = phase % TAU < PI ? 1 : -1;
    buf[i] = toInt16(raw * (1 - progress) * 20000);
  }
  return buf;
}

/** Petit « whoup » doux quand un rayon tracteur attrape le joueur (volontairement discret). */
function genLift() {
  const n = Math.trunc(SAMPLE_RATE * 0.32);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const p = i / n;
    phase += (TAU * (260 + 380 * p)) / SAMPLE_RATE;
    const env = Math.sin(Math.PI * Math.min(1, p * 1.15)) ** 1.5;
    buf[i] = toInt16(Math.sin(phase) * env * 5200);
  }
  return buf;
}

function genHurt() {
  const n = Math.trunc(SAMPLE_RATE * 0.28);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (220 - 150 * progress)) / SAMPLE_RATE;
    const square = Math.sin(phase) > 0 ? 1 : -1;
    const noise = rnd() * 2 - 1;
    buf[i] = toInt16((square * 0.7 + noise * 0.3) * (1 - progress) * 24000);
  }
  return buf;
}

function genNotes(notes, noteDur, volStart, volDecay) {
  const per = Math.trunc(SAMPLE_RATE * noteDur);
  const buf = new Int16Array(per * notes.length);
  for (let nIdx = 0; nIdx < notes.length; nIdx++) {
    let phase = 0;
    for (let i = 0; i < per; i++) {
      phase += (TAU * notes[nIdx]) / SAMPLE_RATE;
      const raw = phase % TAU < PI ? 1 : -1;
      buf[nIdx * per + i] = toInt16(raw * (1 - (i / per) * volDecay) * volStart);
    }
  }
  return buf;
}

const genGameOver = () => genNotes([370, 311, 277, 220, 185], 0.16, 22000, 0.6);

function genVictory() {
  const notes = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
  const durs = [0.1, 0.1, 0.1, 0.12, 0.12, 0.14, 0.45];
  let total = 0;
  for (const d of durs) total += Math.trunc(SAMPLE_RATE * d);
  const buf = new Int16Array(total);
  let offset = 0;
  for (let nIdx = 0; nIdx < notes.length; nIdx++) {
    const ns = Math.trunc(SAMPLE_RATE * durs[nIdx]);
    let phase = 0;
    for (let i = 0; i < ns; i++) {
      phase += (TAU * notes[nIdx]) / SAMPLE_RATE;
      const raw = phase % TAU < PI ? 1 : -1;
      buf[offset + i] = toInt16(raw * (1 - (i / ns) * 0.4) * 22000);
    }
    offset += ns;
  }
  return buf;
}

function genOink() {
  const n = Math.trunc(SAMPLE_RATE * 0.22);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const freq = 520 + Math.sin(progress * PI) * 650;
    phase += (TAU * freq) / SAMPLE_RATE;
    const raw = phase % TAU < PI ? 1 : -1;
    const vibrato = 1 + 0.15 * Math.sin(progress * 24 * PI);
    buf[i] = toInt16(raw * (1 - progress * 0.7) * 22000 * vibrato);
  }
  return buf;
}

function genWarp() {
  const n = Math.trunc(SAMPLE_RATE * 0.32);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (480 - progress * 320)) / SAMPLE_RATE;
    const raw = phase % TAU < PI ? 1 : -1;
    buf[i] = toInt16(raw * (1 - progress * 0.5) * 23000);
  }
  return buf;
}

function genFlameWhoosh() {
  const n = Math.trunc(SAMPLE_RATE * 0.4);
  const buf = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const noise = rnd() * 2 - 1;
    const env = progress < 0.15 ? progress / 0.15 : Math.max(0, 1 - progress);
    buf[i] = toInt16(noise * env * 24000);
  }
  return buf;
}

function genBossHit() {
  const n = Math.trunc(SAMPLE_RATE * 0.25);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (160 - progress * 110)) / SAMPLE_RATE;
    const square = Math.sin(phase) > 0 ? 1 : -1;
    const noise = rnd() * 2 - 1;
    buf[i] = toInt16((square * 0.6 + noise * 0.4) * (1 - progress * 0.7) * 27000);
  }
  return buf;
}

const genBossDefeated = () => genNotes([261.63, 329.63, 392.0, 523.25, 659.25, 783.99], 0.09, 24000, 0.3);

function genFart() {
  const n = Math.trunc(SAMPLE_RATE * 0.28);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const baseFreq = 150 - 105 * (progress * progress);
    const flutter = 1 + 0.25 * Math.sin(progress * 48 * PI);
    const freq = Math.max(35, baseFreq * flutter);
    phase += (TAU * freq) / SAMPLE_RATE;
    const norm = (phase / TAU) % 1;
    const raw = norm < 0.65 ? 1 : -1;
    const noise = (rnd() * 2 - 1) * 0.25;
    buf[i] = toInt16((raw * 0.75 + noise) * (1 - progress * 0.65) * 24000);
  }
  return buf;
}

function genRage() {
  const n = Math.trunc(SAMPLE_RATE * 0.36);
  const buf = new Int16Array(n);
  let phase = 0;
  const steps = [587.33, 783.99, 987.77, 1174.66];
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const freq = steps[Math.trunc(progress * 16) % 4];
    phase += (TAU * freq) / SAMPLE_RATE;
    const raw = Math.sin(phase) > 0 ? 1 : -1;
    buf[i] = toInt16(raw * (1 - progress * 0.2) * 23000);
  }
  return buf;
}

function genDebris() {
  const n = Math.trunc(SAMPLE_RATE * 0.3);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (130 - 85 * progress)) / SAMPLE_RATE;
    const square = phase % TAU < PI ? 1 : -1;
    const noise = rnd() * 2 - 1;
    const env = (1 - progress) * (1 - progress * 0.5);
    buf[i] = toInt16((square * 0.45 + noise * 0.55) * env * 26000);
  }
  return buf;
}

function genPigSqueak() {
  const n = Math.trunc(SAMPLE_RATE * 0.24);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const freq = progress < 0.3
      ? 600 + (progress / 0.3) * 750
      : 1350 - ((progress - 0.3) / 0.7) * 450 + Math.sin(progress * 30 * PI) * 80;
    phase += (TAU * freq) / SAMPLE_RATE;
    const raw = Math.sin(phase) > 0 ? 1 : -1;
    buf[i] = toInt16(raw * (1 - progress * 0.5) * 24000);
  }
  return buf;
}

/** Boucle BGM chiptune : lead carré 25 % + basse + caisse claire. */
function genBgm() {
  const stepSec = 0.11;
  const melody = [
    659.25, 659.25, 0, 659.25, 0, 523.25, 659.25, 0,
    783.99, 0, 0, 0, 392.0, 0, 0, 0,
    523.25, 0, 0, 392.0, 0, 0, 329.63, 0,
    440.0, 0, 493.88, 466.16, 440.0, 392.0, 659.25, 783.99,
  ];
  const bass = [
    130.81, 0, 130.81, 0, 130.81, 0, 130.81, 0,
    196.0, 0, 196.0, 0, 98.0, 0, 98.0, 0,
    130.81, 0, 130.81, 0, 164.81, 0, 164.81, 0,
    174.61, 0, 174.61, 0, 196.0, 0, 196.0, 0,
  ];
  const steps = melody.length;
  const per = Math.trunc(SAMPLE_RATE * stepSec);
  const total = Math.trunc(SAMPLE_RATE * steps * stepSec);
  const buf = new Int16Array(total);
  let mPhase = 0;
  let bPhase = 0;

  for (let s = 0; s < steps; s++) {
    const mf = melody[s];
    const bf = bass[s];
    for (let i = 0; i < per; i++) {
      const idx = s * per + i;
      if (idx >= total) break;
      const progress = i / per;

      let lead = 0;
      if (mf > 0) {
        mPhase += (TAU * mf) / SAMPLE_RATE;
        lead = ((mPhase / TAU) % 1 < 0.25 ? 1 : -1) * (1 - progress * 0.3) * 6500;
      }
      let bs = 0;
      if (bf > 0) {
        bPhase += (TAU * bf) / SAMPLE_RATE;
        bs = ((bPhase / TAU) % 1 < 0.5 ? 1 : -1) * (1 - progress * 0.15) * 5500;
      }
      let noise = 0;
      if (s % 2 === 1 && progress < 0.4) noise = (rnd() * 2 - 1) * (1 - progress / 0.4) * 2200;

      buf[idx] = toInt16(lead + bs + noise);
    }
  }
  return buf;
}

function genHonk() {
  const n = Math.trunc(SAMPLE_RATE * 0.34);
  const buf = new Int16Array(n);
  let p1 = 0; let p2 = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    p1 += (TAU * 330) / SAMPLE_RATE;
    p2 += (TAU * 415) / SAMPLE_RATE;
    const env = progress < 0.05 ? progress / 0.05 : Math.max(0, 1 - Math.max(0, progress - 0.7) / 0.3);
    const raw = (Math.sin(p1) > 0 ? 1 : -1) * 0.5 + (Math.sin(p2) > 0 ? 1 : -1) * 0.5;
    buf[i] = toInt16(raw * env * 14000);
  }
  return buf;
}

function genCrash() {
  const n = Math.trunc(SAMPLE_RATE * 0.35);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const progress = i / n;
    phase += (TAU * (90 - 55 * progress)) / SAMPLE_RATE;
    const noise = (Math.random() * 2 - 1) * Math.pow(1 - progress, 2);
    buf[i] = toInt16((Math.sin(phase) * 0.6 + noise * 0.7) * (1 - progress) * 24000);
  }
  return buf;
}

function genMeow() {
  const n = Math.trunc(SAMPLE_RATE * 0.5);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const pr = i / n;
    const f = 420 + 520 * Math.sin(Math.PI * Math.min(1, pr * 1.15)) - 160 * pr + 18 * Math.sin(pr * 60);
    phase += (TAU * f) / SAMPLE_RATE;
    const env = Math.min(1, pr / 0.08) * Math.pow(1 - pr, 0.8);
    buf[i] = toInt16((Math.sin(phase) * 0.7 + Math.sin(phase * 2) * 0.25) * env * 16000);
  }
  return buf;
}

function genBark() {
  const n = Math.trunc(SAMPLE_RATE * 0.22);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const pr = i / n;
    phase += (TAU * (210 - 90 * pr)) / SAMPLE_RATE;
    const raw = (Math.sin(phase) > 0 ? 1 : -1) * 0.6 + (Math.random() * 2 - 1) * 0.4;
    buf[i] = toInt16(raw * Math.pow(1 - pr, 1.5) * 22000);
  }
  return buf;
}

function genSplash() {
  const n = Math.trunc(SAMPLE_RATE * 0.4);
  const buf = new Int16Array(n);
  let lp = 0;
  for (let i = 0; i < n; i++) {
    const pr = i / n;
    lp += ((Math.random() * 2 - 1) - lp) * (0.25 + 0.5 * pr);
    buf[i] = toInt16(lp * Math.pow(1 - pr, 1.6) * 26000);
  }
  return buf;
}


// ---- la tour : ascenseur (authentification, moteur qui monte, ding), rire du Concepteur, vitre brisée
function genElevator() {
  const n = Math.trunc(SAMPLE_RATE * 5.0);
  const buf = new Int16Array(n);
  let ph = 0; let ph2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE; let v = 0;
    if (t < 0.18 || (t > 0.30 && t < 0.48)) v += Math.sin(TAU * 1320 * t) * 0.5;               // deux bips : authentification
    else if (t > 0.70 && t < 1.25) { const e = 1 - (t - 0.70) / 0.55; v += (Math.sin(TAU * 880 * t) + Math.sin(TAU * 1320 * t)) * 0.28 * e; } // accès autorisé
    if (t > 1.4 && t < 4.3) {                                                                      // le moteur monte
      const u = (t - 1.4) / 2.9; const env = Math.min(1, u / 0.15, (1 - u) / 0.15);
      ph += (TAU * (70 + 60 * u)) / SAMPLE_RATE; ph2 += (TAU * (140 + 110 * u)) / SAMPLE_RATE;
      v += (Math.sin(ph) * 0.5 + (Math.sin(ph2) > 0 ? 0.12 : -0.12) + (rnd() * 2 - 1) * 0.05) * env * 0.6;
    }
    if (t > 4.35) { const e = Math.exp(-(t - 4.35) * 5); v += Math.sin(TAU * 1046.5 * t) * 0.5 * e + Math.sin(TAU * 1568 * t) * 0.2 * e; } // ding
    buf[i] = toInt16(v * 18000);
  }
  return buf;
}

function genLaugh() {
  const n = Math.trunc(SAMPLE_RATE * 1.1);
  const buf = new Int16Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE; const k = Math.floor(t / 0.2); const u = (t % 0.2) / 0.2;
    const on = k < 5 && u < 0.7;
    const f = 230 - k * 22 + Math.sin(t * 40) * 14;
    phase += (TAU * f) / SAMPLE_RATE;
    const raw = Math.sin(phase) + 0.45 * Math.sin(phase * 2) + 0.2 * (rnd() * 2 - 1);
    buf[i] = on ? toInt16(raw * (1 - u / 0.7 * 0.6) * 15000) : 0;
  }
  return buf;
}

function genGlass() {
  const n = Math.trunc(SAMPLE_RATE * 0.7);
  const buf = new Int16Array(n);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE; const noise = rnd() * 2 - 1;
    const hp = noise - prev * 0.9; prev = noise;                                                  // bruit aigu
    const env = t < 0.04 ? t / 0.04 : Math.exp(-(t - 0.04) * 7);
    const tinkle = (Math.sin(TAU * 3200 * t) + Math.sin(TAU * 4100 * t)) * 0.12 * Math.exp(-((t * 9) % 1) * 4) * (t > 0.1 ? 1 : 0);
    buf[i] = toInt16((hp * env * 0.9 + tinkle) * 19000);
  }
  return buf;
}

const GENERATORS = {
  jump: genJump, coin: genCoin, stomp: genStomp, bump: genBump, hurt: genHurt, gameOver: genGameOver,
  elevator: genElevator, laugh: genLaugh, glass: genGlass,
  victory: genVictory, oink: genOink, warp: genWarp, lift: genLift, flame: genFlameWhoosh, bossHit: genBossHit,
  bossDefeated: genBossDefeated, fart: genFart, rage: genRage, debris: genDebris, pigSqueak: genPigSqueak, honk: genHonk, crash: genCrash, meow: genMeow, bark: genBark, splash: genSplash,
};

// ---------------------------------------------------------------- lecteur
export class RetroAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.buffers = {};
    this.bgmBuffers = {};
    this.bgmSource = null;
    this.scene = 'prairie';
    this.musicChoice = {};
    try { this.musicChoice = JSON.parse(localStorage.getItem(MUSIC_KEY) || '{}') || {}; } catch { this.musicChoice = {}; }
    this.bgmWanted = false;
    this.isSpeechPriorityActive = false;
    this._muted = false;
    try { this._muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* stockage indisponible */ }
  }

  get isMuted() { return this._muted; }

  set isMuted(value) {
    this._muted = !!value;
    try { localStorage.setItem(MUTE_KEY, this._muted ? '1' : '0'); } catch { /* ignore */ }
    if (this._muted) this._stopBgmSource();
    else if (this.bgmWanted) this._startBgmSource();
  }

  /** À appeler dans un geste utilisateur (tap) : crée / réveille l'AudioContext. */
  unlock() {
    try {
      // iOS : joue même quand le commutateur silencieux est activé
      if (navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch { /* ignore */ }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
      } catch { return; }
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 1;
      this.bgmGain.connect(this.master);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    if (this.bgmWanted && !this.bgmSource) this._startBgmSource();
  }

  _buffer(name) {
    if (!this.ctx) return null;
    if (!this.buffers[name]) this.buffers[name] = this._toAudioBuffer(GENERATORS[name]());
    return this.buffers[name];
  }

  _toAudioBuffer(int16) {
    const ab = this.ctx.createBuffer(1, int16.length, SAMPLE_RATE);
    const ch = ab.getChannelData(0);
    for (let i = 0; i < int16.length; i++) ch[i] = int16[i] / 32768;
    return ab;
  }

  // --- musique de fond
  /** Morceau à jouer pour une scène (monde ou 'boss') : choix du joueur, sinon morceau par défaut du monde. */
  trackIdFor(scene) {
    const c = this.musicChoice[scene] ?? 'auto';
    if (c === 'off') return null;
    if (c !== 'auto' && c !== 'random' && TRACKS.some((t) => t.id === c)) return c;
    // Auto : au hasard parmi les morceaux du décor ; Aléatoire : parmi tous (hors combat de boss). Jamais le même deux fois de suite.
    let pool = c === 'random' && scene !== 'boss' ? TRACKS.filter((t) => t.world !== 'boss') : TRACKS.filter((t) => t.world === scene);
    if (!pool.length) pool = [TRACKS.find((t) => t.id === defaultTrackFor(scene))];
    const others = pool.filter((t) => t.id !== this._lastTrackId);
    const pick = (others.length ? others : pool)[Math.floor(Math.random() * (others.length || pool.length))];
    return pick.id;
  }

  setMusicChoice(scene, id) {
    this.musicChoice[scene] = id;
    try { localStorage.setItem(MUSIC_KEY, JSON.stringify(this.musicChoice)); } catch { /* ignore */ }
  }

  /** Change de scène musicale (monde, ou 'boss' à l'entrée de l'arène). */
  setScene(scene) {
    if (scene === this.scene && this.bgmSource) return;
    this.scene = scene;
    this.sceneTrackId = undefined; // nouveau tirage pour cette scène
    if (this.bgmWanted) { this._stopBgmSource(); if (!this._muted) this._startBgmSource(); }
  }

  /** Accélère la musique du monde (1 = normal, 1.25 = +25 %). Sans effet sur la musique du boss. */
  setTempo(mult) {
    this.tempo = Math.max(1, Math.min(1.3, mult || 1));
    if (!this.bgmSource || !this.ctx) return;
    try {
      const target = this.scene === 'boss' ? 1 : this.tempo;
      this.bgmSource.playbackRate.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    } catch { /* ignore */ }
  }

  startBgm() {
    this.bgmWanted = true;
    if (this._muted) return;
    this._startBgmSource();
  }

  stopBgm() {
    this.tempo = 1;
    this.bgmWanted = false;
    this._stopBgmSource();
  }

  _startBgmSource() {
    if (!this.ctx || this.bgmSource || this._muted) return;
    try {
      if (this.sceneTrackId === undefined) this.sceneTrackId = this.trackIdFor(this.scene);
      const id = this.sceneTrackId;
      if (!id) return;
      this._lastTrackId = id;
      if (!this.bgmBuffers[id]) {
        const def = TRACKS.find((t) => t.id === id);
        this.bgmBuffers[id] = this._toAudioBuffer(renderTrack(def));
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgmBuffers[id];
      src.loop = true;
      src.playbackRate.value = this.scene === 'boss' ? 1 : (this.tempo || 1); // la musique du boss ne change jamais de vitesse
      src.connect(this.bgmGain);
      src.start();
      this.bgmSource = src;
    } catch { /* ignore */ }
  }

  _stopBgmSource() {
    if (!this.bgmSource) return;
    try { this.bgmSource.stop(); } catch { /* ignore */ }
    try { this.bgmSource.disconnect(); } catch { /* ignore */ }
    this.bgmSource = null;
  }

  /** Bip de censure (secours si la voix est bloquée) : joué même pendant la priorité voix. */
  playBleep() {
    if (this._muted || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
      o.type = 'sine'; o.frequency.value = 1000;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.4, t + 0.02);
      g.gain.setValueAtTime(0.4, t + 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.95);
    } catch { /* ignore */ }
  }

  /** Écoute d'un morceau depuis les réglages (coupe la musique du jeu le temps de l'aperçu). */
  previewTrack(id) {
    this.stopPreview();
    if (!this.ctx || !id) return false;
    try {
      if (!this.bgmBuffers[id]) this.bgmBuffers[id] = this._toAudioBuffer(renderTrack(TRACKS.find((t) => t.id === id)));
      const src = this.ctx.createBufferSource();
      src.buffer = this.bgmBuffers[id];
      src.loop = true;
      src.connect(this.master);
      src.start();
      this._preview = src;
      return true;
    } catch { return false; }
  }

  stopPreview() {
    if (!this._preview) return;
    try { this._preview.stop(); } catch { /* ignore */ }
    try { this._preview.disconnect(); } catch { /* ignore */ }
    this._preview = null;
  }

  // Priorité absolue à la voix : musique coupée, effets supprimés
  pauseForSpeech() {
    this.isSpeechPriorityActive = true;
    this._rampBgm(0.005, 0.03);
  }

  resumeAfterSpeech() {
    this.isSpeechPriorityActive = false;
    this._rampBgm(1, 0.25);
  }

  // Fondu rapide du volume de la musique (évite les claquements d'un changement brutal)
  _rampBgm(target, timeConstant) {
    if (!this.bgmGain || !this.ctx) return;
    try {
      const g = this.bgmGain.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    } catch { this.bgmGain.gain.value = target; }
  }

  // Appelé quand l'onglet passe en arrière-plan / revient
  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  _play(name) {
    if (this._muted || this.isSpeechPriorityActive || !this.ctx) return;
    const buf = this._buffer(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.connect(this.master);
      src.start();
    } catch { /* ignore */ }
  }

  playJump() { this._play('jump'); }
  playCoin() { this._play('coin'); }
  playStomp() { this._play('stomp'); }
  playBump() { this._play('bump'); }
  playHurt() { this._play('hurt'); }
  playGameOver() { this._play('gameOver'); }
  playVictory() { this._play('victory'); }
  playOink() { this._play('oink'); }
  playWarp() { this._play('warp'); }
  playLift() { this._play('lift'); }
  playElevator() { this._play('elevator'); }
  playLaugh() { this._play('laugh'); }
  playGlass() { this._play('glass'); }
  playFlameWhoosh() { this._play('flame'); }
  playBossHit() { this._play('bossHit'); }
  playBossDefeated() { this._play('bossDefeated'); }
  playFartSound() { this._play('fart'); }
  playRageSound() { this._play('rage'); }
  playDebrisSound() { this._play('debris'); }
  playPigSqueak() { this._play('pigSqueak'); }
  playHonk() { this._play('honk'); }
  playCrash() { this._play('crash'); }
  playMeow() { this._play('meow'); }
  playBark() { this._play('bark'); }
  playSplash() { this._play('splash'); }
}
