// Progression : niveaux, étoiles, records par héros, codes de défi. Tout reste en local (aucun serveur).
import { HEROES } from './heroes.js';
import { LEVEL_ORDER, LEVEL_DEFS } from './levels.js';

const KEY = 'sebgame.progress.v1';

// Niveaux jouables : dérivés de levels.js (ordre de la campagne). `n` = numéro affiché, `requires` = niveau à finir avant.
export const LEVELS = LEVEL_ORDER.map((id, i) => ({
  id, n: i + 1, name: LEVEL_DEFS[id].name, theme: LEVEL_DEFS[id].look,
  requires: i === 0 ? null : LEVEL_ORDER[i - 1], thirdStar: LEVEL_DEFS[id].thirdStar,
}));

// Niveaux annoncés (cartes verrouillées « bientôt »)
export const TEASERS = [
].map((t, i) => ({ ...t, n: LEVELS.length + i + 1 }));

export const PIG_RATIO = 0.7;
export const levelInfo = (id) => LEVELS.find((l) => l.id === id) || null;

export function starLabels(n) {
  const l = levelInfo(n);
  return ['Finir le niveau', `Ramasser ${Math.round(PIG_RATIO * 100)} % des objets`, l ? l.thirdStar.label : ''];
}

/** @returns {boolean[]} trois étoiles : finir, objets, défi propre au niveau */
export function computeStars(stats) {
  const l = levelInfo(stats.level);
  const pigsOk = stats.totalPigs > 0 && stats.pigs >= Math.ceil(PIG_RATIO * stats.totalPigs);
  let third = false;
  if (l) {
    if (l.thirdStar.type === 'time') third = stats.time <= l.thirdStar.value;
    else if (l.thirdStar.type === 'noDeath') third = stats.livesLost === 0;
  }
  return [true, pigsOk, third];
}

// ------------------------------------------------------------------ stockage
function blank() { return { heroes: {} }; }

export function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object' && raw.heroes) {
      // anciennes sauvegardes : niveaux numérotés 1 (prairie) et 2 (volcan)
      for (const h of Object.values(raw.heroes)) {
        if (h.levels && (h.levels['1'] || h.levels['2'])) {
          if (h.levels['1']) { h.levels.prairie = h.levels['1']; delete h.levels['1']; }
          if (h.levels['2']) { h.levels.volcan = h.levels['2']; delete h.levels['2']; }
        }
      }
      return raw;
    }
  } catch { /* stockage indisponible ou corrompu */ }
  return blank();
}

function save(p) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

const heroEntry = (p, id) => (p.heroes[id] ||= { best: 0, levels: {} });

/**
 * Enregistre un niveau terminé. Renvoie ce qui a changé, pour l'afficher au joueur.
 * @returns {{stars:boolean[], newStars:number, record:boolean, prevBest:number}}
 */
export function recordLevel(heroId, stats) {
  const p = loadProgress();
  const dev = isDevMode(); // mode test : on calcule les étoiles mais on ne sauvegarde rien
  const h = heroEntry(p, heroId);
  const lv = (h.levels[stats.level] ||= { stars: [false, false, false], score: 0 });
  const stars = computeStars(stats);
  let newStars = 0;
  stars.forEach((on, i) => { if (on && !lv.stars[i]) { lv.stars[i] = true; newStars++; } });
  const prevBest = lv.score;
  const record = stats.score > lv.score;
  if (record) lv.score = stats.score;
  if (stats.score > h.best) h.best = stats.score;
  if (!dev) save(p);
  return { stars, newStars, record, prevBest };
}

/** Enregistre un score même sans niveau fini (game over) pour le record du héros. */
export function recordScore(heroId, score) {
  if (score <= 0 || isDevMode()) return;
  const p = loadProgress();
  const h = heroEntry(p, heroId);
  if (score > h.best) { h.best = score; save(p); }
}

export function levelStars(p, heroId, n) {
  return p.heroes[heroId]?.levels[n]?.stars || [false, false, false];
}

export function heroSummary(p, heroId) {
  const h = p.heroes[heroId];
  let stars = 0;
  if (h) for (const lv of Object.values(h.levels)) stars += lv.stars.filter(Boolean).length;
  return { stars, maxStars: LEVELS.length * 3, best: h ? h.best : 0 };
}

/** Un niveau s'ouvre quand le précédent a été fini par n'importe quel héros. */
// ------------------------------------------------------------------ mode test (pour essayer les mondes)
const DEV_KEY = 'sebgame.dev.v1';
export function isDevMode() { try { return localStorage.getItem(DEV_KEY) === '1'; } catch { return false; } }
export function setDevMode(on) { try { if (on) localStorage.setItem(DEV_KEY, '1'); else localStorage.removeItem(DEV_KEY); } catch { /* ignore */ } }

export function isLevelUnlocked(p, id) {
  if (isDevMode()) return true;
  const lv = levelInfo(id);
  if (!lv || !lv.requires) return true;
  return Object.values(p.heroes).some((h) => h.levels[lv.requires]);
}

// ------------------------------------------------------------------ codes de défi
// Format : HEROS-NIVEAU-GRAINE-SCORE-CLE   ex. SEB-2-1K9ZX3-12450-7
const checksum = (str) => {
  let a = 7;
  for (let i = 0; i < str.length; i++) a = (a * 31 + str.charCodeAt(i)) % 36;
  return a.toString(36).toUpperCase();
};

export function encodeDefi({ heroId, level, seed, score }) {
  const body = `${heroId}-${String(level).toUpperCase()}-${(seed >>> 0).toString(36).toUpperCase()}-${Math.max(0, Math.trunc(score))}`;
  return `${body}-${checksum(body)}`;
}

/** @returns {{heroId:string, level:string, seed:number, score:number}|null} */
export function decodeDefi(text) {
  const clean = String(text || '').trim().toUpperCase().replace(/\s+/g, '');
  const parts = clean.split('-');
  if (parts.length !== 5) return null;
  const [heroId, lvl, seedStr, scoreStr, key] = parts;
  if (checksum(parts.slice(0, 4).join('-')) !== key) return null;
  if (!HEROES.some((h) => h.id === heroId)) return null;
  const legacy = { 1: 'prairie', 2: 'volcan' }; // anciens codes à chiffre
  const level = LEVEL_ORDER.find((id) => id.toUpperCase() === lvl) || legacy[parseInt(lvl, 10)];
  const seed = parseInt(seedStr, 36);
  const score = parseInt(scoreStr, 10);
  if (!levelInfo(level) || !Number.isFinite(seed) || !Number.isFinite(score) || score < 0) return null;
  return { heroId, level, seed: seed >>> 0, score };
}

export const formatTime = (sec) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
};
