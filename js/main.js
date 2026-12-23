// Point d'entrée : écrans (menu / jeu), HUD, contrôles tactiles + clavier, installation PWA, mises à jour.
import { HEROES, heroById } from './heroes.js';
import { GameEngine, GameStatus } from './engine.js';
import { drawWorld, drawHeroAvatar, BASE_H, MIN_W } from './renderer.js';
import { RetroAudio } from './audio.js';
import { APP_VERSION, APP_DATE } from './version.js';
import { TRACKS, WORLD_LABELS } from './music.js';
import { SpeechHelper } from './speech.js';
import {
  LEVELS, TEASERS, levelInfo, starLabels, loadProgress, recordLevel, recordScore, objectiveRatio, isDevMode, setDevMode, getOrCreateReward, rewardCode, levelStars, heroSummary, towerStars, starSlots,
  saveProgress, isLevelUnlocked, encodeDefi, decodeDefi, formatTime,
} from './progress.js';
import { drawShareCard, canvasToBlob, nativeShare, copyText } from './share.js';

const $ = (sel) => document.querySelector(sel);
const HS_KEY = 'SebForGameTourettePrefs.high_score';

const audio = new RetroAudio();
const speech = new SpeechHelper(audio);

let engine = null;
let hero = null;
let running = false;
let paused = false;
let rafId = 0;
let lastTs = 0;
let highScore = 0;
let overShown = false;
let winShown = false;
let progress = loadProgress();
let run = { level: 'prairie', seed: null, defi: null, from: 'levels' }; // paramètres de la partie en cours
let results = {}; // niveau → { stats, r } pour la partie en cours

try { highScore = parseInt(localStorage.getItem(HS_KEY) || '0', 10) || 0; } catch { /* stockage indisponible */ }

const el = {
  menu: $('#menu'), levels: $('#levels'), game: $('#game'), grid: $('#hero-grid'), record: $('#record'),
  stage: $('#stage'), cv: $('#cv'),
  hudLeft: $('#hud-left'), hudLevel: $('#hud-level'), hudHero: $('#hud-hero'), hudTrait: $('#hud-trait'),
  hudLives: $('#hud-lives'), hudHearts: [...document.querySelectorAll('#hud-hearts .heart')],
  progFill: $('#progress-fill'), progBar: $('#progress'),
  hudScore: $('#hud-score'), hudPigs: $('#hud-pigs'), hudHidden: $('#hud-hidden'),
  over: $('#dlg-over'), win: $('#dlg-win'),
  toast: $('#toast'), toastMsg: $('#toast-msg'), toastAction: $('#toast-action'),
};
const ctx = el.cv.getContext('2d', { alpha: false });

// ------------------------------------------------------------------ utilitaires
const pad = (n, len) => String(n).padStart(len, '0');

function saveHighScore(score) {
  if (score > highScore) {
    highScore = score;
    try { localStorage.setItem(HS_KEY, String(score)); } catch { /* ignore */ }
  }
}

let toastTimer = 0;
function toast(msg, { action = null, onAction = null, duration = 3500 } = {}) {
  clearTimeout(toastTimer);
  el.toastMsg.textContent = msg;
  if (action) {
    el.toastAction.textContent = action;
    el.toastAction.hidden = false;
    el.toastAction.onclick = () => { el.toast.hidden = true; onAction?.(); };
  } else {
    el.toastAction.hidden = true;
    el.toastAction.onclick = null;
  }
  el.toast.hidden = false;
  if (duration > 0) toastTimer = setTimeout(() => { el.toast.hidden = true; }, duration);
}

// ------------------------------------------------------------------ son
function syncMuteIcons() {
  const muted = audio.isMuted;
  for (const btn of [$('#menu-sound'), $('#btn-mute')]) {
    btn.classList.toggle('muted', muted);
    btn.querySelector('use').setAttribute('href', muted ? '#i-mute' : '#i-vol');
  }
}
function toggleMute() {
  audio.unlock();
  audio.isMuted = !audio.isMuted;
  syncMuteIcons();
}
// ------------------------------------------------------------------ mode enfant (sans gros mots), activé par défaut
const KID_KEY = 'sebgame.kid.v1';
let kidMode = false;
try { kidMode = localStorage.getItem(KID_KEY) === '1'; } catch { /* stockage indisponible */ }
function syncKid() {
  speech.kidMode = kidMode;
  for (const btn of [$('#menu-kid'), $('#btn-kid')]) {
    btn.classList.toggle('off', !kidMode);
    btn.setAttribute('aria-pressed', String(kidMode));
    btn.title = kidMode ? 'Mode enfant activé' : 'Mode enfant désactivé';
  }
  $('#over-title').textContent = 'Perdu !';
}
function toggleKid() {
  audio.unlock();
  // Dans la Tour du Concepteur le mode est figé : on ne peut pas le basculer en plein combat pour obtenir le bon
  if (running && engine && engine.def && engine.def.tower) { toast('🔒 Mode figé pendant la Tour du Concepteur', { duration: 2200 }); return; }
  kidMode = !kidMode;
  if (typeof engine !== 'undefined' && engine) engine.kid = kidMode;
  try { localStorage.setItem(KID_KEY, kidMode ? '1' : '0'); } catch { /* ignore */ }
  syncKid();
  toast(kidMode ? '👶 Mode enfant activé' : 'Mode enfant désactivé', { duration: 1600 });
}
// ------------------------------------------------------------------ mode Défi : ennemis plus malins, moins de cadeaux
const CHALLENGE_KEY = 'sebgame.challenge.v1';
let challengeMode = false;
try { challengeMode = localStorage.getItem(CHALLENGE_KEY) === '1'; } catch { /* stockage indisponible */ }
function syncChallenge() {
  const btn = $('#menu-challenge');
  btn.classList.toggle('off', !challengeMode);
  btn.setAttribute('aria-pressed', String(challengeMode));
  btn.title = challengeMode ? 'Mode Défi activé' : 'Mode Défi désactivé';
}
function toggleChallenge() {
  audio.unlock();
  challengeMode = !challengeMode;
  try { localStorage.setItem(CHALLENGE_KEY, challengeMode ? '1' : '0'); } catch { /* ignore */ }
  syncChallenge();
  toast(challengeMode ? '⚔️ Mode Défi : ennemis plus malins, moins de cadeaux' : 'Mode Défi désactivé', { duration: 2200 });
}
$('#menu-challenge').addEventListener('click', toggleChallenge);
syncChallenge();
$('#menu-kid').addEventListener('click', toggleKid);
$('#btn-kid').addEventListener('click', toggleKid);

