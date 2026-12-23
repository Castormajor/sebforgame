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

export const PIG_RATIO = 0.75;
export const levelInfo = (id) => LEVELS.find((l) => l.id === id) || null;

/** Nombre d'étoiles d'un monde : la Tour du Concepteur n'en a qu'une (« Battre le Concepteur »), hors du total des 42. */
export const starSlots = (id) => (id === 'pdg' ? 1 : 3);

export function starLabels(n) {
  const l = levelInfo(n);
  if (l && l.id === 'pdg') return ['Battre le Concepteur'];
  return ['Finir le niveau', `Ramasser ${Math.round(((l && LEVEL_DEFS[l.id].pigRatio) || PIG_RATIO) * 100)} % des objets`, l ? l.thirdStar.label : ''];
}

/** Part des objets à ramasser pour l'étoile « objets » dans ce monde. */
export function objectiveRatio(levelId) { return (LEVEL_DEFS[levelId] && LEVEL_DEFS[levelId].pigRatio) || PIG_RATIO; }

/** @returns {boolean[]} trois étoiles : finir, objets, défi propre au niveau */
export function computeStars(stats) {
  const l = levelInfo(stats.level);
  const ratio = (l && LEVEL_DEFS[l.id].pigRatio) || PIG_RATIO;
  const pigsOk = stats.totalPigs > 0 && stats.pigs >= Math.ceil(ratio * stats.totalPigs);
  if (l && l.id === 'pdg') return [true, false, false]; // la Tour : une seule étoile, battre le Concepteur
  let third = false;
  if (l) {
    const t = l.thirdStar;
    if (t.type === 'time') third = stats.time <= t.value;
    else if (t.type === 'noDeath') third = stats.livesLost === 0;
    else if (t.type === 'stomps') third = (stats.stomps || 0) >= t.value;
    else if (t.type === 'bossClean') third = (stats.bossHits || 0) === 0;
    else if (t.type === 'bossHitsMax') third = (stats.bossHits || 0) <= t.value;
    else if (t.type === 'flame') third = (stats.flame || 0) === 0;
    else if (t.type === 'slip') third = (stats.slip || 0) === 0;
    else if (t.type === 'codeErr') third = (stats.codeErr || 0) === 0;
  }
  return [true, pigsOk, third];
}

// ------------------------------------------------------------------ stockage
// Depuis la v2.20 : une seule progression par JOUEUR (l'utilisateur), quel que soit le personnage utilisé.
// Ancienne clé (v1) = une progression par héros : on la fusionne une fois (étoiles : OU ; scores : maximum).
const KEY2 = 'sebgame.progress.v2';
function blank() { return { player: { best: 0, levels: {} }, tower: { cp: 0, shieldSeen: false } }; }

function migrateV1(raw) {
  const p = blank();
  for (const h of Object.values(raw.heroes || {})) {
    if (h.levels && (h.levels['1'] || h.levels['2'])) { // anciennes sauvegardes : niveaux numérotés
      if (h.levels['1']) { h.levels.prairie = h.levels['1']; delete h.levels['1']; }
      if (h.levels['2']) { h.levels.volcan = h.levels['2']; delete h.levels['2']; }
    }
    p.player.best = Math.max(p.player.best, h.best || 0);
    for (const [id, lv] of Object.entries(h.levels || {})) {
      const t = (p.player.levels[id] ||= { stars: [false, false, false], score: 0 });
      (lv.stars || []).forEach((on, i) => { if (on) t.stars[i] = true; });
      t.score = Math.max(t.score, lv.score || 0);
    }
  }
  return p;
}

export function loadProgress() {
  try {
    const v2 = JSON.parse(localStorage.getItem(KEY2) || 'null');
    if (v2 && typeof v2 === 'object' && v2.player) { v2.tower ||= { cp: 0, shieldSeen: false }; return v2; }
    const v1 = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (v1 && typeof v1 === 'object' && v1.heroes) { const m = migrateV1(v1); try { localStorage.setItem(KEY2, JSON.stringify(m)); } catch { /* ignore */ } return m; }
  } catch { /* stockage indisponible ou corrompu */ }
  return blank();
}

export function saveProgress(p) {
  try { localStorage.setItem(KEY2, JSON.stringify(p)); } catch { /* ignore */ }
}
const save = saveProgress;

/**
 * Enregistre un niveau terminé. Renvoie ce qui a changé, pour l'afficher au joueur.
 * (heroId est conservé pour compatibilité : la progression est commune à tous les personnages.)
 * @returns {{stars:boolean[], newStars:number, record:boolean, prevBest:number}}
 */
