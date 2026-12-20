// Bibliothèque de musiques de fond : 15 morceaux générés par synthèse (aucun fichier audio).
// Chaque morceau : tempo, gamme, accords, instrument lead, basse, batterie. Tirage de mélodie déterministe (graine).

export const MUSIC_RATE = 22050;
const TAU = Math.PI * 2;
const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  mixo: [0, 2, 4, 5, 7, 9, 10],
  phryg: [0, 1, 3, 5, 7, 8, 10],
  penta: [0, 2, 4, 7, 9, 12, 14],
  bluesy: [0, 3, 5, 6, 7, 10, 12],
};

/** world : monde auquel le morceau est associé par défaut ('boss' = combat). */
export const TRACKS = [
  { id: 'prairie-arcade', name: 'Prairie arcade', style: 'Chiptune joyeux', world: 'prairie', bpm: 136, root: 60, mode: 'major', prog: [0, 5, 7, 0], lead: 'pulse25', bass: 'octave', drums: 'rock', arp: 0, seed: 11 },
  { id: 'trot-ferme', name: 'Trot de la ferme', style: 'Polka de campagne', world: 'prairie', bpm: 150, root: 62, mode: 'mixo', prog: [0, 7, 0, 7], lead: 'tri', bass: 'oompah', drums: 'polka', arp: 0, seed: 23 },
  { id: 'neon-nuit', name: 'Néon de nuit', style: 'Rave synthwave', world: 'nuit', bpm: 126, root: 57, mode: 'minor', prog: [0, 8, 3, 10], lead: 'saw', bass: 'drive', drums: 'four', arp: 1, seed: 31 },
  { id: 'comte-funk', name: 'Le comte est funky', style: 'Funk sombre', world: 'nuit', bpm: 100, root: 52, mode: 'dorian', prog: [0, 0, 5, 7], lead: 'pulse50', bass: 'funk', drums: 'funk', arp: 0, seed: 37 },
  { id: 'bitume-funk', name: 'Bitume funk', style: 'Funk de rue', world: 'rue', bpm: 112, root: 55, mode: 'mixo', prog: [0, 5, 0, 7], lead: 'pulse25', bass: 'funk', drums: 'funk', arp: 0, seed: 41 },
  { id: 'klaxon-swing', name: 'Klaxon swing', style: 'Jazz-swing', world: 'rue', bpm: 128, root: 58, mode: 'bluesy', prog: [0, 5, 0, 7], lead: 'tri', bass: 'walk', drums: 'swing', arp: 0, seed: 43, swing: 0.28 },
  { id: 'salon-lofi', name: 'Salon lo-fi', style: 'Lo-fi tranquille', world: 'maison', bpm: 80, root: 57, mode: 'dorian', prog: [0, 5, 3, 7], lead: 'sine', bass: 'sustain', drums: 'lofi', arp: 1, seed: 53 },
  { id: 'chat-bossa', name: 'Chat sur le canapé', style: 'Bossa nova', world: 'maison', bpm: 120, root: 60, mode: 'major', prog: [0, 9, 2, 7], lead: 'sine', bass: 'bossa', drums: 'bossa', arp: 0, seed: 59 },
  { id: 'reggae-coquillage', name: 'Reggae coquillage', style: 'Reggae plage', world: 'plage', bpm: 92, root: 55, mode: 'major', prog: [0, 0, 5, 7], lead: 'pulse50', bass: 'reggae', drums: 'reggae', arp: 0, seed: 61 },
  { id: 'surf-rock', name: 'Surf sur le sable', style: 'Surf rock', world: 'plage', bpm: 152, root: 52, mode: 'minor', prog: [0, 0, 8, 7], lead: 'saw', bass: 'drive', drums: 'rock', arp: 0, seed: 67, trem: 1 },
  { id: 'derive-stellaire', name: 'Dérive stellaire', style: 'Ambiance spatiale', world: 'espace', bpm: 84, root: 53, mode: 'minor', prog: [0, 3, 8, 5], lead: 'sine', bass: 'sustain', drums: 'none', arp: 2, seed: 71 },
  { id: 'cyclope-disco', name: 'Cyclope disco', style: 'Disco spatial', world: 'espace', bpm: 122, root: 57, mode: 'dorian', prog: [0, 5, 7, 3], lead: 'saw', bass: 'octave', drums: 'four', arp: 1, seed: 73 },
  { id: 'forge-infernale', name: 'Forge infernale', style: 'Metal 8 bits', world: 'volcan', bpm: 144, root: 52, mode: 'phryg', prog: [0, 1, 0, 6], lead: 'pulse25', bass: 'drive', drums: 'rock', arp: 0, seed: 79 },
  { id: 'lave-rapide', name: 'Lave en fusion', style: 'Chiptune rapide', world: 'volcan', bpm: 164, root: 50, mode: 'minor', prog: [0, 8, 5, 7], lead: 'pulse50', bass: 'octave', drums: 'four', arp: 1, seed: 83 },
  { id: 'berceuse-nuage', name: 'Berceuse de nuage', style: 'Boîte à musique', world: 'reves', bpm: 76, root: 60, mode: 'major', prog: [0, 9, 5, 7], lead: 'sine', bass: 'sustain', drums: 'none', arp: 1, seed: 97 },
  { id: 'valse-macabre', name: 'Valse du cimetière', style: 'Valse fantôme', world: 'cimetiere', bpm: 132, root: 57, mode: 'phryg', prog: [0, 0, 5, 7], lead: 'pulse25', bass: 'oompah', drums: 'polka', arp: 0, seed: 101 },
  { id: 'ferme-ovni', name: 'La ferme décolle', style: 'Country spatial', world: 'vaches', bpm: 118, root: 55, mode: 'mixo', prog: [0, 5, 0, 7], lead: 'saw', bass: 'octave', drums: 'rock', arp: 1, seed: 103 },
  { id: 'parc-pop', name: 'Parc à balles', style: 'Chiptune sautillant', world: 'parc', bpm: 144, root: 62, mode: 'major', prog: [0, 7, 5, 7], lead: 'pulse25', bass: 'octave', drums: 'polka', arp: 1, seed: 131 },
  { id: 'toboggan-fun', name: 'Toboggan !', style: 'Pop de récré', world: 'parc', bpm: 128, root: 60, mode: 'major', prog: [0, 5, 7, 9], lead: 'tri', bass: 'oompah', drums: 'rock', arp: 0, seed: 137 },
  { id: 'open-space', name: 'Open space', style: 'Funk corporate', world: 'bureau', bpm: 108, root: 55, mode: 'dorian', prog: [0, 5, 3, 7], lead: 'pulse50', bass: 'funk', drums: 'funk', arp: 0, seed: 139 },
  { id: 'escape-tension', name: 'Escape game', style: 'Tension qui monte', world: 'bureau', bpm: 124, root: 50, mode: 'phryg', prog: [0, 1, 0, 6], lead: 'saw', bass: 'drive', drums: 'four', arp: 2, seed: 149 },
  { id: 'pdg-final', name: 'Le PDG', style: 'Méga boss final', world: 'pdg', bpm: 172, root: 48, mode: 'phryg', prog: [0, 1, 6, 5], lead: 'saw', bass: 'drive', drums: 'rock', arp: 1, seed: 151 },
  { id: 'spa-zen', name: 'Spa zen', style: 'Bien-être flottant', world: 'soins', bpm: 78, root: 60, mode: 'major', prog: [0, 5, 9, 7], lead: 'sine', bass: 'sustain', drums: 'none', arp: 2, seed: 107 },
  { id: 'hammam-groove', name: 'Hammam groove', style: 'Lounge vapeur', world: 'soins', bpm: 96, root: 57, mode: 'dorian', prog: [0, 5, 3, 7], lead: 'tri', bass: 'bossa', drums: 'bossa', arp: 1, seed: 109 },
  { id: 'urgences-funk', name: 'Urgences !', style: 'Funk de couloir', world: 'hopital', bpm: 118, root: 55, mode: 'mixo', prog: [0, 5, 0, 7], lead: 'pulse50', bass: 'funk', drums: 'funk', arp: 0, seed: 113 },
  { id: 'salle-attente', name: "Salle d'attente", style: 'Musique d\'ascenseur', world: 'hopital', bpm: 100, root: 60, mode: 'major', prog: [0, 9, 5, 7], lead: 'sine', bass: 'bossa', drums: 'lofi', arp: 1, seed: 127 },
  { id: 'combat-boss', name: 'Combat de boss', style: 'Urgence', world: 'boss', bpm: 168, root: 49, mode: 'phryg', prog: [0, 0, 1, 6], lead: 'saw', bass: 'drive', drums: 'rock', arp: 1, seed: 89 },
];