// ------------------------------------------------------------------ pause
/** Récapitulatif affiché en pause : monde, étoiles avec leur état, missions, objet caché. Mode enfant : seulement le boss. */
function pauseRecap(e) {
  const info = levelInfo(e.currentLevel);
  const ok = (b) => (b ? '✅' : '⬜');
  const row = (icon, text) => `<li>${icon} ${text}</li>`;
  const L = e.level; const d = e.def;
  const bossDown = !(L.arena && L.boss) || L.boss.state === 'DEFEATED';
  const head = `<div class="rc-title">Monde ${info ? info.n : ''} · ${info ? info.name : ''}</div>`;
  if (e.kid) {
    const miss = d.mission ? row(ok(e.missionCount >= d.mission.need), `${d.mission.icon || '🎯'} ${d.mission.name} : ${Math.min(e.missionCount, d.mission.need)}/${d.mission.need} (facultatif)`) : '';
    return `${head}<ul class="rc-list">${row(ok(bossDown), 'Vaincre le boss pour ouvrir la porte')}${miss}</ul>`;
  }
  const tower = !!d.tower;
  // les 3 étoiles
  const t3 = info && info.thirdStar; const st = e.lvlStats;
  let third = '';
  if (t3) {
    let state = ''; let good = true;
    switch (t3.type) {
      case 'time': good = e.levelTime <= t3.value; state = `${formatTime(e.levelTime)} sur ${formatTime(t3.value)}`; break;
      case 'noDeath': good = st.deaths === 0; state = good ? 'aucune vie perdue' : 'raté'; break;
      case 'stomps': good = true; state = `${st.stomps}/${t3.value}`; if (st.stomps >= t3.value) state += ' ✔'; break;
      case 'bossClean': good = st.bossHits === 0; state = good ? 'aucun coup reçu' : 'raté'; break;
      case 'bossHitsMax': good = st.bossHits <= t3.value; state = good ? `${st.bossHits} touche${st.bossHits > 1 ? 's' : ''} sur ${t3.value} permise${t3.value > 1 ? 's' : ''}` : 'raté'; break;
      case 'flame': good = st.flame === 0; state = good ? 'aucune flamme touchée' : 'raté'; break;
      case 'slip': good = st.slip === 0; state = good ? 'aucune glissade' : 'raté'; break;
      case 'codeErr': good = st.codeErr === 0; state = good ? 'aucune erreur' : 'raté'; break;
      default: break;
    }
    const done = t3.type === 'stomps' && st.stomps >= t3.value;
    third = row(done ? '✅' : (good ? '⬜' : '❌'), `3. ${t3.label} : ${state}`);
  }
  const stars = (tower ? [row('⬜', '1. Battre le Concepteur')] : [
    row('⬜', '1. Finir le niveau'),
    row(ok(e.objReached()), `2. Ramasser ${e.objGoalPercent()} % des objets : ${e.objPercent()} % (${st.objects}/${e.levelTotalPigs})`),
    third,
  ]).join('');
  // ce qu'il faut pour ouvrir la porte
  const need = [];
  if (tower) {
    need.push(row(ok(e.keysGot() >= 4), `🔑 Clés USB : ${e.keysGot()}/4`));
    need.push(row(ok(bossDown), "Battre l'IA, puis le Concepteur"));
  } else {
    if (d.coinGate) { const have = Math.max(0, e.coinCount - e.levelStartCoins); need.push(row(ok(have >= d.coinGate), `${d.icon || '🪙'} ${d.coinName || 'pièces'} : ${Math.min(have, d.coinGate)}/${d.coinGate}`)); }
    if (d.mission) need.push(row(ok(e.missionCount >= d.mission.need), `${d.mission.icon || '🎯'} ${d.mission.name} : ${Math.min(e.missionCount, d.mission.need)}/${d.mission.need}`));
    if (d.hidden) need.push(row(ok(e.hiddenFound), `${d.hidden.icon} ${d.hidden.name} : ${e.hiddenFound ? 'trouvé' : 'à trouver (dans une brique)'}`));
    if (d.flagRule === 'switch') need.push(row(ok(L.switchBox && L.switchBox.activated), L.rave ? 'Retrouver la sono cachée' : "Enclencher l'armoire électrique"));
    if (d.keypad) need.push(row(ok(e.keypadOk), 'Trouver le code et le saisir à la porte'));
    if (L.arena && L.boss) need.push(row(ok(bossDown), 'Vaincre le boss'));
  }
  return `${head}<div class="rc-sub">Étoiles</div><ul class="rc-list">${stars}</ul><div class="rc-sub">Pour ouvrir la porte</div><ul class="rc-list">${need.join('')}</ul>`;
}

function setPaused(on) {
  if (!running || (on && engine && engine.status !== GameStatus.PLAYING)) return;
  paused = on;
  $('#dlg-pause').hidden = !on;
  if (on && engine) {
    const po = $('#pause-obj');
    po.hidden = false;
    try { po.innerHTML = pauseRecap(engine); } catch (err) { po.hidden = true; }
  }
  $('#btn-pause').textContent = on ? '▶' : '⏸';
  releaseAllInputs();
  lastTs = 0;
  if (on) { audio.suspend(); try { window.speechSynthesis?.cancel(); } catch { /* ignore */ } } else audio.resume();
}
$('#btn-pause').addEventListener('click', () => setPaused(!paused));
$('#pause-resume').addEventListener('click', () => setPaused(false));
$('#menu-sound').addEventListener('click', toggleMute);
$('#btn-mute').addEventListener('click', toggleMute);

// ------------------------------------------------------------------ menu
function buildMenu() {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  el.grid.textContent = '';
  for (const h of HEROES) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'hero-card';
    card.style.setProperty('--c1', h.primary);
    card.style.setProperty('--c2', h.secondary);
    card.dataset.hero = h.id;
    card.setAttribute('aria-label', `Jouer avec ${h.displayName} — ${h.comicTraitTitle}`);
    card.innerHTML = `
      <span class="avatar"><canvas width="${Math.round(58 * dpr)}" height="${Math.round(58 * dpr)}"></canvas></span>
      <span class="card-body">
        <span class="card-top">
          <span class="card-name"></span>
          <span class="go"><svg class="ic"><use href="#i-play"/></svg>GO</span>
        </span>
        <span class="trait-badge"></span>
        <span class="trait-desc"></span>
        <span class="card-stats"></span>
      </span>`;
    card.querySelector('.card-name').textContent = h.displayName;
    card.querySelector('.trait-badge').textContent = `★ ${h.comicTraitTitle}`;
    card.querySelector('.trait-desc').textContent = `(${h.comicTraitDesc})`;

    const cv = card.querySelector('canvas');
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawHeroAvatar(g, h, 58);

    card.addEventListener('click', () => openLevels(h));
    el.grid.appendChild(card);
  }
  updateRecord();
  refreshCardStats();
}