export function recordLevel(heroId, stats) {
  const p = loadProgress();
  const dev = isDevMode(); // mode test : on calcule les étoiles mais on ne sauvegarde rien
  const h = p.player;
  const lv = (h.levels[stats.level] ||= { stars: [false, false, false], score: 0 });
  const earned = computeStars(stats);
  const cnt = (arr) => arr.filter(Boolean).length;
  const prevBest = lv.score; const prevCount = cnt(lv.stars);
  let newStars = 0; let kept = false; let record = false;
  if (stats.kid) {
    // Mode enfant : le monde compte comme terminé (il ouvre le suivant), 0 étoile ; le score ne sert que s'il n'y a aucune étoile sauvegardée
    if (prevCount === 0 && stats.score > lv.score) { lv.score = stats.score; record = true; }
  } else {
    // Les étoiles se jugent partie par partie : on garde la meilleure partie (plus d'étoiles, ou autant d'étoiles et un meilleur score)
    const n = cnt(earned);
    if (n > prevCount || (n === prevCount && stats.score > lv.score)) {
      lv.stars = [earned[0], earned[1], earned[2]]; lv.score = stats.score; kept = true;
      newStars = Math.max(0, n - prevCount); record = stats.score > prevBest;
    }
  }
  const stars = stats.kid ? [...lv.stars] : earned;
  if (stats.score > h.best) h.best = stats.score;
  if (!dev) save(p);
  return { stars, newStars, record, prevBest, kept, keptStars: [...lv.stars], kidNoStars: !!stats.kid };
}

/** Enregistre un score même sans niveau fini (game over) pour le record du joueur. */
export function recordScore(heroId, score) {
  if (score <= 0 || isDevMode()) return;
  const p = loadProgress();
  if (score > p.player.best) { p.player.best = score; save(p); }
}

export function levelStars(p, heroId, n) {
  return p.player.levels[n]?.stars || [false, false, false];
}

export function heroSummary(p, heroId) {
  let stars = 0;
  for (const lv of Object.values(p.player.levels)) stars += lv.stars.filter(Boolean).length;
  return { stars, maxStars: (LEVELS.length - 1) * 3 + 1, best: p.player.best };
}

/** Étoiles des 14 premiers mondes : la condition pour battre le Concepteur (14 × 3 = 42). */
export const TOWER_STARS_NEEDED = 40; // sur 42 : on peut en rater 2 dans les 14 premiers mondes
export function towerStars(p) {
  let n = 0; const miss = [];
  for (const lv of LEVELS.slice(0, -1)) {
    const st = p.player.levels[lv.id]?.stars || [false, false, false];
    n += st.filter(Boolean).length;
    if (st.some((x) => !x)) miss.push({ id: lv.id, n: lv.n, name: lv.name, stars: st });
  }
  return { count: n, need: TOWER_STARS_NEEDED, missing: miss };
}

/** Un niveau s'ouvre quand le précédent a été fini par n'importe quel héros. */
// ------------------------------------------------------------------ mode test (pour essayer les mondes)
const DEV_KEY = 'sebgame.dev.v1';
/** Bon à récupérer (victoire sur le Concepteur) : code court calculé à partir du prénom et de la date. */
export function rewardCode(name, date) {
  const str = `${String(name).trim().toUpperCase()}|${date}|BON15-CONCEPTEUR`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36).toUpperCase().padStart(6, '0').slice(-6);
}
/** Récupère le bon déjà gagné, ou en crée un (prénom demandé une seule fois). */
export function getOrCreateReward(askName) {
  const p = loadProgress(); p.tower ||= { cp: 0 };
  if (p.tower.reward) return { ...p.tower.reward, fresh: false };
  const name = (askName() || '').trim() || 'JOUEUR';
  const d = new Date(); const date = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  p.tower.reward = { name, date, code: rewardCode(name, date) };
  saveProgress(p);
  return { ...p.tower.reward, fresh: true };
}
export function isDevMode() { try { return localStorage.getItem(DEV_KEY) === '1'; } catch { return false; } }
export function setDevMode(on) { try { if (on) localStorage.setItem(DEV_KEY, '1'); else localStorage.removeItem(DEV_KEY); } catch { /* ignore */ } }

export function isLevelUnlocked(p, id) {
  if (isDevMode()) return true;
  const lv = levelInfo(id);
  if (!lv || !lv.requires) return true;
  return !!p.player.levels[lv.requires];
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
