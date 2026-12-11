// Rendu Canvas 2D (port de RetroCanvasRenderer.kt). Tout est dessiné en formes vectorielles :
// aucun asset image, donc rien à précharger et un rendu net à toutes les résolutions.
import { BlockType, BossPigState, EnemyType, FireTrapPhase } from './entities.js';
import { BgType, TILE_SIZE } from './levels.js';

export const BASE_H = 430; // hauteur logique du monde visible
export const MIN_W = 560; //  largeur logique minimale

const TAU = Math.PI * 2;
const GROUND_Y_REF = 360;
let GROUND_Y_DRAW = 360;
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, "DejaVu Sans Mono", monospace';

// Palette
const SKY = '#6B8CFF';
const GROUND_ORANGE = '#D85800';
const GROUND_DARK = '#882400';
const GROUND_GREEN = '#00A800';
const BRICK_RED = '#B84418';
const BRICK_DARK = '#501800';
const MYSTERY_GOLD = '#FC9838';
const MYSTERY_SHADOW = '#804000';
const MYSTERY_EMPTY = '#8C5226';
const PIPE_GREEN = '#00A800';
const PIPE_LIGHT = '#5CFF5C';
const PIPE_DARK = '#005000';
const WALKER_BROWN = '#A83800';
const WALKER_BEIGE = '#FCBCB0';

let c; // contexte courant

// ---------------------------------------------------------------- primitives
const fillR = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
const strokeR = (col, x, y, w, h, lw) => { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(x, y, w, h); };
const oval = (col, x, y, w, h) => {
  if (w <= 0 || h <= 0) return;
  c.fillStyle = col; c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU); c.fill();
};
const ovalS = (col, x, y, w, h, lw) => {
  if (w <= 0 || h <= 0) return;
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU); c.stroke();
};
const circ = (col, r, x, y) => {
  if (r <= 0) return;
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
};
const circS = (col, r, x, y, lw) => {
  if (r <= 0) return;
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
};
const line = (col, x1, y1, x2, y2, lw) => {
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'butt';
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
};
function rrPath(x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + rr, y);
  c.lineTo(x + w - rr, y);
  c.arcTo(x + w, y, x + w, y + rr, rr);
  c.lineTo(x + w, y + h - rr);
  c.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  c.lineTo(x + rr, y + h);
  c.arcTo(x, y + h, x, y + h - rr, rr);
  c.lineTo(x, y + rr);
  c.arcTo(x, y, x + rr, y, rr);
  c.closePath();
}
const fillRR = (col, x, y, w, h, r) => { rrPath(x, y, w, h, r); c.fillStyle = col; c.fill(); };
const strokeRR = (col, x, y, w, h, r, lw) => { rrPath(x, y, w, h, r); c.strokeStyle = col; c.lineWidth = lw; c.stroke(); };
function polyPath(pts) {
  c.beginPath();
  c.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.closePath();
}
const polyFill = (col, pts) => { polyPath(pts); c.fillStyle = col; c.fill(); };
const polyStroke = (col, pts, lw) => { polyPath(pts); c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = 'miter'; c.stroke(); };
function text(str, x, y, col, size, align = 'left') {
  c.font = `900 ${size}px ${MONO}`;
  c.textBaseline = 'top';
  c.textAlign = align;
  c.fillStyle = col;
  c.fillText(str, x, y);
}

// ---------------------------------------------------------------- monde
// ---------------------------------------------------------------- thèmes visuels
// day = cartoon pastel · night = néon bleu/rose · volcano = néon orange (niveau de feu)
const THEMES = {
  day: {
    kind: 'day', collect: 'coin', skyTop: '#62BDF2', skyBot: '#FFF0D2',
    cloud: '#FFFFFF', hill: '#8FD18A', hillEdge: '#6FB56B', hillSpot: '#B6E8A8', bush: '#63C06E', bushEdge: '#3F9C54',
    soil: '#B5793E', soilDark: '#8A5A2B', grass: '#5FCB5F', grassDark: '#3BA13F',
    brick: '#E58A5B', brickDark: '#A8532D', brickHi: '#FFD0AE',
    gold: '#FFC93C', goldDark: '#C98A00', emptyBlock: '#C9A97D', emptyDark: '#8D6B45',
    pipe: '#2FB9A6', pipeDark: '#167A6B', pipeHi: '#8AF0E1',
    wall: '#B8A6D9', wallDark: '#6D5C99', trim: '#D7CBEE', pole: '#F2F2F2', pennant: '#FF6F91',
  },
  street: {
    kind: 'day', collect: 'horn', road: true, ground: 'road', skyTop: '#8AD0F5', skyBot: '#FFF3D9',
    cloud: '#FFFFFF', hill: '#8FD18A', hillEdge: '#6FB56B', hillSpot: '#B6E8A8', bush: '#63C06E', bushEdge: '#3F9C54',
    soil: '#6B7280', soilDark: '#4B5360', grass: '#C9CED6', grassDark: '#9AA1AD',
    brick: '#E58A5B', brickDark: '#A8532D', brickHi: '#FFD0AE',
    gold: '#FFC93C', goldDark: '#C98A00', emptyBlock: '#C9A97D', emptyDark: '#8D6B45',
    pipe: '#2FB9A6', pipeDark: '#167A6B', pipeHi: '#8AF0E1',
    wall: '#B8A6D9', wallDark: '#6D5C99', trim: '#D7CBEE', pole: '#F2F2F2', pennant: '#FF6F91',
  },
  house: {
    kind: 'day', collect: 'kibble', road: true, ground: 'parquet', indoor: true, cats: true, skyTop: '#F7E6C8', skyBot: '#EFCFA0',
    cloud: '#FFFFFF', hill: '#8FD18A', hillEdge: '#6FB56B', hillSpot: '#B6E8A8', bush: '#63C06E', bushEdge: '#3F9C54',
    soil: '#9A6230', soilDark: '#6E4220', grass: '#D9A15E', grassDark: '#A8692F',
    brick: '#B97A3E', brickDark: '#7A4A1F', brickHi: '#E0A964',
    gold: '#FFC93C', goldDark: '#C98A00', emptyBlock: '#C9A97D', emptyDark: '#8D6B45',
    pipe: '#2FB9A6', pipeDark: '#167A6B', pipeHi: '#8AF0E1',
    wall: '#B8A6D9', wallDark: '#6D5C99', trim: '#D7CBEE', pole: '#F2F2F2', pennant: '#FF6F91',
  },
  beach: {
    kind: 'day', collect: 'shell', road: true, ground: 'sand', sea: true, crabs: true, skyTop: '#4FC3F2', skyBot: '#E6F9FF',
    cloud: '#FFFFFF', hill: '#8FD18A', hillEdge: '#6FB56B', hillSpot: '#B6E8A8', bush: '#63C06E', bushEdge: '#3F9C54',
    soil: '#E3C77E', soilDark: '#C4A55C', grass: '#F7E6AA', grassDark: '#DCC27A',
    brick: '#C98A4B', brickDark: '#8A5A2B', brickHi: '#F0C58A',
    gold: '#FFC93C', goldDark: '#C98A00', emptyBlock: '#C9A97D', emptyDark: '#8D6B45',
    pipe: '#2FB9A6', pipeDark: '#167A6B', pipeHi: '#8AF0E1',
    wall: '#B8A6D9', wallDark: '#6D5C99', trim: '#D7CBEE', pole: '#F2F2F2', pennant: '#FF6F91',
  },
  space: {
    kind: 'neon', collect: 'crystal', space: true, skyTop: '#04030E', skyBot: '#1B0B4D',
    line: '#7CF3FF', line2: '#C77DFF', fill: '#15102E', fill2: '#241A52', gold: '#FFE14D', pipeLine: '#39FF88',
    pole: '#BFEFFF', pennant: '#C77DFF',
  },
  night: {
    kind: 'neon', collect: 'neoncoin', skyTop: '#080618', skyBot: '#2A1260',
    line: '#00E5FF', line2: '#FF2BD6', fill: '#140D30', fill2: '#1D1245', gold: '#FFE14D', pipeLine: '#39FF88',
    pole: '#BFEFFF', pennant: '#FF2BD6',
  },
  volcano: {
    kind: 'neon', collect: 'ruby', skyTop: '#1A0505', skyBot: '#561109',
    line: '#FF6A00', line2: '#FF2D55', fill: '#2A0D0A', fill2: '#3B1410', gold: '#FFD600', pipeLine: '#FFAB00',
    pole: '#FFD9B0', pennant: '#FF2D55',
  },
};
let T = THEMES.day;

// Aperçu : ajoute ?look=night (ou day, volcano) à l'adresse pour voir un autre thème sur n'importe quel niveau.
const LOOK_OVERRIDE = (() => {
  try { return new URLSearchParams(window.location.search).get('look'); } catch { return null; }
})();
const lookFor = (engine) => THEMES[LOOK_OVERRIDE] || THEMES[engine.def.look] || THEMES.day;

const glow = (x, y, r, col, alpha) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.globalAlpha = alpha;
  c.fillStyle = g;
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.fill();
  c.globalAlpha = 1;
};
const halo = (col, alpha, fn) => { c.globalAlpha = alpha; fn(col); c.globalAlpha = 1; };

function drawSkyDecor(viewW, viewH, camX) {
  if (T.indoor) return;
  if (T.kind === 'day') {
    circ('#FFF3B0', 40, viewW - 80, 62);
    circ('#FFE066', 27, viewW - 80, 62);
    return;
  }
  const t = performance.now() / 1000;
  for (let i = 0; i < 46; i++) {
    const baseX = ((i * 211) % 1000) / 1000 * viewW;
    const x = (((baseX - camX * 0.03 * (1 + (i % 3))) % viewW) + viewW) % viewW;
    const y = (((i * 97) % 1000) / 1000) * viewH * 0.5;
    c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i));
    circ('#FFFFFF', i % 5 === 0 ? 1.9 : 1.1, x, y);
  }
  c.globalAlpha = 1;
  if (T === THEMES.night) {
    circ('#E9F8FF', 24, viewW - 80, 68);
    circ('#CDE6F2', 5, viewW - 90, 62);
    circ('#CDE6F2', 3.5, viewW - 72, 76);
    circS(T.line, 24, viewW - 80, 68, 2);
  }
}

export function drawWorld(ctx, engine, viewW, viewH) {
  c = ctx;
  const camX = engine.cameraX;
  const level = engine.level;
  T = lookFor(engine);
  const extraY = Math.max(0, viewH - BASE_H); // en portrait : on garde le sol calé en bas

  // 1. Ciel
  const sky = c.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, T.skyTop);
  sky.addColorStop(1, T.skyBot);
  c.fillStyle = sky;
  c.fillRect(0, 0, viewW, viewH);
  drawSkyDecor(viewW, viewH, camX);
  if (T.indoor) drawWallpaper(viewW, viewH, camX);
  if (T.sea) drawSea(viewW, level.groundY, camX);

  c.save();
  c.translate(0, extraY);

  // 2. Décor parallaxe
  drawBackground(level.backgroundElements, camX, viewW);

  // 3. Château
  drawCastle(level.castleX, level.groundY, camX);
  for (const lamp of level.lamps || []) {
    if (lamp.x - camX > -80 && lamp.x - camX < viewW + 80) drawLamp(lamp, camX, level.groundY);
  }

  // 3.5 Trous (route : vide sombre · plage : eau) + corps des requins enfouis dans le sable
  for (const [hx0, hx1] of level.holes || []) {
    const x0 = hx0 - camX; const x1 = hx1 - camX;
    if (x1 < -10 || x0 > viewW + 10) continue;
    if (level.holeKind !== 'space') drawHoleVoid(x0, x1, level.groundY, level.holeKind === 'water');
  }
  for (const sh of level.sharks || []) {
    if (sh.state === 'burst' && sh.height > 0) drawSharkBody(sh, camX, level.groundY);
  }

  // 4. Blocs
  for (const block of level.blocks) {
    if (block.x + block.width >= camX - 40 && block.x <= camX + viewW + 40) drawBlock(block, camX);
  }

  for (const sh of level.sharks || []) {
    if (sh.state === 'swim') drawSharkFin(sh, camX, level.groundY);
  }
  if (level.switchBox) drawSwitchBox(level.switchBox, camX);
  for (const pole of level.poles || []) {
    if (pole.x - camX > -260 && pole.x - camX < viewW + 260) drawStreetPole(pole, camX);
  }

  // 4.5 Pièges à feu
  for (const trap of level.fireTraps) {
    if (trap.x + trap.width >= camX - 40 && trap.x <= camX + viewW + 40) drawFireTrap(trap, camX);
  }

  // 5. Drapeau
  drawFlagPole(level.flagPole, camX);

  // 6. Cochons roses
  for (const coin of level.coins) {
    if (!coin.collected && coin.x >= camX - 30 && coin.x <= camX + viewW + 30) drawCoin(coin, camX);
  }

  // 7. Ennemis
  for (const enemy of level.enemies) {
    if (enemy.isAlive && enemy.x >= camX - 60 && enemy.x <= camX + viewW + 60) drawEnemy(enemy, camX);
  }
  for (const proj of engine.projectiles) {
    if (proj.active && proj.x >= camX - 30 && proj.x <= camX + viewW + 30) drawProjectile(proj, camX);
  }

  // 7.6 Boss
  if (level.boss.kind && level.boss.kind !== 'pig') {
    if (level.boss.x >= camX - 260 && level.boss.x <= camX + viewW + 260) drawBossKind(level.boss, camX, viewW);
  } else if (level.boss.x >= camX - 100 && level.boss.x <= camX + viewW + 100) drawBossPig(level.boss, camX, viewW);
  for (const bp of engine.bossProjectiles) {
    if (bp.active && bp.x >= camX - 30 && bp.x <= camX + viewW + 30) drawBossProjectile(bp, camX);
  }

  // 7.65 Voitures
  for (const car of level.cars || []) {
    if (car.active && car.x - camX > -160 && car.x - camX < viewW + 160) drawCar(car, camX);
  }

  // 7.7 Gravats d'Arthur
  for (const d of engine.fallingDebris) {
    if (d.x >= camX - 30 && d.x <= camX + viewW + 30) drawFallingDebris(d, camX);
  }

  // 8. Joueur
  drawPlayer(engine.player, engine.hero, camX);

  // 9. Particules + textes flottants
  drawEffects(engine, camX);

  if (engine.def.darkness) drawDarkness(c, engine, camX);
  drawBossBar(level.boss, camX, viewW, level.arena);

  // 10-11. Bandeaux
  if (engine.flagRejectionTimer > 0 && engine.flagRejectionMessage) {
    drawBanner(viewW, engine.flagRejectionMessage, engine.flagRejectionTimer, {
      width: 520, height: 48, fill: 'rgba(183,28,28,0.93)', border: '#FFD700', bw: 3, color: '#FFFFFF', size: 16, pulse: 0.04, freq: 12,
    });
  }
  if (engine.levelAnnouncementTimer > 0 && engine.levelAnnouncementMessage) {
    drawBanner(viewW, engine.levelAnnouncementMessage, engine.levelAnnouncementTimer, {
      width: 460, height: 52, fill: 'rgba(62,10,10,0.93)', border: '#FF5722', bw: 3.5, color: '#FFEB3B', size: 18, pulse: 0.05, freq: 10,
    });
  }

  c.restore();
}