function refreshCardStats() {
  progress = loadProgress();
  const sum = heroSummary(progress, '');
  for (const card of el.grid.children) card.querySelector('.card-stats').textContent = ''; // les étoiles sont celles du joueur, pas du personnage
  const sb = $('#stars-open');
  if (sb) sb.textContent = `★ ${sum.stars}/${sum.maxStars}`;
}

// ------------------------------------------------------------------ tableau des étoiles (commun à tous les personnages)
function openStars() {
  progress = loadProgress();
  const ts = towerStars(progress);
  const g = $('#stars-grid');
  g.textContent = '';
  for (const lv of LEVELS) {
    const st = levelStars(progress, '', lv.id);
    const a = document.createElement('span'); a.className = 'sg-name'; a.textContent = `${lv.n}. ${lv.name}`;
    const b = document.createElement('span'); b.className = 'sg-st'; b.innerHTML = starsHtml(st, lv.id);
    g.append(a, b);
    if (lv.n <= 14 && st.some((x) => !x)) { a.classList.add('sg-miss'); }
  }
  $('#stars-sub').textContent = `${ts.count} étoiles sur 42 dans les 14 premiers mondes (${ts.need} ouvrent la Tour). Elles viennent de ta meilleure partie de chaque monde, quel que soit le personnage. Les 3 étoiles se gagnent dans une seule partie.`;
  $('#stars-verify').hidden = !isDevMode();
  $('#dlg-stars').hidden = false;
}
$('#stars-open').addEventListener('click', openStars);
$('#stars-verify').addEventListener('click', () => {
  const name = window.prompt('Prénom du joueur ?'); if (!name) return;
  const date = window.prompt('Date du bon (JJ/MM/AAAA) ?'); if (!date) return;
  const code = (window.prompt('Code du bon ?') || '').trim().toUpperCase(); if (!code) return;
  window.alert(rewardCode(name, date.trim()) === code ? '✅ Bon valide' : '❌ Bon invalide');
});
$('#stars-close').addEventListener('click', () => { $('#dlg-stars').hidden = true; });

// ------------------------------------------------------------------ niveaux (choix après le héros)
const starsHtml = (arr, id) => arr.slice(0, starSlots(id)).map((on) => `<span class="${on ? 'on' : ''}">★</span>`).join('');

function openLevels(h, { push = true } = {}) {
  hero = h;
  progress = loadProgress();
  const sum = heroSummary(progress, h.id);
  el.levels.style.setProperty('--hero', h.primary);
  $('#levels-title').textContent = h.displayName;
  $('#levels-sub').textContent = `${h.title} · ★ ${sum.stars}/${sum.maxStars}${sum.best ? ` · record ${sum.best}` : ''}`;

  const cv = $('#levels-avatar');
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  drawHeroAvatar(g, h, cv.width);

  const grid = $('#level-grid');
  grid.textContent = '';
  for (const lv of LEVELS) {
    const unlocked = isLevelUnlocked(progress, lv.id);
    const stars = levelStars(progress, h.id, lv.id);
    const best = progress.player.levels[lv.id]?.score || 0;
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'level-card';
    card.disabled = !unlocked;
    card.innerHTML = `
      <span class="lv-num"></span>
      <span class="lv-body">
        <span class="lv-name"></span>
        <span class="lv-stars"></span>
        <span class="lv-best"></span>
        <span class="lv-crit"></span>
      </span>
      <span class="${unlocked ? 'go' : 'lv-tag'}"></span>`;
    card.querySelector('.lv-num').textContent = String(lv.n);
    card.querySelector('.lv-name').textContent = lv.name;
    card.querySelector('.lv-stars').innerHTML = starsHtml(stars, lv.id);
    card.querySelector('.lv-best').textContent = unlocked
      ? (best ? `Meilleur score : ${best}` : 'Pas encore terminé')
      : `Termine « ${levelInfo(lv.requires).name} » pour l'ouvrir`;
    card.querySelector('.lv-crit').textContent = starLabels(lv.id).map((t, i) => `${['①', '②', '③'][i]} ${t}`).join('  ');
    card.querySelector(unlocked ? '.go' : '.lv-tag').textContent = unlocked ? 'JOUER' : '🔒';
    if (unlocked) card.addEventListener('click', () => startGame(h, { level: lv.id, from: 'levels' }));
    grid.appendChild(card);
  }
  for (const t of TEASERS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'level-card';
    card.disabled = true;
    card.innerHTML = '<span class="lv-num"></span><span class="lv-body"><span class="lv-name"></span><span class="lv-best">Nouveau monde à venir</span></span><span class="lv-tag">BIENTÔT</span>';
    card.querySelector('.lv-num').textContent = String(t.n);
    card.querySelector('.lv-name').textContent = t.name;
    grid.appendChild(card);
  }

  el.menu.hidden = true;
  el.levels.hidden = false;
  el.levels.scrollTop = 0;
  if (push) history.pushState({ levels: true }, '');
}

function closeLevels() {
  el.levels.hidden = true;
  el.menu.hidden = false;
  refreshCardStats();
}

$('#levels-back').addEventListener('click', () => {
  if (history.state && history.state.levels) history.back(); // popstate ferme l'écran
  else closeLevels();
});

function updateRecord() {
  el.record.textContent = `★ RECORD: ${highScore}`;
}

// ------------------------------------------------------------------ défis (code partagé entre amis)
const defiInput = $('#defi-input');
function openDefi(prefill = '') {
  defiInput.value = prefill;
  $('#defi-error').hidden = true;
  $('#dlg-defi').hidden = false;
  defiInput.focus({ preventScroll: true });
}
$('#defi-open').addEventListener('click', () => openDefi());
$('#defi-cancel').addEventListener('click', () => { $('#dlg-defi').hidden = true; });
defiInput.addEventListener('input', () => { $('#defi-error').hidden = true; });
function launchDefi() {
  const d = decodeDefi(defiInput.value);
  if (!d) {
    const err = $('#defi-error');
    err.textContent = 'Code invalide : vérifie que tu l\'as copié en entier.';
    err.hidden = false;
    return;
  }
  $('#dlg-defi').hidden = true;
  startGame(heroById(d.heroId), { level: d.level, seed: d.seed, defi: d, from: 'menu' });
}
$('#defi-go').addEventListener('click', launchDefi);
defiInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') launchDefi(); });