export const WORLD_LABELS = {
  prairie: 'Prairie', nuit: 'Nuit', rue: 'Rue', maison: 'Maison', plage: 'Plage', espace: 'Espace', volcan: 'Volcan', reves: 'Rêves', cimetiere: 'Cimetière', vaches: 'Vaches', parc: 'Parc à balles', soins: 'Centre de soins', hopital: 'Hôpital', bureau: 'Escape game', pdg: 'PDG', boss: 'Boss',
};

export function defaultTrackFor(world) {
  return (TRACKS.find((t) => t.world === world) || TRACKS[0]).id;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function wave(kind, ph) {
  const x = ph - Math.floor(ph);
  switch (kind) {
    case 'pulse25': return x < 0.25 ? 1 : -1;
    case 'pulse50': return x < 0.5 ? 1 : -1;
    case 'tri': return 4 * Math.abs(x - 0.5) - 1;
    case 'saw': return 2 * x - 1;
    default: return Math.sin(x * TAU);
  }
}

/** Rend un morceau en boucle (8 mesures). Renvoie un Int16Array mono 22 050 Hz. */
export function renderTrack(def) {
  const rand = mulberry(def.seed);
  const scale = SCALES[def.mode] || SCALES.major;
  const stepSec = 60 / def.bpm / 4;
  const BARS = 8;
  const STEPS = BARS * 16;
  const total = Math.trunc(MUSIC_RATE * stepSec * STEPS);
  const out = new Float32Array(total);
  const swing = def.swing || 0;
  const stepStart = (s) => (s + ((s % 2 === 1) ? swing : 0)) * stepSec;

  const note = (t0, dur, midi, kind, vol, opt = {}) => {
    const f = hz(midi);
    const n0 = Math.trunc(t0 * MUSIC_RATE);
    const n = Math.trunc(dur * MUSIC_RATE);
    let ph = 0;
    const att = opt.att ?? 0.004;
    const rel = opt.rel ?? Math.min(0.06, dur * 0.4);
    for (let i = 0; i < n; i++) {
      const idx = n0 + i;
      if (idx >= total) break;
      const t = i / MUSIC_RATE;
      let env = Math.min(1, t / att);
      if (t > dur - rel) env *= Math.max(0, (dur - t) / rel);
      if (opt.decay) env *= Math.exp(-t * opt.decay);
      let ff = f;
      if (opt.vib) ff *= 1 + 0.004 * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 4);
      ph += ff / MUSIC_RATE;
      let s = wave(kind, ph);
      if (opt.trem) s *= 0.65 + 0.35 * Math.sin(TAU * 11 * t);
      out[idx] += s * env * vol;
    }
  };
  const kick = (t0, vol = 0.9) => {
    const n0 = Math.trunc(t0 * MUSIC_RATE); const n = Math.trunc(0.16 * MUSIC_RATE); let ph = 0;
    for (let i = 0; i < n && n0 + i < total; i++) {
      const t = i / MUSIC_RATE; ph += (140 * Math.exp(-t * 22) + 42) / MUSIC_RATE;
      out[n0 + i] += Math.sin(ph * TAU) * Math.exp(-t * 14) * vol;
    }
  };
  const noise = (t0, dur, vol, bright) => {
    const n0 = Math.trunc(t0 * MUSIC_RATE); const n = Math.trunc(dur * MUSIC_RATE); let prev = 0;
    for (let i = 0; i < n && n0 + i < total; i++) {
      const t = i / MUSIC_RATE; const r = rand() * 2 - 1;
      const v = bright ? r - prev * 0.6 : r; prev = r;
      out[n0 + i] += v * Math.exp(-t * (bright ? 70 : 28)) * vol;
    }
  };

  // Mélodie : motif de 2 mesures tiré de la gamme, répété avec une variation à la mesure 5
  const degMidi = (deg, oct = 0) => {
    const len = scale.length;
    const o = Math.floor(deg / len); const d = ((deg % len) + len) % len;
    return def.root + 12 + scale[d] + 12 * (o + oct);
  };
  const motif = [];
  let cur = 2 + Math.floor(rand() * 3);
  const density = { sine: 0.5, tri: 0.55, saw: 0.55 }[def.lead] ?? 0.6;
  for (let s = 0; s < 32; s++) {
    const strong = s % 4 === 0;
    if (rand() < (strong ? 0.85 : density * 0.7)) {
      cur = Math.max(-2, Math.min(9, cur + [-2, -1, -1, 0, 1, 1, 2, 3][Math.floor(rand() * 8)]));
      motif.push(cur);
    } else motif.push(null);
  }

  for (let bar = 0; bar < BARS; bar++) {
    const chordOff = def.prog[bar % def.prog.length];
    const rootM = def.root + chordOff;
    const minor = ['minor', 'dorian', 'phryg', 'bluesy'].includes(def.mode);
    const third = minor ? 3 : 4;
    const base = bar * 16;

    // lead
    for (let s = 0; s < 16; s++) {
      let d = motif[(bar % 2) * 16 + s];
      if (d === null) continue;
      if (bar >= 4 && s >= 12) d += 1; // variation
      const t0 = stepStart(base + s);
      let len = 1; while (len < 4 && motif[(bar % 2) * 16 + s + len] === null && s + len < 16) len++;
      note(t0, len * stepSec * 0.92, degMidi(d + Math.round(chordOff / 2)), def.lead, 0.2, { vib: def.lead === 'sine' || def.lead === 'tri', trem: def.trem, decay: def.lead === 'sine' ? 1.5 : 0 });
    }

    // arpège / nappe
    if (def.arp) {
      const chord = [0, third, 7, 12];
      for (let s = 0; s < 16; s++) {
        if (def.arp === 2 && s % 4) continue;
        const m = rootM + 12 + chord[s % 4] + (def.arp === 2 ? 12 : 0);
        note(stepStart(base + s), stepSec * (def.arp === 2 ? 3.6 : 0.8), m, def.arp === 2 ? 'sine' : 'pulse25', def.arp === 2 ? 0.11 : 0.06, { decay: def.arp === 2 ? 1 : 6 });
      }
    }

    // basse
    const bm = rootM - 12;
    const b = (s, len, m, vol = 0.3, kind = 'tri') => note(stepStart(base + s), len * stepSec, m, kind, vol, { rel: 0.03 });
    switch (def.bass) {
      case 'octave': for (let s = 0; s < 16; s += 2) b(s, 1.7, bm + (s % 4 ? 12 : 0), 0.3, 'tri'); break;
      case 'drive': for (let s = 0; s < 16; s++) b(s, 0.9, bm + (s % 8 === 7 ? 7 : 0), 0.26, 'pulse50'); break;
      case 'funk': for (const s of [0, 3, 6, 8, 10, 14]) b(s, s === 0 ? 2.5 : 1.3, bm + (s === 10 ? 7 : s === 14 ? 10 : 0), 0.32, 'pulse25'); break;
      case 'walk': for (let q = 0; q < 4; q++) b(q * 4, 3.6, bm + [0, third, 7, 5][q], 0.34, 'tri'); break;
      case 'oompah': for (let q = 0; q < 8; q++) b(q * 2, 1.6, q % 2 ? bm + 7 : bm, 0.3, 'tri'); break;
      case 'bossa': for (const [s, off] of [[0, 0], [3, 7], [6, 0], [8, 7], [11, 0], [14, 7]]) b(s, 2.5, bm + off, 0.32, 'sine'); break;
      case 'reggae': for (const s of [3, 7, 11, 14]) b(s, 3, bm + (s === 14 ? 7 : 0), 0.38, 'sine'); break;
      default: b(0, 15.5, bm, 0.28, 'sine'); break; // sustain
    }
    // contretemps (reggae, polka, funk)
    if (def.drums === 'reggae') for (const s of [4, 12]) note(stepStart(base + s), stepSec * 1.2, rootM + 12 + third, 'pulse25', 0.07, { decay: 9 });
    if (def.drums === 'polka') for (const s of [2, 6, 10, 14]) note(stepStart(base + s), stepSec * 1.4, rootM + 7, 'pulse50', 0.06, { decay: 8 });

    // batterie
    const K = (s, v) => kick(stepStart(base + s), v);
    const Sn = (s, v = 0.3) => noise(stepStart(base + s), 0.14, v, false);
    const H = (s, v = 0.09) => noise(stepStart(base + s), 0.04, v, true);
    switch (def.drums) {
      case 'rock': for (let s = 0; s < 16; s += 2) H(s); for (const s of [0, 8, 10]) K(s); for (const s of [4, 12]) Sn(s); break;
      case 'four': for (let s = 0; s < 16; s += 4) K(s); for (let s = 2; s < 16; s += 4) H(s, 0.12); for (const s of [4, 12]) Sn(s, 0.22); break;
      case 'funk': for (const s of [0, 7, 10]) K(s); for (const s of [4, 12]) Sn(s); for (let s = 0; s < 16; s++) if (s % 2 || s % 4 === 2) H(s, 0.06); Sn(15, 0.1); break;
      case 'swing': for (let q = 0; q < 4; q++) H(q * 4, 0.1); for (const s of [3, 7, 11, 15]) H(s, 0.08); K(0, 0.6); K(8, 0.5); Sn(4, 0.15); Sn(12, 0.15); break;
      case 'lofi': K(0, 0.7); K(7, 0.5); K(10, 0.55); Sn(4, 0.2); Sn(12, 0.2); for (let s = 0; s < 16; s += 2) H(s, 0.05); break;
      case 'bossa': for (const s of [0, 3, 8, 11]) K(s, 0.55); for (const s of [0, 3, 6, 10, 12]) noise(stepStart(base + s), 0.05, 0.1, true); break;
      case 'reggae': K(8, 0.8); Sn(8, 0.22); for (let s = 0; s < 16; s += 4) H(s, 0.08); break;
      case 'polka': for (let s = 0; s < 16; s += 4) K(s, 0.65); for (let s = 2; s < 16; s += 4) Sn(s, 0.22); break;
      default: break;
    }
  }

  // limiteur doux + conversion
  let peak = 0.0001;
  for (let i = 0; i < total; i++) { const a = Math.abs(out[i]); if (a > peak) peak = a; }
  const gain = Math.min(1, 0.82 / peak) * 26000;
  const buf = new Int16Array(total);
  for (let i = 0; i < total; i++) buf[i] = Math.max(-32767, Math.min(32767, Math.trunc(out[i] * gain)));
  return buf;
}