// ---------------------------------------------------------------- niveau de nuit : candélabres, armoire, obscurité
// Immeuble de fond (3 variantes : hauteur, couleur, fenêtres)
function drawBuilding(x, groundY, variant) {
  const neon = T.kind === 'neon';
  const defs = [
    { w: 120, h: 190, col: '#F2C9A0', dark: '#C99A6B', roof: '#B5573A', cols: 3, rows: 4 },
    { w: 100, h: 260, col: '#B9D3EE', dark: '#7FA3C9', roof: '#5C6F8F', cols: 2, rows: 6 },
    { w: 140, h: 150, col: '#E9A9B4', dark: '#C27283', roof: '#8A4A5C', cols: 4, rows: 3 },
  ][variant];
  const top = groundY - defs.h;
  fillR(neon ? T.fill : defs.col, x, top, defs.w, defs.h);
  fillR(neon ? T.line : defs.dark, x + defs.w - 8, top, 8, defs.h);
  fillR(neon ? T.line2 : defs.roof, x - 4, top - 8, defs.w + 8, 10);
  const cw = 20; const ch = 26;
  const gx = (defs.w - 8 - defs.cols * cw) / (defs.cols + 1);
  const gy = (defs.h - 30 - defs.rows * ch) / (defs.rows + 1);
  for (let r = 0; r < defs.rows; r++) {
    for (let k = 0; k < defs.cols; k++) {
      const wx = x + gx + k * (cw + gx);
      const wy = top + 14 + gy + r * (ch + gy);
      const lit = (variant + r * 3 + k) % 4 === 0;
      fillRR(lit ? '#FFE9A3' : '#7FB6E0', wx, wy, cw, ch, 3);
      strokeRR(neon ? T.line : defs.dark, wx, wy, cw, ch, 3, 1.5);
    }
  }
  fillRR(neon ? T.fill2 : defs.dark, x + defs.w / 2 - 12, groundY - 36, 24, 36, 3);
}

// Voiture (vue de profil, roule vers la gauche)
function drawCar(car, camX) {
  const rx = car.x - camX;
  const ry = car.y;
  const w = car.width;
  const h = car.height;
  const body = car.color;
  // ombre
  oval('rgba(0,0,0,0.22)', rx + 6, ry + h - 4, w - 12, 8);
  // carrosserie basse + habitacle
  fillRR(body, rx, ry + 18, w, h - 28, 9);
  strokeRR('#1E1E2A', rx, ry + 18, w, h - 28, 9, 2.5);
  polyFill(body, [[rx + 22, ry + 20], [rx + 36, ry + 3], [rx + w - 40, ry + 3], [rx + w - 22, ry + 20]]);
  polyStroke('#1E1E2A', [[rx + 22, ry + 20], [rx + 36, ry + 3], [rx + w - 40, ry + 3], [rx + w - 22, ry + 20]], 2.5);
  polyFill('#BFE9FF', [[rx + 30, ry + 18], [rx + 41, ry + 7], [rx + w / 2 - 2, ry + 7], [rx + w / 2 - 2, ry + 18]]);
  polyFill('#BFE9FF', [[rx + w / 2 + 3, ry + 7], [rx + w - 44, ry + 7], [rx + w - 30, ry + 18], [rx + w / 2 + 3, ry + 18]]);
  // phare avant (à gauche) + feu arrière
  fillRR('#FFF3B0', rx - 2, ry + 24, 9, 9, 3);
  fillRR('#FF3B30', rx + w - 6, ry + 25, 8, 8, 3);
  glow(rx - 8, ry + 28, 26, '#FFF3B0', 0.35);
  // roues
  for (const wx of [rx + 26, rx + w - 28]) {
    circ('#1E1E2A', 11, wx, ry + h - 8);
    circ('#CBD2DC', 5, wx, ry + h - 8);
    const a = car.wheel;
    line('#1E1E2A', wx - Math.cos(a) * 4, ry + h - 8 - Math.sin(a) * 4, wx + Math.cos(a) * 4, ry + h - 8 + Math.sin(a) * 4, 2);
  }
}

// Candélabre de rue : pivote autour de son pied quand il tombe
function drawStreetPole(pole, camX) {
  const bx = pole.x - camX;
  const by = pole.baseY;
  const H = pole.height;
  const neon = T.kind === 'neon';
  const col = neon ? T.fill2 : '#59627A';
  const edge = neon ? T.line : '#2E3447';
  const warn = pole.state === 'warning' && Math.floor(performance.now() / 110) % 2 === 0;
  c.save();
  c.translate(bx, by);
  c.rotate(pole.dir * pole.angle);
  // pied + fût
  fillRR(col, -11, -14, 22, 14, 3); strokeRR(edge, -11, -14, 22, 14, 3, 2);
  fillR(col, -4, -H, 8, H - 12); strokeR(edge, -4, -H, 8, H - 12, 2);
  // bras + lanterne (côté gauche, vers le joueur)
  line(edge, 0, -H + 4, -30, -H + 4, 6); line(col, 0, -H + 4, -30, -H + 4, 3);
  fillRR(warn ? '#FFB300' : '#FFF3B0', -52, -H + 4, 28, 11, 5);
  strokeRR(warn ? '#FF6F00' : '#FFD54F', -52, -H + 4, 28, 11, 5, 1.8);
  c.restore();
  if (pole.state === 'idle' || pole.state === 'warning') {
    glow(bx - 38, by - H + 18, warn ? 60 : 44, warn ? '#FF9100' : '#FFE98A', warn ? 0.6 : 0.4);
  }
  if (pole.state === 'warning') {
    // triangle d'alerte
    const ax = bx; const ay = by - H - 26;
    polyFill('#FFC400', [[ax, ay - 14], [ax - 14, ay + 10], [ax + 14, ay + 10]]);
    polyStroke('#2E3447', [[ax, ay - 14], [ax - 14, ay + 10], [ax + 14, ay + 10]], 2);
    fillR('#2E3447', ax - 1.5, ay - 6, 3, 9);
    circ('#2E3447', 1.8, ax, ay + 6);
  }
}