// ------------------------------------------------------------------ dimensionnement (responsive)
const view = { w: MIN_W, h: BASE_H, k: 1 };

function layout() {
  if (el.game.hidden) return;
  const cssW = el.stage.clientWidth;
  const cssH = el.stage.clientHeight;
  if (!cssW || !cssH) return;

  // Hauteur logique fixe ; largeur logique déduite du ratio d'écran (jamais sous MIN_W).
  let scale = cssH / BASE_H;
  let vw = cssW / scale;
  let vh = BASE_H;
  if (vw < MIN_W) {
    scale = cssW / MIN_W;
    vw = MIN_W;
    vh = cssH / scale;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2); // 2x max : fluide même sur écrans 3x
  const pxW = Math.round(cssW * dpr);
  const pxH = Math.round(cssH * dpr);
  if (el.cv.width !== pxW || el.cv.height !== pxH) {
    el.cv.width = pxW;
    el.cv.height = pxH;
  }
  view.w = vw;
  view.h = vh;
  view.k = dpr * scale;
  if (engine) engine.setViewWidth(vw);
}

new ResizeObserver(layout).observe(el.stage);
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 120));

// ------------------------------------------------------------------ entrées (tactile + clavier)
const sources = { left: new Set(), right: new Set(), down: new Set(), jump: new Set() };

function setInput(action, key, on) {
  const set = sources[action];
  const before = set.size > 0;
  if (on) set.add(key); else set.delete(key);
  const after = set.size > 0;
  if (!engine) return;
  switch (action) {
    case 'left': engine.inputLeft = after; break;
    case 'right': engine.inputRight = after; break;
    case 'down': engine.inputDown = after; break;
    case 'jump':
      engine.inputJump = after;
      if (!before && after) engine.onJumpPressed();
      if (before && !after) engine.onJumpReleased();
      break;
    default: break;
  }
}

function releaseAllInputs() {
  for (const action of Object.keys(sources)) {
    for (const key of [...sources[action]]) setInput(action, key, false);
  }
  document.querySelectorAll('#controls .pressed').forEach((n) => n.classList.remove('pressed'));
}

for (const btn of document.querySelectorAll('#controls [data-act]')) {
  const action = btn.dataset.act;
  let activeId = null;
  const down = (e) => {
    if (activeId !== null) return;
    e.preventDefault();
    activeId = e.pointerId;
    try { btn.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    btn.classList.add('pressed');
    setInput(action, `touch${e.pointerId}`, true);
    if (navigator.vibrate && action === 'jump') { try { navigator.vibrate(8); } catch { /* ignore */ } }
  };
  const up = (e) => {
    if (e.pointerId !== activeId) return;
    activeId = null;
    btn.classList.remove('pressed');
    setInput(action, `touch${e.pointerId}`, false);
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('lostpointercapture', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowUp: 'jump', KeyW: 'jump', KeyZ: 'jump', Space: 'jump',
};

window.addEventListener('keydown', (e) => {
  if (!running) return;
  if (e.code === 'KeyP') { setPaused(!paused); return; }
  if (paused) return;
  if (e.code === 'Escape') { goMenu(); return; }
  const action = KEYMAP[e.code];
  if (!action) return;
  e.preventDefault();
  if (e.repeat) return;
  setInput(action, `key:${e.code}`, true);
});
window.addEventListener('keyup', (e) => {
  const action = KEYMAP[e.code];
  if (!action) return;
  setInput(action, `key:${e.code}`, false);
});
window.addEventListener('blur', releaseAllInputs);

// iOS : bloque le zoom par pincement
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => { if (running) e.preventDefault(); });

// ------------------------------------------------------------------ HUD
const hud = { obj: '', level: '', lives: -1, hearts: -1, score: -1, pigs: -1, trait: '', cls: '' };

function traitStatus() {
  const p = engine.player;
  switch (hero.id) {
    case 'SEB': return ['Gaz actif', ''];
    case 'SANDY': return p.rageTimer > 0 ? [`Furie (${p.rageTimer.toFixed(1)}s)`, 'rage'] : ['Crise de nerfs', ''];
    case 'MAX': return ['Savonnette', ''];
    case 'MATT': return p.isSleeping ? ['Zzz (Dort)', 'sleep'] : ['Grosse flemme', ''];
    case 'ARTHUR': return ['Super maladroit', ''];
    case 'CHACHA': return [`Cochons: x${p.orbitingPigs}`, p.orbitingPigs > 0 ? 'pigs' : ''];
    default: return ['', ''];
  }
}

function updateHud() {
  // barre d'avancement : position du héros dans le monde
  {
    const lw = engine.level && engine.level.levelWidth;
    if (lw) {
      const r = Math.max(0, Math.min(1, (engine.player.x + engine.player.width / 2) / lw));
      if (Math.abs(r - (hud.prog ?? -1)) > 0.002) {
        hud.prog = r;
        el.progFill.style.transform = `scaleX(${r.toFixed(3)})`;
        el.progBar.setAttribute('aria-valuenow', String(Math.round(r * 100)));
      }
    }
  }
  if (engine.currentLevel !== hud.level) {
    hud.level = engine.currentLevel;
    hud.pigs = -1; hud.obj = '';
    $('#hud-obj').hidden = true; // la bannière « Objets » du monde précédent ne doit pas rester à l'écran
    el.hudLevel.textContent = `NIV. ${engine.levelNumber}`;
    el.hudLevel.classList.toggle('l2', engine.def.look === 'volcano');
  }
  if (engine.lives !== hud.lives) {
    hud.lives = engine.lives;
    el.hudLives.textContent = `VIES: ${hud.lives}`;
  }
  if (engine.hearts !== hud.hearts) {
    hud.hearts = engine.hearts;
    el.hudHearts.forEach((h, i) => h.classList.toggle('full', i < hud.hearts));
  }
  if (engine.score !== hud.score) {
    hud.score = engine.score;
    el.hudScore.textContent = `SCORE ${pad(Math.max(0, hud.score), 6)}`;
  }
  const ms = engine.def.mission;
  const gate = ms ? ms.need : (engine.def.coinGate || 0);
  const shownCoins = ms ? engine.missionCount : Math.max(0, engine.coinCount - engine.levelStartCoins); // toujours le compte du monde en cours
  const coinKey = `${shownCoins}/${gate}`;
  if (coinKey !== hud.pigs) {
    hud.pigs = coinKey;
    el.hudPigs.textContent = `${(ms && ms.icon) || engine.def.icon || '🪙'} x ${pad(shownCoins, 2)}${gate ? `/${gate}` : ''}`;
  }
  {
    const ob = $('#hud-obj');
    const shown = !!engine.objGoalHit && !engine.kid;
    const key = shown ? `${engine.currentLevel}:${engine.lvlStats.objects}` : '';
    if (key !== hud.obj) {
      const wasShown = !!hud.obj; hud.obj = key;
      ob.hidden = !shown;
      if (shown) {
        ob.textContent = `✅ Objets ${engine.objPercent()} % · ${engine.lvlStats.objects}/${engine.levelTotalPigs}`;
        if (!wasShown) { ob.classList.remove('pop'); void ob.offsetWidth; ob.classList.add('pop'); }
      }
    }
  }
  const hd = engine.def.hidden;
  const hidKey = hd ? `${engine.currentLevel}${engine.hiddenFound ? '+' : '-'}` : '';
  if (hidKey !== hud.hidden) {
    hud.hidden = hidKey;
    el.hudHidden.hidden = !hd;
    if (hd) { el.hudHidden.textContent = hd.icon; el.hudHidden.classList.toggle('found', engine.hiddenFound); el.hudHidden.title = hd.name; }
  }
  {
    const tm = $('#hud-timer');
    const on = engine.timerActive();
    if (tm.hidden === on) tm.hidden = !on;
    if (on) {
      const s = Math.ceil(engine.timeLeft);
      const key = s;
      if (key !== hud.tmr) {
        hud.tmr = key;
        tm.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        tm.classList.toggle('warn', s <= 60 && s > 30);
        tm.classList.toggle('crit', s <= 30);
      }
    }
  }
  const [txt, cls] = traitStatus();
  if (txt !== hud.trait) {
    hud.trait = txt;
    el.hudTrait.textContent = txt;
  }
  if (cls !== hud.cls) {
    hud.cls = cls;
    el.hudTrait.className = `trait ${cls}`.trim();
  }
}

function resetHudCache() {
  Object.assign(hud, { tmr: -1, level: '', lives: -1, hearts: -1, score: -1, pigs: -1, trait: '', cls: '' });
}

// ------------------------------------------------------------------ boucle de jeu
function frame(now) {
  if (!running) return;
  rafId = requestAnimationFrame(frame);

  if (!paused && lastTs) engine.update((now - lastTs) / 1000);
  lastTs = now;

  ctx.setTransform(view.k, 0, 0, view.k, 0, 0);
  drawWorld(ctx, engine, view.w, view.h);

  updateHud();
  saveHighScore(engine.score);

  if (engine.status === GameStatus.GAME_OVER && !overShown) showGameOver();
  else if (engine.status === GameStatus.VICTORY && engine.level.flagPole.flagLowered && !winShown && !(engine.winScene && !engine.winScene.done)) showVictory();
  document.body.classList.toggle('win-scene', !!(engine.winScene && !engine.winScene.done && engine.status === GameStatus.VICTORY));
}

/** « 62 % (objectif 55 %) · 34/54 objets » */
function objText(st) {
  const ratio = objectiveRatio(st.level);
  const need = Math.max(1, Math.ceil(ratio * st.totalPigs));
  const pct = Math.min(100, Math.floor(100 * st.pigs / st.totalPigs));
  return `${pct} % (objectif ${Math.floor(100 * need / st.totalPigs)} %) · ${st.pigs}/${st.totalPigs} objets`;
}

function onLevelDone(stats) {
  const r = recordLevel(hero.id, stats);
  if (stats.level === 'pdg') { const tp = loadProgress(); tp.tower ||= { cp: 0 }; tp.tower.cp = 0; saveProgress(tp); }
  results[stats.level] = { stats, r };
  progress = loadProgress();
  // niveau 1 fini : la partie enchaîne sur le 2, on annonce juste le résultat
  if (stats.level !== LEVELS[LEVELS.length - 1].id) {
    const n = r.stars.filter(Boolean).length;
    toast(`Monde ${levelInfo(stats.level).n} · ${levelInfo(stats.level).name} terminé : ${'★'.repeat(n)}${'☆'.repeat(3 - n)}${r.newStars ? ` (+${r.newStars})` : ''}${kidMode || !stats.totalPigs ? '' : ` · objets ${objText(stats)}`}`, { duration: 5500 });
  }
}

function defiNote(score) {
  if (!run.defi) return '';
  const gap = run.defi.score - score;
  return gap < 0
    ? `Défi relevé ! Tu bats le score de ${run.defi.score} de ${-gap} points 🏆`
    : (gap === 0 ? 'Égalité parfaite avec le score du défi !' : `Défi : il te manque ${gap} points pour battre ${run.defi.score}.`);
}

function setNote(node, text) {
  node.textContent = text;
  node.hidden = !text;
}

function backLabel() {
  const label = run.from === 'levels' ? 'NIVEAUX' : 'PERSONNAGES';
  document.querySelectorAll('.back-label').forEach((n) => { n.textContent = label; });
}

function showGameOver() {
  overShown = true;
  releaseAllInputs();
  recordScore(hero.id, engine.score);
  backLabel();
  $('#over-sub').textContent = engine.timeUp ? '⏱ Temps écoulé ! Les 4 minutes sont passées.' : `Vies épuisées ! ${hero.displayName} a succombé !`;
  $('#over-score').textContent = `SCORE: ${engine.score}`;
  $('#over-pigs').textContent = `PIÈCES: ${engine.coinCount}`;
  setNote($('#over-note'), defiNote(engine.score));
  el.over.hidden = false;
  $('#over-replay').focus({ preventScroll: true });
}

function showVictory() {
  winShown = true;
  releaseAllInputs();
  backLabel();
  const res = results[engine.currentLevel];
  const info = levelInfo(engine.currentLevel);
  $('#win-sub').textContent = `Niveau ${engine.levelNumber}${info ? ` · ${info.name}` : ''} complété par ${hero.displayName} !`;
  $('#win-score').textContent = `SCORE FINAL: ${engine.score}`;
  $('#win-pigs').textContent = `PIÈCES: ${engine.coinCount}`;
  $('#win-stars').innerHTML = res ? starsHtml(res.r.stars, engine.currentLevel) : '';
  const bits = [];
  if (res) {
    if (res.r.kidNoStars) bits.push('👶 Mode enfant : les étoiles ne se gagnent qu\'en mode normal');
    if (!res.r.kidNoStars && !res.r.kept) bits.push(`Partie sauvegardée inchangée : ${res.r.keptStars.filter(Boolean).length} étoile${res.r.keptStars.filter(Boolean).length > 1 ? 's' : ''} déjà gagnée${res.r.keptStars.filter(Boolean).length > 1 ? 's' : ''}`);
    if (res.r.newStars) bits.push(`+${res.r.newStars} étoile${res.r.newStars > 1 ? 's' : ''} gagnée${res.r.newStars > 1 ? 's' : ''}`);
    if (res.r.record && res.r.prevBest) bits.push('nouveau record sur ce niveau !');
    bits.push(`Temps : ${formatTime(res.stats.time)}`);
    if (!engine.kid && res.stats.totalPigs > 0) bits.push(`Objets : ${objText(res.stats)}`);
    const missing = starLabels(engine.currentLevel).filter((_, i) => !res.r.stars[i]);
    if (missing.length) bits.push(`Étoile à viser : ${missing[0].toLowerCase()}`);
  }
  if (engine.currentLevel === 'pdg' && !engine.kid) {
    const rw = getOrCreateReward(() => window.prompt('Bravo ! Ton prénom pour le bon ?', '') || '');
    bits.push(rw.fresh ? `\n💶 Bon à récupérer auprès du vrai Concepteur ! Réservé aux joueurs de la famille, ceux dont le nom figure dans le jeu.\n${rw.name} · ${rw.date} · code ${rw.code} · mode normal` : `\n💶 Le bon a déjà été gagné (une seule fois) : ${rw.name} · ${rw.date} · code ${rw.code} · mode normal`);
  }
  const d = defiNote(engine.score);
  setNote($('#win-note'), [d, bits.join(' · ')].filter(Boolean).join('\n'));
  $('#win-note').style.whiteSpace = 'pre-line';
  el.win.hidden = false;
  $('#win-replay').focus({ preventScroll: true });
}

function randomSeed() { return Math.floor(Math.random() * 4294967296); }

function restart() {
  el.over.hidden = true;
  el.win.hidden = true;
  overShown = false;
  winShown = false;
  results = {};
  releaseAllInputs();
  engine.resetGame(run.defi ? run.defi.seed : randomSeed());
  resetHudCache();
}

// ------------------------------------------------------------------ partage (image de score + code de défi)
let shareState = null;
async function openShare(win) {
  const lvInfo = levelInfo(engine.currentLevel);
  const res = results[engine.currentLevel];
  const code = encodeDefi({ heroId: hero.id, level: run.level, seed: engine.seed, score: engine.score });
  const card = drawShareCard({
    hero, levelName: `Niveau ${engine.levelNumber}${lvInfo ? ` · ${lvInfo.name}` : ''}`,
    score: engine.score, pigs: engine.coinCount,
    stars: win && res ? res.r.stars : null,
    time: win && res ? formatTime(res.stats.time) : null,
    code, win,
  });
  const blob = await canvasToBlob(card);
  if (!blob) { toast('Impossible de créer l\'image'); return; }
  if (shareState?.url) URL.revokeObjectURL(shareState.url);
  const url = URL.createObjectURL(blob);
  shareState = {
    blob, url, code,
    text: `Défi SebForGameTourette ! ${hero.displayName} a fait ${engine.score} points. Bats mon score avec le code : ${code}`,
  };
  $('#share-img').src = url;
  $('#share-dl').href = url;
  $('#share-code').textContent = code;
  $('#dlg-share').hidden = false;
}
$('#win-share').addEventListener('click', () => openShare(true));
$('#over-share').addEventListener('click', () => openShare(false));
$('#share-close').addEventListener('click', () => { $('#dlg-share').hidden = true; });
$('#share-copy').addEventListener('click', async () => {
  const ok = await copyText(shareState.text);
  toast(ok ? 'Texte et code copiés : colle-les dans ta messagerie' : `Copie impossible ici. Code : ${shareState.code}`, { duration: 4500 });
});
$('#share-native').addEventListener('click', async () => {
  const out = await nativeShare(shareState.blob, shareState.text);
  if (out === 'unsupported') {
    const ok = await copyText(shareState.text);
    toast(ok ? 'Partage direct indisponible ici : texte copié, enregistre l\'image à côté.' : 'Partage direct indisponible : copie le code et enregistre l\'image.', { duration: 5000 });
  }
});

$('#over-replay').addEventListener('click', restart);
$('#win-replay').addEventListener('click', restart);
$('#over-menu').addEventListener('click', () => goMenu());
$('#win-menu').addEventListener('click', () => goMenu());
$('#btn-home').addEventListener('click', () => goMenu());

// ------------------------------------------------------------------ navigation
async function acquireWakeLock() {
  try {
    if ('wakeLock' in navigator && !acquireWakeLock.lock) {
      const lock = await navigator.wakeLock.request('screen');
      acquireWakeLock.lock = lock;
      lock.addEventListener('release', () => { acquireWakeLock.lock = null; });
    }
  } catch { /* refusé ou non supporté : sans conséquence */ }
}
function releaseWakeLock() {
  try { acquireWakeLock.lock?.release(); } catch { /* ignore */ }
  acquireWakeLock.lock = null;
}

function startGame(h, opts = {}) {
  audio.unlock(); // geste utilisateur : autorise l'audio
  let towerCp = 0;
  if ((opts.level || 'prairie') === 'pdg' && !opts.towerTest) {
    const cp = loadProgress().tower?.cp || 0;
    if (cp > 0) towerCp = window.confirm(`Reprendre à l'étage ${cp} avec 5 vies ?\nOK = reprendre · Annuler = repartir du rez-de-chaussée`) ? cp : 0;
  }
  speech.prime();
  hero = h;
  run = { level: opts.level || 'prairie', seed: opts.seed ?? null, defi: opts.defi || null, from: opts.from || 'menu' };
  results = {};
  engine = new GameEngine(h, audio, () => speech.speakDeathPhrase(), {
    startLevel: run.level, seed: run.seed ?? undefined, onLevelComplete: onLevelDone, challenge: challengeMode && !run.defi, kid: kidMode, towerCp, towerTest: !!opts.towerTest, onBossWord: () => speech.speakDeathPhrase(), onCheckpoint: (n) => { const p = loadProgress(); p.tower ||= { cp: 0 }; p.tower.cp = n; saveProgress(p); }, onShield: openShieldDialog, towerStarsOk: towerStars(loadProgress()).count >= towerStars(loadProgress()).need, towerStarsCheck: () => { const t = towerStars(loadProgress()); return t.count >= t.need; },
  });
  overShown = false;
  winShown = false;
  el.over.hidden = true;
  el.win.hidden = true;
  resetHudCache();

  el.hudLeft.style.setProperty('--hero', h.primary);
  el.hudHero.textContent = h.displayName.toUpperCase();

  el.menu.hidden = true;
  el.levels.hidden = true;
  el.game.hidden = false;
  layout();

  history.pushState({ game: true }, '');
  running = true;
  paused = false; $('#dlg-pause').hidden = true; $('#btn-pause').textContent = '⏸';
  lastTs = 0;
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(frame);
  acquireWakeLock();
}

function exitGame() {
  if (!running && el.game.hidden) return;
  running = false;
  paused = false; $('#dlg-pause').hidden = true;
  cancelAnimationFrame(rafId);
  releaseAllInputs();
  audio.stopBgm();
  releaseWakeLock();
  try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  audio.resumeAfterSpeech();
  engine = null;
  el.over.hidden = true;
  el.win.hidden = true;
  $('#dlg-share').hidden = true;
  el.game.hidden = true;
  if (run.from === 'levels' && hero) {
    openLevels(hero, { push: false }); // l'historique est déjà sur l'écran des niveaux
  } else {
    el.menu.hidden = false;
    refreshCardStats();
  }
  updateRecord();
}

function goMenu() {
  if (history.state && history.state.game) history.back(); // déclenche popstate → exitGame
  else exitGame();
}

window.addEventListener('popstate', () => {
  if (running) exitGame();
  else if (!el.levels.hidden) closeLevels();
});
if (history.state && history.state.game) history.replaceState(null, '');

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (running && !paused) setPaused(true); // interrompu : le jeu se met en pause tout seul
    lastTs = 0;
    releaseAllInputs();
    audio.suspend();
  } else {
    if (!paused) audio.resume();
    lastTs = 0;
    if (running) acquireWakeLock();
  }
});