// ---- La maison -----------------------------------------------------------------------------
function drawPet(block, rx, ry, w, h) {
  const awake = block.phase === 'awake';
  const warn = block.phase === 'warn';
  const t = performance.now() / 1000;
  const shake = awake ? Math.sin(t * 60) * 1.6 : (warn ? Math.sin(t * 40) * 0.9 : 0);
  const dog = block.kind === 'dog';
  const fur = dog ? '#A8743F' : '#9AA3AD';
  const furD = dog ? '#6E4620' : '#5E6772';
  const belly = dog ? '#E2B882' : '#E6EAEE';
  c.save();
  c.translate(shake, 0);
  // corps couché
  oval(fur, rx, ry + 14, w - 18, h - 14);
  ovalS(furD, rx, ry + 14, w - 18, h - 14, 2.5);
  oval(belly, rx + 14, ry + h - 26, w - 50, 18);
  // queue
  if (dog) {
    c.save(); c.translate(rx + 4, ry + 34); c.rotate(-0.5 + (awake ? Math.sin(t * 30) * 0.4 : 0));
    fillRR(fur, -22, -6, 26, 11, 5); strokeRR(furD, -22, -6, 26, 11, 5, 2); c.restore();
  } else {
    c.save(); c.translate(rx + 4, ry + 44); c.rotate(awake ? -0.9 : -0.2);
    fillRR(fur, -34, -6, 38, 10, 5); strokeRR(furD, -34, -6, 38, 10, 5, 2);
    for (let i = 0; i < 3; i++) line(furD, -28 + i * 9, -6, -28 + i * 9, 3, 2);
    c.restore();
  }
  // tête
  const hx = rx + w - 46; const hy = ry + 6;
  oval(fur, hx, hy, 48, 46); ovalS(furD, hx, hy, 48, 46, 2.5);
  if (dog) {
    oval(furD, hx - 6, hy + 4, 14, 30); // oreille tombante
    oval(belly, hx + 22, hy + 22, 28, 22); ovalS(furD, hx + 22, hy + 22, 28, 22, 2);
    circ('#222', 4.5, hx + 44, hy + 28);
  } else {
    polyFill(fur, [[hx + 4, hy + 8], [hx + 8, hy - 12], [hx + 20, hy + 2]]);
    polyFill(fur, [[hx + 44, hy + 8], [hx + 40, hy - 12], [hx + 28, hy + 2]]);
    polyFill('#F4A6B5', [[hx + 9, hy + 3], [hx + 10, hy - 5], [hx + 15, hy + 2]]);
    polyFill('#F4A6B5', [[hx + 39, hy + 3], [hx + 38, hy - 5], [hx + 33, hy + 2]]);
    polyFill('#F4A6B5', [[hx + 20, hy + 26], [hx + 28, hy + 26], [hx + 24, hy + 31]]);
    for (const sgn of [-1, 1]) for (let i = 0; i < 2; i++) line(furD, hx + 24 + sgn * 6, hy + 30 + i * 3, hx + 24 + sgn * 24, hy + 27 + i * 6, 1.4);
  }
  // yeux : fermés (dort) / fente (alerte) / grands rouges (réveillé)
  const ex = dog ? [hx + 14, hx + 32] : [hx + 14, hx + 34];
  const ey = hy + 18;
  if (block.phase === 'sleep') {
    for (const x of ex) { c.strokeStyle = '#222'; c.lineWidth = 2; c.beginPath(); c.arc(x, ey, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2.5);
    text('z', hx + 40, hy - 6 - (t % 1) * 12, '#6D5C99', 15);
    text('Z', hx + 50, hy - 18 - ((t + 0.5) % 1) * 12, '#6D5C99', 19);
    c.globalAlpha = 1;
  } else {
    for (const x of ex) {
      oval('#FFFFFF', x - 6, ey - 6, 12, awake ? 13 : 8); ovalS('#222', x - 6, ey - 6, 12, awake ? 13 : 8, 1.5);
      circ(awake ? '#E53935' : '#222', 3, x, ey);
    }
    line('#222', ex[0] - 8, ey - 9, ex[0] + 6, ey - 5, 2.4);
    line('#222', ex[1] + 8, ey - 9, ex[1] - 6, ey - 5, 2.4);
    if (awake) {
      fillRR('#7A1F2B', hx + 12, hy + 32, 30, 11, 4);
      for (let i = 0; i < 4; i++) polyFill('#FFFFFF', [[hx + 14 + i * 7, hy + 32], [hx + 18 + i * 7, hy + 32], [hx + 16 + i * 7, hy + 39]]);
    }
  }
  c.restore();
  if (awake) glow(rx + w / 2, ry + h / 2, 90, '#FF1744', 0.22);
}

function drawCat(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y; const w = enemy.width; const h = enemy.height;
  const f = enemy.vx < 0 ? 1 : -1; // le sprite regarde à gauche par défaut
  const step = Math.sin(enemy.animTimer * 6) * 3;
  const cx = rx + w / 2;
  c.save();
  c.translate(cx, 0); c.scale(f, 1); c.translate(-cx, 0);
  const fur = '#F0A04B'; const furD = '#B8651A'; const light = '#FFE0B8';
  // queue
  c.save(); c.translate(rx + w - 4, ry + h - 14); c.rotate(-0.9 + Math.sin(enemy.animTimer * 3) * 0.25);
  fillRR(fur, 0, -5, 22, 9, 4.5); strokeRR(furD, 0, -5, 22, 9, 4.5, 1.8); c.restore();
  // pattes
  oval(furD, rx + 6 + step, ry + h - 9, 11, 9);
  oval(furD, rx + w - 20 - step, ry + h - 9, 11, 9);
  // corps
  oval(fur, rx + 8, ry + 14, w - 10, h - 20); ovalS(furD, rx + 8, ry + 14, w - 10, h - 20, 2.2);
  line(furD, rx + 20, ry + 17, rx + 22, ry + 24, 1.8); line(furD, rx + 28, ry + 17, rx + 30, ry + 24, 1.8);
  // tête
  oval(fur, rx - 2, ry + 2, 26, 24); ovalS(furD, rx - 2, ry + 2, 26, 24, 2.2);
  polyFill(fur, [[rx, ry + 8], [rx + 1, ry - 6], [rx + 9, ry + 3]]);
  polyFill(fur, [[rx + 20, ry + 8], [rx + 19, ry - 6], [rx + 11, ry + 3]]);
  polyStroke(furD, [[rx, ry + 8], [rx + 1, ry - 6], [rx + 9, ry + 3]], 1.8);
  polyStroke(furD, [[rx + 20, ry + 8], [rx + 19, ry - 6], [rx + 11, ry + 3]], 1.8);
  oval(light, rx + 5, ry + 14, 12, 9);
  circ('#FFFFFF', 3.6, rx + 6, ry + 11); circ('#FFFFFF', 3.6, rx + 16, ry + 11);
  circ('#222', 1.8, rx + 5.5, ry + 11.5); circ('#222', 1.8, rx + 15.5, ry + 11.5);
  polyFill('#E8788E', [[rx + 9.5, ry + 15], [rx + 12.5, ry + 15], [rx + 11, ry + 17.5]]);
  line('#555', rx - 4, ry + 15, rx + 4, ry + 16, 1); line('#555', rx + 18, ry + 16, rx + 26, ry + 15, 1);
  c.restore();
}

function drawCrab(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y; const w = enemy.width; const h = enemy.height;
  const t = enemy.animTimer;
  const body = '#E8452E'; const dark = '#9E2414';
  for (let i = 0; i < 3; i++) {
    const o = Math.sin(t * 6 + i) * 3;
    line(dark, rx + 8 + i * 3, ry + h - 14, rx - 2 + i * 2 + o, ry + h - 2, 2.2);
    line(dark, rx + w - 8 - i * 3, ry + h - 14, rx + w + 2 - i * 2 - o, ry + h - 2, 2.2);
  }
  // pinces levées
  const up = Math.sin(t * 3) * 3;
  line(dark, rx + 6, ry + 18, rx - 2, ry + 6 + up, 3.5); line(dark, rx + w - 6, ry + 18, rx + w + 2, ry + 6 - up, 3.5);
  circ(body, 8, rx - 3, ry + 5 + up); circ(body, 8, rx + w + 3, ry + 5 - up);
  polyFill('#FFF1E8', [[rx - 3, ry + 5 + up], [rx - 10, ry - 2 + up], [rx - 8, ry + 8 + up]]);
  polyFill('#FFF1E8', [[rx + w + 3, ry + 5 - up], [rx + w + 10, ry - 2 - up], [rx + w + 8, ry + 8 - up]]);
  oval(body, rx + 2, ry + 12, w - 4, h - 20); ovalS(dark, rx + 2, ry + 12, w - 4, h - 20, 2.4);
  line(dark, rx + 14, ry + 14, rx + 14, ry + 8, 2); line(dark, rx + w - 14, ry + 14, rx + w - 14, ry + 8, 2);
  circ('#FFFFFF', 4.4, rx + 14, ry + 7); circ('#FFFFFF', 4.4, rx + w - 14, ry + 7);
  circ('#1B1030', 2, rx + 14, ry + 7.5); circ('#1B1030', 2, rx + w - 14, ry + 7.5);
  c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.arc(rx + w / 2, ry + 20, 6, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
}

function drawGull(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y; const w = enemy.width;
  const flap = Math.sin(enemy.animTimer * 2.2) * 12;
  const dir = enemy.vx < 0 ? 1 : -1;
  const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  polyFill('#FFFFFF', [[rx + 12, ry + 16], [rx + 2, ry + 2 - flap], [rx + 22, ry + 12]]);
  polyStroke('#90A4AE', [[rx + 12, ry + 16], [rx + 2, ry + 2 - flap], [rx + 22, ry + 12]], 1.6);
  oval('#FFFFFF', rx + 5, ry + 14, w - 8, 16); ovalS('#90A4AE', rx + 5, ry + 14, w - 8, 16, 1.8);
  polyFill('#FFFFFF', [[rx + 22, ry + 16], [rx + 34, ry + 4 - flap], [rx + 30, ry + 18]]);
  polyStroke('#90A4AE', [[rx + 22, ry + 16], [rx + 34, ry + 4 - flap], [rx + 30, ry + 18]], 1.6);
  circ('#FFFFFF', 7, rx + 4, ry + 16); circS('#90A4AE', 7, rx + 4, ry + 16, 1.6);
  polyFill('#FFB300', [[rx - 3, ry + 15], [rx - 12, ry + 18], [rx - 3, ry + 20]]);
  circ('#1B1030', 1.8, rx + 3, ry + 14);
  line('#E53935', rx + 6, ry + 11, rx + 1, ry + 12, 1.6);
  c.restore();
}

// décor de la maison
function drawHouseDecor(x, y, type) {
  switch (type) {
    case BgType.WINDOW: {
      const w = 96; const h = 118; const top = y - 190;
      fillRR('#FFFFFF', x, top, w, h, 5); strokeRR('#B89B73', x, top, w, h, 5, 3);
      fillR('#9AD7F5', x + 6, top + 6, w - 12, h - 12);
      fillR('#CBEFFF', x + 6, top + 6, w - 12, 26);
      line('#FFFFFF', x + w / 2, top + 6, x + w / 2, top + h - 6, 3.5); line('#FFFFFF', x + 6, top + h / 2, x + w - 6, top + h / 2, 3.5);
      polyFill('#E27D8C', [[x - 8, top - 6], [x + 22, top - 6], [x + 10, top + h + 16], [x - 8, top + h + 16]]);
      polyFill('#E27D8C', [[x + w + 8, top - 6], [x + w - 22, top - 6], [x + w - 10, top + h + 16], [x + w + 8, top + h + 16]]);
      line('#7A4A1F', x - 14, top - 8, x + w + 14, top - 8, 4);
      fillR('#C9A97D', x - 4, top + h, w + 8, 7);
      break;
    }
    case BgType.SOFA: {
      const w = 170;
      fillRR('#6C8FD6', x + 6, y - 78, w - 12, 62, 12); strokeRR('#3E5DA0', x + 6, y - 78, w - 12, 62, 12, 2.5);
      fillRR('#7FA0E6', x, y - 50, w, 36, 10); strokeRR('#3E5DA0', x, y - 50, w, 36, 10, 2.5);
      fillRR('#8DAEF0', x + 14, y - 56, w / 2 - 18, 26, 8); fillRR('#8DAEF0', x + w / 2 + 4, y - 56, w / 2 - 18, 26, 8);
      fillRR('#3E5DA0', x + 10, y - 14, 10, 14, 2); fillRR('#3E5DA0', x + w - 20, y - 14, 10, 14, 2);
      fillRR('#F2C14E', x + w - 44, y - 82, 26, 26, 5); line('#C99A22', x + w - 40, y - 78, x + w - 22, y - 60, 2);
      break;
    }
    case BgType.SHELF: {
      const w = 110; const h = 210; const top = y - h;
      fillRR('#9A6230', x, top, w, h, 4); strokeRR('#6E4220', x, top, w, h, 4, 3);
      const cols = ['#E53935', '#1E88E5', '#FDD835', '#43A047', '#8E24AA', '#FB8C00'];
      for (let r = 0; r < 4; r++) {
        const sy = top + 12 + r * 50;
        fillR('#C28A4E', x + 6, sy + 40, w - 12, 5);
        let bx = x + 10;
        for (let k = 0; k < 6 && bx < x + w - 14; k++) {
          const bw = 8 + ((k + r) % 3) * 3; const bh = 26 + ((k * 7 + r * 3) % 12);
          fillR(cols[(k + r * 2) % cols.length], bx, sy + 40 - bh, bw, bh); bx += bw + 2;
        }
      }
      break;
    }
    case BgType.PLANT: {
      fillRR('#C8683F', x, y - 34, 36, 34, 5); strokeRR('#8A3F20', x, y - 34, 36, 34, 5, 2);
      fillR('#8A3F20', x - 3, y - 38, 42, 8);
      for (let i = 0; i < 6; i++) {
        const a = -2.5 + i * 0.5;
        c.save(); c.translate(x + 18, y - 38); c.rotate(a + 1.57);
        oval('#43A047', -6, -52 - (i % 2) * 10, 12, 46 + (i % 2) * 10); ovalS('#2E7D32', -6, -52 - (i % 2) * 10, 12, 46 + (i % 2) * 10, 1.5);
        c.restore();
      }
      break;
    }
    case BgType.FRAME: {
      fillRR('#7A4A1F', x, y, 64, 50, 3);
      fillR('#CDE8F5', x + 5, y + 5, 54, 40);
      polyFill('#7BC47F', [[x + 5, y + 45], [x + 22, y + 22], [x + 38, y + 45]]);
      polyFill('#5BA862', [[x + 28, y + 45], [x + 44, y + 28], [x + 59, y + 45]]);
      circ('#FFE066', 6, x + 46, y + 14);
      break;
    }
    default: break;
  }
}

// décor de la plage
function drawBeachDecor(x, y, type) {
  switch (type) {
    case BgType.PALM: {
      c.save(); c.translate(x, y);
      c.strokeStyle = '#8A5A2B'; c.lineWidth = 12; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(14, -80, -4, -150); c.stroke();
      c.strokeStyle = '#B07A3E'; c.lineWidth = 4;
      c.beginPath(); c.moveTo(-2, -6); c.quadraticCurveTo(12, -80, -6, -148); c.stroke();
      c.lineCap = 'butt';
      for (let i = 0; i < 6; i++) {
        c.save(); c.translate(-4, -150); c.rotate(-2.6 + i * 0.5);
        oval('#3FAE5A', 0, -7, 62, 14); ovalS('#25803D', 0, -7, 62, 14, 1.8);
        c.restore();
      }
      circ('#6B4A2B', 6, 0, -146); circ('#6B4A2B', 6, -10, -142);
      c.restore();
      break;
    }
    case BgType.UMBRELLA: {
      line('#8A5A2B', x, y, x, y - 100, 4);
      polyFill('#FF5252', [[x - 54, y - 92], [x, y - 128], [x + 54, y - 92]]);
      polyFill('#FFFFFF', [[x - 18, y - 106], [x, y - 128], [x + 18, y - 106]]);
      polyFill('#FFFFFF', [[x + 18, y - 106], [x + 54, y - 92], [x + 36, y - 92]]);
      polyStroke('#C62828', [[x - 54, y - 92], [x, y - 128], [x + 54, y - 92]], 2);
      fillRR('#4FC3F7', x - 40, y - 12, 80, 10, 5);
      break;
    }
    case BgType.SANDCASTLE: {
      fillR('#E3C27A', x, y - 28, 70, 28);
      for (let i = 0; i < 4; i++) fillR('#E3C27A', x + i * 20, y - 38, 12, 10);
      fillR('#D4AE62', x + 24, y - 54, 22, 26);
      for (let i = 0; i < 2; i++) fillR('#D4AE62', x + 24 + i * 12, y - 62, 10, 8);
      polyFill('#FF5252', [[x + 35, y - 62], [x + 35, y - 76], [x + 48, y - 70]]);
      line('#8A5A2B', x + 35, y - 62, x + 35, y - 78, 1.6);
      fillRR('#C79A45', x + 28, y - 18, 14, 18, 7);
      break;
    }
    default: break;
  }
}

// mer à l'horizon (plage)
function drawSea(viewW, groundY, camX) {
  const t = performance.now() / 1000;
  const top = groundY - 78;
  const g = c.createLinearGradient(0, top, 0, groundY);
  g.addColorStop(0, '#6FD3F7'); g.addColorStop(1, '#2AA6D8');
  c.fillStyle = g; c.fillRect(0, top, viewW, 78);
  fillR('#BFEFFF', 0, top, viewW, 3);
  for (let i = 0; i < 12; i++) {
    const wx = (((i * 97 - camX * 0.2 + t * 14) % (viewW + 60)) + viewW + 60) % (viewW + 60) - 30;
    line('rgba(255,255,255,0.55)', wx, top + 14 + (i % 4) * 16, wx + 28, top + 14 + (i % 4) * 16, 2);
  }
  // petit voilier
  const sx = ((viewW * 0.7 - camX * 0.12) % (viewW + 120) + viewW + 120) % (viewW + 120) - 60;
  polyFill('#FFFFFF', [[sx, top - 2], [sx, top - 34], [sx + 20, top - 2]]);
  polyFill('#FF5252', [[sx - 4, top - 2], [sx - 4, top - 24], [sx - 16, top - 2]]);
  fillRR('#8A5A2B', sx - 14, top - 2, 38, 7, 3);
}

// papier peint (maison)
function drawWallpaper(viewW, viewH, camX) {
  const sp = 64;
  c.globalAlpha = 0.28;
  for (let x = -(((camX * 0.6) % (sp * 2)) + sp * 2); x < viewW + sp; x += sp * 2) fillR('#E8B98A', x, 0, sp, viewH);
  c.globalAlpha = 1;
  fillR('#B87B44', 0, 330, viewW, 30);
  fillR('#E7C79B', 0, 326, viewW, 5);
}

function drawHoleVoid(x0, x1, groundY, water) {
  if (water) {
    const t = performance.now() / 1000;
    const g = c.createLinearGradient(0, groundY, 0, groundY + 260);
    g.addColorStop(0, '#46C2F2'); g.addColorStop(1, '#0B4F86');
    c.fillStyle = g; c.fillRect(x0, groundY + 6, x1 - x0, 400);
    c.save(); c.beginPath(); c.rect(x0, groundY - 20, x1 - x0, 60); c.clip();
    c.beginPath(); c.moveTo(x0, groundY + 40);
    for (let x = x0; x <= x1; x += 4) c.lineTo(x, groundY + 6 + Math.sin(x * 0.12 + t * 3) * 3.2);
    c.lineTo(x1, groundY + 40); c.closePath(); c.fillStyle = '#7FDCFF'; c.fill();
    c.restore();
    for (let k = 0; k < 3; k++) {
      const bx = x0 + 12 + ((k * 37 + t * 20) % Math.max(10, x1 - x0 - 24));
      circS('rgba(255,255,255,0.7)', 3 + k, bx, groundY + 40 + ((t * 30 + k * 25) % 70), 1.4);
    }
    return;
  }
  const g = c.createLinearGradient(0, groundY, 0, groundY + 260);
  g.addColorStop(0, '#3A3F4B'); g.addColorStop(1, '#0E1016');
  c.fillStyle = g; c.fillRect(x0, groundY, x1 - x0, 400);
  for (let k = 0; k < 4; k++) {
    const xx = x0 + 6 + k * ((x1 - x0 - 12) / 3);
    line('#2A2E38', xx, groundY + 8, xx + 4, groundY + 70, 3);
  }
  polyFill('#6B7280', [[x0, groundY], [x0 + 12, groundY], [x0, groundY + 22]]);
  polyFill('#6B7280', [[x1, groundY], [x1 - 12, groundY], [x1, groundY + 22]]);
}

// Requin : corps qui jaillit (dessiné AVANT le sable pour que la base soit enfouie) + aileron en surface
function drawSharkBody(sh, camX, groundY) {
  const x = sh.fx - camX;
  const top = groundY - sh.height;
  const body = '#6C7B8B'; const dark = '#3E4A57';
  oval(body, x - 30, top + 14, 60, sh.height + 40); ovalS(dark, x - 30, top + 14, 60, sh.height + 40, 2.6);
  oval('#E8EEF3', x - 17, top + 34, 34, Math.max(10, sh.height - 8));
  // gueule ouverte
  polyFill('#7A1F2B', [[x - 30, top + 24], [x, top - 4], [x + 30, top + 24], [x + 22, top + 40], [x - 22, top + 40]]);
  polyStroke(dark, [[x - 30, top + 24], [x, top - 4], [x + 30, top + 24], [x + 22, top + 40], [x - 22, top + 40]], 2.4);
  for (let i = 0; i < 6; i++) {
    polyFill('#FFFFFF', [[x - 24 + i * 9.6, top + 22 + Math.abs(i - 2.5) * -2], [x - 19 + i * 9.6, top + 22 + Math.abs(i - 2.5) * -2], [x - 21.5 + i * 9.6, top + 33]]);
  }
  circ('#FFFFFF', 5.5, x - 15, top + 52); circ('#FFFFFF', 5.5, x + 15, top + 52);
  circ('#111', 2.6, x - 15, top + 53); circ('#111', 2.6, x + 15, top + 53);
  // nageoire
  polyFill(body, [[x + 28, top + 70], [x + 54, top + 96], [x + 28, top + 100]]);
  polyStroke(dark, [[x + 28, top + 70], [x + 54, top + 96], [x + 28, top + 100]], 2);
}

function drawSharkFin(sh, camX, groundY) {
  const x = sh.fx - camX;
  const t = performance.now() / 1000;
  oval('rgba(0,0,0,0.18)', x - 28, groundY - 3, 56, 7);
  polyFill('#6C7B8B', [[x - 16, groundY], [x - 2, groundY - 34], [x + 18, groundY]]);
  polyStroke('#3E4A57', [[x - 16, groundY], [x - 2, groundY - 34], [x + 18, groundY]], 2.4);
  for (let k = 0; k < 2; k++) circS('rgba(255,255,255,0.6)', 10 + k * 9 + (t * 20) % 8, x, groundY, 1.4);
}

// ---- L'espace -------------------------------------------------------------------------------
function drawSpaceDecor(x, y, type) {
  switch (type) {
    case BgType.PLANET: {
      const g = c.createRadialGradient(x - 14, y - 14, 4, x, y, 58);
      g.addColorStop(0, '#FFB27A'); g.addColorStop(1, '#C0392B');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 54, 0, TAU); c.fill();
      c.globalAlpha = 0.28; fillRR('#7A1F12', x - 40, y - 8, 70, 9, 4); fillRR('#7A1F12', x - 24, y + 14, 56, 8, 4); c.globalAlpha = 1;
      circS('rgba(255,200,160,0.6)', 54, x, y, 2);
      break;
    }
    case BgType.RINGPLANET: {
      const g = c.createRadialGradient(x - 12, y - 12, 4, x, y, 44);
      g.addColorStop(0, '#9AF0FF'); g.addColorStop(1, '#2F6CC9');
      c.save();
      c.strokeStyle = 'rgba(255,224,150,0.85)'; c.lineWidth = 7;
      c.beginPath(); c.ellipse(x, y, 82, 20, -0.35, Math.PI, TAU); c.stroke();
      c.fillStyle = g; c.beginPath(); c.arc(x, y, 42, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(x, y, 82, 20, -0.35, 0, Math.PI); c.stroke();
      c.restore();
      break;
    }
    case BgType.ASTEROID: {
      polyFill('#5A5078', [[x - 16, y - 4], [x - 6, y - 14], [x + 10, y - 12], [x + 18, y], [x + 8, y + 12], [x - 8, y + 11]]);
      polyStroke('#8B80B5', [[x - 16, y - 4], [x - 6, y - 14], [x + 10, y - 12], [x + 18, y], [x + 8, y + 12], [x - 8, y + 11]], 1.6);
      circ('#3E3659', 3, x - 2, y - 2); circ('#3E3659', 2, x + 8, y + 3);
      break;
    }
    default: break;
  }
}

function drawAlien(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y; const w = enemy.width; const h = enemy.height;
  const t = enemy.animTimer;
  const step = Math.sin(t * 6) * 3;
  const body = '#6BFF8E'; const dark = '#1E9B45';
  // antennes
  line(dark, rx + 12, ry + 8, rx + 8, ry - 6 + Math.sin(t * 3) * 2, 2); circ('#FF4DDA', 3.2, rx + 8, ry - 6 + Math.sin(t * 3) * 2);
  line(dark, rx + w - 12, ry + 8, rx + w - 8, ry - 6 - Math.sin(t * 3) * 2, 2); circ('#FF4DDA', 3.2, rx + w - 8, ry - 6 - Math.sin(t * 3) * 2);
  oval(dark, rx + 6 + step, ry + h - 9, 12, 9); oval(dark, rx + w - 18 - step, ry + h - 9, 12, 9);
  oval(body, rx + 1, ry + 4, w - 2, h - 10); ovalS(dark, rx + 1, ry + 4, w - 2, h - 10, 2.4);
  // gros œil unique
  circ('#FFFFFF', 10, rx + w / 2, ry + 18); circS(dark, 10, rx + w / 2, ry + 18, 1.8);
  circ('#1B1030', 4.6, rx + w / 2 + (enemy.vx > 0 ? 2.5 : -2.5), ry + 18.5);
  c.strokeStyle = dark; c.lineWidth = 2; c.beginPath(); c.arc(rx + w / 2, ry + 29, 6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  glow(rx + w / 2, ry + h / 2, 30, '#6BFF8E', 0.18);
}

function drawUfo(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y; const w = enemy.width;
  const t = enemy.animTimer;
  // faisceau discret
  glow(rx + w / 2, ry + 26, 34, '#9CFFF0', 0.18);
  oval('#9AF0FF', rx + 9, ry - 2, w - 18, 18); ovalS('#3AA7C7', rx + 9, ry - 2, w - 18, 18, 1.8);
  oval('#FFFFFF', rx + 14, ry + 1, 8, 5);
  oval('#B9B9D6', rx - 4, ry + 10, w + 8, 16); ovalS('#6C6C94', rx - 4, ry + 10, w + 8, 16, 2.2);
  for (let i = 0; i < 4; i++) {
    const on = Math.floor(t * 0.7 + i) % 2 === 0;
    circ(on ? '#FFE14D' : '#FF4DDA', 2.4, rx + 6 + i * ((w - 12) / 3), ry + 20);
  }
}

function drawLamp(lamp, camX, groundY) {
  const rx = lamp.x - camX;
  const top = groundY - 150;
  const neon = T.kind === 'neon';
  const poleCol = neon ? T.fill2 : '#6D5C99';
  const edge = neon ? T.line : '#3B2F63';
  fillR(poleCol, rx - 4, top, 8, 150);
  strokeR(edge, rx - 4, top, 8, 150, 1.5);
  fillRR(poleCol, rx - 9, groundY - 12, 18, 12, 3);
  strokeRR(edge, rx - 9, groundY - 12, 18, 12, 3, 1.5);
  line(edge, rx, top + 2, rx + 28, top + 2, 5);
  line(poleCol, rx, top + 2, rx + 28, top + 2, 2.5);
  fillRR('#FFF3B0', rx + 14, top + 2, 28, 10, 5);
  strokeRR('#FFD54F', rx + 14, top + 2, 28, 10, 5, 1.5);
  glow(rx + 28, top + 14, 46, '#FFE98A', 0.55);
}

function drawSwitchBox(box, camX) {
  const rx = box.x - camX;
  const ry = box.y;
  const w = box.width;
  const h = box.height;
  const neon = T.kind === 'neon';
  const on = box.activated;
  const accent = on ? '#39FF88' : '#FFE14D';
  if (!on) glow(rx + w / 2, ry + h / 2, 62, '#FFE14D', 0.22 + 0.14 * Math.sin(performance.now() / 260));
  fillRR(neon ? T.fill2 : '#8FA3B8', rx, ry, w, h, 6);
  strokeRR(neon ? (on ? '#39FF88' : T.line) : '#4D5F73', rx, ry, w, h, 6, 2.5);
  line(neon ? T.line : '#4D5F73', rx + w / 2, ry + 5, rx + w / 2, ry + h - 5, 1.8);
  polyFill(accent, [[rx + w * 0.58, ry + 11], [rx + w * 0.3, ry + h * 0.5], [rx + w * 0.47, ry + h * 0.5],
    [rx + w * 0.4, ry + h * 0.84], [rx + w * 0.72, ry + h * 0.4], [rx + w * 0.52, ry + h * 0.4]]);
  circ(on ? '#39FF88' : '#FF2D55', 4, rx + w - 9, ry + 9);
  if (!on && box.near) {
    text('↓ ENCLENCHER', rx + w / 2, ry - 12 - Math.abs(Math.sin(performance.now() / 220)) * 4, '#FFE14D', 13, 'center');
  }
}

let darkCv = null;
let darkCtx = null;
/** Voile sombre avec des trous de lumière : chaque candélabre éclaire une zone, le héros garde une petite lueur. */
function drawDarkness(main, engine, camX) {
  const level = engine.level;
  const cvs = main.canvas;
  if (!darkCv) { darkCv = document.createElement('canvas'); darkCtx = darkCv.getContext('2d'); }
  if (darkCv.width !== cvs.width || darkCv.height !== cvs.height) { darkCv.width = cvs.width; darkCv.height = cvs.height; }
  const d = darkCtx;
  const tr = main.getTransform();
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, darkCv.width, darkCv.height);
  d.fillStyle = 'rgba(4,3,16,0.84)';
  d.fillRect(0, 0, darkCv.width, darkCv.height);
  d.setTransform(tr);
  d.globalCompositeOperation = 'destination-out';

  const box = level.switchBox;
  const boost = box && box.activated ? Math.min(1, box.glowTimer / 1.2) : 0;
  const hole = (cx, cy, r, squash) => {
    d.save();
    d.translate(cx, cy);
    d.scale(1, squash);
    const g = d.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.62, 'rgba(0,0,0,0.92)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = g;
    d.beginPath();
    d.arc(0, 0, r, 0, TAU);
    d.fill();
    d.restore();
  };
  for (const lamp of level.lamps || []) {
    const lx = lamp.x + 28 - camX;
    if (lx < -900 || lx > 1900) continue;
    hole(lx, level.groundY - 80, 215 + boost * 900, 0.78);
  }
  const p = engine.player;
  hole(p.x + p.width / 2 - camX, p.y + p.height / 2, 78, 1);
  const bb = level.boss;
  if (bb && bb.kind === 'bat' && bb.state !== 'DEFEATED') hole(bb.x + bb.width / 2 - camX, bb.y + bb.height / 2, 130, 0.9);

  d.globalCompositeOperation = 'source-over';
  main.save();
  main.setTransform(1, 0, 0, 1, 0, 0);
  main.drawImage(darkCv, 0, 0);
  main.restore();
}

// ---------------------------------------------------------------- décor
function drawBackground(elements, camX, viewW) {
  for (const el of elements) {
    let parallax;
    switch (el.type) {
      case BgType.CLOUD_SMALL:
      case BgType.CLOUD_LARGE: parallax = 0.35; break;
      case BgType.HILL_SMALL:
      case BgType.HILL_LARGE: parallax = 0.5; break;
      case BgType.BUILDING_A:
      case BgType.BUILDING_B:
      case BgType.BUILDING_C:
      case BgType.WINDOW:
      case BgType.SOFA:
      case BgType.SHELF:
      case BgType.FRAME: parallax = 0.6; break;
      case BgType.PALM:
      case BgType.UMBRELLA:
      case BgType.SANDCASTLE: parallax = 0.7; break;
      case BgType.PLANET: parallax = 0.18; break;
      case BgType.RINGPLANET: parallax = 0.28; break;
      case BgType.ASTEROID: parallax = 0.5; break;
      default: parallax = 0.8;
    }
    const rx = el.x - camX * parallax;
    if (rx < -200 || rx > viewW + 200) continue;
    switch (el.type) {
      case BgType.CLOUD_SMALL: drawCloud(rx, el.y, false); break;
      case BgType.CLOUD_LARGE: drawCloud(rx, el.y, true); break;
      case BgType.HILL_SMALL: drawHill(rx, el.y, false); break;
      case BgType.HILL_LARGE: drawHill(rx, el.y, true); break;
      case BgType.BUSH_SMALL: drawBush(rx, el.y, false); break;
      case BgType.BUSH_LARGE: drawBush(rx, el.y, true); break;
      case BgType.BUILDING_A: drawBuilding(rx, el.y, 0); break;
      case BgType.BUILDING_B: drawBuilding(rx, el.y, 1); break;
      case BgType.BUILDING_C: drawBuilding(rx, el.y, 2); break;
      case BgType.WINDOW: case BgType.SOFA: case BgType.SHELF: case BgType.PLANT: case BgType.FRAME: drawHouseDecor(rx, el.y, el.type); break;
      case BgType.PALM: case BgType.UMBRELLA: case BgType.SANDCASTLE: drawBeachDecor(rx, el.y, el.type); break;
      case BgType.PLANET: case BgType.RINGPLANET: case BgType.ASTEROID: drawSpaceDecor(rx, el.y, el.type); break;
      default: break;
    }
  }
}

function drawCloud(x, y, large) {
  const w = large ? 110 : 75;
  const h = large ? 44 : 32;
  if (T.kind === 'day') {
    fillRR(T.cloud, x, y + h * 0.45, w, h * 0.55, h * 0.27);
    circ(T.cloud, h * 0.38, x + w * 0.3, y + h * 0.5);
    circ(T.cloud, h * 0.5, x + w * 0.55, y + h * 0.38);
    circ(T.cloud, h * 0.32, x + w * 0.78, y + h * 0.55);
    c.globalAlpha = 0.18;
    fillRR('#7FB5E0', x + 3, y + h * 0.82, w - 6, h * 0.18, h * 0.09);
    c.globalAlpha = 1;
  } else {
    fillRR(T.fill2, x, y + h * 0.35, w, h * 0.65, h * 0.32);
    halo(T.line, 0.65, (col) => strokeRR(col, x, y + h * 0.35, w, h * 0.65, h * 0.32, 1.5));
  }
}

function drawHill(x, groundY, large) {
  const w = large ? 160 : 90;
  const h = large ? 75 : 42;
  c.beginPath();
  c.moveTo(x, groundY);
  c.quadraticCurveTo(x + w / 2, groundY - h * 1.5, x + w, groundY);
  c.closePath();
  if (T.kind === 'day') {
    c.fillStyle = T.hill; c.fill();
    c.strokeStyle = T.hillEdge; c.lineWidth = 2; c.stroke();
    oval(T.hillSpot, x + w * 0.28, groundY - h * 0.62, w * 0.14, h * 0.16);
    oval(T.hillSpot, x + w * 0.58, groundY - h * 0.45, w * 0.1, h * 0.12);
  } else {
    c.fillStyle = T.fill; c.fill();
    halo(T.line2, 0.85, (col) => { c.strokeStyle = col; c.lineWidth = 2; c.stroke(); });
    circ(T.line, 3, x + w * 0.35, groundY - h * 0.45);
    circ(T.line, 2.5, x + w * 0.65, groundY - h * 0.35);
  }
}

function drawBush(x, groundY, large) {
  const w = large ? 90 : 60;
  const h = 26;
  if (T.kind === 'day') {
    const n = large ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const bx = x + (w / n) * (i + 0.5);
      circ(T.bushEdge, h * 0.62 + 1.5, bx, groundY - h * 0.45);
    }
    for (let i = 0; i < n; i++) {
      const bx = x + (w / n) * (i + 0.5);
      circ(T.bush, h * 0.62, bx, groundY - h * 0.45);
    }
  } else {
    fillRR(T.fill2, x, groundY - h, w, h, 13);
    halo(T.line, 0.7, (col) => strokeRR(col, x, groundY - h, w, h, 13, 1.5));
  }
}

function drawCastle(x, groundY, camX) {
  const rx = x - camX;
  const baseW = 200;
  const baseH = 150;
  const cy = groundY - baseH;
  const neon = T.kind === 'neon';
  const wall = neon ? T.fill2 : T.wall;
  const edge = neon ? T.line : T.wallDark;
  const trim = neon ? T.fill : T.trim;
  fillR(wall, rx, cy, baseW, baseH);
  strokeR(edge, rx, cy, baseW, baseH, 4);
  fillR(trim, rx + 50, cy - 60, 100, 60);
  strokeR(edge, rx + 50, cy - 60, 100, 60, 3);
  fillRR(neon ? '#05030F' : '#4B3A73', rx + 75, groundY - 70, 50, 70, 25);
  if (neon) halo(T.line2, 0.8, (col) => strokeRR(col, rx + 75, groundY - 70, 50, 70, 25, 2));
  line(T.pole, rx + 100, cy - 60, rx + 100, cy - 100, 3);
  polyFill(T.pennant, [[rx + 100, cy - 100], [rx + 130, cy - 88], [rx + 100, cy - 76]]);
}

// Groin de cochon : petit emblème des blocs à surprises
function drawSnout(cx, cy, s, fill, edge) {
  // Emblème des blocs surprise : un « ? » bien gras
  c.font = `900 ${Math.round(s * 1.25)}px ${MONO}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineWidth = 3;
  c.strokeStyle = fill;
  c.strokeText('?', cx, cy + 1);
  c.fillStyle = edge;
  c.fillText('?', cx, cy + 1);
}

function drawBlock(block, camX) {
  const rx = block.x - camX;
  const ry = block.y - block.bumpOffset;
  const w = block.width;
  const h = block.height;
  const neon = T.kind === 'neon';

  switch (block.type) {
    case BlockType.GROUND:
      if (neon) {
        fillR(T.fill, rx, ry, w, h);
        halo(T.line, 0.3, (col) => fillR(col, rx, ry + 3, w, 5));
        fillR(T.line, rx, ry, w, 3);
        halo(T.line2, 0.5, (col) => { circ(col, 2, rx + 10, ry + 22); circ(col, 2, rx + 29, ry + 30); });
        halo('#FFFFFF', 0.08, (col) => fillR(col, rx, ry + 8, w, 3));
      } else if (T.road) {
        // Trottoir (bordure claire) + chaussée
        fillR(T.soil, rx, ry, w, h);
        fillR(T.soilDark, rx, ry + h - 6, w, 6);
        fillR(T.grass, rx, ry, w, 10);
        fillR(T.grassDark, rx, ry + 9, w, 3);
        if (T.ground === 'parquet') {
          line(T.soilDark, rx + w - 1, ry, rx + w - 1, ry + h, 1.5);
          if (Math.floor(block.x / TILE_SIZE) % 3 === 0) line(T.grassDark, rx + 4, ry + 4, rx + 18, ry + 4, 1.5);
          line(T.soilDark, rx, ry + 22, rx + w, ry + 22, 1);
        } else if (T.ground === 'sand') {
          const k = Math.floor(block.x / TILE_SIZE);
          circ(T.soilDark, 1.6, rx + 9 + (k % 3) * 4, ry + 22);
          circ(T.grassDark, 1.8, rx + 27, ry + 5);
          if (k % 5 === 0) { oval('#FFB3C7', rx + 12, ry - 3, 10, 6); line('#E88AA5', rx + 17, ry - 3, rx + 17, ry + 3, 1); }
        } else {
          if (Math.floor(block.x / TILE_SIZE) % 2 === 0) line(T.grassDark, rx + w - 1, ry, rx + w - 1, ry + 9, 1.5);
          circ(T.soilDark, 2, rx + 11, ry + 26);
          circ('#8B93A1', 1.8, rx + 28, ry + 31);
        }
      } else {
        fillR(T.soil, rx, ry, w, h);
        fillR(T.soilDark, rx, ry + h - 6, w, 6);
        circ(T.soilDark, 2.6, rx + 9, ry + 24);
        circ('#D39A5C', 2, rx + 27, ry + 19);
        circ('#D39A5C', 2.4, rx + 31, ry + 31);
        fillR(T.grassDark, rx, ry + 7, w, 4);
        fillR(T.grass, rx, ry, w, 9);
        for (let i = 0; i < 4; i++) circ(T.grass, 5, rx + 5 + i * 10, ry + 10);
      }
      break;

    case BlockType.SHOE: {
      if (block.boot) {
        // Botte marron
        polyFill('#7A4A1F', [[rx + 6, ry], [rx + w - 14, ry], [rx + w - 14, ry + h - 14], [rx + w + 6, ry + h - 14], [rx + w + 6, ry + h], [rx + 2, ry + h], [rx + 2, ry + 4]]);
        polyStroke('#4A2A10', [[rx + 6, ry], [rx + w - 14, ry], [rx + w - 14, ry + h - 14], [rx + w + 6, ry + h - 14], [rx + w + 6, ry + h], [rx + 2, ry + h], [rx + 2, ry + 4]], 2.5);
        fillR('#4A2A10', rx + 2, ry + h - 7, w + 4, 7);
        fillR('#C79A5B', rx + 4, ry + 4, w - 20, 5);
        line('#4A2A10', rx + w - 20, ry + 18, rx + w - 6, ry + 22, 2);
      } else {
        // Basket rouge à lacets
        fillRR('#F4F4F4', rx, ry + h - 9, w, 9, 4);
        polyFill('#E53935', [[rx + 2, ry + h - 9], [rx + 4, ry + 6], [rx + 24, ry + 2], [rx + 38, ry + 14], [rx + w - 2, ry + 18], [rx + w - 2, ry + h - 9]]);
        polyStroke('#8E1B18', [[rx + 2, ry + h - 9], [rx + 4, ry + 6], [rx + 24, ry + 2], [rx + 38, ry + 14], [rx + w - 2, ry + 18], [rx + w - 2, ry + h - 9]], 2.2);
        strokeRR('#B8B8B8', rx, ry + h - 9, w, 9, 4, 1.8);
        for (let i = 0; i < 3; i++) line('#FFFFFF', rx + 14 + i * 7, ry + 9 + i * 3, rx + 22 + i * 7, ry + 6 + i * 3, 2);
        fillR('#FFFFFF', rx + 6, ry + 14, 14, 3);
      }
      break;
    }

    case BlockType.PET: {
      drawPet(block, rx, ry, w, h);
      break;
    }

    case BlockType.BENCH: {
      // Banc public : assise en lattes, dossier, pieds en fonte
      const wood = '#C98A4B'; const woodD = '#8A5A2B'; const iron = '#3F4655';
      fillR(iron, rx + 8, ry + 14, 5, h - 14, 0); fillR(iron, rx + w - 13, ry + 14, 5, h - 14, 0);
      fillRR(wood, rx + 2, ry + 12, w - 4, 8, 3); strokeRR(woodD, rx + 2, ry + 12, w - 4, 8, 3, 1.5);
      fillRR(wood, rx + 4, ry + 1, w - 8, 6, 3); strokeRR(woodD, rx + 4, ry + 1, w - 8, 6, 3, 1.5);
      fillR(iron, rx + 10, ry + 6, 4, 7, 0); fillR(iron, rx + w - 14, ry + 6, 4, 7, 0);
      break;
    }

    case BlockType.BRICK:
      if (neon) {
        fillRR(T.fill2, rx + 1, ry + 1, w - 2, h - 2, 4);
        halo(T.line2, 0.9, (col) => strokeRR(col, rx + 1.5, ry + 1.5, w - 3, h - 3, 4, 2));
        halo(T.line2, 0.45, (col) => {
          line(col, rx + 3, ry + h / 2, rx + w - 3, ry + h / 2, 1.5);
          line(col, rx + w / 2, ry + 3, rx + w / 2, ry + h / 2, 1.5);
          line(col, rx + w / 4, ry + h / 2, rx + w / 4, ry + h - 3, 1.5);
          line(col, rx + (3 * w) / 4, ry + h / 2, rx + (3 * w) / 4, ry + h - 3, 1.5);
        });
      } else {
        fillRR(T.brick, rx + 1, ry + 1, w - 2, h - 2, 5);
        strokeRR(T.brickDark, rx + 1, ry + 1, w - 2, h - 2, 5, 2);
        line(T.brickDark, rx + 3, ry + h / 2, rx + w - 3, ry + h / 2, 2);
        line(T.brickDark, rx + w / 2, ry + 3, rx + w / 2, ry + h / 2, 2);
        line(T.brickDark, rx + w / 4, ry + h / 2, rx + w / 4, ry + h - 3, 2);
        line(T.brickDark, rx + (3 * w) / 4, ry + h / 2, rx + (3 * w) / 4, ry + h - 3, 2);
        halo(T.brickHi, 0.7, (col) => fillRR(col, rx + 5, ry + 5, w * 0.3, 4, 2));
      }
      break;

    case BlockType.MYSTERY_ACTIVE:
      if (neon) {
        fillRR(T.fill2, rx + 1, ry + 1, w - 2, h - 2, 7);
        halo(T.gold, 0.35, (col) => strokeRR(col, rx + 1, ry + 1, w - 2, h - 2, 7, 6));
        strokeRR(T.gold, rx + 1.5, ry + 1.5, w - 3, h - 3, 7, 2.5);
        drawSnout(rx + w / 2, ry + h / 2, 22, T.fill2, T.gold, T.gold);
      } else {
        fillRR(T.gold, rx + 1, ry + 1, w - 2, h - 2, 7);
        strokeRR(T.goldDark, rx + 1, ry + 1, w - 2, h - 2, 7, 2.5);
        halo('#FFFFFF', 0.55, (col) => fillRR(col, rx + 5, ry + 5, w * 0.35, 4, 2));
        drawSnout(rx + w / 2, ry + h / 2 + 1, 22, '#FF80AB', '#C2185B', '#C2185B');
      }
      break;

    case BlockType.MYSTERY_EMPTY:
      if (neon) {
        fillRR(T.fill, rx + 1, ry + 1, w - 2, h - 2, 7);
        halo(T.line, 0.3, (col) => strokeRR(col, rx + 1.5, ry + 1.5, w - 3, h - 3, 7, 2));
      } else {
        fillRR(T.emptyBlock, rx + 1, ry + 1, w - 2, h - 2, 7);
        strokeRR(T.emptyDark, rx + 1, ry + 1, w - 2, h - 2, 7, 2.5);
        circ(T.emptyDark, 2.4, rx + 7, ry + 7);
        circ(T.emptyDark, 2.4, rx + w - 7, ry + 7);
        circ(T.emptyDark, 2.4, rx + 7, ry + h - 7);
        circ(T.emptyDark, 2.4, rx + w - 7, ry + h - 7);
      }
      break;

    case BlockType.PIPE_TOP:
      if (neon) {
        fillR(T.fill2, rx, ry, w, h);
        halo(T.pipeLine, 0.35, (col) => strokeR(col, rx, ry, w, h, 6));
        strokeR(T.pipeLine, rx, ry, w, h, 2.5);
        halo(T.pipeLine, 0.5, (col) => fillR(col, rx + 7, ry + 4, 5, h - 8));
      } else {
        fillRR(T.pipe, rx, ry, w, h, 7);
        strokeRR(T.pipeDark, rx, ry, w, h, 7, 2.5);
        fillRR(T.pipeHi, rx + 7, ry + 4, 7, h - 8, 3);
        fillR(T.pipeDark, rx + 2, ry + h - 6, w - 4, 3);
      }
      break;

    case BlockType.PIPE_BODY:
      if (neon) {
        fillR(T.fill2, rx + 4, ry, w - 8, h);
        strokeR(T.pipeLine, rx + 4, ry, w - 8, h, 2.5);
        halo(T.pipeLine, 0.5, (col) => fillR(col, rx + 10, ry, 4, h));
      } else {
        fillR(T.pipe, rx + 4, ry, w - 8, h);
        strokeR(T.pipeDark, rx + 4, ry, w - 8, h, 2.5);
        fillR(T.pipeHi, rx + 10, ry, 6, h);
      }
      break;

    case BlockType.CASTLE_WALL:
      fillR(neon ? T.fill2 : T.wall, rx, ry, w, h);
      if (neon) halo(T.line, 0.55, (col) => strokeR(col, rx, ry, w, h, 2));
      else strokeR(T.wallDark, rx, ry, w, h, 2);
      break;

    case BlockType.CASTLE_BATTLEMENT:
      fillR(neon ? T.fill : T.trim, rx, ry, w, h);
      if (neon) halo(T.line, 0.8, (col) => strokeR(col, rx, ry, w, h, 2));
      else strokeR(T.wallDark, rx, ry, w, h, 2);
      break;

    case BlockType.ARENA_BARRIER:
      fillR('#37474F', rx, ry, w, h);
      strokeR('#212121', rx, ry, w, h, 2.5);
      line('#90A4AE', rx + w / 2, ry, rx + w / 2, ry + h, 3);
      circ('#FF1744', 3.5, rx + w / 2, ry + h / 2);
      break;

    default:
      break;
  }
}

function drawFireTrap(trap, camX) {
  const rx = trap.x - camX;
  const ry = trap.y;
  const w = trap.width;
  const phase = trap.currentPhase();

  // Bassin de pierre volcanique
  fillR('#2B1408', rx, ry, w, 20);
  strokeR('#140702', rx, ry, w, 20, 2);
  line('#FF5722', rx + 6, ry + 9, rx + w - 6, ry + 12, 2.5);

  if (phase === FireTrapPhase.INACTIVE) {
    const pulse = Math.sin(trap.cycleTime * 5) * 0.2 + 0.8;
    c.globalAlpha = 0.45 * pulse;
    fillR('#D84315', rx + 4, ry + 2, w - 8, 10);
    c.globalAlpha = 1;
  } else if (phase === FireTrapPhase.WARNING) {
    const blink = Math.sin(trap.cycleTime * 18) > 0;
    const alert = blink ? '#FF1744' : '#FF9100';
    c.globalAlpha = 0.85;
    fillR(alert, rx + 2, ry + 1, w - 4, 14);
    c.globalAlpha = 0.75;
    polyFill(alert, [[rx + w / 2, ry - 14], [rx + w / 2 + 12, ry], [rx + w / 2 - 12, ry]]);
    c.globalAlpha = 1;
  } else {
    const flameH = trap.geyserHeight;
    const top = ry - flameH;
    c.globalAlpha = 0.9;
    polyFill('#FF1744', [
      [rx + 2, ry], [rx + 8, ry - flameH * 0.4], [rx + 2, ry - flameH * 0.7], [rx + w / 2, top],
      [rx + w - 2, ry - flameH * 0.7], [rx + w - 8, ry - flameH * 0.4], [rx + w - 2, ry],
    ]);
    c.globalAlpha = 1;
    polyFill('#FF9100', [
      [rx + 8, ry], [rx + 12, ry - flameH * 0.5], [rx + w / 2, top + 14], [rx + w - 12, ry - flameH * 0.5], [rx + w - 8, ry],
    ]);
    polyFill('#FFEB3B', [[rx + 16, ry], [rx + w / 2, top + 30], [rx + w - 16, ry]]);
    circ('#FFFFFF', 6, rx + w / 2, top + 34);
  }
}

function drawCoin(coin, camX) {
  const cx = coin.x - camX + coin.width / 2;
  const cy = coin.y + coin.height / 2;
  const sx = Math.max(0.28, Math.abs(Math.cos(coin.animPhase)));
  const flip = Math.cos(coin.animPhase) < 0;
  const bob = Math.sin(coin.animPhase * 0.5) * 1.5;
  const kind = T.collect || 'coin';
  glow(cx, cy + bob, 24, kind === 'neoncoin' ? '#7CF3FF' : (kind === 'crystal' ? '#C77DFF' : (kind === 'ruby' ? '#FF5A3C' : '#FFE066')), 0.28);
  c.save();
  c.translate(cx, cy + bob);
  c.scale(sx, 1);
  switch (kind) {
    case 'neoncoin':
      circ('#140D30', 13, 0, 0);
      halo('#7CF3FF', 0.9, (col) => circS(col, 13, 0, 0, 2.6));
      halo('#FF2BD6', 0.9, (col) => circS(col, 7, 0, 0, 2));
      circ('#FFE14D', 2.6, 0, 0);
      break;
    case 'horn': {
      // Klaxon de vélo : poire noire + pavillon chromé
      polyFill('#B8C2CC', [[-2, -4], [14, -11], [14, 11], [-2, 4]]);
      polyStroke('#6B7683', [[-2, -4], [14, -11], [14, 11], [-2, 4]], 1.8);
      oval('#EEF3F7', 10, -9, 6, 18);
      circ('#2A2A33', 9, -6, 0); circS('#000000', 9, -6, 0, 1.6);
      circ('rgba(255,255,255,0.55)', 2.4, -9, -3);
      break;
    }
    case 'kibble': {
      // Croquette en forme de poisson
      c.scale(flip ? -1 : 1, 1);
      polyFill('#B8651A', [[8, 0], [17, -8], [17, 8]]);
      oval('#D98A3D', -15, -9, 28, 18); ovalS('#8A4A12', -15, -9, 28, 18, 1.8);
      line('#8A4A12', -2, -6, -2, 6, 1.5); line('#8A4A12', 3, -5, 3, 5, 1.5);
      circ('#2A1A0A', 1.9, -9, -2);
      break;
    }
    case 'shell': {
      // Coquillage (pecten)
      c.scale(1, 1);
      polyFill('#FFB59E', [[0, 12], [-15, -2], [-11, -10], [0, -13], [11, -10], [15, -2]]);
      polyStroke('#D2694F', [[0, 12], [-15, -2], [-11, -10], [0, -13], [11, -10], [15, -2]], 1.8);
      for (let i = -2; i <= 2; i++) line('#E88B72', 0, 11, i * 5.6, -11 + Math.abs(i) * 1.2, 1.4);
      fillRR('#E88B72', -6, 10, 12, 5, 2);
      break;
    }
    case 'crystal': {
      polyFill('#9AF0FF', [[0, -14], [11, -5], [8, 11], [0, 14], [-8, 11], [-11, -5]]);
      polyFill('#C77DFF', [[0, -14], [11, -5], [0, 1]]);
      polyFill('#5BC8E8', [[0, 1], [11, -5], [8, 11], [0, 14]]);
      polyFill('#D9FAFF', [[0, -14], [-11, -5], [0, 1]]);
      polyStroke('#2F7FA8', [[0, -14], [11, -5], [8, 11], [0, 14], [-8, 11], [-11, -5]], 1.6);
      circ('#FFFFFF', 1.8, -4, -6);
      break;
    }
    case 'ruby': {
      polyFill('#FF3D2E', [[-12, -3], [-6, -12], [6, -12], [12, -3], [0, 13]]);
      polyFill('#FF8A65', [[-6, -12], [6, -12], [3, -3], [-3, -3]]);
      polyFill('#B71C1C', [[-12, -3], [-3, -3], [0, 13]]);
      polyStroke('#7A0E0E', [[-12, -3], [-6, -12], [6, -12], [12, -3], [0, 13]], 1.6);
      circ('#FFFFFF', 1.6, -3, -8);
      break;
    }
    default: {
      // Pièce d'or
      circ('#FFC93C', 13, 0, 0); circS('#B8860B', 13, 0, 0, 2.2);
      circS('#E0A210', 8.5, 0, 0, 1.6);
      polyFill('#FFF3B0', [[0, -5], [1.6, -1.5], [5, -1.2], [2.4, 1.2], [3.2, 4.8], [0, 2.8], [-3.2, 4.8], [-2.4, 1.2], [-5, -1.2], [-1.6, -1.5]]);
      circ('rgba(255,255,255,0.6)', 2.2, -7, -7);
    }
  }
  c.restore();
}

function drawEnemy(enemy, camX) {
  const rx = enemy.x - camX;
  const ry = enemy.y;
  const w = enemy.width;
  const h = enemy.height;

  if (enemy.isSquished) {
    oval(T.cats ? '#F0A04B' : (T.crabs ? '#E8452E' : (T.space ? '#6BFF8E' : '#E0449A')), rx, ry + h - 15, w, 15);
    ovalS(T.cats ? '#B8651A' : (T.crabs ? '#9E2414' : '#7A1550'), rx, ry + h - 15, w, 15, 2);
    line('#1B1030', rx + 10, ry + h - 11, rx + 16, ry + h - 5, 2);
    line('#1B1030', rx + 16, ry + h - 11, rx + 10, ry + h - 5, 2);
    line('#1B1030', rx + w - 16, ry + h - 11, rx + w - 10, ry + h - 5, 2);
    line('#1B1030', rx + w - 10, ry + h - 11, rx + w - 16, ry + h - 5, 2);
    return;
  }

  if (enemy.type === EnemyType.GROUND_WALKER && T.space) { drawAlien(enemy, camX); return; }
  if (enemy.type === EnemyType.FLYER && T.space) { drawUfo(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && T.cats) { drawCat(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && T.crabs) { drawCrab(enemy, camX); return; }
  if (enemy.type === EnemyType.FLYER && T.crabs) { drawGull(enemy, camX); return; }

  switch (enemy.type) {
    case EnemyType.GROUND_WALKER: {
      const step = Math.sin(enemy.animTimer * 6) * 3;
      oval('#3B1D4A', rx + 5 + step, ry + h - 10, 13, 10);
      oval('#3B1D4A', rx + w - 18 - step, ry + h - 10, 13, 10);
      polyFill('#FFD54F', [[rx + 8, ry + 9], [rx + 11, ry - 4], [rx + 18, ry + 6]]);
      polyFill('#FFD54F', [[rx + w - 8, ry + 9], [rx + w - 11, ry - 4], [rx + w - 18, ry + 6]]);
      oval('#E0449A', rx + 1, ry + 2, w - 2, h - 8);
      ovalS('#7A1550', rx + 1, ry + 2, w - 2, h - 8, 2.5);
      oval('#FFB3D6', rx + 9, ry + h * 0.45, w - 18, h * 0.34);
      circ('#FFFFFF', 5.5, rx + 13, ry + 17);
      circ('#FFFFFF', 5.5, rx + w - 13, ry + 17);
      circ('#1B1030', 2.4, rx + 14.5, ry + 18);
      circ('#1B1030', 2.4, rx + w - 11.5, ry + 18);
      line('#1B1030', rx + 6, ry + 9, rx + 18, ry + 14, 2.5);
      line('#1B1030', rx + w - 6, ry + 9, rx + w - 18, ry + 14, 2.5);
      line('#7A1550', rx + w / 2 - 6, ry + h * 0.66, rx + w / 2 + 6, ry + h * 0.66, 2.5);
      break;
    }
    case EnemyType.FLYER: {
      oval('#E53935', rx + 4, ry + 8, w - 8, h - 12);
      ovalS('#B71C1C', rx + 4, ry + 8, w - 8, h - 12, 2);
      const flap = Math.sin(enemy.animTimer * 2) * 8;
      const wing = [[rx + 14, ry + 12], [rx - 8, ry - 4 + flap], [rx + 8, ry + 4]];
      polyFill('#FFFFFF', wing);
      polyStroke('#90A4AE', wing, 1.5);
      break;
    }
    case EnemyType.SHOOTER: {
      oval('#2E7D32', rx + 2, ry + 4, w - 4, h - 8);
      ovalS('#1B5E20', rx + 2, ry + 4, w - 4, h - 8, 2.5);
      fillR('#263238', rx - 6, ry + 14, 12, 10);
      circ('#FF5722', 3.5, rx - 4, ry + 19);
      break;
    }
    default:
      break;
  }

  if (enemy.stunTimer > 0) {
    for (let i = 0; i < 3; i++) {
      const a = enemy.animTimer * 5 + i * (TAU / 3);
      circ('#FFEB3B', 3.5, rx + w / 2 + Math.cos(a) * 16, ry - 8 + Math.sin(a) * 6);
    }
  }
}

// ---------------------------------------------------------------- boss à thème
const BOSS_NAMES = {
  pig: 'LE GRAND COCHON', bat: 'COMTE CHAUVE-SOURIS', lamp: 'CANDÉLABRE GÉANT', cat: 'CHAT GÉANT',
  shark: 'REQUIN-ROI', alien: 'CYCLOPE GALACTIQUE', dragon: 'DRAGON DE LAVE',
};

function drawBossBar(boss, camX, viewW, arena) {
  if (!arena || camX + viewW < arena.left - 40) return;
  if (boss.state === 'DEFEATED' && boss.shrinkScale <= 0) return;
  const hudW = 300; const hudH = 36;
  const hudX = (viewW - hudW) / 2; const hudY = 58;
  fillRR('rgba(42,13,27,0.87)', hudX, hudY, hudW, hudH, 8);
  strokeRR('#FF1744', hudX, hudY, hudW, hudH, 8, 2);
  text(BOSS_NAMES[boss.kind] || 'BOSS', hudX + 12, hudY + 11, '#FFD700', 12);
  for (let i = 1; i <= boss.maxHealth; i++) {
    circ(i <= boss.health ? '#FF1744' : 'rgba(102,102,102,0.4)', 7, hudX + hudW - 76 + (i - 1) * 22, hudY + 18);
  }
}

function dizzyEyes(x1, x2, y, r = 4) {
  for (const x of [x1, x2]) {
    line('#000000', x - r, y - r, x + r, y + r, 3);
    line('#000000', x + r, y - r, x - r, y + r, 3);
  }
}

function drawBat(boss, rx, ry, w, h) {
  const t = performance.now();
  const landed = boss.state === 'LANDED';
  const tele = boss.state === 'TELEGRAPH' || boss.state === 'DIVE';
  const flap = landed ? -0.5 : Math.sin(t * (tele ? 0.03 : 0.013)) * 0.6;
  const cx = rx + w / 2; const cy = ry + h * 0.55;
  const wingCol = '#3A1F55'; const edge = '#150A26';
  for (const sgn of [-1, 1]) {
    const pts = [[cx + sgn * 12, cy - 6], [cx + sgn * 62, cy - 34 - flap * 34], [cx + sgn * 50, cy - 8 - flap * 22],
      [cx + sgn * 64, cy + 2 - flap * 10], [cx + sgn * 44, cy + 10 - flap * 6], [cx + sgn * 48, cy + 24], [cx + sgn * 14, cy + 16]];
    polyFill(wingCol, pts); polyStroke(edge, pts, 2.4);
    line(edge, cx + sgn * 14, cy - 2, cx + sgn * 60, cy - 30 - flap * 32, 1.6);
    line(edge, cx + sgn * 14, cy + 4, cx + sgn * 48, cy + 8 - flap * 6, 1.6);
  }
  oval('#4B2A6B', cx - 24, cy - 12, 48, 44); ovalS(edge, cx - 24, cy - 12, 48, 44, 2.5);
  oval('#8E6FB5', cx - 12, cy + 4, 24, 24);
  polyFill('#C2185B', [[cx - 26, cy - 6], [cx, cy + 10], [cx + 26, cy - 6], [cx + 18, cy - 14], [cx - 18, cy - 14]]);
  oval('#4B2A6B', cx - 20, cy - 36, 40, 34); ovalS(edge, cx - 20, cy - 36, 40, 34, 2.5);
  polyFill('#4B2A6B', [[cx - 20, cy - 28], [cx - 16, cy - 50], [cx - 6, cy - 34]]);
  polyFill('#4B2A6B', [[cx + 20, cy - 28], [cx + 16, cy - 50], [cx + 6, cy - 34]]);
  polyStroke(edge, [[cx - 20, cy - 28], [cx - 16, cy - 50], [cx - 6, cy - 34]], 2);
  polyStroke(edge, [[cx + 20, cy - 28], [cx + 16, cy - 50], [cx + 6, cy - 34]], 2);
  if (boss.vulnerable) {
    dizzyEyes(cx - 8, cx + 8, cy - 20);
  } else {
    glow(cx - 8, cy - 20, 14, '#FF1744', 0.7); glow(cx + 8, cy - 20, 14, '#FF1744', 0.7);
    circ('#FF1744', 4, cx - 8, cy - 20); circ('#FFFFFF', 1.4, cx - 9, cy - 21);
    circ('#FF1744', 4, cx + 8, cy - 20); circ('#FFFFFF', 1.4, cx + 7, cy - 21);
    line('#150A26', cx - 14, cy - 27, cx - 3, cy - 23, 2.4); line('#150A26', cx + 14, cy - 27, cx + 3, cy - 23, 2.4);
  }
  polyFill('#FFFFFF', [[cx - 6, cy - 8], [cx - 3, cy - 8], [cx - 4.5, cy - 1]]);
  polyFill('#FFFFFF', [[cx + 3, cy - 8], [cx + 6, cy - 8], [cx + 4.5, cy - 1]]);
}

function drawLampBoss(boss, rx, ry, w, h) {
  const t = performance.now() / 1000;
  const gy = GROUND_Y_DRAW;
  const bow = boss.state === 'BOW';
  const edge = '#2E3447'; const col = '#59627A'; const dark = '#3F475C';
  const cx = rx + w / 2;
  // pieds + corps (toujours au sol)
  fillRR(dark, cx - 36, gy - 16, 28, 16, 4); strokeRR(edge, cx - 36, gy - 16, 28, 16, 4, 2.5);
  fillRR(dark, cx + 8, gy - 16, 28, 16, 4); strokeRR(edge, cx + 8, gy - 16, 28, 16, 4, 2.5);
  fillRR(col, cx - 24, gy - 74, 48, 60, 8); strokeRR(edge, cx - 24, gy - 74, 48, 60, 8, 2.8);
  fillR('#FFE14D', cx - 14, gy - 58, 28, 6); fillR('#FF4DDA', cx - 14, gy - 46, 28, 6);
  // bras
  const sw = Math.sin(t * 5) * (boss.state === 'WALK' ? 5 : 0);
  line(edge, cx - 24, gy - 62, cx - 40, gy - 40 + sw, 9); line(col, cx - 24, gy - 62, cx - 40, gy - 40 + sw, 5);
  line(edge, cx + 24, gy - 62, cx + 40, gy - 40 - sw, 9); line(col, cx + 24, gy - 62, cx + 40, gy - 40 - sw, 5);
  circ('#FFE14D', 6, cx - 41, gy - 38 + sw); circ('#FFE14D', 6, cx + 41, gy - 38 - sw);
  // cou à ressort + tête (lanterne)
  const headTop = ry;
  const neckTop = headTop + 58;
  const neckBot = gy - 74;
  if (neckBot > neckTop) {
    fillR(col, cx - 6, neckTop, 12, neckBot - neckTop); strokeR(edge, cx - 6, neckTop, 12, neckBot - neckTop, 2);
    for (let yy = neckTop + 6; yy < neckBot - 2; yy += 9) line(edge, cx - 7, yy, cx + 7, yy + 3, 2);
  }
  const lit = bow ? '#FFB300' : '#FFF3B0';
  glow(cx, headTop + 28, 70, bow ? '#FF9100' : '#FFE98A', 0.5);
  fillRR(edge, cx - 34, headTop - 2, 68, 12, 5);
  fillRR(lit, cx - 30, headTop + 8, 60, 44, 10); strokeRR(edge, cx - 30, headTop + 8, 60, 44, 10, 3);
  fillRR(edge, cx - 34, headTop + 50, 68, 8, 4);
  if (bow) {
    dizzyEyes(cx - 12, cx + 12, headTop + 28, 4.5);
  } else {
    polyFill('#FFFFFF', [[cx - 22, headTop + 20], [cx - 4, headTop + 26], [cx - 22, headTop + 32]]);
    polyFill('#FFFFFF', [[cx + 22, headTop + 20], [cx + 4, headTop + 26], [cx + 22, headTop + 32]]);
    circ('#C62828', 3.6, cx - 13, headTop + 26); circ('#C62828', 3.6, cx + 13, headTop + 26);
    line(edge, cx - 24, headTop + 16, cx - 4, headTop + 24, 3); line(edge, cx + 24, headTop + 16, cx + 4, headTop + 24, 3);
  }
  line(edge, cx - 10, headTop + 44, cx + 10, headTop + 44, 3);
}

function drawCatBoss(boss, rx, ry, w, h) {
  const st = boss.state;
  const t = performance.now() / 1000;
  const squash = st === 'PREP' ? 0.86 : 1;
  const fur = '#F0A04B'; const furD = '#B8651A'; const light = '#FFE0B8';
  c.save();
  c.translate(rx + w / 2, ry + h); c.scale(st === 'LEAP' ? 0.94 : 1.0, squash); c.translate(-(rx + w / 2), -(ry + h));
  // queue
  c.save(); c.translate(rx + w - 6, ry + h - 30); c.rotate(-0.8 + Math.sin(t * 4) * 0.25);
  fillRR(fur, 0, -9, 56, 18, 9); strokeRR(furD, 0, -9, 56, 18, 9, 3);
  for (let i = 0; i < 3; i++) line(furD, 14 + i * 14, -9, 14 + i * 14, 9, 3);
  c.restore();
  // pattes
  oval(furD, rx + 28, ry + h - 20, 26, 20); oval(furD, rx + w - 50, ry + h - 20, 26, 20);
  // corps
  oval(fur, rx + 18, ry + 22, w - 28, h - 26); ovalS(furD, rx + 18, ry + 22, w - 28, h - 26, 3.4);
  for (let i = 0; i < 4; i++) line(furD, rx + 52 + i * 14, ry + 26, rx + 56 + i * 14, ry + 46, 3.4);
  oval(light, rx + 40, ry + h - 38, w - 70, 26);
  // tête
  oval(fur, rx - 6, ry, 62, 56); ovalS(furD, rx - 6, ry, 62, 56, 3.4);
  polyFill(fur, [[rx - 2, ry + 14], [rx + 2, ry - 18], [rx + 20, ry + 4]]);
  polyFill(fur, [[rx + 46, ry + 14], [rx + 42, ry - 18], [rx + 24, ry + 4]]);
  polyStroke(furD, [[rx - 2, ry + 14], [rx + 2, ry - 18], [rx + 20, ry + 4]], 3);
  polyStroke(furD, [[rx + 46, ry + 14], [rx + 42, ry - 18], [rx + 24, ry + 4]], 3);
  polyFill('#F4A6B5', [[rx + 4, ry + 6], [rx + 6, ry - 8], [rx + 14, ry + 2]]);
  polyFill('#F4A6B5', [[rx + 40, ry + 6], [rx + 38, ry - 8], [rx + 30, ry + 2]]);
  oval(light, rx + 10, ry + 28, 32, 22);
  if (boss.vulnerable) {
    dizzyEyes(rx + 12, rx + 36, ry + 24, 5);
    for (let i = 0; i < 3; i++) {
      const a = t * 5 + i * 2.1;
      circ('#FFEB3B', 3.5, rx + 24 + Math.cos(a) * 28, ry - 8 + Math.sin(a) * 7);
    }
  } else {
    oval('#FFEB3B', rx + 8, ry + 16, 14, 16); oval('#FFEB3B', rx + 30, ry + 16, 14, 16);
    oval('#111', rx + 13, ry + 17, 4, 14); oval('#111', rx + 35, ry + 17, 4, 14);
    line('#111', rx + 4, ry + 12, rx + 22, ry + 18, 3.4); line('#111', rx + 48, ry + 12, rx + 30, ry + 18, 3.4);
  }
  polyFill('#E8788E', [[rx + 22, ry + 36], [rx + 30, ry + 36], [rx + 26, ry + 42]]);
  if (st === 'HAIR') {
    fillRR('#7A1F2B', rx + 14, ry + 44, 24, 10, 4);
    for (let i = 0; i < 3; i++) polyFill('#FFFFFF', [[rx + 17 + i * 7, ry + 44], [rx + 21 + i * 7, ry + 44], [rx + 19 + i * 7, ry + 50]]);
  }
  for (const sgn of [-1, 1]) for (let i = 0; i < 2; i++) line('#555', rx + 26 + sgn * 8, ry + 40 + i * 3, rx + 26 + sgn * 36, ry + 36 + i * 8, 1.6);
  c.restore();
}

function drawSharkKing(boss, rx, ry, w, h) {
  const body = '#5E7391'; const dark = '#2F3F58';
  const fh = boss.fullH;
  // zone visible : au-dessus du sable seulement
  c.save();
  c.beginPath(); c.rect(rx - 120, -2000, w + 240, 2000 + GROUND_Y_DRAW); c.clip();
  const top = GROUND_Y_DRAW - boss.curH;
  const cx = rx + w / 2;
  oval(body, cx - 48, top + 20, 96, fh + 50); ovalS(dark, cx - 48, top + 20, 96, fh + 50, 3.4);
  oval('#E8EEF3', cx - 28, top + 56, 56, Math.max(10, fh - 36));
  // gueule ouverte
  const mouth = [[cx - 48, top + 38], [cx, top - 2], [cx + 48, top + 38], [cx + 36, top + 60], [cx - 36, top + 60]];
  polyFill('#7A1F2B', mouth); polyStroke(dark, mouth, 3.4);
  for (let i = 0; i < 8; i++) {
    const tx = cx - 40 + i * 11.4;
    polyFill('#FFFFFF', [[tx, top + 36 - Math.abs(i - 3.5) * 3], [tx + 7, top + 36 - Math.abs(i - 3.5) * 3], [tx + 3.5, top + 50]]);
  }
  // couronne
  const cr = [[cx - 22, top + 2], [cx - 22, top - 20], [cx - 11, top - 8], [cx, top - 24], [cx + 11, top - 8], [cx + 22, top - 20], [cx + 22, top + 2]];
  polyFill('#FFD700', cr); polyStroke('#B8860B', cr, 2.2);
  if (boss.vulnerable) {
    dizzyEyes(cx - 20, cx + 20, top + 74, 5);
  } else {
    circ('#FFFFFF', 8, cx - 22, top + 74); circ('#FFFFFF', 8, cx + 22, top + 74);
    circ('#C62828', 3.6, cx - 22, top + 75); circ('#C62828', 3.6, cx + 22, top + 75);
    line('#111', cx - 32, top + 62, cx - 12, top + 68, 3.4); line('#111', cx + 32, top + 62, cx + 12, top + 68, 3.4);
  }
  polyFill(body, [[cx + 44, top + 90], [cx + 82, top + 124], [cx + 44, top + 132]]);
  polyStroke(dark, [[cx + 44, top + 90], [cx + 82, top + 124], [cx + 44, top + 132]], 2.6);
  polyFill(body, [[cx - 44, top + 90], [cx - 82, top + 124], [cx - 44, top + 132]]);
  polyStroke(dark, [[cx - 44, top + 90], [cx - 82, top + 124], [cx - 44, top + 132]], 2.6);
  c.restore();
}

function drawSharkKingFin(boss, camX) {
  const x = boss.fx - camX;
  const g = GROUND_Y_DRAW;
  const t = performance.now() / 1000;
  oval('rgba(0,0,0,0.2)', x - 36, g - 3, 72, 8);
  polyFill('#5E7391', [[x - 22, g], [x - 2, g - 48], [x + 26, g]]);
  polyStroke('#2F3F58', [[x - 22, g], [x - 2, g - 48], [x + 26, g]], 3);
  const cr = [[x - 9, g - 38], [x - 9, g - 52], [x - 2, g - 44], [x + 4, g - 54], [x + 8, g - 40]];
  polyFill('#FFD700', cr); polyStroke('#B8860B', cr, 1.6);
  for (let k = 0; k < 2; k++) circS('rgba(255,255,255,0.6)', 12 + k * 9 + (t * 24) % 8, x, g, 1.6);
}

function drawAlienBoss(boss, rx, ry, w, h) {
  const t = performance.now() / 1000;
  const body = '#6BFF8E'; const dark = '#1E9B45';
  const cx = rx + w / 2;
  const aim = boss.state === 'AIM' || boss.state === 'BEAM';
  c.globalAlpha = Math.max(0, Math.min(1, boss.alpha));
  line(dark, cx - 28, ry + 14, cx - 40, ry - 14 + Math.sin(t * 4) * 3, 3); circ('#FF4DDA', 6, cx - 40, ry - 14 + Math.sin(t * 4) * 3);
  line(dark, cx + 28, ry + 14, cx + 40, ry - 14 - Math.sin(t * 4) * 3, 3); circ('#FF4DDA', 6, cx + 40, ry - 14 - Math.sin(t * 4) * 3);
  oval(dark, rx + 12, ry + h - 16, 30, 16); oval(dark, rx + w - 42, ry + h - 16, 30, 16);
  oval(body, rx + 2, ry + 8, w - 4, h - 18); ovalS(dark, rx + 2, ry + 8, w - 4, h - 18, 3.4);
  glow(cx, ry + h * 0.5, 80, '#6BFF8E', 0.16);
  // œil unique
  if (boss.vulnerable) {
    line('#000', cx - 18, ry + 36, cx + 18, ry + 36, 4);
    for (let i = 0; i < 3; i++) { const a = t * 5 + i * 2.1; circ('#FFEB3B', 4, cx + Math.cos(a) * 34, ry - 4 + Math.sin(a) * 8); }
  } else {
    circ('#FFFFFF', 24, cx, ry + 38); circS(dark, 24, cx, ry + 38, 3);
    if (aim) glow(cx + (boss.isFacingLeft ? -12 : 12), ry + 40, 44, '#FF1744', 0.5 + 0.4 * Math.sin(t * 24));
    circ(aim ? '#FF1744' : '#1B1030', 11, cx + (boss.isFacingLeft ? -6 : 6), ry + 40);
    circ('#FFFFFF', 3, cx + (boss.isFacingLeft ? -9 : 3), ry + 36);
  }
  c.strokeStyle = dark; c.lineWidth = 3; c.beginPath(); c.arc(cx, ry + 70, 12, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  c.globalAlpha = 1;
}

function drawAlienBeam(boss, camX) {
  const b = boss.beam;
  if (!b) return;
  const x = b.left - camX;
  const flick = 0.75 + 0.25 * Math.sin(performance.now() / 30);
  glow(x + (b.right - b.left) / 2, (b.top + b.bottom) / 2, (b.right - b.left) * 0.55, '#FF4DDA', 0.25);
  fillR('rgba(255,23,68,' + (0.55 * flick) + ')', x, b.top - 6, b.right - b.left, b.bottom - b.top + 12);
  fillR('#FF4D6D', x, b.top, b.right - b.left, b.bottom - b.top);
  fillR('#FFFFFF', x, b.top + 6, b.right - b.left, b.bottom - b.top - 12);
}

function drawDragonBoss(boss, rx, ry, w, h) {
  const t = performance.now();
  const landed = boss.state === 'LAND';
  const roar = boss.state === 'ROAR' || boss.state === 'SWOOP';
  const flap = landed ? -0.4 : Math.sin(t * (roar ? 0.03 : 0.012)) * 0.6;
  const body = '#E2452A'; const dark = '#7A1A0C'; const belly = '#FFC27A'; const wing = '#FF7A3D';
  const cx = rx + w / 2; const cy = ry + h * 0.55;
  // ailes
  const wp = [[cx + 10, cy - 14], [cx + 52, cy - 62 - flap * 40], [cx + 78, cy - 20 - flap * 22], [cx + 58, cy - 4 - flap * 10], [cx + 40, cy + 8]];
  polyFill(wing, wp); polyStroke(dark, wp, 3);
  line(dark, cx + 12, cy - 12, cx + 76, cy - 22 - flap * 22, 2); line(dark, cx + 12, cy - 10, cx + 56, cy - 4 - flap * 10, 2);
  // queue
  const tail = [[cx + 40, cy + 6], [cx + 86, cy + 22], [cx + 96, cy + 6], [cx + 74, cy + 34], [cx + 40, cy + 26]];
  polyFill(body, tail); polyStroke(dark, tail, 3);
  polyFill('#FFD54F', [[cx + 94, cy + 4], [cx + 108, cy - 2], [cx + 98, cy + 16]]);
  // corps
  oval(body, cx - 46, cy - 24, 100, 52); ovalS(dark, cx - 46, cy - 24, 100, 52, 3.4);
  oval(belly, cx - 34, cy + 2, 60, 24);
  for (let i = 0; i < 4; i++) line('#C99A5A', cx - 28 + i * 14, cy + 4, cx - 28 + i * 14, cy + 22, 2);
  // pattes
  oval(dark, cx - 16, cy + 20, 18, 20); oval(dark, cx + 20, cy + 20, 18, 20);
  // cou + tête
  oval(body, cx - 70, cy - 32, 48, 34); ovalS(dark, cx - 70, cy - 32, 48, 34, 3);
  oval(body, cx - 96, cy - 44, 56, 38); ovalS(dark, cx - 96, cy - 44, 56, 38, 3.4);
  polyFill('#FFD54F', [[cx - 74, cy - 42], [cx - 66, cy - 66], [cx - 58, cy - 42]]);
  polyFill('#FFD54F', [[cx - 90, cy - 42], [cx - 86, cy - 62], [cx - 78, cy - 42]]);
  if (roar) {
    fillRR('#7A0E0E', cx - 104, cy - 20, 40, 14, 5);
    for (let i = 0; i < 4; i++) polyFill('#FFFFFF', [[cx - 100 + i * 9, cy - 20], [cx - 95 + i * 9, cy - 20], [cx - 97 + i * 9, cy - 13]]);
    glow(cx - 108, cy - 14, 36, '#FFAB00', 0.7);
  } else {
    line(dark, cx - 100, cy - 14, cx - 66, cy - 16, 3.4);
  }
  if (boss.vulnerable) dizzyEyes(cx - 78, cx - 62, cy - 32, 4);
  else {
    circ('#FFEB3B', 5.4, cx - 78, cy - 32); circ('#111', 2.4, cx - 79, cy - 32);
    line('#111', cx - 86, cy - 40, cx - 70, cy - 35, 3.4);
  }
  circ('#111', 2, cx - 92, cy - 22);
}

function drawBossKind(boss, camX, viewW) {
  if (boss.state === 'DEFEATED' && boss.shrinkScale <= 0) return;
  GROUND_Y_DRAW = GROUND_Y_REF;
  const rx = boss.x - camX; const ry = boss.y; const w = boss.width; const h = boss.height;
  if (boss.beam) drawAlienBeam(boss, camX);
  if (boss.kind === 'shark' && boss.curH < 12 && boss.state !== 'DEFEATED' && boss.state !== 'INTRO') {
    if (boss.state === 'SWIM') drawSharkKingFin(boss, camX);
    return;
  }
  if (boss.isInvulnerable && Math.trunc((boss.invulnerabilityTimer * 1000) / 80) % 2 === 0) return;
  c.save();
  const px = rx + w / 2; const py = ry + h / 2;
  c.translate(px, py);
  if (boss.rotationDegrees) c.rotate((boss.rotationDegrees * Math.PI) / 180);
  if (boss.shrinkScale !== 1) c.scale(boss.shrinkScale, boss.shrinkScale);
  if (!boss.isFacingLeft && boss.kind !== 'shark') c.scale(-1, 1);
  c.translate(-px, -py);
  switch (boss.kind) {
    case 'bat': drawBat(boss, rx, ry, w, h); break;
    case 'lamp': drawLampBoss(boss, rx, ry, w, h); break;
    case 'cat': drawCatBoss(boss, rx, ry, w, h); break;
    case 'shark': drawSharkKing(boss, rx, ry, w, h); break;
    case 'alien': drawAlienBoss(boss, rx, ry, w, h); break;
    case 'dragon': drawDragonBoss(boss, rx, ry, w, h); break;
    default: break;
  }
  c.restore();
}

function drawBossPig(boss, camX, viewW) {
  if (boss.state === BossPigState.DEFEATED && boss.shrinkScale <= 0) return;

  const rx = boss.x - camX;
  const ry = boss.y;
  const sc = boss.shrinkScale;
  const w = boss.width * sc;
  const h = boss.height * sc;

  // Clignotement d'invulnérabilité
  if (boss.isInvulnerable) {
    const blink = Math.trunc((boss.invulnerabilityTimer * 1000) / 80) % 2 === 0;
    if (blink) return;
  }

  c.save();
  const px = rx + w / 2;
  const py = ry + h / 2;
  c.translate(px, py);
  if (boss.rotationDegrees !== 0) c.rotate((boss.rotationDegrees * Math.PI) / 180);
  if (!boss.isFacingLeft) c.scale(-1, 1);
  c.translate(-px, -py);

  const body = '#FF4081';
  const dark = '#880E4F';
  const snoutCol = '#FF80AB';

  oval(dark, rx + w * 0.15, ry - 8 * sc, 20 * sc, 20 * sc);
  oval(dark, rx + w * 0.65, ry - 8 * sc, 20 * sc, 20 * sc);

  // Couronne
  const ccx = rx + w * 0.35;
  const ccy = ry - 16 * sc;
  const cw = 28 * sc;
  const ch = 16 * sc;
  const crown = [
    [ccx, ccy + ch], [ccx, ccy], [ccx + cw * 0.25, ccy + ch * 0.4], [ccx + cw * 0.5, ccy],
    [ccx + cw * 0.75, ccy + ch * 0.4], [ccx + cw, ccy], [ccx + cw, ccy + ch],
  ];
  polyFill('#FFD700', crown);
  polyStroke('#B8860B', crown, 1.5);

  oval(body, rx, ry, w, h);
  ovalS(dark, rx, ry, w, h, 3.5);

  if (boss.state === BossPigState.STUNNED) {
    line('#000000', rx + w * 0.25, ry + h * 0.3, rx + w * 0.35, ry + h * 0.42, 3);
    line('#000000', rx + w * 0.35, ry + h * 0.3, rx + w * 0.25, ry + h * 0.42, 3);
    line('#000000', rx + w * 0.55, ry + h * 0.3, rx + w * 0.65, ry + h * 0.42, 3);
    line('#000000', rx + w * 0.65, ry + h * 0.3, rx + w * 0.55, ry + h * 0.42, 3);
  } else {
    circ('#FF1744', 5.5 * sc, rx + w * 0.3, ry + h * 0.35);
    circ('#000000', 2.5 * sc, rx + w * 0.28, ry + h * 0.35);
    circ('#FF1744', 5.5 * sc, rx + w * 0.6, ry + h * 0.35);
    circ('#000000', 2.5 * sc, rx + w * 0.58, ry + h * 0.35);
    line('#000000', rx + w * 0.2, ry + h * 0.25, rx + w * 0.38, ry + h * 0.31, 3);
    line('#000000', rx + w * 0.7, ry + h * 0.25, rx + w * 0.52, ry + h * 0.31, 3);
  }

  const snoutW = w * 0.42;
  const snoutH = h * 0.35;
  const snoutX = rx + w * 0.2;
  const snoutY = ry + h * 0.45;
  oval(snoutCol, snoutX, snoutY, snoutW, snoutH);
  ovalS(dark, snoutX, snoutY, snoutW, snoutH, 2.5);
  oval('#000000', snoutX + snoutW * 0.22, snoutY + snoutH * 0.3, 7 * sc, 10 * sc);
  oval('#000000', snoutX + snoutW * 0.58, snoutY + snoutH * 0.3, 7 * sc, 10 * sc);

  const tusk = [[snoutX + 2, snoutY + snoutH * 0.6], [snoutX - 6 * sc, snoutY + snoutH * 0.2], [snoutX + 8 * sc, snoutY + snoutH * 0.8]];
  polyFill('#FFFFFF', tusk);
  polyStroke('#B0BEC5', tusk, 1.5);

  fillR('#4E342E', rx + w * 0.15, ry + h - 10 * sc, 18 * sc, 10 * sc);
  fillR('#4E342E', rx + w * 0.65, ry + h - 10 * sc, 18 * sc, 10 * sc);

  c.restore();
}

function drawBossProjectile(bp, camX) {
  const rx = bp.x - camX;
  const r = bp.radius;
  switch (bp.kind) {
    case 'wave':
      glow(rx, bp.y, r * 3, '#C77DFF', 0.55);
      circ('#7B2CBF', r * 1.3, rx, bp.y); circ('#C77DFF', r * 0.8, rx, bp.y); circ('#FFFFFF', r * 0.3, rx, bp.y);
      break;
    case 'bulb':
      glow(rx, bp.y, r * 3.2, '#FFE14D', 0.6);
      circ('#FFF3B0', r, rx, bp.y); circS('#E0A210', r, rx, bp.y, 1.8);
      fillR('#7A7F8C', rx - 4, bp.y - r - 6, 8, 7);
      break;
    case 'hair':
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + bp.x * 0.05;
        line('#9AA3AD', rx, bp.y, rx + Math.cos(a) * (r * 1.5), bp.y + Math.sin(a) * (r * 1.5), 2.4);
      }
      circ('#B8C0C8', r, rx, bp.y); circ('#8A939D', r * 0.5, rx + 2, bp.y + 2);
      break;
    case 'flame': {
      const f = Math.sin(performance.now() / 60 + bp.x) * 3;
      glow(rx, bp.y, r * 3, '#FFAB00', 0.5);
      polyFill('#FF3D00', [[rx - r, bp.y + r], [rx - r * 0.5, bp.y - r * 1.6 - f], [rx, bp.y - r * 0.4], [rx + r * 0.6, bp.y - r * 2 + f], [rx + r, bp.y + r]]);
      polyFill('#FFD600', [[rx - r * 0.5, bp.y + r], [rx, bp.y - r], [rx + r * 0.5, bp.y + r]]);
      break;
    }
    default:
      circ('#FF1744', r * 1.5, rx, bp.y);
      circ('#FF9100', r, rx, bp.y);
      circ('#FFEB3B', r * 0.5, rx, bp.y);
      circ('#FFFFFF', r * 0.2, rx, bp.y);
  }
}

function drawProjectile(proj, camX) {
  const rx = proj.x - camX;
  const r = proj.radius;
  if (T.space) {
    glow(rx, proj.y, r * 3, '#C77DFF', 0.5);
    circ('#C77DFF', r * 1.2, rx, proj.y);
    circ('#FFFFFF', r * 0.55, rx, proj.y);
    return;
  }
  circ('#FF3D00', r * 1.5, rx, proj.y);
  circ('#FFD600', r * 0.9, rx, proj.y);
  circ('#FFFFFF', r * 0.4, rx, proj.y);
}

function drawBanner(viewW, message, timer, o) {
  const bw = Math.min(o.width, viewW - 30);
  const bh = o.height;
  const by = 100;
  const bx = (viewW - bw) / 2;
  const pulse = Math.sin(timer * o.freq) * o.pulse + 1;

  // Réduit la police si le texte déborde (petits écrans)
  c.font = `900 ${o.size}px ${MONO}`;
  let size = o.size;
  const maxText = bw - 24;
  const measured = c.measureText(message).width;
  if (measured > maxText) size = Math.max(9, Math.floor((o.size * maxText) / measured));

  c.save();
  c.translate(bx + bw / 2, by + bh / 2);
  c.scale(pulse, pulse);
  c.translate(-(bx + bw / 2), -(by + bh / 2));
  fillRR(o.fill, bx, by, bw, bh, 14);
  strokeRR(o.border, bx, by, bw, bh, 14, o.bw);
  text(message, bx + bw / 2, by + (bh - size) / 2 - 1, o.color, size, 'center');
  c.restore();
}

function drawFlagPole(flag, camX) {
  const rx = flag.x - camX;
  const neon = T.kind === 'neon';
  fillRR(neon ? T.fill2 : T.grass, rx - 11, flag.bottomY - 20, 28, 20, 5);
  strokeRR(neon ? T.pennant : T.grassDark, rx - 11, flag.bottomY - 20, 28, 20, 5, 2);
  fillR(T.pole, rx - 3, flag.topY, 6, flag.bottomY - flag.topY);
  strokeR(neon ? T.line : '#8A8A8A', rx - 3, flag.topY, 6, flag.bottomY - flag.topY, 1);
  circ('#FFD54F', 9, rx, flag.topY);
  circS('#B8860B', 9, rx, flag.topY, 2);
  const fy = flag.flagY;
  const tri = [[rx - 3, fy], [rx - 40, fy + 14], [rx - 3, fy + 28]];
  polyFill(T.pennant, tri);
  c.lineJoin = 'round';
  polyStroke('#FFFFFF', tri, 1.8);
  circ('#FFFFFF', 3, rx - 17, fy + 14);
}

// ---------------------------------------------------------------- personnages (style cartoon, formes originales)
/**
 * Dessine un héros dans la boîte (x, y, w, h), tourné vers la droite (le flip est géré par l'appelant).
 * st : { walk, airborne, vy, sleeping, rage, pColor, sColor }
 */
function drawCartoonHero(hero, x, y, w, h, st) {
  const OUT = '#1B1030';
  const LW = Math.max(1.4, w * 0.05);
  const cx = w / 2;
  const R = w * 0.43;
  const bob = st.airborne ? 0 : Math.abs(Math.sin(st.walk)) * 1.6;
  const hy = h * 0.31 - bob;
  const skin = st.rage ? '#FF8A80' : hero.skin;
  const pCol = st.pColor;
  const sCol = st.sColor;
  const ob = (col, ox, oy, ow, oh) => { oval(col, x + ox, y + oy, ow, oh); ovalS(OUT, x + ox, y + oy, ow, oh, LW); };
  const orr = (col, ox, oy, ow, oh, r) => { fillRR(col, x + ox, y + oy, ow, oh, r); strokeRR(OUT, x + ox, y + oy, ow, oh, r, LW); };
  const P = (pts) => pts.map(([px, py]) => [x + px, y + py]);
  const poly = (col, pts) => { const q = P(pts); polyFill(col, q); c.lineJoin = 'round'; polyStroke(OUT, q, LW); };
  const cap = (col, rr = 1.03) => {
    c.beginPath();
    c.arc(x + cx, y + hy, R * rr, Math.PI, TAU);
    c.closePath();
    c.fillStyle = col; c.fill();
    c.strokeStyle = OUT; c.lineWidth = LW; c.stroke();
  };

  // étirement en l'air : on garde les pieds comme point fixe
  const stretch = st.airborne ? Math.min(1.14, 1 + Math.abs(st.vy) / 4000) : 1;
  c.save();
  c.translate(x + cx, y + h);
  c.scale(1 / stretch, stretch);
  c.translate(-(x + cx), -(y + h));

  // 1. éléments derrière la tête
  switch (hero.id) {
    case 'SANDY': ob(hero.hair, cx - R * 1.3, hy - R * 0.1, R * 0.75, R * 1.35); break;
    case 'MAX': ob(hero.hair, cx - R * 1.15, hy - R * 0.1, R * 0.5, R * 0.6); break;
    case 'CHACHA': ob(hero.hair, cx - R * 1.4, hy - R * 0.05, R * 0.7, R * 1.35); break;
    case 'MATT': ob(hero.accent, cx - R * 1.45, hy - R * 0.55, R * 0.6, R * 0.22); break;
    default: break;
  }

  // 2. pieds
  const step = st.airborne ? 0 : Math.sin(st.walk) * w * 0.13;
  const shoe = '#5A3A2B';
  if (st.sleeping) {
    ob(shoe, cx - w * 0.3, h * 0.9, w * 0.34, h * 0.1);
    ob(shoe, cx + w * 0.02, h * 0.9, w * 0.34, h * 0.1);
  } else if (st.airborne) {
    ob(shoe, cx - w * 0.34, h * 0.86, w * 0.3, h * 0.11);
    ob(shoe, cx + w * 0.04, h * 0.8, w * 0.3, h * 0.11);
  } else {
    ob(shoe, cx - w * 0.3 + step, h * 0.89, w * 0.3, h * 0.11);
    ob(shoe, cx + w * 0.02 - step, h * 0.89, w * 0.3, h * 0.11);
  }

  // 3. bras arrière + corps
  const swing = st.airborne || st.sleeping ? 0 : Math.sin(st.walk) * 3;
  ob(pCol, cx - w * 0.4 - swing * 0.5, h * 0.56, w * 0.2, h * 0.17);
  orr(pCol, cx - w * 0.3, h * 0.52, w * 0.6, h * 0.32, 9);
  if (hero.id === 'SANDY') {
    poly(sCol, [[cx - w * 0.3, h * 0.74], [cx + w * 0.3, h * 0.74], [cx + w * 0.42, h * 0.9], [cx - w * 0.42, h * 0.9]]);
  } else {
    orr(sCol, cx - w * 0.3, h * 0.72, w * 0.6, h * 0.14, 6);
  }
  circ(hero.accent, Math.max(1.8, w * 0.05), cx, h * 0.63);

  // 4. tête
  ob(skin, cx - R, hy - R, R * 2, R * 1.95);

  // 5. coiffure / couvre-chef
  switch (hero.id) {
    case 'SEB':
      poly(hero.hair, [[cx - R, hy], [cx - R * 1.05, hy - R * 0.9], [cx - R * 0.55, hy - R * 0.62], [cx - R * 0.3, hy - R * 1.38],
        [cx + R * 0.1, hy - R * 0.78], [cx + R * 0.5, hy - R * 1.32], [cx + R * 0.66, hy - R * 0.62], [cx + R * 1.0, hy - R * 0.88],
        [cx + R * 0.94, hy - R * 0.05], [cx + R * 0.4, hy - R * 0.42], [cx - R * 0.4, hy - R * 0.46]]);
      break;
    case 'SANDY': {
      cap(hero.hair);
      ob(hero.hair, cx + R * 0.15, hy - R * 0.98, R * 0.85, R * 0.5);
      const bx = x + cx - R * 0.65;
      const by = y + hy - R * 0.95;
      polyFill(hero.accent, [[bx, by], [bx - 9, by - 7], [bx - 9, by + 7]]);
      polyFill(hero.accent, [[bx, by], [bx + 9, by - 7], [bx + 9, by + 7]]);
      polyStroke(OUT, [[bx, by], [bx - 9, by - 7], [bx - 9, by + 7]], LW * 0.7);
      polyStroke(OUT, [[bx, by], [bx + 9, by - 7], [bx + 9, by + 7]], LW * 0.7);
      circ(hero.accent, 3, bx, by);
      break;
    }
    case 'MAX':
      cap(pCol, 1.06);
      orr(sCol, cx - R * 1.04, hy - R * 0.62, R * 2.08, R * 0.3, 6);
      ob('#FFFFFF', cx - R * 0.3, hy - R * 1.38, R * 0.55, R * 0.55);
      break;
    case 'MATT':
      cap(hero.hair);
      orr(hero.accent, cx - R * 1.04, hy - R * 0.56, R * 2.08, R * 0.24, 4);
      break;
    case 'ARTHUR':
      ob(sCol, cx - R * 0.3, hy - R * 1.65, R * 0.62, R * 0.8);
      cap(pCol, 1.08);
      orr(hero.accent, cx - R * 1.12, hy - R * 0.55, R * 2.24, R * 0.24, 5);
      break;
    case 'CHACHA':
      cap(hero.hair);
      ob(hero.hair, cx - R * 0.85, hy - R * 1.32, R * 0.6, R * 0.6);
      ob(hero.hair, cx + R * 0.2, hy - R * 1.36, R * 0.6, R * 0.6);
      ob(hero.hair, cx + R * 0.88, hy - R * 0.05, R * 0.6, R * 1.25);
      circ(hero.accent, Math.max(2, R * 0.16), x + cx + R * 0.55, y + hy - R * 0.72);
      break;
    default:
      cap(hero.hair);
  }

  // 6. visage
  const ey = hy + R * 0.02;
  const ew = R * 0.4;
  const eh = R * 0.52;
  const e1 = cx + R * 0.02;
  const e2 = cx + R * 0.56;
  if (st.sleeping) {
    line(OUT, x + e1, y + ey + eh * 0.55, x + e1 + ew, y + ey + eh * 0.55, LW * 1.2);
    line(OUT, x + e2, y + ey + eh * 0.55, x + e2 + ew, y + ey + eh * 0.55, LW * 1.2);
  } else {
    ob('#FFFFFF', e1, ey, ew, eh);
    ob('#FFFFFF', e2, ey, ew, eh);
    circ(OUT, R * 0.13, x + e1 + ew * 0.68, y + ey + eh * 0.58);
    circ(OUT, R * 0.13, x + e2 + ew * 0.68, y + ey + eh * 0.58);
  }
  if (st.rage) {
    line(OUT, x + e1 - 2, y + ey - R * 0.18, x + e1 + ew, y + ey + R * 0.04, LW * 1.2);
    line(OUT, x + e2 + ew + 2, y + ey - R * 0.18, x + e2, y + ey + R * 0.04, LW * 1.2);
  }
  halo('#FF6F91', 0.55, (col) => circ(col, R * 0.14, x + cx - R * 0.1, y + hy + R * 0.58));
  if (st.airborne) {
    oval(OUT, x + cx + R * 0.3, y + hy + R * 0.45, R * 0.34, R * 0.38);
  } else if (st.sleeping) {
    line(OUT, x + cx + R * 0.35, y + hy + R * 0.62, x + cx + R * 0.7, y + hy + R * 0.62, LW);
  } else {
    c.beginPath();
    c.arc(x + cx + R * 0.45, y + hy + R * 0.38, R * 0.22, 0.15 * Math.PI, 0.85 * Math.PI);
    c.strokeStyle = OUT; c.lineWidth = LW; c.lineCap = 'round'; c.stroke(); c.lineCap = 'butt';
  }

  // 7. bras avant (par-dessus le corps)
  if (st.airborne) {
    ob(pCol, cx + w * 0.2, h * 0.4, w * 0.2, h * 0.17);
    circ(skin, w * 0.07, x + cx + w * 0.34, y + h * 0.37);
  } else {
    ob(pCol, cx + w * 0.2 + swing * 0.5, h * 0.56, w * 0.2, h * 0.17);
    circ(skin, w * 0.07, x + cx + w * 0.34 + swing * 0.5, y + h * 0.75);
  }

  // 8. épaulière d'Arthur
  if (hero.id === 'ARTHUR') ob(pCol, cx + w * 0.16, h * 0.5, w * 0.24, w * 0.2);

  c.restore();
}

// ---------------------------------------------------------------- joueur
export function drawPlayer(player, hero, camX) {
  // Clignotement d'invincibilité
  if (player.invincibilityTimer > 0) {
    const blink = Math.trunc((player.invincibilityTimer * 1000) / 90) % 2 === 0;
    if (blink) return;
  }

  const rx = player.x - camX;
  const ry = player.y;
  const w = player.width;
  const h = player.height;
  const facingRight = player.facingRight;

  const isSandyRage = hero.id === 'SANDY' && player.rageTimer > 0;
  const scaleFactor = isSandyRage ? 2.0 : 1.0;
  const isMattSleeping = hero.id === 'MATT' && player.isSleeping;

  c.save();
  const px = rx + w / 2;
  const py = ry + h;
  c.translate(px, py);
  c.scale(facingRight ? scaleFactor : -scaleFactor, scaleFactor);
  c.translate(-px, -py);

  const airborne = !player.isGrounded;
  const rageFlash = isSandyRage && Math.trunc((player.rageTimer * 1000) / 90) % 2 === 0;
  const pColor = rageFlash ? '#FF1744' : hero.primary;
  const sColor = rageFlash ? '#FF5252' : hero.secondary;

  drawCartoonHero(hero, rx, ry, w, h, {
    walk: player.walkCycle, airborne, vy: player.vy, sleeping: isMattSleeping, rage: isSandyRage, pColor, sColor,
  });
  c.restore();

  // Bulle de sieste de Matt
  if (isMattSleeping) {
    const bx = rx + w * 0.7;
    const by = ry - 22;
    circ('#FFFFFF', 4, bx - 10, by + 12);
    circ('#FFFFFF', 6, bx - 4, by + 6);
    fillRR('#00E5FF', bx, by - 14, 36, 20, 10);
    strokeRR('#FFFFFF', bx, by - 14, 36, 20, 10, 1.5);
  }

  // Chacha : cochons gardes du corps en orbite
  if (hero.id === 'CHACHA' && player.orbitingPigs > 0) {
    for (let i = 0; i < player.orbitingPigs; i++) {
      const a = player.walkCycle * 0.45 + i * (TAU / player.orbitingPigs);
      drawMiniGuardianPig(rx + w / 2 + Math.cos(a) * 38, ry + h / 2 + Math.sin(a) * 16, player.walkCycle);
    }
  }
}

function drawMiniGuardianPig(x, y, phase) {
  const pw = 20;
  const ph = 15;
  const pink = '#FF80AB';
  const dark = '#C2185B';
  const snout = '#FF4081';

  const flap = Math.sin(phase * 8) * 4;
  const wing = [[x, y - 2], [x - 6, y - 9 + flap], [x + 2, y - 4]];
  polyFill('#FFFFFF', wing);
  polyStroke('#80DEEA', wing, 1);

  oval(pink, x - pw / 2, y - ph / 2, pw, ph);
  ovalS(dark, x - pw / 2, y - ph / 2, pw, ph, 1.2);
  oval(dark, x - 8, y - 8, 5, 5);
  oval(dark, x + 3, y - 8, 5, 5);
  oval(snout, x - 4, y - 2, 8, 6);
  circ('#000000', 0.8, x - 1.5, y + 1);
  circ('#000000', 0.8, x + 1.5, y + 1);
  circ('#000000', 1.2, x - 4, y - 3);
  circ('#000000', 1.2, x + 4, y - 3);
}

function drawEffects(engine, camX) {
  for (const p of engine.particles) {
    c.globalAlpha = Math.min(1, Math.max(0, p.life / p.maxLife));
    circ(p.color, p.size, p.x - camX, p.y);
  }
  c.globalAlpha = 1;

  for (const ft of engine.floatingTexts) {
    c.globalAlpha = Math.min(1, Math.max(0, ft.life));
    text(ft.text, ft.x - camX, ft.y, ft.color, 16);
  }
  c.globalAlpha = 1;
}

function drawFallingDebris(d, camX) {
  const rx = d.x - camX;
  const s = d.size;
  fillR('#B84418', rx, d.y, s, s);
  strokeR('#501800', rx, d.y, s, s, 2);
  fillR('#E65100', rx + 2, d.y + 2, s * 0.4, s * 0.4);
  c.globalAlpha = 0.53;
  circ('#DDDDDD', 3, rx + s / 2, d.y - 4);
  c.globalAlpha = 1;
}

// ---------------------------------------------------------------- avatar du menu
export function drawHeroAvatar(ctx, hero, size) {
  c = ctx;
  const w = size * 0.58;
  const h = size * 0.7;
  drawCartoonHero(hero, (size - w) / 2, size * 0.27, w, h, {
    walk: 0, airborne: false, vy: 0, sleeping: false, rage: false, pColor: hero.primary, sColor: hero.secondary,
  });
}