// ------------------------------------------------------------------ installation PWA
let deferredPrompt = null;
const installBtn = $('#install-btn');
const iosTip = $('#ios-tip');
const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches
  || window.matchMedia('(display-mode: fullscreen)').matches
  || window.matchMedia('(display-mode: minimal-ui)').matches
  || navigator.standalone === true;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  if (!isStandalone()) installBtn.hidden = false;
});

installBtn.addEventListener('click', async () => {
  if (!deferredPrompt) return;
  installBtn.hidden = true;
  deferredPrompt.prompt();
  try { await deferredPrompt.userChoice; } catch { /* ignore */ }
  deferredPrompt = null;
});

window.addEventListener('appinstalled', () => {
  installBtn.hidden = true;
  iosTip.hidden = true;
  deferredPrompt = null;
  toast('Application installée ✔ Lance-la depuis ton écran d’accueil.');
});

(function iosHint() {
  const ua = navigator.userAgent || '';
  const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let dismissed = false;
  try { dismissed = localStorage.getItem('sebgame.iosTipDismissed') === '1'; } catch { /* ignore */ }
  if (isIOS && !isStandalone() && !dismissed) iosTip.hidden = false;
  $('#ios-tip-close').addEventListener('click', () => {
    iosTip.hidden = true;
    try { localStorage.setItem('sebgame.iosTipDismissed', '1'); } catch { /* ignore */ }
  });
})();

// ------------------------------------------------------------------ hors-ligne + service worker
window.addEventListener('offline', () => toast('Hors ligne — le jeu fonctionne quand même 👌'));
window.addEventListener('online', () => toast('De retour en ligne'));

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      let hadController = !!navigator.serviceWorker.controller;
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' });

      const offerUpdate = (worker) => toast('Nouvelle version prête', {
        action: 'Recharger',
        duration: 0,
        onAction: () => worker.postMessage({ type: 'SKIP_WAITING' }),
      });
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        nw?.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(nw);
        });
      });

      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) { hadController = true; return; } // 1re installation : pas de rechargement
        if (reloading) return;
        reloading = true;
        location.reload();
      });

      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    } catch (err) {
      console.warn('Service worker indisponible :', err);
    }
  });
}

// ------------------------------------------------------------------ démarrage
buildMenu();
syncMuteIcons();
syncKid();
if (!navigator.onLine) toast('Hors ligne — le jeu fonctionne quand même 👌');


// ------------------------------------------------------------------ réglages : musiques de fond
const musicList = $('#music-list');
let previewBtn = null;
function buildMusicRows() {
  musicList.textContent = '';
  for (const scene of Object.keys(WORLD_LABELS)) {
    const row = document.createElement('div');
    row.className = 'music-row';
    const label = document.createElement('label');
    label.textContent = WORLD_LABELS[scene];
    label.htmlFor = `music-${scene}`;
    const sel = document.createElement('select');
    sel.id = `music-${scene}`;
    const opts = [['auto', 'Auto (au hasard, selon le décor)'], ...(scene === 'boss' ? [] : [['random', '🎲 Aléatoire (tous les morceaux)']]), ...TRACKS.map((t) => [t.id, `${t.name} — ${t.style}`]), ['off', 'Sans musique']];
    for (const [v, text] of opts) {
      const o = document.createElement('option'); o.value = v; o.textContent = text; sel.appendChild(o);
    }
    sel.value = audio.musicChoice[scene] ?? 'auto';
    const play = document.createElement('button');
    play.type = 'button'; play.textContent = '▶'; play.setAttribute('aria-label', `Écouter la musique : ${WORLD_LABELS[scene]}`);
    const current = () => (sel.value === 'off' ? null : (sel.value === 'auto' || sel.value === 'random') ? audio.trackIdFor(scene) : sel.value);
    sel.addEventListener('change', () => {
      audio.setMusicChoice(scene, sel.value);
      if (previewBtn === play) { audio.unlock(); audio.previewTrack(current()); }
    });
    play.addEventListener('click', () => {
      audio.unlock();
      if (previewBtn === play) { audio.stopPreview(); play.classList.remove('on'); previewBtn = null; return; }
      previewBtn?.classList.remove('on');
      const id = current();
      if (id && audio.previewTrack(id)) { play.classList.add('on'); previewBtn = play; } else { audio.stopPreview(); previewBtn = null; }
    });
    row.append(label, sel, play);
    musicList.appendChild(row);
  }
}
function closeMusic() {
  audio.stopPreview();
  previewBtn = null;
  $('#dlg-music').hidden = true;
}
$('#music-open').addEventListener('click', () => { buildMusicRows(); $('#dlg-music').hidden = false; });
$('#music-close').addEventListener('click', closeMusic);

$('#voice-test').addEventListener('click', () => {
  audio.unlock();
  const msg = speech.test();
  $('#voice-status').textContent = msg;
  setTimeout(() => { if (speech.lastStatus && speech.lastStatus !== 'ok') $('#voice-status').textContent = `${msg} — ${speech.lastStatus}`; }, 1800);
});

const showVersion = () => {
  for (const v of document.querySelectorAll('.app-version')) {
    v.textContent = `Version ${APP_VERSION.replace('v', '')} · ${APP_DATE}${isDevMode() ? ' · MODE TEST' : ''}`;
    v.style.color = isDevMode() ? '#ffd54f' : '';
  }
};
showVersion();
// Mode test : 5 appuis rapprochés sur la ligne de version (menu) = tous les mondes débloqués, rien n'est sauvegardé
{
  let taps = 0; let timer = 0;
  document.querySelector('#app-version')?.addEventListener('click', () => {
    taps++; clearTimeout(timer); timer = setTimeout(() => { taps = 0; }, 2500);
    if (taps >= 5) {
      taps = 0;
      setDevMode(!isDevMode());
      showVersion();
      try { navigator.vibrate?.(60); } catch { /* ignore */ }
    }
  });
}


// ------------------------------------------------------------------ clavier de code (escape game)
const KP_COLS = ['#E53935', '#1E88E5', '#43A047', '#FDD835'];
const KP_EMO = ['🟥', '🟦', '🟩', '🟨'];
let kpShown = false; let kpBuf = '';
function kpRender() {
  const L = engine.level;
  $('#kp-display').innerHTML = [0, 1, 2, 3].map((i) => `<span class="kp-chip">${kpBuf[i] ?? '_'}</span>`).join('');
}
function openKeypad() {
  kpShown = true; kpBuf = ''; paused = true; releaseAllInputs();
  $('#kp-msg').textContent = engine.kid ? 'Essais illimités.' : '3 erreurs et l\'alarme se déclenche !';
  const pad = $('#kp-pad'); pad.innerHTML = '';
  [...'1234567890', '⌫'].forEach((k) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = k;
    b.addEventListener('click', () => kpKey(k)); pad.appendChild(b);
  });
  kpRender(); $('#dlg-keypad').hidden = false;
}
function closeKeypad() {
  kpShown = false; $('#dlg-keypad').hidden = true; engine.closeKeypad(); paused = false; lastTs = 0; releaseAllInputs();
}
function kpKey(k) {
  if (k === '⌫') kpBuf = kpBuf.slice(0, -1);
  else if (kpBuf.length < 4) kpBuf += k;
  kpRender();
  if (kpBuf.length === 4) {
    const r = engine.keypadSubmit(kpBuf);
    if (r.ok) { setTimeout(closeKeypad, 350); return; }
    if (r.alarm) { $('#kp-msg').textContent = '🚨 ALARME !'; setTimeout(closeKeypad, 700); return; }
    kpBuf = ''; kpRender();
    $('#kp-msg').textContent = engine.kid ? 'Raté, réessaie !' : `Code faux. Encore ${r.left} essai${r.left > 1 ? 's' : ''}.`;
  }
}
$('#kp-close').addEventListener('click', closeKeypad);
document.addEventListener('keydown', (e) => {
  if (!kpShown) return;
  if (/^[0-9]$/.test(e.key)) kpKey(e.key); else if (e.key === 'Backspace') kpKey('⌫'); else if (e.key === 'Escape') closeKeypad();
});
setInterval(() => { if (running && engine && engine.keypadOpen && !kpShown) openKeypad(); }, 100);


// ------------------------------------------------------------------ bouclier d'étoiles (Tour du Concepteur)
function openShieldDialog() {
  if (!engine || $('#dlg-stars').hidden === false) return;
  openStars();
  const ts = towerStars(loadProgress());
  const miss = Math.max(0, ts.need - ts.count);
  $('#stars-sub').textContent = `🛡️ Le Concepteur est protégé par un bouclier de ${ts.need} étoiles. Il t'en manque ${miss}, alors il t'a jeté par la fenêtre. Tout est remis à zéro dans la Tour, mais tes étoiles et tes records sont gardés. Les mondes incomplets sont en rouge.`;
  $('#stars-menu').hidden = false; shieldPaused = true; paused = true; releaseAllInputs();
}
let shieldPaused = false;
$('#stars-menu').addEventListener('click', () => { $('#stars-menu').hidden = true; $('#dlg-stars').hidden = true; shieldPaused = false; paused = false; lastTs = 0; goMenu(); });
$('#stars-close').addEventListener('click', () => { $('#stars-menu').hidden = true; if (shieldPaused) { shieldPaused = false; paused = false; lastTs = 0; if (engine?.towerRefused) { $('#dlg-stars').hidden = true; goMenu(); } } });

// Page de test du Concepteur (artefact de démonstration uniquement) : l'artefact pose window.__SEB_TEST avant le chargement.
if (window.__SEB_TEST) {
  window.__seb = {
    start(heroId, level) { try { exitGame(); } catch { /* rien à quitter */ } startGame(HEROES.find((x) => x.id === heroId) || HEROES[0], { level: level || 'pdg', towerTest: !level }); },
    get engine() { return engine; },
  };
}

// Scène de victoire de la tour : un appui ou une touche la passe (après 1,5 s)
window.addEventListener('pointerdown', () => { if (typeof engine !== 'undefined' && engine) engine.skipWinScene?.(); });
window.addEventListener('keydown', () => { if (typeof engine !== 'undefined' && engine) engine.skipWinScene?.(); });
