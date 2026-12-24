// Rendu Canvas 2D (port de RetroCanvasRenderer.kt). Tout est dessiné en formes vectorielles :
// aucun asset image, donc rien à précharger et un rendu net à toutes les résolutions.
import { BlockType, BossPigState, EnemyType, FireTrapPhase } from './entities.js';
import { BgType, TILE_SIZE } from './levels.js';
import { HEROES } from './heroes.js';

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
  const m = c.getTransform();
  if (m.a * m.d - m.b * m.c < 0) { // dessin retourné (personnage tourné vers la droite) : le texte reste lisible, jamais en miroir
    c.save(); c.translate(x, y); c.scale(-1, 1); c.fillText(str, 0, 0); c.restore();
    return;
  }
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
    kind: 'neon', collect: 'note', skyTop: '#080618', skyBot: '#2A1260',
    line: '#00E5FF', line2: '#FF2BD6', fill: '#140D30', fill2: '#1D1245', gold: '#FFE14D', pipeLine: '#39FF88',
    pole: '#BFEFFF', pennant: '#FF2BD6',
  },
  volcano: {
    kind: 'neon', collect: 'ruby', skyTop: '#1A0505', skyBot: '#561109',
    line: '#FF6A00', line2: '#FF2D55', fill: '#2A0D0A', fill2: '#3B1410', gold: '#FFD600', pipeLine: '#FFAB00',
    pole: '#FFD9B0', pennant: '#FF2D55',
  },
};
THEMES.dream = { ...THEMES.day, collect: 'star', nightSky: 'dream', skyTop: '#2B1B5A', skyBot: '#F2A7D8',
  cloud: '#FFD6F0', hill: '#8E7CC3', hillEdge: '#6A58A6', hillSpot: '#B8A9E8', bush: '#B39DDB', bushEdge: '#7E63B8',
  soil: '#6E5AA0', soilDark: '#4F3F7E', grass: '#C9B6F2', grassDark: '#9C86D6',
  brick: '#F4A6D0', brickDark: '#B65A92', brickHi: '#FFD7EC', emptyBlock: '#C9B8E6', emptyDark: '#8E7CC3',
  wall: '#B8A6D9', wallDark: '#6D5C99', trim: '#D7CBEE', pennant: '#FF6F91' };
THEMES.grave = { ...THEMES.day, collect: 'candy', nightSky: 'grave', skyTop: '#0D0A1F', skyBot: '#3B2255',
  cloud: '#4A3A66', hill: '#3C2F55', hillEdge: '#241A3B', hillSpot: '#54437A', bush: '#2F4F3A', bushEdge: '#1B3224',
  soil: '#3A3150', soilDark: '#241E36', grass: '#4E7A4A', grassDark: '#2F4F2F',
  brick: '#7B6A8F', brickDark: '#4C3F5E', brickHi: '#A99BBF', emptyBlock: '#5E5470', emptyDark: '#3A3150',
  pipe: '#558B2F', pipeDark: '#33691E', pipeHi: '#9CCC65', wall: '#5E5470', wallDark: '#2E2640', trim: '#7B6A8F', pennant: '#FF9100' };
THEMES.farm = { ...THEMES.day, collect: 'egg', nightSky: 'farm', skyTop: '#0B1030', skyBot: '#27406B',
  cloud: '#33446E', hill: '#2F5D3A', hillEdge: '#1D3F27', hillSpot: '#3F7A4C', bush: '#3C7A45', bushEdge: '#245230',
  soil: '#6B4A2B', soilDark: '#4A3320', grass: '#4FA64B', grassDark: '#2F7A33',
  brick: '#C98A4B', brickDark: '#8A5A2B', brickHi: '#F0C58A', emptyBlock: '#9C8466', emptyDark: '#6B573E',
  wall: '#8B7E6A', wallDark: '#5A4F40', trim: '#B8AA92', pennant: '#69F0AE' };
THEMES.spa = { ...THEMES.day, collect: 'pearl', road: true, ground: 'spa', indoor: true, skyTop: '#CFF3EE', skyBot: '#EAFBF8',
  soil: '#BFE6E8', soilDark: '#8CC7CC', grass: '#F4FBFB', grassDark: '#C9E7E9',
  brick: '#C98A4B', brickDark: '#8A5A2B', brickHi: '#F0C58A', emptyBlock: '#D9C9A8', emptyDark: '#9C8A66',
  wall: '#BFE6E8', wallDark: '#6FA9B0', trim: '#EAFBF8', pennant: '#80DEEA' };
THEMES.hospital = { ...THEMES.spa, collect: 'capsule', ground: 'hosp', skyTop: '#EEF3F5', skyBot: '#FBFDFD',
  soil: '#D5DDE1', soilDark: '#A9B6BD', grass: '#F7FAFB', grassDark: '#D5DDE1',
  wall: '#D5DDE1', wallDark: '#90A4AE', trim: '#FFFFFF', pennant: '#EF5350' };
THEMES.playpark = { ...THEMES.spa, collect: 'token', ground: 'foam', skyTop: '#FFF3C4', skyBot: '#FFE0B2',
  soil: '#FF8A65', soilDark: '#D84315', grass: '#FFEE58', grassDark: '#F9A825',
  wall: '#FFE082', wallDark: '#FFA000', trim: '#FFF8E1', pennant: '#7C4DFF' };
THEMES.office = { ...THEMES.spa, collect: 'clip', ground: 'office', skyTop: '#CFD8DC', skyBot: '#ECEFF1',
  soil: '#78909C', soilDark: '#455A64', grass: '#B0BEC5', grassDark: '#78909C',
  wall: '#B0BEC5', wallDark: '#546E7A', trim: '#ECEFF1', pennant: '#FFC107' };
THEMES.executive = { ...THEMES.office, collect: 'ingot' };
THEMES.tw0 = { ...THEMES.executive, skyTop: '#E8DFD0', skyBot: '#F5EFE6', soil: '#A1887F', soilDark: '#6D4C41', grass: '#D7CCC8', grassDark: '#A1887F', wall: '#BCAAA4', wallDark: '#6D4C41', trim: '#EFEBE9' };
THEMES.tw1 = { ...THEMES.executive, skyTop: '#B3E5FC', skyBot: '#E1F5FE', soil: '#607D8B', soilDark: '#37474F', grass: '#CFD8DC', grassDark: '#90A4AE', wall: '#B0BEC5', wallDark: '#455A64' };
THEMES.tw2 = { ...THEMES.executive, skyTop: '#0D1B2A', skyBot: '#16304A', soil: '#263238', soilDark: '#10181C', grass: '#455A64', grassDark: '#263238', brick: '#546E7A', brickDark: '#263238', brickHi: '#90A4AE', wall: '#37474F', wallDark: '#10181C', trim: '#607D8B' };
THEMES.tw3 = { ...THEMES.executive, skyTop: '#0B0F2A', skyBot: '#1A1446', soil: '#1F1B45', soilDark: '#0F0C2A', grass: '#4527A0', grassDark: '#311B92', brick: '#5C6BC0', brickDark: '#283593', brickHi: '#9FA8DA', wall: '#283593', wallDark: '#0F0C2A', trim: '#7986CB' };
THEMES.tw4 = { ...THEMES.executive, skyTop: '#3E2723', skyBot: '#5D4037', soil: '#4E342E', soilDark: '#2E1B16', grass: '#8D6E63', grassDark: '#5D4037', brick: '#A1887F', brickDark: '#5D4037', brickHi: '#D7CCC8', wall: '#6D4C41', wallDark: '#3E2723', trim: '#FFD54F', pennant: '#FFD54F' };
let T = THEMES.day;

// Aperçu : ajoute ?look=night (ou day, volcano) à l'adresse pour voir un autre thème sur n'importe quel niveau.
const LOOK_OVERRIDE = (() => {
  try { return new URLSearchParams(window.location.search).get('look'); } catch { return null; }
})();
const lookFor = (engine) => THEMES[LOOK_OVERRIDE] || (engine.def.tower ? THEMES['tw' + Math.max(0, Math.min(4, engine.floorIdx || 0))] : null) || THEMES[engine.def.look] || THEMES.day;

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
  if (T.nightSky) { drawNightSky(viewW, viewH, camX); return; }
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

// ---------------------------------------------------------------- journée de la Prairie : aube → midi → coucher → début de nuit
let dayProg = 0;
const DAY_KEYS = [
  [0.00, '#7C8FD8', '#FFC7A0'], [0.14, '#6EB6EE', '#FFE8C8'], [0.45, '#62BDF2', '#FFF0D2'],
  [0.70, '#5FA6E6', '#FFDDAE'], [0.88, '#9A6DB4', '#FF9A5C'], [1.00, '#221F55', '#E4603F'],
];
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixHex = (a, b, k) => {
  const A = hexToRgb(a); const B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',')})`;
};
function daySky(p) {
  for (let i = 1; i < DAY_KEYS.length; i++) {
    if (p <= DAY_KEYS[i][0]) {
      const a = DAY_KEYS[i - 1]; const b = DAY_KEYS[i];
      const k = (p - a[0]) / (b[0] - a[0]);
      return [mixHex(a[1], b[1], k), mixHex(a[2], b[2], k)];
    }
  }
  return [DAY_KEYS[5][1], DAY_KEYS[5][2]];
}
function drawDaySun(p, viewW) {
  const sx = 50 + p * (viewW - 100);
  const sy = 250 - Math.sin(Math.PI * Math.min(1, p * 1.04)) * 205;
  const low = 1 - Math.sin(Math.PI * Math.min(1, p)); // 1 = près de l'horizon
  const r = 27 + low * 12;
  glow(sx, sy, r * 2.6, low > 0.4 ? '#FF8A3D' : '#FFF3B0', 0.35 + low * 0.2);
  circ(low > 0.5 ? '#FFB066' : '#FFF3B0', r + 12, sx, sy);
  circ(low > 0.5 ? '#FF7A33' : '#FFE066', r, sx, sy);
  if (p > 0.82) { // premières étoiles et lune naissante au crépuscule
    const a = Math.min(1, (p - 0.82) / 0.18);
    c.globalAlpha = a * 0.85;
    for (let i = 0; i < 26; i++) circ('#FFFFFF', i % 5 === 0 ? 1.8 : 1.1, ((i * 211) % 1000) / 1000 * viewW, ((i * 97) % 1000) / 1000 * 150);
    c.globalAlpha = a;
    circ('#EAF6FF', 15, 70, 60); circ('#2A275E', 12, 77, 56);
    c.globalAlpha = 1;
  }
}

let curLevel = null; // niveau en cours de dessin (variantes de décor : rave)
export function drawWorld(ctx, engine, viewW, viewH) {
  c = ctx;
  if (engine.winScene && engine.status === 'VICTORY') { drawWinScene(engine, viewW, viewH); return; } // la dernière image reste derrière l'écran de fin
  const camX = engine.cameraX;
  const level = engine.level;
  curLevel = level;
  T = lookFor(engine);
  curLevelId = engine.currentLevel;
  curEngine = engine;
  const extraY = Math.max(0, viewH - BASE_H); // en portrait : on garde le sol calé en bas

  // 1. Ciel (Prairie de jour : le ciel suit l'avancée du joueur dans le niveau)
  const cycle = engine.currentLevel === 'prairie' && level.arena;
  lanternMode = !!cycle;
  fireflyMode = !!cycle;
  lanternLit = !!engine.lanternLit;
  let skyTop = T.skyTop; let skyBot = T.skyBot;
  if (cycle) {
    const target = Math.max(0, Math.min(1, (engine.player.x - 100) / Math.max(1, level.arena.left - 300)));
    dayProg += (target - dayProg) * 0.06;
    [skyTop, skyBot] = daySky(dayProg);
  }
  const sky = c.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBot);
  c.fillStyle = sky;
  c.fillRect(0, 0, viewW, viewH);
  if (cycle) drawDaySun(dayProg, viewW); else drawSkyDecor(viewW, viewH, camX);
  if (T.indoor && !engine.def.tower) drawWallpaper(viewW, viewH, camX);
  if (T.sea) drawSea(viewW, level.groundY, camX);

  c.save();
  c.translate(0, extraY);

  // 2. Décor parallaxe
  if (engine.def.tower) drawTowerBackdrop(engine, camX, viewW); else drawBackground(level.backgroundElements, camX, viewW);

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
  if (level.danceFloors) drawDanceFloors(level, camX, viewW, engine);
  if (level.sheep || level.candles || level.cows || level.yarns) drawMissionItems(level, camX, viewW);
  if (level.crosswalks) drawCrosswalks(level, camX, viewW);
  if (level.lights) drawTrafficLights(level, camX, viewW);
  if (level.skates) drawSkates(level, camX, viewW);
  if (level.lasers) drawLasers(level, camX, viewW, engine.laser);
  if (level.wet) drawWet(level, camX, viewW);
  if (level.clouds) drawSpaClouds(level, camX, viewW);
  if (level.steams) drawSteams(level, camX, viewW);
  if (level.patients) drawPatients(level, camX, viewW);
  if (level.slides) drawSlides(level, camX, viewW);
  if (level.clues) drawClues(level, camX, viewW);
  if (level.keys) drawTowerKeys(level, camX, viewW, engine);
  if (level.elevators) drawElevators(level, camX, viewW, engine);
  if (level.winds) drawWinds(level, camX, viewW, engine);
  for (const em of level.embers || []) { const ex = em.x - camX; if (ex < -20 || ex > viewW + 20) continue; const f = Math.sin(performance.now() / 60 + em.x) * 2; glow(ex, em.y - 8, 18, '#FF6D00', Math.min(1, em.t) * 0.6); polyFill('#FF5722', [[ex - 7, em.y], [ex - 3, em.y - 14 - f], [ex, em.y - 6], [ex + 4, em.y - 18 + f], [ex + 7, em.y]]); polyFill('#FFC107', [[ex - 3, em.y], [ex, em.y - 9], [ex + 3, em.y]]); }
  for (const lg of level.logs || []) if (lg.x - camX > -80 && lg.x - camX < viewW + 80) drawLogCar(lg, camX);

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
  if (engine.vortex) drawVortex(engine.vortex, camX, engine.vortexNear);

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
  drawFog(level, camX, viewW);
  drawHazards(level, camX, viewW);

  for (const m of level.mud || []) {
    if (m.x + m.width >= camX && m.x <= camX + viewW) drawMud(m, camX);
  }
  for (const sp of level.springs || []) {
    if (sp.x >= camX - 50 && sp.x <= camX + viewW + 50) drawSpring(sp, camX);
  }

  if (cycle) drawLife(dayProg, camX, viewW, level);

  // 7.5 Ciel : oiseaux, ballons, fientes ; pouvoirs sortis des blocs
  for (const bird of level.birds || []) {
    if (bird.alive && bird.x >= camX - 60 && bird.x <= camX + viewW + 60) drawSkyBird(bird, camX);
  }
  for (const bl of level.balloons || []) {
    if (bl.alive && bl.x >= camX - 40 && bl.x <= camX + viewW + 40) drawBalloon(bl, camX);
  }
  for (const d of engine.droppings || []) {
    if (d.active && d.x >= camX - 20 && d.x <= camX + viewW + 20 && level.rave) { const cc = ['#FF2BD6', '#00E5FF', '#FFE14D', '#39FF88']; for (let k = 0; k < 4; k++) fillR(cc[k], d.x - camX - 7 + k * 4 + Math.sin(d.y * 0.2 + k) * 2, d.y - 6 + (k % 2) * 7, 5, 5); }
    else if (d.active && d.x >= camX - 20 && d.x <= camX + viewW + 20) { oval('#F5F0E6', d.x - camX - 5, d.y - 7, 10, 14); ovalS('#BDB3A0', d.x - camX - 5, d.y - 7, 10, 14, 1.5); circ('#8D6E63', 2.5, d.x - camX, d.y + 2); }
  }
  for (const pu of level.powerUps || []) {
    if (pu.active && pu.x >= camX - 40 && pu.x <= camX + viewW + 40) drawPowerUp(pu, camX);
  }

  // 7.6 Boss
  if (level.boss.kind && level.boss.kind !== 'pig') {
    if (level.boss.x >= camX - 260 && level.boss.x <= camX + viewW + 260) drawBossKind(level.boss, camX, viewW);
  } else if (level.boss.x >= camX - 100 && level.boss.x <= camX + viewW + 100) drawBossPig(level.boss, camX, viewW);
  drawBossCue(level.boss, camX);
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
  drawPlayer(engine.player, engine.hero, camX, { big: engine.big, star: engine.starTimer > 0, boots: engine.bootTimer > 0, skate: engine.skateTimer > 0 });
  drawPowerHud(engine, viewW);
  if (engine.player.y + engine.player.height < 4) drawOffscreenMarker(engine.player, camX);

  // 9. Particules + textes flottants
  drawEffects(engine, camX);

  if (cycle) drawRain(engine, viewW, viewH, level);

  // Lumière du jour : rose à l'aube, dorée en fin de journée, bleutée au crépuscule
  if (cycle) {
    let tint = null; let a = 0;
    if (dayProg < 0.14) { tint = '255,170,150'; a = 0.10 * (1 - dayProg / 0.14); }
    else if (dayProg > 0.62 && dayProg <= 0.88) { tint = '255,150,60'; a = 0.12 * (dayProg - 0.62) / 0.26; }
    else if (dayProg > 0.88) { tint = '40,30,110'; a = 0.12 + 0.16 * (dayProg - 0.88) / 0.12; }
    if (tint) { c.fillStyle = `rgba(${tint},${a.toFixed(3)})`; c.fillRect(0, 0, viewW, viewH); }
  }

  if (engine.def.darkness) drawDarkness(c, engine, camX);
  if (level.rave) drawRaveBeams(level, viewW, viewH);
  drawBossBar(level.boss, camX, viewW, level.arena);

  // 10-11. Bandeaux
  if (engine.flagRejectionTimer > 0 && engine.flagRejectionMessage) {
    drawBanner(viewW, engine.flagRejectionMessage, engine.flagRejectionTimer, {
      width: engine.def.announceBig ? 540 : 520, height: engine.def.announceBig ? 64 : 48, fill: 'rgba(183,28,28,0.93)', border: '#FFD700', bw: 3, color: '#FFFFFF', size: engine.def.announceBig ? 24 : 16, pulse: 0.04, freq: 12,
    });
  }
  if (engine.levelAnnouncementTimer > 0 && engine.levelAnnouncementMessage && !(engine.flagRejectionTimer > 0 && engine.flagRejectionMessage)) { // le message de refus passe avant
    drawBanner(viewW, engine.levelAnnouncementMessage, engine.levelAnnouncementTimer, {
      width: engine.def.announceBig ? 520 : 460, height: engine.def.announceBig ? 72 : 52, fill: 'rgba(62,10,10,0.93)', border: '#FF5722', bw: 3.5, color: '#FFEB3B', size: engine.def.announceBig ? 30 : 18, pulse: 0.05, freq: 10,
    });
  }

  if (engine.bossArrow) { // flèche clignotante vers l'arène du boss
    const dir = engine.bossArrow; const ax = dir > 0 ? viewW - 30 : 30; const ay = viewH * 0.42;
    const bl = (Math.trunc(performance.now() / 350) % 2 === 0) ? 1 : 0.4; c.globalAlpha = bl;
    polyFill('#FFEB3B', dir > 0 ? [[ax - 16, ay - 14], [ax + 12, ay], [ax - 16, ay + 14]] : [[ax + 16, ay - 14], [ax - 12, ay], [ax + 16, ay + 14]]);
    polyStroke('#8A6D00', dir > 0 ? [[ax - 16, ay - 14], [ax + 12, ay], [ax - 16, ay + 14]] : [[ax + 16, ay - 14], [ax - 12, ay], [ax + 16, ay + 14]], 2.5);
    text('BOSS', ax - dir * 14, ay + 28, '#FFEB3B', 11, 'center'); c.globalAlpha = 1;
  }
  if (engine.vortexArrow) { // flèche clignotante vers le vortex quand il est hors de l'écran
    const dir = engine.vortexArrow; const ax = dir > 0 ? viewW - 30 : 30; const ay = viewH * 0.42;
    const bl = (Math.trunc(performance.now() / 350) % 2 === 0) ? 1 : 0.4; c.globalAlpha = bl;
    polyFill('#7CF3FF', dir > 0 ? [[ax - 16, ay - 14], [ax + 12, ay], [ax - 16, ay + 14]] : [[ax + 16, ay - 14], [ax - 12, ay], [ax + 16, ay + 14]]);
    polyStroke('#2B6F8A', dir > 0 ? [[ax - 16, ay - 14], [ax + 12, ay], [ax - 16, ay + 14]] : [[ax + 16, ay - 14], [ax - 12, ay], [ax + 16, ay + 14]], 2.5);
    text('🌀', ax - dir * 14, ay + 28, '#7CF3FF', 13, 'center'); c.globalAlpha = 1;
  }
  if (engine.level.gurneyWarn) { // feu rouge sur le bord droit : un brancard ou l'ambulance va passer
    const on = Math.sin(performance.now() / 70) > 0; glow(viewW - 24, GROUND_Y_REF - 30, 44, '#FF1744', on ? 0.7 : 0.2);
    fillRR('#B71C1C', viewW - 40, GROUND_Y_REF - 52, 30, 30, 8); circ(on ? '#FF5252' : '#7F0000', 9, viewW - 25, GROUND_Y_REF - 37); text('◀', viewW - 25, GROUND_Y_REF - 70, '#FF5252', 16, 'center');
  }
  if (engine.alarmTimer > 0) { // alarme des caméras : cadre rouge qui pulse, décompte
    const k = 0.18 + 0.14 * Math.sin(performance.now() / 110); c.globalAlpha = k;
    const g = c.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.3, viewW / 2, viewH / 2, viewH * 0.95); g.addColorStop(0, 'rgba(255,0,0,0)'); g.addColorStop(1, '#FF1744'); c.fillStyle = g; c.fillRect(0, 0, viewW, viewH); c.globalAlpha = 1;
    fillRR('rgba(183,28,28,0.9)', viewW / 2 - 70, 64, 140, 26, 13); text('🚨 ALARME ' + Math.ceil(engine.alarmTimer) + ' s', viewW / 2, 69, '#FFFFFF', 14, 'center');
  }
  if (engine.teleportFx > 0) { c.globalAlpha = Math.min(0.85, (engine.teleportFx / 0.6) * 0.85); fillR('#FFFFFF', 0, 0, viewW, viewH); c.globalAlpha = 1; }
  c.restore();
  if (engine.def.tower) { if (engine.elev) drawElevatorScene(engine, viewW, viewH); if (engine.winFall) drawFallScene(engine, viewW, viewH); }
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

function drawAmbulance(car, camX) {
  const rx = car.x - camX; const ry = car.y; const w = car.width; const h = car.height; const t = performance.now() / 1000;
  fillRR('#FAFAFA', rx + 36, ry, w - 36, h - 10, 6); strokeRR('#90A4AE', rx + 36, ry, w - 36, h - 10, 6, 2.2); // caisson
  fillRR('#FAFAFA', rx, ry + 16, 44, h - 26, 6); strokeRR('#90A4AE', rx, ry + 16, 44, h - 26, 6, 2.2); fillR('#81D4FA', rx + 5, ry + 21, 22, 13); // cabine
  fillR('#E53935', rx + 36 + (w - 36) / 2 - 4, ry + 8, 8, 24); fillR('#E53935', rx + 36 + (w - 36) / 2 - 12, ry + 16, 24, 8); // croix
  fillR('#E53935', rx + 36, ry + h - 22, w - 36, 5);
  const on = car.siren && Math.sin(t * 18) > 0; const col = on ? '#FF1744' : '#1E88E5';
  fillRR(car.siren ? col : '#B0BEC5', rx + 50, ry - 7, 30, 8, 3); if (car.siren) glow(rx + 65, ry - 4, 46, col, 0.5);
  if (car.siren) text('🔔', rx + w - 16, ry - 22, '#FFD54F', 14, 'center');
  for (const wx of [rx + 24, rx + w - 30]) { circ('#263238', 12, wx, ry + h - 10); circ('#CFD8DC', 5, wx, ry + h - 10); }
}

// Voiture (vue de profil, roule vers la gauche)
function drawCar(car, camX) {
  if (car.kind === 'truck') { drawTruck(car, camX); return; }
  if (car.kind === 'vacuum') { drawVacuum(car, camX); return; }
  if (car.kind === 'bigball') { drawBigBall(car, camX); return; }
  if (car.kind === 'log') { drawLogCar(car, camX); return; }
  if (car.kind === 'gurney') { drawGurney(car, camX); return; }
  if (car.kind === 'ambulance') { drawAmbulance(car, camX); return; }
  if (car.kind === 'stone') { drawHotStone(car, camX); return; }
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
  const spa = T.ground === 'spa'; const hosp = T.ground === 'hosp'; const foam = T.ground === 'foam'; const office = T.ground === 'office';
  c.globalAlpha = 0.28;
  for (let x = -(((camX * 0.6) % (sp * 2)) + sp * 2); x < viewW + sp; x += sp * 2) fillR(office ? '#90A4AE' : foam ? '#FFD54F' : hosp ? '#B0D8C8' : spa ? '#7FD3CC' : '#E8B98A', x, 0, sp, viewH);
  c.globalAlpha = 1;
  fillR(office ? '#37474F' : foam ? '#7E57C2' : hosp ? '#90A4AE' : spa ? '#6FB9BF' : '#B87B44', 0, 330, viewW, 30);
  fillR(office ? '#607D8B' : foam ? '#B39DDB' : hosp ? '#ECEFF1' : spa ? '#DFF6F4' : '#E7C79B', 0, 326, viewW, 5);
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
  if (curLevel && curLevel.rave) { drawRaveLantern(lamp, camX, groundY); return; }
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
  if (curLevel && curLevel.rave) { drawDjTable(box, camX); return; }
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
      case BgType.NEON_SIGN:
      case BgType.CRANE:
      case BgType.WORKSIGN:
      case BgType.WINDOW:
      case BgType.SOFA:
      case BgType.SHELF:
      case BgType.FRAME: parallax = 0.6; break;
      case BgType.PALM:
      case BgType.UMBRELLA:
      case BgType.SANDCASTLE: parallax = 0.7; break;
      case BgType.PILLOWHILL: parallax = 0.5; break;
      case BgType.BARN: case BgType.SPA_PLANT: case BgType.SPA_SAUNA: case BgType.SPA_TOWELS: case BgType.SPA_BASIN: case BgType.HOSP_BED: case BgType.HOSP_DRIP: case BgType.HOSP_SIGN: case BgType.PLAY_SLIDE: case BgType.PLAY_POOL: case BgType.PLAY_FRAME: case BgType.OFF_DESK: case BgType.OFF_CLOCK: case BgType.OFF_DOOR: parallax = 0.7; break;
      case BgType.PLANET: parallax = 0.18; break;
      case BgType.RINGPLANET: parallax = 0.28; break;
      case BgType.ASTEROID: parallax = 0.5; break;
      default: parallax = 0.8;
    }
    const rx = el.x - camX * parallax;
    if (rx < -200 || rx > viewW + 200) continue;
    switch (el.type) {
      case BgType.TOMB: case BgType.DEADTREE: drawGraveDecor(rx, el.y, el.type); break;
      case BgType.BARN: case BgType.HAYSTACK: drawFarmDecor(rx, el.y, el.type); break;
      case BgType.OFF_DESK: case BgType.OFF_CLOCK: case BgType.OFF_DOOR: drawOfficeDecor(rx, el.y, el.type); break;
      case BgType.PLAY_SLIDE: case BgType.PLAY_POOL: case BgType.PLAY_FRAME: drawPlayDecor(rx, el.y, el.type); break;
      case BgType.HOSP_BED: case BgType.HOSP_DRIP: case BgType.HOSP_SIGN: drawHospDecor(rx, el.y, el.type); break;
      case BgType.SPA_PLANT: case BgType.SPA_SAUNA: case BgType.SPA_TOWELS: case BgType.SPA_BASIN: drawSpaDecor(rx, el.y, el.type); break;
      case BgType.PILLOWHILL: drawPillowHill(rx, el.y); break;
      case BgType.CLOUD_SMALL: drawCloud(rx, el.y, false); break;
      case BgType.CLOUD_LARGE: drawCloud(rx, el.y, true); break;
      case BgType.HILL_SMALL: drawHill(rx, el.y, false); break;
      case BgType.HILL_LARGE: drawHill(rx, el.y, true); break;
      case BgType.BUSH_SMALL: drawBush(rx, el.y, false); break;
      case BgType.BUSH_LARGE: drawBush(rx, el.y, true); break;
      case BgType.NEON_SIGN: drawNeonSign(rx, el.y); break;
      case BgType.CRANE: drawCrane(rx, el.y); break;
      case BgType.WORKSIGN: drawWorkSign(rx, el.y); break;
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
    case BlockType.CLOUD: {
      const fading = block.fadeT > 0;
      if (fading && Math.sin(block.fadeT * 45) > 0.1) c.globalAlpha = 0.4;
      const wf = block.fade ? '#E8F6FF' : '#FFFFFF';
      fillRR(wf, rx, ry + 9, w, h - 15, 10);
      strokeRR('#A9C2E4', rx + 0.5, ry + 9.5, w - 1, h - 16, 10, 1.5);
      circ(wf, 11, rx + w * 0.3, ry + 10); circ(wf, 9, rx + w * 0.72, ry + 9);
      if (block.fade) fillR('#8EC9F5', rx + 10, ry + h - 13, w - 20, 3);
      c.globalAlpha = 1;
      break;
    }

    case BlockType.GROUND:
      if (T.space) {
        if (ry > GROUND_Y_DRAW + 1) break; // rangées profondes : invisibles (on ne tombe jamais)
        if (ry < GROUND_Y_DRAW - 5) {
          // astéroïde flottant
          fillR('#2A2150', rx, ry, w, h); fillR(T.line2, rx, ry, w, 3); fillR('#15102E', rx, ry + h - 6, w, 6);
          circ('#4A3C8A', 3, rx + 12, ry + 20); circ('#4A3C8A', 2, rx + 28, ry + 28);
        } else {
          // sol de lumière : fin liseré, léger halo, quelques étincelles
          halo(T.line, 0.35, (col) => fillR(col, rx, ry, w, 4));
          fillR(T.line, rx, ry, w, 2);
          fillR('rgba(124,243,255,0.10)', rx, ry + 2, w, 12);
          if (Math.floor(block.x / TILE_SIZE) % 3 === 0) circ('#FFFFFF', 1.4, rx + 14, ry + 9);
        }
        break;
      }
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
        } else if (T.ground === 'office') {
          line(T.soilDark, rx + w - 1, ry, rx + w - 1, ry + h, 1.5); line(T.soilDark, rx, ry + 20, rx + w, ry + 20, 1);
          if (Math.floor(block.x / TILE_SIZE) % 2 === 0) fillR('rgba(255,255,255,0.18)', rx, ry, w, 12);
        } else if (T.ground === 'foam') {
          const k = Math.floor(block.x / TILE_SIZE) % 4; const cols = ['#EF5350', '#FFEE58', '#42A5F5', '#66BB6A'];
          fillR(cols[k], rx, ry, w, 12); line('rgba(0,0,0,0.25)', rx + w - 1, ry, rx + w - 1, ry + h, 1.5); line('rgba(0,0,0,0.2)', rx, ry + 22, rx + w, ry + 22, 1);
        } else if (T.ground === 'spa' || T.ground === 'hosp') {
          line(T.soilDark, rx + w - 1, ry, rx + w - 1, ry + h, 1.5);
          line(T.soilDark, rx, ry + 20, rx + w, ry + 20, 1);
          fillR('rgba(255,255,255,0.55)', rx + 5, ry + 3, 12, 3);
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
      if (drawWorldBrick(curLevelId, rx, ry, w, h)) break;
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
      if (false) {
        fillRR(T.fill2, rx + 1, ry + 1, w - 2, h - 2, 7);
        halo(T.gold, 0.35, (col) => strokeRR(col, rx + 1, ry + 1, w - 2, h - 2, 7, 6));
        strokeRR(T.gold, rx + 1.5, ry + 1.5, w - 3, h - 3, 7, 2.5);
        drawSnout(rx + w / 2, ry + h / 2, 22, T.fill2, T.gold, T.gold);
      } else {
        fillRR('#FFC107', rx + 1, ry + 1, w - 2, h - 2, 7);
        strokeRR('#8A5A00', rx + 1, ry + 1, w - 2, h - 2, 7, 2.5);
        halo('#FFFFFF', 0.55, (col) => fillRR(col, rx + 5, ry + 5, w * 0.35, 4, 2));
        drawSnout(rx + w / 2, ry + h / 2 + 1, 24, '#FFFFFF', '#B3261E');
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

    case BlockType.ROCK:
      if (curLevel && curLevel.rockSkin === 'amp') { drawAmp(rx, ry, w, h); break; }
      if (curLevel && curLevel.rockSkin === 'cone') { drawCone(rx, ry, w, h); break; }
      if (curLevel && ['fence', 'tomb', 'hay'].includes(curLevel.rockSkin)) { drawRockSkin(curLevel.rockSkin, rx, ry, w, h); break; }
      polyFill('#8D949B', [[rx + 1, ry + h], [rx + 3, ry + 14], [rx + 12, ry + 4], [rx + 26, ry + 3], [rx + 37, ry + 13], [rx + w - 1, ry + h]]);
      polyStroke('#4F565C', [[rx + 1, ry + h], [rx + 3, ry + 14], [rx + 12, ry + 4], [rx + 26, ry + 3], [rx + 37, ry + 13], [rx + w - 1, ry + h]], 2.5);
      polyFill('#B5BCC3', [[rx + 8, ry + 16], [rx + 14, ry + 9], [rx + 24, ry + 8], [rx + 18, ry + 17]]);
      line('#5E666D', rx + 24, ry + 20, rx + 30, ry + 32, 2);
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

  if (trap.column && trap.skin === 'arc') { drawArcTrap(trap, rx, ry, w, phase); return; }
  if (trap.column) {
    // Colonne de flamme d'une case : petite flamme au sol, avertissement, puis colonne jusqu'en haut
    const t = trap.cycleTime;
    const cxm = rx + w / 2;
    fillR('#2B1408', rx + 2, ry, w - 4, 10);
    if (phase === FireTrapPhase.ERUPTING) {
      c.globalAlpha = 0.92;
      polyFill('#FF1744', [[rx + 3, ry], [rx + 6, ry - 120], [rx + 2, ry - 240], [cxm, -10], [rx + w - 2, ry - 240], [rx + w - 6, ry - 120], [rx + w - 3, ry]]);
      c.globalAlpha = 1;
      polyFill('#FF9100', [[rx + 9, ry], [rx + 11, ry - 140], [cxm, 10], [rx + w - 11, ry - 140], [rx + w - 9, ry]]);
      polyFill('#FFEB3B', [[rx + 15, ry], [cxm, 40], [rx + w - 15, ry]]);
    } else {
      const warn = phase === FireTrapPhase.WARNING;
      const flick = Math.sin(t * (warn ? 22 : 9)) * (warn ? 5 : 2);
      const h = (warn ? 38 : 16) + flick;
      polyFill(warn ? '#FF1744' : '#FF6D00', [[rx + 8, ry], [rx + 11, ry - h * 0.55], [cxm, ry - h], [rx + w - 11, ry - h * 0.55], [rx + w - 8, ry]]);
      polyFill('#FFD600', [[rx + 14, ry], [cxm, ry - h * 0.62], [rx + w - 14, ry]]);
      if (warn && Math.sin(t * 18) > 0) polyFill('#FF1744', [[cxm, ry - h - 24], [cxm + 9, ry - h - 8], [cxm - 9, ry - h - 8]]);
    }
    return;
  }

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

let fireflyMode = false;
function drawCoin(coin, camX) {
  if (fireflyMode) { drawFirefly(coin, camX); return; }
  const cx = coin.x - camX + coin.width / 2;
  const cy = coin.y + coin.height / 2;
  const sx = Math.max(0.28, Math.abs(Math.cos(coin.animPhase)));
  const flip = Math.cos(coin.animPhase) < 0;
  const bob = Math.sin(coin.animPhase * 0.5) * 1.5;
  const kind = T.collect || 'coin';
  glow(cx, cy + bob, 24, kind === 'note' ? RAVE_COLS[coin.id % 4] : kind === 'star' ? '#FFF3B0' : kind === 'candy' ? '#FF80AB' : kind === 'egg' ? '#FFE082' : (kind === 'neoncoin') ? '#7CF3FF' : (kind === 'crystal' ? '#C77DFF' : (kind === 'ruby' ? '#FF5A3C' : '#FFE066')), 0.28);
  c.save();
  c.translate(cx, cy + bob);
  c.scale(kind === 'note' ? 1 : sx, 1);
  switch (kind) {
    case 'star': {
      const r = 11; const P = [[0, -r], [r * 0.3, -r * 0.3], [r, -r * 0.2], [r * 0.45, r * 0.25], [r * 0.6, r], [0, r * 0.55], [-r * 0.6, r], [-r * 0.45, r * 0.25], [-r, -r * 0.2], [-r * 0.3, -r * 0.3]];
      polyFill('#FFE14D', P); polyStroke('#E0A800', P, 1.6); circ('#FFFFFF', 1.6, -2, -3);
      break;
    }
    case 'candy': {
      polyFill('#FF80AB', [[-14, -6], [-7, 0], [-14, 6]]); polyFill('#FF80AB', [[14, -6], [7, 0], [14, 6]]);
      circ('#FF4081', 8, 0, 0); circS('#C2185B', 8, 0, 0, 1.6); line('#FFFFFF', -4, -5, 4, 5, 2);
      break;
    }
    case 'token': { // jeton d'arcade doré
      circ('#FFC107', 11, 0, 0); circS('#B8860B', 11, 0, 0, 2); circS('#FFE082', 6.5, 0, 0, 1.6);
      polyFill('#B8860B', [[-2, -5], [2, -5], [2, 5], [-2, 5]]);
      break;
    }
    case 'capsule': { // gélule bicolore
      c.rotate(-0.6);
      oval('#EF5350', -12, -5.5, 14, 11); oval('#FFFFFF', -1, -5.5, 13, 11); ovalS('#90A4AE', -12, -5.5, 24, 11, 1.6);
      oval('#FFFFFF', -9, -3.5, 6, 2.4);
      break;
    }
    case 'clip': { // trombone doré
      c.rotate(0.5);
      const cp = [[-4, 9], [-4, -8], [4, -8], [4, 6], [0, 6], [0, -3]];
      polyStroke('#FFD54F', cp, 3.2); polyStroke('#B8860B', cp, 1.2);
      break;
    }
    case 'ingot': { // lingot d'or
      polyFill('#FFC107', [[-12, 7], [-8, -7], [8, -7], [12, 7]]); polyStroke('#B8860B', [[-12, 7], [-8, -7], [8, -7], [12, 7], [-12, 7]], 1.8);
      polyFill('#FFF59D', [[-7, -5], [6, -5], [5, -2], [-6, -2]]);
      break;
    }
    case 'pearl': {
      circ('#F6EEF8', 9, 0, 0); circS('#B39DDB', 9, 0, 0, 1.8); circ('#FFFFFF', 3, -3, -3); circ('#F8BBD0', 3, 3, 3);
      break;
    }
    case 'egg': {
      oval('#FFE082', -8, -11, 16, 22); ovalS('#C98A00', -8, -11, 16, 22, 1.8); oval('#FFFFFF', -4, -7, 4, 6);
      break;
    }
    case 'note': {
      // note de musique fluo (les pièces de la rave)
      const nc = RAVE_COLS[coin.id % 4];
      halo(nc, 0.9, (col) => { circ(col, 6.5, -3, 8); line(col, 2.5, 8, 2.5, -12, 3); line(col, 2.5, -12, 11, -6, 3); });
      circ('#FFFFFF', 2, -4, 7);
      break;
    }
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

/** Ennemi écrasé : le vrai personnage, aplati dans ses propres couleurs, avec des yeux en croix. */
function drawThief(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = performance.now() / 1000; const fl = en.vx < 0 ? 1 : -1;
  const run = Math.sin(t * 16 + en.id) * 3;
  fillRR('#6D4C41', rx + 4, ry + 8, 26, 24, 5); strokeRR('#3E2723', rx + 4, ry + 8, 26, 24, 5, 2);
  fillRR('#455A64', rx + 7, ry - 2, 20, 14, 4); strokeRR('#263238', rx + 7, ry - 2, 20, 14, 4, 2);
  fillR('#212121', rx + 7, ry + 3, 20, 4); circ('#FFEB3B', 2.2, rx + 17 + fl * 4, ry + 5); // cagoule de voleur
  fillR('#3E2723', rx + 8, ry + 32, 6, 6 + run * 0.3); fillR('#3E2723', rx + 20, ry + 32, 6, 6 - run * 0.3);
  const kx = rx + 17 - fl * 18; const ky = ry + 14 + run * 0.4; // sa petite clé, bien visible
  fillRR('#37474F', kx - 5, ky - 3, 10, 7, 2); fillR('#B0BEC5', kx + 5 * -fl, ky - 1, 4, 3); circ('#69F0AE', 1, kx - 2, ky);
  glow(kx, ky, 12, '#40C4FF', 0.35);
}

function drawEnemy(enemy, camX) {
  if (!enemy.isSquished) {
    drawEnemyInner(enemy, camX);
    if (enemy.twoStomp) { // robot blindé : liseré d'acier, deux sauts pour le battre
      const rx = enemy.x - camX; const w = enemy.width;
      strokeRR('#B0BEC5', rx - 2, enemy.y - 2, w + 4, enemy.height + 4, 7, 2.2); fillR('#78909C', rx + w / 2 - 8, enemy.y - 6, 16, 4);
      if (enemy.stunTimer > 0) for (let i = 0; i < 3; i++) { const a = enemy.animTimer * 5 + i * 2.09; circ('#FFEB3B', 3.5, rx + w / 2 + Math.cos(a) * 16, enemy.y - 10 + Math.sin(a) * 5); }
    }
    if (enemy.beam && enemy.beamAng !== undefined) { // faisceau de la caméra de surveillance
      const cx = enemy.x - camX + 22; const cy = enemy.y + 14 + Math.sin(performance.now() / 1000 * 2 + enemy.id) * 3;
      const a = enemy.beamAng; const L = 300; const w = 0.2;
      const p1 = [cx + Math.sin(a - w) * L, cy + Math.cos(a - w) * L]; const p2 = [cx + Math.sin(a + w) * L, cy + Math.cos(a + w) * L];
      c.globalAlpha = 0.22; polyFill('#FFF59D', [[cx, cy], p1, p2]); c.globalAlpha = 0.5; line('#FFF59D', cx, cy, cx + Math.sin(a) * L, cy + Math.cos(a) * L, 1.2); c.globalAlpha = 1;
    }
    if (enemy.guard) { const rx = enemy.x - camX; circ(Math.sin(performance.now() / 90) > 0 ? '#FF1744' : '#FFEBEE', 5, rx + enemy.width / 2, enemy.y - 6); }
    if (enemy.shoots && enemy.warn && enemy.aim) { // ligne de visée figée : on peut s'écarter
      const ax = enemy.x - camX + enemy.width / 2; const ay = enemy.y + enemy.height;
      line('rgba(255,23,68,0.55)', ax, ay, ax + enemy.aim.x * 260, ay + enemy.aim.y * 260, 1.6);
    }
    if ((enemy.shoots || enemy.thrower) && enemy.warn) { const ex = enemy.x - camX + enemy.width / 2; glow(ex, enemy.y + enemy.height, 30, '#FF1744', Math.trunc(performance.now() / 90) % 2 ? 0.8 : 0.3); }
    return;
  }
  const rx = enemy.x - camX; const foot = enemy.y + enemy.height; const w = enemy.width;
  c.save();
  c.translate(rx + w / 2, foot); c.scale(1.12, 0.26); c.translate(-(rx + w / 2), -foot);
  enemy.isSquished = false;
  try { drawEnemyInner(enemy, camX); } finally { enemy.isSquished = true; }
  c.restore();
  const ey = foot - 6; const ex = rx + w / 2;
  for (const dx of [-7, 7]) { line('#1B1030', ex + dx - 3, ey - 3, ex + dx + 3, ey + 3, 1.8); line('#1B1030', ex + dx + 3, ey - 3, ex + dx - 3, ey + 3, 1.8); }
}

function drawEnemyInner(enemy, camX) {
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

  if (enemy.skin === 'thief') { drawThief(enemy, camX); return; }
  if (enemy.skin === 'suit') { drawSuit(enemy, camX); return; }
  if (enemy.skin === 'cleanbot') { drawCleanBot(enemy, camX); return; }
  if (enemy.skin === 'printer') { drawPrinterMon(enemy, camX); return; }
  if (enemy.skin === 'zapbot') { drawZapBot(enemy, camX); return; }
  if (enemy.skin === 'robot') { drawPatrolRobot(enemy, camX); return; }
  if (enemy.skin === 'intern') { drawIntern(enemy, camX); return; }
  if (enemy.skin === 'camera') { drawCamera(enemy, camX); return; }
  if (enemy.skin === 'kidrun') { drawKidRun(enemy, camX); return; }
  if (enemy.skin === 'ballmon') { drawBallMon(enemy, camX); return; }
  if (enemy.skin === 'balloon') { drawBalloonEnemy(enemy, camX); return; }
  if (enemy.skin === 'nurse') { drawNurse(enemy, camX); return; }
  if (enemy.skin === 'madoc') { drawMadDoc(enemy, camX); return; }
  if (enemy.skin === 'microbe') { drawMicrobe(enemy, camX); return; }
  if (enemy.skin === 'bathrobe') { drawBathrobe(enemy, camX); return; }
  if (enemy.skin === 'claymask') { drawClayMask(enemy, camX); return; }
  if (enemy.skin === 'esthet') { drawEsthet(enemy, camX); return; }
  if (enemy.skin === 'drake') { drawDrake(enemy, camX); return; }
  if (enemy.skin === 'lavablob') { drawLavaBlob(enemy, camX); return; }
  if (enemy.skin === 'golem') { drawGolem(enemy, camX); return; }
  if (enemy.skin === 'imp') { drawImp(enemy, camX); return; }
  if (enemy.skin === 'steamcloud') { drawSteamCloudEnemy(enemy, camX); return; }
  if (enemy.skin === 'scooter') { drawScooter(enemy, camX); return; }
  if (enemy.skin === 'pigeon') { drawPigeon(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && T.space) { drawAlien(enemy, camX); return; }
  if (enemy.type === EnemyType.FLYER && T.space) { drawUfo(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && T.cats) { drawCat(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && T.crabs) { drawCrab(enemy, camX); return; }
  if (enemy.type === EnemyType.FLYER && T.crabs) { drawGull(enemy, camX); return; }

  if (enemy.type === EnemyType.GROUND_WALKER && enemy.skin === 'clock') { drawClock(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && enemy.skin === 'skeleton') { drawSkeleton(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && enemy.skin === 'alien') { drawAlien(enemy, camX); return; }
  if (enemy.skin === 'nightmare') { drawNightmare(enemy, camX); return; }
  if (enemy.skin === 'zombie') { drawZombie(enemy, camX); return; }
  if (enemy.skin === 'slipper') { drawSlipper(enemy, camX); return; }
  if (enemy.skin === 'pumpkin') { drawPumpkin(enemy, camX); return; }
  if (enemy.skin === 'chicken') { drawChicken(enemy, camX); return; }
  if (enemy.skin === 'ghost') { drawGhost(enemy, camX); return; }
  if (enemy.skin === 'zzz') { drawZzz(enemy, camX); return; }
  if (enemy.skin === 'ufo') { drawUfo(enemy, camX); return; }
  if (enemy.type === EnemyType.FLYER && enemy.skin === 'moth') { drawMoth(enemy, camX); return; }
  if (enemy.type === EnemyType.GROUND_WALKER && enemy.skin === 'hedgehog') { drawHedgehog(enemy, camX); return; }
  if (enemy.type === EnemyType.FROG && enemy.skin === 'rabbit') { drawRabbit(enemy, camX); return; }
  if (enemy.type === EnemyType.PLANE) { drawPaperPlane(enemy, camX); return; }
  if (enemy.type === EnemyType.FROG) { drawFrog(enemy, camX); return; }
  if (enemy.type === EnemyType.RAT) { drawRat(enemy, camX); return; }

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
      // oiseau bleu : corps rond, bec orange, aile qui bat
      const flap = Math.sin(enemy.animTimer * 2.2) * 10;
      const dir = enemy.vx > 0 ? 1 : -1;
      const cx = rx + w / 2;
      c.save();
      c.translate(cx, 0); c.scale(-dir, 1); c.translate(-cx, 0);
      oval('#3F8CE0', rx + 5, ry + 9, w - 10, h - 14);
      ovalS('#1F5FAE', rx + 5, ry + 9, w - 10, h - 14, 2.2);
      oval('#CFE8FF', rx + 11, ry + 20, w - 22, h - 28);
      polyFill('#FFA000', [[rx + 6, ry + 17], [rx - 8, ry + 21], [rx + 6, ry + 25]]);
      const wing = [[rx + w * 0.55, ry + 15], [rx + w * 0.8, ry - 4 + flap], [rx + w * 0.3, ry + 12]];
      polyFill('#1F5FAE', wing);
      polyFill('#3F8CE0', [[rx + w - 4, ry + 20], [rx + w + 10, ry + 14], [rx + w + 8, ry + 26]]);
      circ('#FFFFFF', 4.5, rx + 14, ry + 17); circ('#111', 2, rx + 13, ry + 17);
      c.restore();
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

/** Boss : quand on peut le toucher, il brille, des étoiles tournent et une flèche « SAUTE ! » rebondit sur sa tête. */
function drawBossCue(boss, camX) {
  if (!boss || boss.state === BossPigState.DEFEATED) return;
  const t = performance.now() / 1000;
  const weak = boss.kind === 'pig' ? boss.state === BossPigState.STUNNED : !!boss.vulnerable;
  const rx = boss.x - camX; const cx = rx + boss.width / 2; const top = boss.y;
  if (weak) {
    glow(cx, boss.y + boss.height / 2, Math.max(boss.width, boss.height) * 0.95, '#FFD600', 0.35 + 0.2 * Math.sin(t * 10));
    for (let i = 0; i < 3; i++) {
      const a = t * 4 + i * (TAU / 3);
      const sx = cx + Math.cos(a) * (boss.width * 0.45); const sy = top - 10 + Math.sin(a) * 9;
      const pts = [];
      for (let k = 0; k < 10; k++) { const aa = -Math.PI / 2 + k * Math.PI / 5; const r = k % 2 ? 3 : 7; pts.push([sx + Math.cos(aa) * r, sy + Math.sin(aa) * r]); }
      polyFill('#FFEB3B', pts);
    }
    const by = top - 54 + Math.abs(Math.sin(t * 6)) * 10;
    fillRR('rgba(10,5,24,0.85)', cx - 44, by - 22, 88, 20, 10);
    strokeRR('#FFD600', cx - 44, by - 22, 88, 20, 10, 2);
    text('SAUTE !', cx, by - 18, '#FFEB3B', 12, 'center');
    polyFill('#FFD600', [[cx - 12, by + 2], [cx + 12, by + 2], [cx, by + 20]]);
    polyStroke('#B8860B', [[cx - 12, by + 2], [cx + 12, by + 2], [cx, by + 20]], 2);
  } else if (boss.kind === 'pig' && boss.state === BossPigState.PREPARE_CHARGE) {
    // il va charger : point d'exclamation qui tremble, à esquiver
    const sh = Math.sin(t * 40) * 3;
    fillRR('#FF1744', cx - 14 + sh, top - 46, 28, 34, 8);
    text('!', cx + sh, top - 44, '#FFFFFF', 26, 'center');
  }
}

/** Le héros est au-dessus de l'écran (trampoline) : une flèche indique où il se trouve. */
function drawOffscreenMarker(player, camX) {
  const x = Math.max(14, player.x - camX + player.width / 2);
  const bob = Math.sin(performance.now() / 150) * 3;
  polyFill('#FFD54F', [[x - 12, 20 + bob], [x + 12, 20 + bob], [x, 4 + bob]]);
  polyStroke('#8D6E00', [[x - 12, 20 + bob], [x + 12, 20 + bob], [x, 4 + bob]], 2);
  text(`${Math.round((-player.y) / 40)}`, x, 22 + bob, '#FFFFFF', 11, 'center');
}

function drawMud(m, camX) {
  const rx = m.x - camX; const w = m.width;
  if (m.kind === 'balls') {
    const cols = ['#EF5350', '#42A5F5', '#FFEE58', '#66BB6A', '#AB47BC'];
    fillRR('#7E57C2', rx - 4, GROUND_Y_REF - 18, w + 8, 18, 4);
    for (let k = 0; k < Math.floor(w / 9); k++) { const bx = rx + 6 + k * 9; const by = GROUND_Y_REF - 14 - Math.abs(Math.sin(performance.now() / 700 + k)) * 3; circ(cols[k % 5], 5.5, bx, by); circ('rgba(255,255,255,0.6)', 1.6, bx - 1.5, by - 1.8); }
    return;
  }
  if (m.kind === 'puddle') {
    oval('#4A90C2', rx, GROUND_Y_REF - 6, w, 12); oval('#8CC8F0', rx + 5, GROUND_Y_REF - 4, w - 10, 6);
    const t0 = performance.now() / 500;
    ovalS('rgba(255,255,255,0.7)', rx + w * 0.3 - (t0 % 1) * 5, GROUND_Y_REF - 3 - (t0 % 1) * 1, 8 + (t0 % 1) * 10, 3 + (t0 % 1) * 2, 1.2);
    return;
  }
  oval('#6D4C41', rx, GROUND_Y_REF - 7, w, 14);
  oval('#8D6E63', rx + 6, GROUND_Y_REF - 5, w - 12, 8);
  for (const k of [0.2, 0.5, 0.8]) circS('#A1887F', 4, rx + w * k, GROUND_Y_REF - 2, 1.5);
  const t = performance.now() / 600;
  circ('#5D4037', 3, rx + w * 0.35, GROUND_Y_REF - 9 - Math.abs(Math.sin(t)) * 5);
  circ('#5D4037', 2.4, rx + w * 0.7, GROUND_Y_REF - 9 - Math.abs(Math.sin(t + 1.7)) * 5);
}

function drawSpring(sp, camX) {
  if (sp.skin === 'tramp') { drawTramp(sp, camX); return; }
  if (sp.skin === 'defib') { drawDefibSpring(sp, camX); return; }
  if (curLevel && curLevel.springSkin === 'bed') { drawBedSpring(sp, camX); return; }
  if (sp.skin === 'polish') { drawPolishSpring(sp, camX); return; }
  if (curLevel && curLevel.springSkin === 'towel') { drawTowelSpring(sp, camX); return; }
  if (curLevel && curLevel.springSkin === 'speaker') { drawSpeakerSpring(sp, camX); return; }
  if (curLevel && curLevel.springSkin === 'hydrant') { drawHydrantSpring(sp, camX); return; }
  if (curLevel && ['pillow', 'coffin', 'hay'].includes(curLevel.springSkin)) { drawSkinSpring(sp, camX, curLevel.springSkin); return; }
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 9 : 0; const top = sp.y + sq;
  fillRR('#455A64', rx + 2, GROUND_Y_REF - 6, 36, 6, 3);
  for (let k = 0; k < 4; k++) line('#B0BEC5', rx + 8, top + 6 + k * ((GROUND_Y_REF - 8 - top) / 4), rx + 32, top + 6 + (k + 0.5) * ((GROUND_Y_REF - 8 - top) / 4), 3.2);
  fillRR('#FF4081', rx - 1, top - 2, 42, 9, 4);
  strokeRR('#C2185B', rx - 1, top - 2, 42, 9, 4, 1.8);
}


// ---------------------------------------------------------------- rave de la forêt
const RAVE_COLS = ['#FF2BD6', '#00E5FF', '#FFE14D', '#39FF88'];
const beatNow = () => performance.now() / 1000 * (126 / 60);

function drawDanceFloors(level, camX, viewW, engine) {
  const on = level.switchBox && level.switchBox.activated;
  const beat = Math.floor(beatNow());
  const gy = level.groundY;
  for (const f of level.danceFloors) {
    if (f.x + f.width < camX - 10 || f.x > camX + viewW + 10) continue;
    const n = Math.round(f.width / TILE_SIZE);
    for (let i = 0; i < n; i++) {
      const x = f.x + i * TILE_SIZE - camX;
      if (x < -TILE_SIZE || x > viewW) continue;
      const k = (i + beat + (i % 3 === 0 ? 1 : 0)) % 4;
      c.globalAlpha = on ? 0.62 : 0.34;
      fillR(RAVE_COLS[k], x + 2, gy + 2, TILE_SIZE - 4, TILE_SIZE - 4);
      c.globalAlpha = on ? 0.9 : 0.55;
      fillR('#FFFFFF', x + 2, gy, TILE_SIZE - 4, 3);
      c.globalAlpha = 1;
    }
  }
}

function drawRaveBeams(level, viewW, viewH) {
  const t = performance.now() / 1000;
  const on = level.switchBox && level.switchBox.activated;
  const k = on ? 1 : 0.4;
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const x0 = viewW * (0.14 + 0.24 * i);
    const dx = Math.tan(Math.sin(t * 0.9 + i * 1.7) * 0.55) * viewH;
    c.fillStyle = RAVE_COLS[(i + Math.floor(t / 2)) % 4];
    c.globalAlpha = 0.085 * k;
    c.beginPath();
    c.moveTo(x0 - 5, 0); c.lineTo(x0 + 5, 0); c.lineTo(x0 + dx + 58, viewH); c.lineTo(x0 + dx - 58, viewH);
    c.closePath(); c.fill();
  }
  c.restore();
}

function drawHedgehog(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  const bob = Math.abs(Math.sin(beatNow() * Math.PI + en.id)) * 3;
  const dir = en.vx >= 0 ? 1 : -1;
  const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const step = Math.sin(en.animTimer * 6) * 3;
  oval('#4E342E', rx + 6 + step, ry + h - 8, 11, 8); oval('#4E342E', rx + w - 20 - step, ry + h - 8, 11, 8);
  for (let i = 0; i < 7; i++) { // piquants
    const px = rx + 2 + i * 5.2;
    polyFill('#5D4037', [[px, ry + 20 - bob], [px + 3, ry + 3 - bob - (i % 2) * 5], [px + 7, ry + 20 - bob]]);
  }
  oval('#8D6E63', rx + 2, ry + 12 - bob, w - 8, h - 18); ovalS('#3E2723', rx + 2, ry + 12 - bob, w - 8, h - 18, 2);
  oval('#FFCC80', rx + w - 18, ry + 15 - bob, 17, 14); ovalS('#3E2723', rx + w - 18, ry + 15 - bob, 17, 14, 1.8);
  circ('#3E2723', 2.8, rx + w, ry + 22 - bob);
  fillRR('#111', rx + w - 17, ry + 16 - bob, 13, 5, 2); // lunettes de soleil
  line('#111', rx + w - 17, ry + 18 - bob, rx + w - 22, ry + 16 - bob, 1.6);
  c.restore();
}

function drawMoth(en, camX) {
  const rx = en.x - camX + en.width / 2; const ry = en.y + en.height / 2;
  const flap = Math.sin(en.animTimer * 1.3);
  const col = RAVE_COLS[en.id % 4];
  glow(rx, ry, 34, col, 0.4);
  for (const sg of [-1, 1]) {
    const up = [[rx, ry - 2], [rx + sg * 26, ry - 20 - flap * 8], [rx + sg * 30, ry - 2 - flap * 4]];
    const lo = [[rx, ry + 2], [rx + sg * 22, ry + 4 + flap * 3], [rx + sg * 14, ry + 18]];
    polyFill(col, up); polyStroke('#1B1030', up, 2); polyFill('#00E5FF', lo); polyStroke('#1B1030', lo, 2);
    circ('#FFFFFF', 2.5, rx + sg * 20, ry - 8 - flap * 3);
  }
  oval('#4A3B80', rx - 5, ry - 10, 10, 24); ovalS('#1B1030', rx - 5, ry - 10, 10, 24, 1.8);
  circ('#FFE14D', 3, rx - 2, ry - 8); circ('#FFE14D', 3, rx + 2, ry - 8);
  line('#1B1030', rx - 2, ry - 12, rx - 8, ry - 22, 1.6); line('#1B1030', rx + 2, ry - 12, rx + 8, ry - 22, 1.6);
}

function drawRabbit(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  const air = en.vy !== 0;
  if (en.isSquished) { oval('#ECEFF1', rx, ry + h - 9, w, 9); ovalS('#90A4AE', rx, ry + h - 9, w, 9, 2); return; }
  const dir = en.vx > 0 ? 1 : (en.vx < 0 ? -1 : 1);
  const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const st = air ? 5 : 0;
  oval('#CFD8DC', rx + 1, ry + h - 12, 16, 12); oval('#CFD8DC', rx + w - 22, ry + h - 12, 20, 12);
  oval('#ECEFF1', rx + 3, ry + 10 - st / 2, w - 6, h - 12 + st); ovalS('#78909C', rx + 3, ry + 10 - st / 2, w - 6, h - 12 + st, 2.2);
  for (const ex of [0.3, 0.62]) { // longues oreilles
    oval('#ECEFF1', rx + w * ex - 4, ry - 12 - st, 9, 24); ovalS('#78909C', rx + w * ex - 4, ry - 12 - st, 9, 24, 1.8);
    oval('#F8BBD0', rx + w * ex - 1.5, ry - 8 - st, 4, 16);
  }
  circ('#111', 2.4, rx + w * 0.5, ry + 15); circ('#111', 2.4, rx + w * 0.78, ry + 15);
  circ('#F48FB1', 2.6, rx + w * 0.9, ry + 20);
  fillR('#FFFFFF', rx + w * 0.86, ry + 22, 3, 4); // dents
  c.restore();
}

function drawOwl(bird, camX) {
  const rx = bird.x - camX; const ry = bird.y;
  const flap = Math.sin(bird.phase * 3.2) * 12;
  c.save();
  oval('#8D6E63', rx - 30, ry - 14 - flap * 0.4, 18, 26 + flap * 0.4); oval('#8D6E63', rx + 12, ry - 14 - flap * 0.4, 18, 26 + flap * 0.4);
  oval('#A1887F', rx - 15, ry - 16, 30, 34); ovalS('#4E342E', rx - 15, ry - 16, 30, 34, 2.2);
  oval('#D7CCC8', rx - 9, ry - 2, 18, 16);
  polyFill('#A1887F', [[rx - 13, ry - 14], [rx - 9, ry - 25], [rx - 3, ry - 15]]); polyFill('#A1887F', [[rx + 13, ry - 14], [rx + 9, ry - 25], [rx + 3, ry - 15]]);
  fillRR('#111', rx - 14, ry - 10, 28, 9, 4); // lunettes
  fillR('#00E5FF', rx - 12, ry - 8, 9, 4); fillR('#FF2BD6', rx + 3, ry - 8, 9, 4);
  polyFill('#FFB300', [[rx - 3, ry - 1], [rx + 3, ry - 1], [rx, ry + 6]]);
  c.strokeStyle = '#1B1030'; c.lineWidth = 3; c.beginPath(); c.arc(rx, ry - 8, 17, Math.PI * 1.05, Math.PI * 1.95); c.stroke(); // casque
  circ('#FF2BD6', 4.5, rx - 17, ry - 7); circ('#FF2BD6', 4.5, rx + 17, ry - 7);
  c.restore();
}

function drawSpeakerSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 8 : 0; const top = sp.y + sq;
  const pulse = 1 + Math.abs(Math.sin(beatNow() * Math.PI)) * 0.12 + (sq ? 0.2 : 0);
  fillRR('#1D1245', rx - 1, top - 2, 42, GROUND_Y_REF - top + 2, 5);
  strokeRR('#FF2BD6', rx - 1, top - 2, 42, GROUND_Y_REF - top + 2, 5, 2);
  circ('#0B0820', 9 * pulse, rx + 20, top + 13); circS('#00E5FF', 9 * pulse, rx + 20, top + 13, 2);
  circ('#00E5FF', 3, rx + 20, top + 13);
  c.globalAlpha = 0.5; glow(rx + 20, top + 12, 30, '#FF2BD6', 0.4); c.globalAlpha = 1;
}

function drawAmp(rx, ry, w, h) {
  fillRR('#1D1245', rx + 1, ry + 1, w - 2, h - 1, 4); strokeRR('#00E5FF', rx + 1, ry + 1, w - 2, h - 1, 4, 2);
  circ('#0B0820', 10, rx + w / 2, ry + h * 0.66); circS('#FF2BD6', 10, rx + w / 2, ry + h * 0.66, 2); circ('#FF2BD6', 3, rx + w / 2, ry + h * 0.66);
  circ('#0B0820', 4.5, rx + w / 2, ry + h * 0.24); circS('#00E5FF', 4.5, rx + w / 2, ry + h * 0.24, 1.5);
}

function drawRaveLantern(lamp, camX, groundY) {
  const rx = lamp.x - camX; const top = groundY - 150;
  const col = RAVE_COLS[Math.floor(lamp.x / TILE_SIZE) % 4];
  fillR('#2B1D55', rx - 3, top, 6, 150); strokeR('#00E5FF', rx - 3, top, 6, 150, 1.2);
  line('#2B1D55', rx, top + 2, rx + 22, top + 12, 3);
  glow(rx + 22, top + 26, 50, col, 0.5);
  oval(col, rx + 11, top + 12, 22, 26); ovalS('#1B1030', rx + 11, top + 12, 22, 26, 1.8);
  line('#1B1030', rx + 22, top + 12, rx + 22, top + 38, 1.2);
}

function drawDjTable(box, camX) {
  const rx = box.x - camX; const ry = box.y; const w = box.width; const h = box.height;
  const on = box.activated;
  const t = performance.now() / 1000;
  // boule à facettes suspendue
  const bx = rx + w / 2; const by = ry - 76;
  line('#8E8CA8', bx, by - 60, bx, by - 14, 1.5);
  glow(bx, by, on ? 90 : 38, RAVE_COLS[Math.floor(t * 2) % 4], on ? 0.5 : 0.18);
  circ('#C9D3E8', 15, bx, by); circS('#6F7A99', 15, bx, by, 1.5);
  for (let i = 0; i < 7; i++) { const a = t * 1.5 + i; fillR(RAVE_COLS[i % 4], bx + Math.cos(a) * 9 - 2, by + Math.sin(i * 2.1) * 9 - 2, 4, 4); }
  // table de mixage
  if (!on) glow(rx + w / 2, ry + h / 2, 62, '#FF2BD6', 0.22 + 0.14 * Math.sin(t * 4));
  fillRR('#1D1245', rx - 4, ry + 24, w + 8, h - 24, 6); strokeRR(on ? '#39FF88' : '#FF2BD6', rx - 4, ry + 24, w + 8, h - 24, 6, 2.5);
  for (const dx of [0.28, 0.72]) {
    const cx2 = rx + w * dx; const cy2 = ry + 44;
    circ('#0B0820', 11, cx2, cy2); circS('#00E5FF', 11, cx2, cy2, 1.6);
    const a = on ? t * 6 : 0.6; line('#FF2BD6', cx2, cy2, cx2 + Math.cos(a) * 9, cy2 + Math.sin(a) * 9, 2);
  }
  for (let i = 0; i < 4; i++) fillR(on ? RAVE_COLS[(i + Math.floor(t * 8)) % 4] : '#4A3B80', rx + 6 + i * 11, ry + 62, 7, 4);
  if (!on && box.near) text('↓ LANCER LA SONO', rx + w / 2, ry - 12 - Math.abs(Math.sin(performance.now() / 220)) * 4, '#FFE14D', 13, 'center');
}

// ================================================================ mondes 8-9-10 : rêves, cimetière, ferme
const beat2 = () => performance.now() / 1000;

function drawNightSky(viewW, viewH, camX) {
  const t = beat2();
  const n = T.nightSky === 'dream' ? 34 : 50;
  for (let i = 0; i < n; i++) {
    const baseX = ((i * 211) % 1000) / 1000 * viewW;
    const x = (((baseX - camX * 0.03 * (1 + (i % 3))) % viewW) + viewW) % viewW;
    const y = (((i * 97) % 1000) / 1000) * viewH * 0.55;
    c.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i));
    if (T.nightSky === 'dream' && i % 4 === 0) { // étoiles à cinq branches, plus grosses
      const r = 4 + (i % 3);
      polyFill('#FFF3B0', [[x, y - r], [x + r * 0.35, y - r * 0.3], [x + r, y - r * 0.2], [x + r * 0.5, y + r * 0.25], [x + r * 0.65, y + r], [x, y + r * 0.55], [x - r * 0.65, y + r], [x - r * 0.5, y + r * 0.25], [x - r, y - r * 0.2], [x - r * 0.35, y - r * 0.3]]);
    } else circ('#FFFFFF', i % 5 === 0 ? 1.9 : 1.1, x, y);
  }
  c.globalAlpha = 1;
  const mx = viewW - 84; const my = 70;
  if (T.nightSky === 'dream') { // croissant de lune qui dort
    glow(mx, my, 70, '#FFE9A8', 0.35);
    circ('#FFE9A8', 30, mx, my); circ(T.skyTop, 25, mx + 15, my - 7);
    c.strokeStyle = '#B58A2E'; c.lineWidth = 2; c.beginPath(); c.arc(mx - 10, my + 6, 5, 0.2, Math.PI - 0.2); c.stroke();
    text('z', mx + 26, my + 28 - ((t * 10) % 14), '#FFFFFF', 12); text('Z', mx + 36, my + 14 - ((t * 10) % 14), '#FFFFFF', 15);
  } else if (T.nightSky === 'grave') { // grosse lune orange, silhouettes de chauves-souris
    glow(mx, my, 90, '#FF9A3C', 0.4);
    circ('#FFB74D', 34, mx, my); circ('#F57C00', 5, mx - 10, my - 8); circ('#F57C00', 7, mx + 9, my + 8); circ('#F57C00', 3.5, mx + 2, my - 15);
    for (let i = 0; i < 3; i++) {
      const bx = ((t * 40 + i * 260) % (viewW + 120)) - 60; const by = 50 + i * 38 + Math.sin(t * 3 + i) * 8; const fl = Math.sin(t * 14 + i) * 5;
      polyFill('#120A22', [[bx, by], [bx - 14, by - 6 + fl], [bx - 8, by + 3], [bx, by + 1], [bx + 8, by + 3], [bx + 14, by - 6 + fl]]);
    }
  } else { // ferme : lune, et de petits voyants d'OVNI qui clignotent au loin
    circ('#E9F1FF', 26, mx, my); circ('#CAD8F0', 5, mx - 8, my - 4); circ('#CAD8F0', 3.5, mx + 8, my + 7);
    const ux = viewW * 0.3 + Math.sin(t * 0.3) * 40; const uy = 60 + Math.sin(t * 0.7) * 6;
    oval('#8FA3C7', ux - 16, uy, 32, 9); oval('#B5F5D0', ux - 8, uy - 6, 16, 10);
    for (let i = 0; i < 3; i++) circ(RAVE_COLS[(i + Math.floor(t * 3)) % 4], 1.8, ux - 9 + i * 9, uy + 4);
  }
}

function drawClock(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const st = Math.sin(en.animTimer * 6) * 4;
  line('#5D4037', cx - 9, ry + h - 8, cx - 9 + st, ry + h, 3.5); line('#5D4037', cx + 9, ry + h - 8, cx + 9 - st, ry + h, 3.5);
  circ('#FFD54F', 6, cx - 12, ry + 5); circ('#FFD54F', 6, cx + 12, ry + 5); line('#6D4C41', cx, ry + 2, cx, ry + 8, 2);
  circ('#EF5350', 17, cx, ry + 23); circS('#8E1B18', 17, cx, ry + 23, 2.4);
  circ('#FFFFFF', 12.5, cx, ry + 23); circS('#8E1B18', 12.5, cx, ry + 23, 1.4);
  const a = en.animTimer * 0.7;
  line('#1B1030', cx, ry + 23, cx + Math.cos(a) * 8, ry + 23 + Math.sin(a) * 8, 2); line('#1B1030', cx, ry + 23, cx + Math.cos(a * 0.2) * 6, ry + 23 + Math.sin(a * 0.2) * 6, 2.6);
  line('#8E1B18', cx - 14, ry + 9, cx - 6, ry + 13, 2.2); line('#8E1B18', cx + 14, ry + 9, cx + 6, ry + 13, 2.2); // sourcils fâchés
  c.restore();
}

function drawSkeleton(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const cx = rx + w / 2;
  const t = en.animTimer; const sw = Math.sin(t * 0.9);
  const bone = '#ECEFF1'; const edge = '#455A64';
  line(bone, cx - 5, ry + 28, cx - 8 + sw * 5, ry + h, 3.2); line(bone, cx + 5, ry + 28, cx + 8 - sw * 5, ry + h, 3.2);
  line(bone, cx, ry + 14, cx, ry + 29, 3);
  for (let i = 0; i < 3; i++) line(bone, cx - 8, ry + 17 + i * 4, cx + 8, ry + 17 + i * 4, 2.2);
  line(bone, cx - 7, ry + 16, cx - 15, ry + 8 + sw * 7 + 2, 2.6); line(bone, cx + 7, ry + 16, cx + 15, ry + 8 - sw * 7 + 2, 2.6); // bras qui dansent
  oval(bone, cx - 10, ry, 20, 16); ovalS(edge, cx - 10, ry, 20, 16, 1.8);
  circ('#1B1030', 3, cx - 4, ry + 7); circ('#1B1030', 3, cx + 4, ry + 7);
  line(edge, cx - 4, ry + 13, cx + 4, ry + 13, 1.5);
  polyFill('#FF2BD6', [[cx - 6, ry + 1], [cx, ry - 13], [cx + 6, ry + 1]]); circ('#FFE14D', 2.2, cx, ry - 13); // chapeau de fête
}

function drawPumpkin(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  const air = en.vy !== 0;
  if (en.isSquished) { oval('#EF6C00', rx, ry + h - 9, w, 9); ovalS('#7A3500', rx, ry + h - 9, w, 9, 2); return; }
  const st = air ? 5 : 0;
  oval('#FB8C00', rx + 1, ry + 6 - st / 2, w - 2, h - 6 + st); ovalS('#7A3500', rx + 1, ry + 6 - st / 2, w - 2, h - 6 + st, 2.4);
  line('#E65100', rx + w / 2, ry + 6 - st / 2, rx + w / 2, ry + h, 1.6); line('#E65100', rx + w * 0.3, ry + 8, rx + w * 0.28, ry + h - 3, 1.4); line('#E65100', rx + w * 0.7, ry + 8, rx + w * 0.72, ry + h - 3, 1.4);
  fillR('#558B2F', rx + w / 2 - 3, ry - st / 2, 6, 9);
  glow(rx + w / 2, ry + 18, 22, '#FFEB3B', 0.5);
  polyFill('#FFEB3B', [[rx + 9, ry + 14], [rx + 16, ry + 14], [rx + 12, ry + 8]]); polyFill('#FFEB3B', [[rx + w - 9, ry + 14], [rx + w - 16, ry + 14], [rx + w - 12, ry + 8]]);
  polyFill('#FFEB3B', [[rx + 9, ry + 21], [rx + 13, ry + 25], [rx + 17, ry + 21], [rx + 21, ry + 25], [rx + 25, ry + 21], [rx + 29, ry + 25], [rx + 31, ry + 21], [rx + 31, ry + 27], [rx + 9, ry + 27]]);
}

function drawGhost(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width;
  const t = beat2();
  const blinking = en.faded ? 0.12 : (en.blinkT !== undefined && (en.blinkT % 4.2) > 2.7 && Math.sin(t * 40) > 0 ? 0.35 : 1);
  c.globalAlpha = (en.shy ? 0.45 : 0.92) * blinking;
  glow(rx + w / 2, ry + 20, 34, '#B9F6FF', 0.3 * blinking);
  const wob = Math.sin(t * 4 + en.id) * 3;
  polyFill('#F3F7FF', [[rx + 3, ry + 38], [rx + 2, ry + 14], [rx + 10, ry + 3], [rx + w / 2, ry], [rx + w - 10, ry + 3], [rx + w - 2, ry + 14], [rx + w - 3, ry + 38],
    [rx + w - 9, ry + 33 + wob], [rx + w - 15, ry + 39], [rx + w / 2, ry + 33 - wob], [rx + 15, ry + 39], [rx + 9, ry + 33 + wob]]);
  polyStroke('#8FA3C7', [[rx + 3, ry + 38], [rx + 2, ry + 14], [rx + 10, ry + 3], [rx + w / 2, ry], [rx + w - 10, ry + 3], [rx + w - 2, ry + 14], [rx + w - 3, ry + 38]], 1.8);
  circ('#FFB3C7', 3, rx + 9, ry + 20); circ('#FFB3C7', 3, rx + w - 9, ry + 20);
  if (en.shy) { // il se cache les yeux
    oval('#F3F7FF', rx + 7, ry + 11, 11, 8); oval('#F3F7FF', rx + w - 18, ry + 11, 11, 8);
    ovalS('#8FA3C7', rx + 7, ry + 11, 11, 8, 1.4); ovalS('#8FA3C7', rx + w - 18, ry + 11, 11, 8, 1.4);
  } else {
    circ('#1B1030', 3.2, rx + 14, ry + 14); circ('#1B1030', 3.2, rx + w - 14, ry + 14); oval('#1B1030', rx + w / 2 - 3, ry + 21, 6, 8);
  }
  c.globalAlpha = 1;
}

function drawZzz(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = beat2();
  const puff = Math.sin(t * 1.6 + en.id) * 2;
  oval('#B9A7E8', rx, ry + 8 - puff, 40, 24 + puff); circ('#B9A7E8', 12, rx + 12, ry + 10); circ('#B9A7E8', 14, rx + 27, ry + 8);
  ovalS('#6F5BB0', rx, ry + 8 - puff, 40, 24 + puff, 2);
  line('#4A3A80', rx + 10, ry + 18, rx + 16, ry + 18, 2); line('#4A3A80', rx + 24, ry + 18, rx + 30, ry + 18, 2);
  circ('#FFB3C7', 2.6, rx + 8, ry + 23); circ('#FFB3C7', 2.6, rx + 32, ry + 23);
  const zz = (t * 22) % 28;
  text('z', rx + 36, ry - 2 - zz * 0.5, '#FFFFFF', 12); text('Z', rx + 42, ry - 10 - zz * 0.5, '#FFFFFF', 15);
}

function volcFlip(en, rx, w) {
  const dir = en.vx > 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
}
function drawDrake(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  if (en.isSquished) { oval('#2E7D32', rx, ry + h - 9, w, 9); ovalS('#1B5E20', rx, ry + h - 9, w, 9, 2); return; }
  volcFlip(en, rx, w);
  const bob = Math.sin(performance.now() / 150 + en.id) * 1.5;
  if (en.warn) { const k = 1 + 0.18 * Math.abs(Math.sin(performance.now() / 70)); c.translate(rx + w / 2, en.y + h); c.scale(k, k); c.translate(-(rx + w / 2), -(en.y + h)); glow(rx + w / 2, en.y + h / 2, 34, '#FF3D00', 0.5); }
  polyFill('#1B5E20', [[rx, ry + 20], [rx - 8, ry + 14], [rx + 4, ry + 26]]); // queue
  oval('#43A047', rx + 2, ry + 12 + bob, w - 10, h - 14); ovalS('#1B5E20', rx + 2, ry + 12 + bob, w - 10, h - 14, 2);
  polyFill('#8D6E63', [[rx + 12, ry + 12 + bob], [rx + 18, ry + 2 + bob], [rx + 24, ry + 12 + bob]]); // aile
  circ('#43A047', 9, rx + w - 8, ry + 14 + bob); circS('#1B5E20', 9, rx + w - 8, ry + 14 + bob, 2);
  circ('#FFEB3B', 3, rx + w - 6, ry + 12 + bob); circ('#111', 1.4, rx + w - 5, ry + 12 + bob);
  polyFill('#FF7043', [[rx + w, ry + 16 + bob], [rx + w + 5, ry + 18 + bob], [rx + w, ry + 20 + bob]]);
  c.restore();
}
function drawLavaBlob(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  if (en.isSquished) { oval('#FF6F00', rx - 6, ry + h - 7, w + 12, 7); ovalS('#BF360C', rx - 6, ry + h - 7, w + 12, 7, 2); return; }
  if (en.puddle) { oval('#FF6F00', rx - 10, ry + h - 9, w + 20, 9); ovalS('#BF360C', rx - 10, ry + h - 9, w + 20, 9, 2); oval('#FFD54F', rx + 6, ry + h - 7, w - 12, 4); return; }
  const sq = Math.sin(performance.now() / 180 + en.id) * 3;
  oval('#FF8F00', rx - sq / 2, ry + 8 + sq / 2, w + sq, h - 8 - sq / 2); ovalS('#BF360C', rx - sq / 2, ry + 8 + sq / 2, w + sq, h - 8 - sq / 2, 2.2);
  oval('#FFD54F', rx + 8, ry + 14, w - 16, h - 24);
  circ('#111', 2.4, rx + w * 0.34, ry + 20); circ('#111', 2.4, rx + w * 0.66, ry + 20);
}
function drawGolem(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  if (en.isSquished) { polyFill('#757575', [[rx, ry + h], [rx + 6, ry + h - 8], [rx + w - 6, ry + h - 8], [rx + w, ry + h]]); return; }
  const st = en.stunTimer > 0 ? 0 : Math.sin(performance.now() / 220 + en.id) * 1.5;
  if (en.stunTimer > 0) text('💫', rx + w / 2, ry - 14, '#FFFFFF', 18, 'center');
  polyFill('#757575', [[rx + 2, ry + h], [rx, ry + 14], [rx + 10, ry + 2 + st], [rx + w - 8, ry + 4 - st], [rx + w, ry + 16], [rx + w - 3, ry + h]]);
  polyStroke('#37474F', [[rx + 2, ry + h], [rx, ry + 14], [rx + 10, ry + 2 + st], [rx + w - 8, ry + 4 - st], [rx + w, ry + 16], [rx + w - 3, ry + h], [rx + 2, ry + h]], 2);
  line('#FF6F00', rx + 10, ry + 18, rx + 16, ry + 26, 2); line('#FF6F00', rx + w - 12, ry + 22, rx + w - 18, ry + 32, 2);
  circ('#FFCA28', 3, rx + w * 0.32, ry + 14); circ('#FFCA28', 3, rx + w * 0.66, ry + 14);
}
function drawImp(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  if (en.isSquished) { oval('#D84315', rx, ry + h - 8, w, 8); ovalS('#7F1D00', rx, ry + h - 8, w, 8, 2); return; }
  volcFlip(en, rx, w);
  const hop = Math.abs(Math.sin(performance.now() / 120 + en.id)) * 4;
  polyFill('#FFB300', [[rx + 2, ry + h - hop], [rx - 8, ry + h - 6 - hop], [rx + 4, ry + h - 10 - hop]]); // traînée de braise
  oval('#D84315', rx + 3, ry + 10 - hop, w - 6, h - 12); ovalS('#7F1D00', rx + 3, ry + 10 - hop, w - 6, h - 12, 2);
  polyFill('#7F1D00', [[rx + 8, ry + 12 - hop], [rx + 10, ry - hop], [rx + 14, ry + 11 - hop]]);
  polyFill('#7F1D00', [[rx + w - 16, ry + 11 - hop], [rx + w - 12, ry - hop], [rx + w - 8, ry + 12 - hop]]);
  circ('#FFEB3B', 3, rx + w * 0.38, ry + 20 - hop); circ('#FFEB3B', 3, rx + w * 0.7, ry + 20 - hop);
  c.restore();
}

function drawSlipper(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const air = en.vy !== 0;
  if (en.isSquished) { oval('#F48FB1', rx, ry + h - 9, w, 9); ovalS('#AD1457', rx, ry + h - 9, w, 9, 2); return; }
  const dir = en.vx > 0 ? 1 : (en.vx < 0 ? -1 : 1); const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const st = air ? 5 : 0;
  oval('#F48FB1', rx + 2, ry + 12 - st / 2, w - 4, h - 12 + st); ovalS('#AD1457', rx + 2, ry + 12 - st / 2, w - 4, h - 12 + st, 2.2);
  oval('#6A1B4D', rx + 3, ry + 9 - st / 2, w * 0.5, 14);
  for (let i = 0; i < 4; i++) circ('#FFFFFF', 4.6, rx + 6 + i * 6, ry + 10 - st / 2);
  circ('#FFFFFF', 5, rx + w - 12, ry + 19); circ('#FFFFFF', 5, rx + w - 22, ry + 19);
  circ('#111', 2.2, rx + w - 11, ry + 20); circ('#111', 2.2, rx + w - 21, ry + 20);
  c.restore();
}

function drawChicken(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const air = en.vy !== 0;
  if (en.isSquished) { oval('#FFFFFF', rx, ry + h - 9, w, 9); ovalS('#9AA5B1', rx, ry + h - 9, w, 9, 2); return; }
  const dir = en.vx > 0 ? 1 : (en.vx < 0 ? -1 : 1); const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  line('#FB8C00', rx + 14, ry + h - 6, rx + 14, ry + h, 2.6); line('#FB8C00', rx + 24, ry + h - 6, rx + 24, ry + h, 2.6);
  oval('#FFFFFF', rx + 3, ry + 9, w - 10, h - 13); ovalS('#9AA5B1', rx + 3, ry + 9, w - 10, h - 13, 2);
  oval('#ECEFF1', rx + 6, ry + 16 - (air ? 4 : 0), 14, 10); // aile
  circ('#FFFFFF', 8, rx + w - 9, ry + 11); circS('#9AA5B1', 8, rx + w - 9, ry + 11, 1.8);
  for (let i = 0; i < 3; i++) circ('#E53935', 3.2, rx + w - 12 + i * 3, ry + 2);
  polyFill('#FFB300', [[rx + w - 2, ry + 10], [rx + w + 6, ry + 13], [rx + w - 2, ry + 16]]);
  circ('#111', 1.8, rx + w - 8, ry + 10);
  c.restore();
}

function drawSkinBird(bird, camX) {
  const rx = bird.x - camX; const ry = bird.y; const flap = Math.sin(bird.phase * 3.2) * 11; const dir = bird.vx > 0 ? 1 : -1;
  c.save(); c.translate(rx, 0); c.scale(-dir, 1); c.translate(-rx, 0);
  if (bird.skin === 'bat') {
    oval('#5E4A86', rx - 9, ry - 6, 18, 14); ovalS('#1B1030', rx - 9, ry - 6, 18, 14, 1.8);
    for (const s of [-1, 1]) {
      const pts = [[rx + s * 6, ry - 2], [rx + s * 26, ry - 14 - flap], [rx + s * 22, ry - 1], [rx + s * 18, ry + 5], [rx + s * 11, ry + 1], [rx + s * 6, ry + 6]];
      polyFill('#3A2A5E', pts); polyStroke('#1B1030', pts, 1.6);
    }
    polyFill('#5E4A86', [[rx - 8, ry - 5], [rx - 6, ry - 13], [rx - 2, ry - 6]]); polyFill('#5E4A86', [[rx + 8, ry - 5], [rx + 6, ry - 13], [rx + 2, ry - 6]]);
    circ('#FF5252', 1.8, rx - 3, ry - 2); circ('#FF5252', 1.8, rx + 3, ry - 2);
  } else { // corbeau
    oval('#263238', rx - 18, ry - 8, 38, 22); ovalS('#0B0F11', rx - 18, ry - 8, 38, 22, 2);
    polyFill('#FFB300', [[rx - 18, ry], [rx - 31, ry + 4], [rx - 18, ry + 7]]);
    polyFill('#37474F', [[rx + 2, ry - 4], [rx + 18, ry - 22 - flap], [rx + 14, ry - 2]]);
    polyFill('#37474F', [[rx + 18, ry + 2], [rx + 36, ry - 2], [rx + 32, ry + 9]]);
    circ('#FFFFFF', 2.8, rx - 10, ry - 2); circ('#111', 1.4, rx - 11, ry - 2);
  }
  c.restore();
}

function drawSkinSpring(sp, camX, skin) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 9 : 0; const top = sp.y + sq; const gy = GROUND_Y_REF;
  if (skin === 'pillow') {
    for (let k = 0; k < 3; k++) line('#B0BEC5', rx + 8, top + 8 + k * ((gy - 8 - top) / 3), rx + 32, top + 8 + (k + 0.5) * ((gy - 8 - top) / 3), 3);
    fillRR('#F8BBD0', rx - 6, top - 6, 52, 18 - sq * 0.4, 9); strokeRR('#C2185B', rx - 6, top - 6, 52, 18 - sq * 0.4, 9, 2);
    for (const px of [rx - 4, rx + 42]) circ('#FFEB3B', 3.5, px, top - 4);
    line('#F48FB1', rx + 4, top + 3, rx + 36, top + 3, 1.6);
  } else if (skin === 'coffin') {
    polyFill('#6D4C41', [[rx + 6, top], [rx + 34, top], [rx + 40, top + 12], [rx + 34, gy], [rx + 6, gy], [rx, top + 12]]);
    polyStroke('#3E2723', [[rx + 6, top], [rx + 34, top], [rx + 40, top + 12], [rx + 34, gy], [rx + 6, gy], [rx, top + 12]], 2.2);
    line('#FFD54F', rx + 20, top + 4, rx + 20, top + 20, 2.6); line('#FFD54F', rx + 14, top + 9, rx + 26, top + 9, 2.6);
  } else { // botte de foin sur ressort
    fillRR('#455A64', rx + 2, gy - 6, 36, 6, 3);
    for (let k = 0; k < 3; k++) line('#B0BEC5', rx + 8, top + 8 + k * ((gy - 8 - top) / 3), rx + 32, top + 8 + (k + 0.5) * ((gy - 8 - top) / 3), 3);
    fillRR('#FBC02D', rx - 2, top - 4, 44, 16 - sq * 0.3, 7); strokeRR('#A87F00', rx - 2, top - 4, 44, 16 - sq * 0.3, 7, 2);
    line('#A87F00', rx + 12, top - 4, rx + 12, top + 10, 1.6); line('#A87F00', rx + 28, top - 4, rx + 28, top + 10, 1.6);
  }
}

function drawRockSkin(skin, rx, ry, w, h) {
  if (skin === 'fence') { // barrière blanche de moutons
    fillRR('#FFFFFF', rx + 1, ry + 12, w - 2, 5, 2); fillRR('#FFFFFF', rx + 1, ry + 26, w - 2, 5, 2);
    for (let i = 0; i < 4; i++) {
      const px = rx + 4 + i * 9;
      polyFill('#FFFFFF', [[px, ry + h], [px, ry + 6], [px + 3.5, ry + 1], [px + 7, ry + 6], [px + 7, ry + h]]);
      polyStroke('#B0BEC5', [[px, ry + h], [px, ry + 6], [px + 3.5, ry + 1], [px + 7, ry + 6], [px + 7, ry + h]], 1.4);
    }
  } else if (skin === 'tomb') {
    polyFill('#9AA5B1', [[rx + 4, ry + h], [rx + 4, ry + 12], [rx + 8, ry + 4], [rx + w / 2, ry + 1], [rx + w - 8, ry + 4], [rx + w - 4, ry + 12], [rx + w - 4, ry + h]]);
    polyStroke('#455A64', [[rx + 4, ry + h], [rx + 4, ry + 12], [rx + 8, ry + 4], [rx + w / 2, ry + 1], [rx + w - 8, ry + 4], [rx + w - 4, ry + 12], [rx + w - 4, ry + h]], 2.2);
    line('#455A64', rx + w / 2, ry + 8, rx + w / 2, ry + 26, 2.6); line('#455A64', rx + w / 2 - 6, ry + 14, rx + w / 2 + 6, ry + 14, 2.6);
    circ('#4CAF50', 4, rx + 8, ry + h - 3);
  } else { // botte de foin ronde
    circ('#FBC02D', 19, rx + w / 2, ry + h - 19); circS('#A87F00', 19, rx + w / 2, ry + h - 19, 2.2);
    circS('#F9A825', 12, rx + w / 2, ry + h - 19, 1.6); circS('#F9A825', 5, rx + w / 2, ry + h - 19, 1.4);
    line('#A87F00', rx + 4, ry + h - 19, rx + w - 4, ry + h - 19, 1.2);
  }
}

function drawMissionItems(level, camX, viewW) {
  for (const yn of level.yarns || []) if (!yn.got) drawYarn(yn, camX, viewW);
  const t = beat2();
  for (const s of level.sheep || []) {
    const rx = s.x - camX; if (rx < -40 || rx > viewW + 40) continue;
    const hop = s.hop > 0 ? Math.sin((0.8 - s.hop) / 0.8 * Math.PI) * 34 : Math.abs(Math.sin(t * 2 + s.id)) * 2;
    const by = GROUND_Y_REF - 40 - hop - (s.air || 0);
    const dir = s.vx < 0 ? -1 : 1;
    const wool = s.gold ? '#FFD54F' : '#FFFFFF'; const edge = s.gold ? '#C79100' : '#B0BEC5';
    if (s.gold) glow(rx, by - 12, 54, '#FFE082', 0.45);
    oval(wool, rx - 15, by - 22, 30, 20); ovalS(edge, rx - 15, by - 22, 30, 20, 1.8);
    for (const dx of [-9, 0, 9]) circ(wool, 6.5, rx + dx, by - 22);
    const hx = dir > 0 ? rx + 8 : rx - 22;
    oval('#37474F', hx, by - 22, 14, 13); circ('#FFFFFF', 1.8, rx + dir * 17, by - 18); circ('#111', 1, rx + dir * 17.5, by - 18);
    line('#37474F', rx - 8, by - 3, rx - 8, by + 3, 2.4); line('#37474F', rx + 6, by - 3, rx + 6, by + 3, 2.4);
    if (s.counted) { text('z', rx + 14, by - 30 - ((t * 14) % 10), '#FFFFFF', 11); }
  }
  for (const cd of level.candles || []) {
    const rx = cd.x - camX; if (rx < -40 || rx > viewW + 40) continue;
    const by = cd.y;
    fillRR('#FFF3D6', rx - 6, by - 26, 12, 26, 2); strokeRR('#BCA878', rx - 6, by - 26, 12, 26, 2, 1.5);
    fillR('#BCA878', rx - 10, by - 2, 20, 4);
    line('#3E2723', rx, by - 26, rx, by - 31, 1.8);
    if (cd.lit) {
      const fl = Math.sin(t * 14 + cd.id) * 1.5;
      glow(rx, by - 34, 64, '#FFC857', 0.6);
      polyFill('#FF9800', [[rx - 5, by - 30], [rx, by - 46 + fl], [rx + 5, by - 30]]); polyFill('#FFEB3B', [[rx - 2.6, by - 30], [rx, by - 40 + fl], [rx + 2.6, by - 30]]);
    } else {
      glow(rx, by - 34, 34, '#7C4DFF', 0.2 + 0.12 * Math.sin(t * 4 + cd.id));
      text('↑', rx, by - 52 - Math.abs(Math.sin(t * 5)) * 4, '#FFE14D', 13, 'center');
    }
  }
  for (const cw of level.cows || []) {
    const rx = cw.x - camX; if (rx < -80 || rx > viewW + 80) continue;
    const air = !cw.freed;
    if (air) { // rayon tracteur
      const g = 0.16 + 0.06 * Math.sin(t * 5 + cw.id);
      c.globalAlpha = g; polyFill('#B5FFD0', [[rx - 8, 0], [rx + 8, 0], [rx + 46, cw.y + 24], [rx - 46, cw.y + 24]]); c.globalAlpha = 1;
      oval('#8FA3C7', rx - 22, cw.y - 40, 44, 11); oval('#B5F5D0', rx - 11, cw.y - 47, 22, 12);
    }
    const sw = air ? Math.sin(t * 3 + cw.id) * 3 : 0;
    const cy = cw.y;
    oval('#FFFFFF', rx - 24, cy - 12 + sw * 0.3, 48, 26); ovalS('#37474F', rx - 24, cy - 12 + sw * 0.3, 48, 26, 2);
    oval('#37474F', rx - 12, cy - 8, 12, 9); oval('#37474F', rx + 6, cy, 10, 8);
    oval('#FFFFFF', rx + 18, cy - 14, 18, 18); ovalS('#37474F', rx + 18, cy - 14, 18, 18, 2);
    oval('#F8BBD0', rx + 24, cy - 3, 12, 7);
    polyFill('#FFFFFF', [[rx + 20, cy - 13], [rx + 18, cy - 21], [rx + 25, cy - 14]]);
    circ('#111', 1.8, rx + 27, cy - 8);
    for (const dx of [-17, -8, 8, 17]) line('#37474F', rx + dx, cy + 12, rx + dx + (air ? sw : 0), cy + 22 + (air ? 2 : 0), 3);
    if (cw.freed) { text('♥', rx, cy - 26 - ((t * 20) % 16), '#FF80AB', 14, 'center'); }
  }
}

function drawSandman(boss, rx, ry, w, h) {
  const t = beat2(); const cx = rx + w / 2; const asleep = boss.state === 'DOZE';
  for (const [dx, dy, r] of [[-34, 54, 16], [-12, 58, 20], [14, 58, 20], [36, 54, 16], [0, 48, 22]]) circ('#F3E5F5', r, cx + dx, ry + dy);
  for (const [dx, dy, r] of [[-34, 54, 16], [-12, 58, 20], [14, 58, 20], [36, 54, 16]]) circS('#B39DDB', r, cx + dx, ry + dy, 2);
  oval('#FFCCBC', cx - 14, ry + 22, 28, 28); ovalS('#8D6E63', cx - 14, ry + 22, 28, 28, 2);
  polyFill('#5E35B1', [[cx - 20, ry + 26], [cx - 4, ry - 6], [cx + 20, ry + 26]]); polyStroke('#311B92', [[cx - 20, ry + 26], [cx - 4, ry - 6], [cx + 20, ry + 26]], 2.2);
  circ('#FFEB3B', 3.5, cx - 4, ry - 6);
  oval('#FFFFFF', cx - 15, ry + 38, 30, 20); // barbe
  line('#37474F', cx - 8, ry + 33, cx - 3, ry + 33, 2.4); line('#37474F', cx + 3, ry + 33, cx + 8, ry + 33, 2.4); // yeux fermés
  if (boss.vulnerable) { text('Z', cx + 22, ry + 6 - ((t * 20) % 14), '#FFFFFF', 16); text('z', cx + 34, ry - 4 - ((t * 20) % 14), '#E1BEE7', 12); }
  else { circ('#FFCCBC', 5, cx, ry + 41); }
  fillRR('#8D6E63', cx + 20, ry + 34, 22, 26, 8); line('#4E342E', cx + 24, ry + 34, cx + 38, ry + 34, 2); // sac de sable
  if (!asleep && boss.state !== 'DEFEATED') glow(cx + 31, ry + 36, 22, '#FFE082', 0.4);
}

function drawVampire(boss, rx, ry, w, h) {
  c.globalAlpha = Math.max(0, Math.min(1, boss.alpha));
  const t = beat2(); const cx = rx + w / 2;
  const sw = Math.sin(t * 4) * 3;
  polyFill('#1A0F2E', [[cx - 8, ry + 30], [cx - 34, ry + h], [cx - 20 + sw, ry + h - 8], [cx - 6, ry + h], [cx + 6, ry + h], [cx + 20 - sw, ry + h - 8], [cx + 34, ry + h], [cx + 8, ry + 30]]);
  polyFill('#B71C1C', [[cx - 8, ry + 30], [cx - 26, ry + h - 8], [cx - 10, ry + h - 4], [cx, ry + 48]]);
  polyFill('#B71C1C', [[cx + 8, ry + 30], [cx + 26, ry + h - 8], [cx + 10, ry + h - 4], [cx, ry + 48]]);
  polyFill('#1A0F2E', [[cx - 12, ry + 32], [cx - 20, ry + 20], [cx - 8, ry + 26]]); polyFill('#1A0F2E', [[cx + 12, ry + 32], [cx + 20, ry + 20], [cx + 8, ry + 26]]);
  oval('#ECEFF1', cx - 13, ry + 2, 26, 30); ovalS('#455A64', cx - 13, ry + 2, 26, 30, 2);
  polyFill('#1A0F2E', [[cx - 14, ry + 8], [cx - 8, ry - 4], [cx, ry + 4], [cx + 8, ry - 4], [cx + 14, ry + 8], [cx + 8, ry + 8], [cx, ry + 12], [cx - 8, ry + 8]]);
  if (boss.vulnerable) { // yeux en spirale
    for (const dx of [-6, 6]) { c.strokeStyle = '#B71C1C'; c.lineWidth = 2; c.beginPath(); c.arc(cx + dx, ry + 17, 3.5, 0, Math.PI * 1.7); c.stroke(); }
  } else { glow(cx - 6, ry + 17, 12, '#FF1744', 0.6); glow(cx + 6, ry + 17, 12, '#FF1744', 0.6); circ('#FF1744', 2.8, cx - 6, ry + 17); circ('#FF1744', 2.8, cx + 6, ry + 17); }
  polyFill('#FFFFFF', [[cx - 5, ry + 25], [cx - 2, ry + 25], [cx - 3.5, ry + 31]]); polyFill('#FFFFFF', [[cx + 2, ry + 25], [cx + 5, ry + 25], [cx + 3.5, ry + 31]]);
  c.globalAlpha = 1;
}

function drawCowship(boss, rx, ry, w, h) {
  const t = beat2(); const cx = rx + w / 2;
  oval('#90A4AE', rx, ry + 30, w, 34); ovalS('#455A64', rx, ry + 30, w, 34, 2.8);
  oval('#B0BEC5', rx + 10, ry + 34, w - 20, 14);
  for (let i = 0; i < 6; i++) circ(RAVE_COLS[(i + Math.floor(t * 4)) % 4], 3.2, rx + 18 + i * ((w - 36) / 5), ry + 52);
  // dôme avec la vache pilote
  c.globalAlpha = 0.35; circ('#B5F5FF', 32, cx, ry + 28); c.globalAlpha = 1; circS('#4DB6AC', 32, cx, ry + 28, 2.2);
  oval('#FFFFFF', cx - 18, ry + 10, 36, 26); ovalS('#37474F', cx - 18, ry + 10, 36, 26, 2);
  oval('#37474F', cx - 12, ry + 14, 10, 8); oval('#F8BBD0', cx - 10, ry + 26, 20, 10);
  polyFill('#FFFFFF', [[cx - 16, ry + 12], [cx - 20, ry + 2], [cx - 9, ry + 10]]); polyFill('#FFFFFF', [[cx + 16, ry + 12], [cx + 20, ry + 2], [cx + 9, ry + 10]]);
  if (boss.vulnerable) { for (const dx of [-6, 6]) { line('#111', cx + dx - 3, ry + 18, cx + dx + 3, ry + 24, 2); line('#111', cx + dx + 3, ry + 18, cx + dx - 3, ry + 24, 2); } }
  else { circ('#111', 2.6, cx - 6, ry + 21); circ('#111', 2.6, cx + 6, ry + 21); }
  circ('#37474F', 1.6, cx - 3, ry + 31); circ('#37474F', 1.6, cx + 3, ry + 31);
}

function drawCowBeam(boss, camX) {
  const t = beat2();
  if (boss.cray) { // rayon diagonal : trait fin pendant la visée (angle figé), puis faisceau jusqu'au sol
    const q = boss.cray; const x0 = q.ex - camX; const y0 = q.ey;
    const dmax = Math.min(760, (GROUND_Y_REF - y0) / Math.max(0.05, Math.sin(q.ang)));
    const x1 = x0 + Math.cos(q.ang) * dmax; const y1 = y0 + Math.sin(q.ang) * dmax;
    if (!q.on) {
      c.globalAlpha = 0.4 + 0.35 * Math.sin(t * 14); c.setLineDash([8, 6]); line('#FFEB3B', x0, y0, x1, y1, 2); c.setLineDash([]); c.globalAlpha = 1;
      oval('#FFEB3B', x1 - 28, GROUND_Y_REF - 6, 56, 12);
      text('!', x1, y1 - 30, '#FFEB3B', 22, 'center');
    } else {
      const fl = 0.7 + 0.3 * Math.sin(t * 40);
      c.globalAlpha = 0.45 * fl; line('#B5FFD0', x0, y0, x1, y1, 46); c.globalAlpha = 1;
      c.globalAlpha = 0.85 * fl; line('#F1FFF6', x0, y0, x1, y1, 20); c.globalAlpha = 1;
      glow(x1, y1, 55, '#B5FFD0', 0.5);
    }
    return;
  }
  if (boss.state === 'AIM' && boss.cm === 'S' && boss.sdir) { // flèches : sens du balayage
    const x = boss.aimX - camX;
    c.globalAlpha = 0.8; for (let i = 1; i <= 3; i++) text(boss.sdir < 0 ? '◀' : '▶', x + boss.sdir * i * 26, GROUND_Y_REF - 30, '#FFEB3B', 18, 'center'); c.globalAlpha = 1;
  }
  if (boss.state === 'AIM') {
    const x = (boss.aimX ?? boss.x + boss.width / 2) - camX;
    const k = 0.35 + 0.35 * Math.abs(Math.sin(t * 14));
    c.globalAlpha = k; oval('#FFEB3B', x - 36, GROUND_Y_REF - 6, 72, 12); c.globalAlpha = 1;
    c.setLineDash([6, 6]); line('#FFEB3B', x, boss.y + boss.height, x, GROUND_Y_REF, 2); c.setLineDash([]);
    text('!', x, boss.y + boss.height + 22, '#FFEB3B', 22, 'center');
  }
  if (boss.beam) {
    const b = boss.beam; const x0 = b.left - camX; const x1 = b.right - camX; const fl = 0.7 + 0.3 * Math.sin(t * 40);
    c.globalAlpha = 0.45 * fl; polyFill('#B5FFD0', [[x0 + 12, b.top], [x1 - 12, b.top], [x1 + 8, b.bottom], [x0 - 8, b.bottom]]); c.globalAlpha = 1;
    c.globalAlpha = 0.8 * fl; polyFill('#F1FFF6', [[x0 + 28, b.top], [x1 - 28, b.top], [x1 - 14, b.bottom], [x0 + 14, b.bottom]]); c.globalAlpha = 1;
    glow((x0 + x1) / 2, b.bottom - 6, 60, '#B5FFD0', 0.5);
  }
}

function drawGraveDecor(x, y, type) {
  if (type === BgType.TOMB) {
    polyFill('#3A3150', [[x, y], [x, y - 40], [x + 6, y - 50], [x + 22, y - 50], [x + 28, y - 40], [x + 28, y]]);
    polyStroke('#1B1030', [[x, y], [x, y - 40], [x + 6, y - 50], [x + 22, y - 50], [x + 28, y - 40], [x + 28, y]], 2);
    line('#6D5C99', x + 14, y - 40, x + 14, y - 22, 2.4); line('#6D5C99', x + 8, y - 34, x + 20, y - 34, 2.4);
  } else { // arbre mort
    line('#1B1030', x + 20, y, x + 20, y - 70, 9);
    line('#1B1030', x + 20, y - 40, x - 4, y - 66, 5); line('#1B1030', x + 20, y - 52, x + 46, y - 80, 5);
    line('#1B1030', x + 4, y - 56, x - 8, y - 56, 3); line('#1B1030', x + 36, y - 66, x + 50, y - 62, 3); line('#1B1030', x + 20, y - 68, x + 12, y - 92, 4);
  }
}

function drawFarmDecor(x, y, type) {
  if (type === BgType.BARN) {
    fillR('#B23A2E', x, y - 62, 86, 62); strokeR('#6E1F18', x, y - 62, 86, 62, 2.4);
    polyFill('#8E2A20', [[x - 6, y - 62], [x + 43, y - 96], [x + 92, y - 62]]); polyStroke('#6E1F18', [[x - 6, y - 62], [x + 43, y - 96], [x + 92, y - 62]], 2.4);
    fillR('#FFFFFF', x + 26, y - 36, 34, 36); strokeR('#6E1F18', x + 26, y - 36, 34, 36, 2); line('#6E1F18', x + 26, y - 36, x + 60, y, 2.4); line('#6E1F18', x + 60, y - 36, x + 26, y, 2.4);
    circ('#FFE082', 5, x + 43, y - 70);
  } else {
    polyFill('#E0A82E', [[x, y], [x + 8, y - 34], [x + 30, y - 52], [x + 52, y - 34], [x + 60, y]]);
    polyStroke('#9A6F12', [[x, y], [x + 8, y - 34], [x + 30, y - 52], [x + 52, y - 34], [x + 60, y]], 2.2);
    line('#9A6F12', x + 14, y - 24, x + 46, y - 20, 1.6); line('#9A6F12', x + 20, y - 38, x + 40, y - 34, 1.6);
  }
}

function drawPillowHill(x, y) {
  oval('#9F8FD8', x - 10, y - 74, 190, 80); ovalS('#6A58A6', x - 10, y - 74, 190, 80, 2.4);
  oval('#B8A9E8', x + 14, y - 84, 70, 44);
  for (const dx of [40, 90, 140]) { circ('#FFD6F0', 3.4, x + dx, y - 46); circ('#7E63B8', 1.4, x + dx, y - 46); }
  line('#B8A9E8', x + 30, y - 22, x + 150, y - 22, 1.8);
}

// ================================================================ la rue : refonte
function drawScooter(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const cx = rx + w / 2;
  const dir = en.vx >= 0 ? 1 : -1;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const bob = Math.abs(Math.sin(en.animTimer * 5)) * 1.5;
  // trottinette : plateau, tige, guidon, deux petites roues
  fillRR('#455A64', rx + 2, ry + h - 9, w - 4, 4, 2);
  line('#455A64', rx + w - 8, ry + h - 7, rx + w - 12, ry + 10 - bob, 3);
  line('#37474F', rx + w - 18, ry + 10 - bob, rx + w - 6, ry + 9 - bob, 3);
  for (const wx of [rx + 7, rx + w - 6]) { circ('#1E1E2A', 5, wx, ry + h - 4); circ('#CBD2DC', 2, wx, ry + h - 4); }
  // bonhomme : jambes, torse, bras vers le guidon, tête avec casque
  line('#2C3E73', cx - 4, ry + 27 - bob, cx - 7, ry + h - 9, 4); line('#2C3E73', cx + 2, ry + 27 - bob, cx + 6, ry + h - 9, 4);
  fillRR('#E0449A', cx - 8, ry + 12 - bob, 16, 18, 5); strokeRR('#7A1550', cx - 8, ry + 12 - bob, 16, 18, 5, 1.8);
  line('#FFCCBC', cx + 6, ry + 16 - bob, rx + w - 12, ry + 10 - bob, 3);
  circ('#FFCCBC', 7, cx, ry + 6 - bob);
  c.beginPath(); c.arc(cx, ry + 5 - bob, 8, Math.PI, TAU); c.closePath(); c.fillStyle = '#FFD600'; c.fill();
  c.strokeStyle = '#7A5C00'; c.lineWidth = 1.8; c.stroke();
  circ('#1B1030', 1.5, cx + 3, ry + 7 - bob);
  c.restore();
}

function drawPigeon(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const cx = rx + w / 2; const cy = ry + 15;
  const dir = (en.dir ?? (en.vx >= 0 ? 1 : -1)) >= 0 ? 1 : -1;
  const diving = !!en.dive;
  const flap = Math.sin(en.animTimer * (diving ? 12 : 7)) * (diving ? 4 : 10);
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  // aile du fond
  polyFill('#7F8C99', [[cx - 4, cy - 2], [cx - 14, cy - 16 - flap], [cx + 4, cy - 4]]);
  oval('#9AA5B1', cx - 16, cy - 8, 30, 18); ovalS('#4B5560', cx - 16, cy - 8, 30, 18, 1.8);
  polyFill('#B9C3CE', [[cx - 15, cy - 1], [cx - 26, cy + 6], [cx - 14, cy + 6]]);
  oval('#6D5BA8', cx + 4, cy - 8, 8, 8); // reflet violet du cou
  circ('#9AA5B1', 7, cx + 14, cy - 5); circS('#4B5560', 7, cx + 14, cy - 5, 1.6);
  polyFill('#FFB300', [[cx + 20, cy - 6], [cx + 27, cy - 4], [cx + 20, cy - 2]]);
  circ('#E53935', 1.8, cx + 15, cy - 7); circ('#111', 0.9, cx + 15.3, cy - 7);
  polyFill('#8895A3', [[cx - 2, cy - 4], [cx - 10, cy - 18 + flap], [cx + 8, cy - 6]]);
  c.restore();
}

function drawTruck(car, camX) {
  const rx = car.x - camX; const ry = car.y; const w = car.width; const h = car.height;
  const body = car.color;
  oval('rgba(0,0,0,0.25)', rx + 6, ry + h - 4, w - 12, 8);
  // remorque (à droite), cabine (à gauche : le camion roule vers la gauche)
  fillRR('#ECEFF1', rx + 62, ry + 2, w - 62, h - 22, 5); strokeRR('#1E1E2A', rx + 62, ry + 2, w - 62, h - 22, 5, 2.5);
  fillR(body, rx + 62, ry + 18, w - 62, 8);
  text('LIVRAISON', rx + 62 + (w - 62) / 2, ry + 15, '#37474F', 11, 'center');
  fillRR(body, rx, ry + 20, 66, h - 40, 6); strokeRR('#1E1E2A', rx, ry + 20, 66, h - 40, 6, 2.5);
  polyFill(body, [[rx + 20, ry + 22], [rx + 12, ry + 4], [rx + 62, ry + 4], [rx + 62, ry + 22]]);
  polyStroke('#1E1E2A', [[rx + 20, ry + 22], [rx + 12, ry + 4], [rx + 62, ry + 4], [rx + 62, ry + 22]], 2.5);
  polyFill('#BFE9FF', [[rx + 22, ry + 20], [rx + 16, ry + 8], [rx + 52, ry + 8], [rx + 52, ry + 20]]);
  fillR('#1E1E2A', rx + 60, ry + h - 20, w - 60, 6);
  fillRR('#FFF3B0', rx - 3, ry + 36, 9, 10, 3); glow(rx - 10, ry + 40, 34, '#FFF3B0', 0.45);
  fillRR('#FF3B30', rx + w - 6, ry + 40, 7, 9, 2);
  for (const wx of [rx + 24, rx + 90, rx + w - 26]) {
    circ('#1E1E2A', 13, wx, ry + h - 10); circ('#CBD2DC', 6, wx, ry + h - 10);
    const a = car.wheel;
    line('#1E1E2A', wx - Math.cos(a) * 5, ry + h - 10 - Math.sin(a) * 5, wx + Math.cos(a) * 5, ry + h - 10 + Math.sin(a) * 5, 2);
  }
}

function drawHydrantSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 6 : 0; const top = sp.y + sq; const gy = GROUND_Y_REF;
  fillRR('#E53935', rx + 8, top + 8, 24, gy - top - 8, 4); strokeRR('#7A1410', rx + 8, top + 8, 24, gy - top - 8, 4, 2);
  fillRR('#C62828', rx + 4, gy - 8, 32, 8, 3);
  fillRR('#EF5350', rx + 5, top + 6, 30, 9, 4); strokeRR('#7A1410', rx + 5, top + 6, 30, 9, 4, 2); // chapeau
  circ('#FFD54F', 4, rx + 20, top + 2 + sq * 0.3); circS('#7A1410', 4, rx + 20, top + 2 + sq * 0.3, 1.4);
  for (const dx of [2, 38]) { fillRR('#FFD54F', rx + dx - 4, top + 18, 8, 9, 2); strokeRR('#7A1410', rx + dx - 4, top + 18, 8, 9, 2, 1.4); }
  if (sp.squash > 0) { for (let i = 0; i < 4; i++) circ('rgba(120,200,255,0.8)', 3, rx + 20 + (i - 1.5) * 8, top - 8 - i * 5); }
}

function drawCone(rx, ry, w, h) {
  fillRR('#37474F', rx + 4, ry + h - 6, w - 8, 6, 2);
  polyFill('#FF6D00', [[rx + 9, ry + h - 6], [rx + w / 2 - 3, ry + 3], [rx + w / 2 + 3, ry + 3], [rx + w - 9, ry + h - 6]]);
  polyStroke('#8A3A00', [[rx + 9, ry + h - 6], [rx + w / 2 - 3, ry + 3], [rx + w / 2 + 3, ry + 3], [rx + w - 9, ry + h - 6]], 2);
  polyFill('#FFFFFF', [[rx + 13, ry + 24], [rx + w / 2 - 5, ry + 14], [rx + w / 2 + 5, ry + 14], [rx + w - 13, ry + 24]]);
}

function drawNeonSign(x, groundY) {
  const t = performance.now() / 1000;
  const idx = Math.abs(Math.floor(x / 97)) % 5;
  const defs = [['PIZZA', '#FF3D7F'], ['HÔTEL', '#40C4FF'], ['BAR', '#FFE14D'], ['OPEN', '#69F0AE'], ['DISCO', '#E040FB']];
  const [label, col] = defs[idx];
  const y = groundY - 98 - (idx % 2) * 26;
  const flick = Math.sin(t * 7 + idx * 3) > 0.93 ? 0.35 : 1;
  c.globalAlpha = flick;
  glow(x + 34, y + 13, 56, col, 0.45);
  fillRR('rgba(10,5,24,0.85)', x, y, 68, 26, 6);
  strokeRR(col, x, y, 68, 26, 6, 2.6);
  text(label, x + 34, y + 5, col, 14, 'center');
  c.globalAlpha = 1;
  line('#59627A', x + 4, y, x + 4, y - 8, 2); line('#59627A', x + 64, y, x + 64, y - 8, 2);
}

function drawCrane(x, groundY) {
  const t = performance.now() / 1000;
  fillR('#FFB300', x, groundY - 150, 8, 150);
  for (let k = 0; k < 7; k++) { line('#8A6200', x, groundY - 150 + k * 21, x + 8, groundY - 129 + k * 21, 1.6); line('#8A6200', x + 8, groundY - 150 + k * 21, x, groundY - 129 + k * 21, 1.6); }
  fillR('#FFB300', x - 20, groundY - 158, 120, 8); strokeR('#8A6200', x - 20, groundY - 158, 120, 8, 1.6);
  fillR('#37474F', x + 8, groundY - 176, 14, 18);
  polyFill('#FFB300', [[x + 4, groundY - 158], [x + 4, groundY - 196], [x + 80, groundY - 158]]);
  const sw = Math.sin(t * 1.3) * 5;
  line('#37474F', x + 86, groundY - 150, x + 86 + sw, groundY - 92, 2);
  fillRR('#B26A2D', x + 70 + sw, groundY - 92, 34, 22, 3); strokeRR('#5A3510', x + 70 + sw, groundY - 92, 34, 22, 3, 1.8);
  line('#5A3510', x + 70 + sw, groundY - 81, x + 104 + sw, groundY - 81, 1.4);
}

function drawWorkSign(x, groundY) {
  fillR('#37474F', x + 4, groundY - 44, 4, 44); fillR('#37474F', x + 40, groundY - 44, 4, 44);
  fillRR('#FFEB3B', x - 6, groundY - 78, 60, 38, 4); strokeRR('#1E1E2A', x - 6, groundY - 78, 60, 38, 4, 2.4);
  for (let i = 0; i < 4; i++) polyFill('#1E1E2A', [[x - 2 + i * 14, groundY - 74], [x + 6 + i * 14, groundY - 74], [x + 2 + i * 14, groundY - 44], [x - 6 + i * 14, groundY - 44]]);
  fillRR('#FFEB3B', x + 4, groundY - 70, 38, 22, 3);
  text('TRAVAUX', x + 23, groundY - 55, '#1E1E2A', 10, 'center');
}

function drawCrosswalks(level, camX, viewW) {
  for (const cw of level.crosswalks || []) {
    if (cw.x + cw.width < camX - 20 || cw.x > camX + viewW + 20) continue;
    const rx = cw.x - camX;
    fillR('rgba(60,66,84,0.55)', rx, GROUND_Y_REF - 1, cw.width, 7);
    for (let i = 0; i < 5; i++) fillRR('#FFFFFF', rx + 6 + i * ((cw.width - 36) / 4 + 6), GROUND_Y_REF, (cw.width - 36) / 4 - 2, 5, 2);
  }
}

function drawTrafficLights(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const lt of level.lights || []) {
    const rx = lt.x - camX; if (rx < -40 || rx > viewW + 40) continue;
    const top = GROUND_Y_REF - 330;
    fillR('#37474F', rx - 3, top + 52, 6, 278); fillRR('#263238', rx - 12, GROUND_Y_REF - 8, 24, 8, 3);
    fillRR('#1E1E2A', rx - 14, top, 28, 62, 8); strokeRR('#455A64', rx - 14, top, 28, 62, 8, 2);
    const redOn = !lt.green; const grnOn = lt.green;
    circ(redOn ? '#FF3B30' : '#5A1A17', 7.5, rx, top + 14); circ(grnOn ? '#34E27A' : '#143B26', 7.5, rx, top + 46);
    circ('#4A3F10', 6.5, rx, top + 30);
    if (redOn) glow(rx, top + 14, 30, '#FF3B30', 0.45 + 0.2 * Math.sin(t * 6));
    if (grnOn) glow(rx, top + 46, 34, '#34E27A', 0.6);
    if (!lt.done) text('↑', rx, top - 8 - Math.abs(Math.sin(t * 5)) * 5, '#FFE14D', 14, 'center');
  }
}

// aspirateur robot : disque plat, brosse qui tourne, voyant bleu
function drawVacuum(car, camX) {
  const rx = car.x - camX; const ry = car.y; const w = car.width; const h = car.height;
  const t = performance.now() / 1000;
  oval('rgba(0,0,0,0.22)', rx + 4, ry + h - 4, w - 8, 7);
  fillRR('#ECEFF1', rx, ry + 4, w, h - 6, 12); strokeRR('#455A64', rx, ry + 4, w, h - 6, 12, 2.2);
  fillRR('#CFD8DC', rx + 10, ry + 8, w - 20, 7, 4);
  circ('#263238', 6.5, rx + w * 0.62, ry + 12); circ(Math.sin(t * 6) > 0 ? '#40C4FF' : '#1565C0', 3.4, rx + w * 0.62, ry + 12);
  // brosse latérale qui tourne (devant, côté gauche : il roule vers la gauche)
  for (let k = 0; k < 3; k++) { const a = t * 14 + k * 2.1; line('#FF7043', rx + 8, ry + h - 2, rx + 8 + Math.cos(a) * 9, ry + h - 2 + Math.sin(a) * 3, 2.2); }
  line('#455A64', rx + 14, ry + 4, rx + 14, ry + 1, 2);
  for (const wx of [rx + 16, rx + w - 16]) circ('#37474F', 4, wx, ry + h);
}

function drawLasers(level, camX, viewW, laser) {
  const t = performance.now() / 1000;
  for (const lz of level.lasers || []) {
    if (lz.taken) continue;
    const rx = lz.x - camX; if (rx < -40 || rx > viewW + 40) continue;
    const by = GROUND_Y_REF - 8 - Math.abs(Math.sin(t * 3 + lz.id)) * 4;
    glow(rx, by - 6, 34, '#FF5252', 0.35);
    fillRR('#B0BEC5', rx - 18, by - 7, 36, 10, 5); strokeRR('#37474F', rx - 18, by - 7, 36, 10, 5, 1.8);
    fillR('#37474F', rx - 18, by - 5, 8, 6); circ('#FF1744', 3, rx + 18, by - 2);
    line('#FF5252', rx + 20, by - 2, rx + 30, by - 14, 1.5);
  }
  if (laser) {
    const dx = laser.x - camX; const wob = Math.sin(t * 18) * 4;
    glow(dx + wob, GROUND_Y_REF - 6, 40, '#FF1744', 0.55);
    circ('#FF1744', 6.5, dx + wob, GROUND_Y_REF - 6); circ('#FFCDD2', 2.5, dx + wob, GROUND_Y_REF - 7);
  }
}

function drawYarn(yn, camX, viewW) {
  const rx = yn.x - camX; if (rx < -50 || rx > viewW + 50) return;
  const t = performance.now() / 1000;
  const by = yn.y + (yn.boss ? 0 : Math.sin(t * 2.4 + yn.id) * 4);
  glow(rx, by, 46, yn.color, 0.28 + 0.1 * Math.sin(t * 4 + yn.id));
  if (yn.boss) line(yn.color, rx - 6, by + 12, rx - 34 - Math.sin(t * 5) * 6, GROUND_Y_REF - 2, 2.2);
  else line(yn.color, rx + 8, by + 14, rx + 22, by + 24 + Math.sin(t * 3) * 2, 2.2);
  circ(yn.color, 15, rx, by); circS('#4A1B33', 15, rx, by, 2.2);
  for (const [a, b, c2, d] of [[-11, -4, 10, -9], [-13, 3, 11, -1], [-9, 9, 12, 5]]) line('rgba(255,255,255,0.65)', rx + a, by + b, rx + c2, by + d, 2);
  if (!yn.boss) text('↑', rx, by - 34 - Math.abs(Math.sin(t * 5)) * 4, '#FFE14D', 13, 'center');
}

function drawSkates(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const sk of level.skates || []) {
    if (sk.taken) continue;
    const rx = sk.x - camX; if (rx < -50 || rx > viewW + 50) continue;
    const hop = Math.abs(Math.sin(t * 3 + sk.id)) * 5;
    const by = GROUND_Y_REF - 9;
    if (sk.kind === 'oil') { drawOilBottle(rx, by - hop, t); continue; }
    glow(rx, by - 20, 36, '#40C4FF', 0.3);
    fillRR('#7C4DFF', rx - 22, by - hop, 44, 6, 3); strokeRR('#311B92', rx - 22, by - hop, 44, 6, 3, 1.6);
    for (const wx of [rx - 14, rx + 14]) { circ('#1E1E2A', 4.5, wx, by + 8 - hop); circ('#FFD54F', 2, wx, by + 8 - hop); }
    // petit bonhomme debout sur la planche
    const yb = by - hop;
    line('#2C3E73', rx - 4, yb - 12, rx - 6, yb, 4); line('#2C3E73', rx + 4, yb - 12, rx + 6, yb, 4);
    fillRR('#FF9800', rx - 8, yb - 30, 16, 20, 5); strokeRR('#8A4A00', rx - 8, yb - 30, 16, 20, 5, 1.8);
    line('#FFCCBC', rx - 8, yb - 24, rx - 16, yb - 18 + Math.sin(t * 4) * 3, 3); line('#FFCCBC', rx + 8, yb - 24, rx + 16, yb - 18 - Math.sin(t * 4) * 3, 3);
    circ('#FFCCBC', 7, rx, yb - 38);
    polyFill('#E53935', [[rx - 8, yb - 40], [rx + 8, yb - 40], [rx + 13, yb - 36], [rx - 8, yb - 36]]); // casquette
    circ('#1B1030', 1.4, rx + 3, yb - 37);
  }
}

// ---------------------------------------------------------------- ciel et pouvoirs
function drawRat(en, camX) {
  // plaque d'égout (fermée tant que le rat dort dessous, ouverte ensuite)
  const mx = (en.homeX ?? en.x) - camX;
  oval(en.hidden ? '#607D8B' : '#10151A', mx + 2, GROUND_Y_REF - 6, 36, 10);
  if (en.hidden) { ovalS('#37474F', mx + 2, GROUND_Y_REF - 6, 36, 10, 2); line('#37474F', mx + 8, GROUND_Y_REF - 1, mx + 32, GROUND_Y_REF - 1, 1.6); return; }
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  if (en.isSquished) { oval('#78909C', rx, ry + h - 7, w, 7); line('#F48FB1', rx + w, ry + h - 3, rx + w + 10, ry + h - 5, 2); return; }
  const dir = en.vx >= 0 ? 1 : -1;
  c.save();
  const cx = rx + w / 2;
  c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const run = Math.sin(en.animTimer * 1.6) * 3;
  line('#F48FB1', rx + 4, ry + h - 8, rx - 12, ry + h - 14 + run, 2.6); // queue
  oval('#78909C', rx + 3, ry + 4, w - 8, h - 6); ovalS('#37474F', rx + 3, ry + 4, w - 8, h - 6, 2);
  oval('#90A4AE', rx + w - 16, ry + 5, 16, 14); ovalS('#37474F', rx + w - 16, ry + 5, 16, 14, 1.8); // tête
  circ('#F48FB1', 4, rx + w - 12, ry + 4); circS('#37474F', 4, rx + w - 12, ry + 4, 1.4); // oreille
  circ('#FF1744', 2.2, rx + w - 6, ry + 10);
  circ('#F48FB1', 2, rx + w, ry + 13);
  line('#ECEFF1', rx + w - 2, ry + 14, rx + w + 8, ry + 11, 1.1); line('#ECEFF1', rx + w - 2, ry + 15, rx + w + 8, ry + 16, 1.1);
  line('#37474F', rx + 8, ry + h - 2, rx + 8 + run, ry + h + 1, 2.4); line('#37474F', rx + w - 12, ry + h - 2, rx + w - 12 - run, ry + h + 1, 2.4);
  c.restore();
}

function drawFrog(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height;
  const air = en.vy !== 0;
  if (en.isSquished) { oval('#4CAF50', rx, ry + h - 9, w, 9); ovalS('#1B5E20', rx, ry + h - 9, w, 9, 2); return; }
  const dir = en.vx > 0 ? 1 : (en.vx < 0 ? -1 : 1);
  c.save();
  const cx = rx + w / 2;
  c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const stretch = air ? 6 : 0;
  // pattes arrière
  oval('#388E3C', rx + 2, ry + h - 12 - (air ? 0 : 0), 14, 12); oval('#388E3C', rx + w - 20, ry + h - 12, 18, 12);
  if (air) line('#2E7D32', rx + 4, ry + h - 4, rx - 8, ry + h + 4, 5);
  // corps
  oval('#66BB6A', rx + 3, ry + 8 - stretch / 2, w - 6, h - 10 + stretch);
  ovalS('#1B5E20', rx + 3, ry + 8 - stretch / 2, w - 6, h - 10 + stretch, 2.4);
  oval('#C5E1A5', rx + 11, ry + 18, w - 22, h - 22);
  // yeux
  circ('#FFFFFF', 6, rx + w * 0.32, ry + 8); circ('#FFFFFF', 6, rx + w * 0.7, ry + 8);
  circS('#1B5E20', 6, rx + w * 0.32, ry + 8, 1.8); circS('#1B5E20', 6, rx + w * 0.7, ry + 8, 1.8);
  circ('#111', 2.6, rx + w * 0.35, ry + 9); circ('#111', 2.6, rx + w * 0.73, ry + 9);
  // bouche
  line('#1B5E20', rx + 12, ry + 21, rx + w - 8, ry + 21, 1.8);
  c.restore();
}

function drawSkyBird(bird, camX) {
  if (bird.skin === 'owl') { drawOwl(bird, camX); return; }
  if (bird.skin === 'bat' || bird.skin === 'crow') { drawSkinBird(bird, camX); return; }
  const rx = bird.x - camX; const ry = bird.y;
  const flap = Math.sin(bird.phase * 3.2) * 11;
  const dir = bird.vx > 0 ? 1 : -1;
  c.save();
  c.translate(rx, 0); c.scale(-dir, 1); c.translate(-rx, 0);
  oval('#F4F4F4', rx - 18, ry - 8, 38, 22);
  ovalS('#9AA5B1', rx - 18, ry - 8, 38, 22, 2);
  polyFill('#FFA000', [[rx - 18, ry], [rx - 30, ry + 4], [rx - 18, ry + 7]]);
  polyFill('#9AA5B1', [[rx + 2, ry - 4], [rx + 18, ry - 22 - flap], [rx + 14, ry - 2]]);
  polyFill('#9AA5B1', [[rx + 18, ry + 2], [rx + 34, ry - 4], [rx + 32, ry + 8]]);
  circ('#111', 2.4, rx - 10, ry - 1);
  c.restore();
}

function drawBalloon(bl, camX) {
  const rx = bl.x - camX; const ry = bl.y;
  line('#B0BEC5', rx, ry + 16, rx + Math.sin(bl.phase) * 3, ry + 38, 1.4);
  oval(bl.color, rx - 13, ry - 20, 26, 36);
  ovalS('rgba(0,0,0,0.25)', rx - 13, ry - 20, 26, 36, 1.8);
  oval('rgba(255,255,255,0.55)', rx - 7, ry - 14, 6, 10);
  polyFill(bl.color, [[rx - 4, ry + 16], [rx + 4, ry + 16], [rx, ry + 21]]);
}

function drawPaperPlane(enemy, camX) {
  const rx = enemy.x - camX; const ry = enemy.y + enemy.height / 2;
  if (enemy.isSquished) { polyFill('#ECEFF1', [[rx, ry + 8], [rx + 36, ry + 8], [rx + 18, ry + 14]]); return; }
  const dir = enemy.vx > 0 ? 1 : -1;
  c.save();
  c.translate(rx + enemy.width / 2, ry); c.scale(-dir, 1); c.translate(-(rx + enemy.width / 2), -ry);
  const top = [[rx - 6, ry], [rx + 44, ry - 8], [rx + 10, ry + 4]];
  polyFill('#FFFFFF', top); polyStroke('#90A4AE', top, 1.8);
  const bot = [[rx - 6, ry], [rx + 44, ry - 8], [rx + 16, ry + 14]];
  polyFill('#CFD8DC', bot); polyStroke('#90A4AE', bot, 1.8);
  line('#90A4AE', rx - 6, ry, rx + 30, ry - 2, 1.4);
  c.restore();
  if (enemy.stunTimer > 0) circ('#FFEB3B', 3, rx + 18, ry - 14);
}

function drawPowerUp(pu, camX) {
  const rx = pu.x - camX; const ry = pu.y; const t = performance.now() / 1000;
  const cx = rx + pu.width / 2; const cy = ry + pu.height / 2;
  glow(cx, cy, 26, '#FFFFFF', 0.35 + 0.15 * Math.sin(t * 8));
  switch (pu.kind) {
    case 'grow': // champignon
      oval('#F5E6C8', cx - 9, cy, 18, 14);
      polyFill('#E53935', [[cx - 15, cy + 2], [cx - 12, cy - 10], [cx, cy - 15], [cx + 12, cy - 10], [cx + 15, cy + 2]]);
      circ('#FFFFFF', 3.5, cx - 6, cy - 6); circ('#FFFFFF', 3.5, cx + 6, cy - 5);
      circ('#111', 1.6, cx - 4, cy + 6); circ('#111', 1.6, cx + 4, cy + 6);
      break;
    case 'star': {
      const pts = [];
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const r = i % 2 ? 7 : 16; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
      polyFill('#FFD600', pts); polyStroke('#F57F17', pts, 2);
      circ('#111', 1.5, cx - 3, cy); circ('#111', 1.5, cx + 3, cy);
      break;
    }
    case 'life':
      polyFill('#69F0AE', [[cx, cy + 14], [cx - 15, cy - 2], [cx - 9, cy - 12], [cx, cy - 6], [cx + 9, cy - 12], [cx + 15, cy - 2]]);
      text('1UP', cx, cy - 5, '#00513A', 9, 'center');
      break;
    case 'boots':
      fillRR('#40C4FF', cx - 13, cy - 12, 14, 18, 4); fillRR('#0288D1', cx - 15, cy + 5, 18, 6, 3);
      for (let k = 0; k < 3; k++) line('#0288D1', cx + 3, cy + 2 + k * 3, cx + 13, cy + 5 + k * 3, 2);
      fillRR('#80D8FF', cx + 1, cy - 12, 12, 14, 4);
      break;
    default: break;
  }
}

/** Petites pastilles des pouvoirs actifs, en haut à gauche sous la barre du jeu. */
function drawPowerHud(engine, viewW) {
  const items = [];
  if (engine.big) items.push('🍄 GRAND');
  if (engine.starTimer > 0) items.push(`⭐ ${Math.ceil(engine.starTimer)}s`);
  if (engine.bootTimer > 0) items.push(`🥾 ${Math.ceil(engine.bootTimer)}s`);
  if (engine.skateTimer > 0) items.push(`🛹 ${Math.ceil(engine.skateTimer)}s`);
  if (engine.laser) items.push(`🔴 ${Math.ceil(engine.laser.t)}s`);
  if (engine.slowTimer > 0) items.push('💩 LENT');
  let x = 10;
  for (const label of items) {
    fillRR('rgba(10,5,24,0.7)', x, 62, 92, 24, 12);
    strokeRR('#FFD54F', x, 62, 92, 24, 12, 1.5);
    text(label, x + 46, 67, '#FFFFFF', 12, 'center');
    x += 98;
  }
}

// ---------------------------------------------------------------- boss à thème
const BOSS_NAMES = {
  pig: 'LE GRAND COCHON', bat: 'COMTE CHAUVE-SOURIS', lamp: 'CANDÉLABRE GÉANT', cat: 'CHAT GÉANT',
  shark: 'REQUIN-ROI', alien: 'CYCLOPE GALACTIQUE', dragon: 'DRAGON DE LAVE',
  sandman: 'MARCHAND DE SABLE', vampire: 'COMTE VAMPIRE', cowship: 'VACHE-SOUCOUPE', masseuse: 'CHEFFE MASSEUSE', surgeon: 'CHIRURGIEN FOU', clown: 'ROI DES BALLES', gamemaster: 'MAÎTRE DU JEU', pdg: 'LE PDG GÉANT',
};

function drawBossBar(boss, camX, viewW, arena) {
  if (!arena || camX + viewW < arena.left - 40) return;
  if (boss.state === 'DEFEATED' && boss.shrinkScale <= 0) return;
  const hudW = 300; const hudH = 36;
  const hudX = (viewW - hudW) / 2; const hudY = 58;
  fillRR('rgba(42,13,27,0.87)', hudX, hudY, hudW, hudH, 8);
  strokeRR('#FF1744', hudX, hudY, hudW, hudH, 8, 2);
  text((boss.kind === 'bat' && curLevel && curLevel.rave) ? 'DJ CHAUVE-SOURIS' : (boss.tower ? (boss.ia ? "L'IA DU CONCEPTEUR" : 'LE CONCEPTEUR') : (BOSS_NAMES[boss.kind] || 'BOSS')), hudX + 12, hudY + 11, '#FFD700', 12);
  const mh = boss.maxHealth; const sp = mh > 5 ? 14 : 22; const dr = mh > 5 ? 5 : 7;
  for (let i = 1; i <= mh; i++) {
    circ(i <= boss.health ? '#FF1744' : 'rgba(102,102,102,0.4)', dr, hudX + hudW - 14 - (mh - i) * sp, hudY + 18);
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
  if (curLevel && curLevel.rave) { // casque de DJ
    c.strokeStyle = '#1B1030'; c.lineWidth = 4; c.beginPath(); c.arc(cx, cy - 22, 23, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
    for (const sx of [-1, 1]) { oval('#FF2BD6', cx + sx * 23 - 6, cy - 28, 12, 16); ovalS('#1B1030', cx + sx * 23 - 6, cy - 28, 12, 16, 2); }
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
  if (boss.kind === 'cowship') drawCowBeam(boss, camX);
  else if (boss.beam) drawAlienBeam(boss, camX);
  if (boss.ray) drawAlienRay(boss.ray, camX);
  if (boss.kind === 'shark' && boss.curH < 12 && boss.state !== 'DEFEATED' && boss.state !== 'INTRO') {
    if ((boss.state === 'SWIM' || boss.state === 'WARN')) drawSharkKingFin(boss, camX);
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
    case 'sandman': drawSandman(boss, rx, ry, w, h); break;
    case 'vampire': drawVampire(boss, rx, ry, w, h); break;
    case 'cowship': drawCowship(boss, rx, ry, w, h); break;
    case 'masseuse': drawMasseuse(boss, rx, ry, w, h); break;
    case 'surgeon': drawSurgeon(boss, rx, ry, w, h); break;
    case 'clown': drawClown(boss, rx, ry, w, h); break;
    case 'gamemaster': drawGameMaster(boss, rx, ry, w, h); break;
    case 'pdg': if (boss.tower) drawConcepteur(boss, rx, ry, w, h); else drawPdg(boss, rx, ry, w, h); break;
    default: break;
  }
  if (boss.state === 'TELL') bossTellFx(rx, ry, w, h);
  c.restore();
}

/** Bouclier d'étoiles du Concepteur : anneau d'étoiles dorées qui tourne autour du boss. */
function bossShieldFx(rx, ry, w, h) {
  const t = performance.now() / 1000; const cx = rx + w / 2; const cy = ry + h / 2; const R = Math.max(w, h) * 0.75;
  c.globalAlpha = 0.18; circ('#FFD54F', R, cx, cy); c.globalAlpha = 1;
  for (let i = 0; i < 14; i++) { const a = t * 0.8 + i * Math.PI * 2 / 14; text('★', cx + Math.cos(a) * R, cy + Math.sin(a) * R - 8, '#FFD54F', 16, 'center'); }
}

/** Signal discret avant la fenêtre vulnérable : halo jaune qui clignote autour du boss. */
function bossTellFx(rx, ry, w, h) {
  const bl = Math.trunc(performance.now() / 90) % 2 === 0 ? 0.55 : 0.2;
  glow(rx + w / 2, ry + h / 2, Math.max(w, h) * 0.75, '#FFF59D', bl);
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

  if (boss.state === 'TELL') bossTellFx(rx, ry, w, h);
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
    case 'padlock':
      glow(rx, bp.y, r * 2.4, '#FFD54F', 0.4);
      fillRR('#FFC107', rx - 9, bp.y - 4, 18, 14, 3); strokeRR('#8A5A00', rx - 9, bp.y - 4, 18, 14, 3, 1.6);
      c.beginPath(); c.arc(rx, bp.y - 4, 6, Math.PI, 0); c.strokeStyle = '#8A5A00'; c.lineWidth = 2.6; c.stroke(); circ('#5D4037', 2, rx, bp.y + 3);
      break;
    case 'laptop':
      c.save(); c.translate(rx, bp.y); c.rotate(performance.now() / 120 + bp.x * 0.05);
      fillRR('#37474F', -12, -3, 24, 12, 2); fillRR('#80DEEA', -10, -14, 20, 12, 2); strokeRR('#263238', -10, -14, 20, 12, 2, 1.4);
      c.restore();
      break;
    case 'tablet':
      c.save(); c.translate(rx, bp.y); c.rotate(performance.now() / 100 + bp.x * 0.05);
      fillRR('#263238', -7, -11, 14, 22, 2); fillRR('#4FC3F7', -5, -9, 10, 16, 1); circ('#CFD8DC', 1.4, 0, 9);
      c.restore();
      break;
    case 'pen':
      c.save(); c.translate(rx, bp.y); c.rotate(Math.atan2(bp.vy, bp.vx));
      fillR('#FFC107', -12, -2.5, 20, 5); polyFill('#FFCCBC', [[8, -2.5], [14, 0], [8, 2.5]]); fillR('#EF5350', -14, -2.5, 3, 5);
      c.restore();
      break;
    case 'mug':
      c.save(); c.translate(rx, bp.y); c.rotate(performance.now() / 110 + bp.x * 0.05);
      fillRR('#FFFFFF', -8, -8, 16, 16, 3); strokeRR('#546E7A', -8, -8, 16, 16, 3, 1.6); fillR('#6D4C41', -6, -6, 12, 4); circS('#546E7A', 4, 10, 0, 1.8);
      c.restore();
      break;
    case 'plane':
      c.save(); c.translate(rx, bp.y); c.rotate(Math.atan2(bp.vy, bp.vx));
      polyFill('#FFFFFF', [[-12, -7], [14, 0], [-12, 7], [-6, 0]]); polyStroke('#78909C', [[-12, -7], [14, 0], [-12, 7], [-6, 0]], 1.6);
      c.restore();
      break;
    case 'wave':
      glow(rx, bp.y, r * 3, '#FF5252', 0.45); polyFill('#FF5252', [[rx - 14, bp.y + 12], [rx, bp.y - 20], [rx + 14, bp.y + 12]]); polyFill('#FFEB3B', [[rx - 7, bp.y + 12], [rx, bp.y - 8], [rx + 7, bp.y + 12]]);
      break;
    case 'ball': {
      const cols = ['#EF5350', '#42A5F5', '#FFEE58', '#66BB6A']; const col = cols[Math.abs(Math.floor(bp.x / 40)) % 4];
      glow(rx, bp.y, r * 2.4, col, 0.35); circ(col, r, rx, bp.y); circS('rgba(0,0,0,0.35)', r, rx, bp.y, 1.6); circ('rgba(255,255,255,0.7)', r * 0.3, rx - r * 0.3, bp.y - r * 0.3);
      break;
    }
    case 'scalpel':
      glow(rx, bp.y, r * 2.4, '#B3E5FC', 0.4);
      c.save(); c.translate(rx, bp.y); c.rotate(performance.now() / 90 + bp.x * 0.05);
      fillR('#CFD8DC', -12, -2, 18, 4); polyFill('#ECEFF1', [[6, -3], [16, 0], [6, 3]]); strokeR('#546E7A', -12, -2, 18, 4, 1.2);
      c.restore();
      break;
    case 'bottle':
      glow(rx, bp.y, r * 2.6, '#FFD54F', 0.4);
      c.save(); c.translate(rx, bp.y); c.rotate(performance.now() / 120 + bp.x * 0.05);
      fillRR('#FFB300', -6, -9, 12, 18, 4); strokeRR('#8A5A00', -6, -9, 12, 18, 4, 1.6); fillR('#6D4C41', -3, -13, 6, 5); fillR('#FFF3B0', -3, -4, 6, 6);
      c.restore();
      break;
    case 'sand':
      glow(rx, bp.y, r * 3, '#FFE082', 0.4);
      for (let i = 0; i < 6; i++) circ('#F5D58A', 3.6, rx + Math.cos(i * 1.7 + bp.x * 0.05) * r * 0.9, bp.y + Math.sin(i * 2.3 + bp.x * 0.05) * r * 0.9);
      circ('#E6BF63', r * 0.7, rx, bp.y);
      break;
    case 'minibat': {
      const fl = Math.sin(performance.now() / 40 + bp.x) * 5;
      polyFill('#3A2A5E', [[rx, bp.y], [rx - 15, bp.y - 7 + fl], [rx - 9, bp.y + 3], [rx, bp.y + 2], [rx + 9, bp.y + 3], [rx + 15, bp.y - 7 + fl]]);
      circ('#5E4A86', 6, rx, bp.y); circ('#FF5252', 1.6, rx - 2, bp.y - 1); circ('#FF5252', 1.6, rx + 2, bp.y - 1);
      break;
    }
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
  if (proj.skin === 'fireball') { glow(rx, proj.y, r * 3, '#FF6D00', 0.55); circ('#FF5722', r, rx, proj.y); circ('#FFC107', r * 0.6, rx, proj.y); circ('#FFFFFF', r * 0.25, rx, proj.y); return; }
  if (proj.skin === 'bolt') { glow(rx, proj.y, r * 3, '#FF1744', 0.5); circ('#FF5252', r, rx, proj.y); circ('#FFFFFF', r * 0.4, rx, proj.y); return; }
  if (proj.skin === 'bigball' || proj.skin === 'stretcher') {
    const sp = proj.x * 0.04;
    if (proj.skin === 'stretcher') {
      fillRR('#ECEFF1', rx - 26, proj.y - 6, 52, 12, 4); strokeRR('#78909C', rx - 26, proj.y - 6, 52, 12, 4, 2);
      fillRR('#E53935', rx - 4, proj.y - 4, 8, 8, 1);
      circ('#37474F', 6, rx - 16, proj.y + 12); circ('#37474F', 6, rx + 16, proj.y + 12);
    } else {
      circ('#E53935', proj.radius, rx, proj.y); circ('#FFD54F', proj.radius * 0.6, rx + Math.cos(sp) * 4, proj.y + Math.sin(sp) * 4);
      circ('#1E88E5', proj.radius * 0.3, rx - Math.cos(sp) * 8, proj.y - Math.sin(sp) * 8);
    }
    return;
  }
  if (proj.skin === 'syringe') {
    c.save(); c.translate(rx, proj.y); c.rotate(Math.atan2(proj.vy, proj.vx));
    fillRR('#ECEFF1', -9, -3, 14, 6, 2); strokeRR('#78909C', -9, -3, 14, 6, 2, 1.2); fillR('#E53935', -6, -1.5, 8, 3); line('#B0BEC5', 5, 0, 12, 0, 1.6); line('#455A64', -9, 0, -13, 0, 2);
    c.restore();
    return;
  }
  if (proj.skin === 'bone') {
    c.save(); c.translate(rx, proj.y); c.rotate(proj.x * 0.05);
    line('#ECEFF1', -9, 0, 9, 0, 4); circ('#ECEFF1', 3.4, -9, -2); circ('#ECEFF1', 3.4, -9, 2); circ('#ECEFF1', 3.4, 9, -2); circ('#ECEFF1', 3.4, 9, 2);
    c.restore();
    return;
  }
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

let lanternMode = false; let lanternLit = false;
let curLevelId = ''; let curEngine = null;
function drawVortex(v, camX, near) {
  const cx = v.x - camX; const cy = GROUND_Y_REF - 34; const t = v.t || 0;
  glow(cx, cy, 52, '#B388FF', 0.55);
  for (let k = 0; k < 4; k++) {
    const a = t * (3 + k) + k * 1.6; const rr = 26 - k * 5;
    c.save(); c.translate(cx, cy); c.rotate(a); c.scale(1, 1.35);
    c.strokeStyle = ['#7CF3FF', '#FF2BD6', '#B388FF', '#FFFFFF'][k]; c.lineWidth = 3.2 - k * 0.5;
    c.beginPath(); c.arc(0, 0, rr, 0, Math.PI * 1.45); c.stroke(); c.restore();
  }
  circ('#10051F', 6, cx, cy);
  const bl = (Math.trunc(performance.now() / 320) % 2 === 0) ? 1 : 0.35;
  c.globalAlpha = bl; polyFill('#FFEB3B', [[cx - 9, cy - 62], [cx + 9, cy - 62], [cx, cy - 46]]); polyStroke('#8A6D00', [[cx - 9, cy - 62], [cx + 9, cy - 62], [cx, cy - 46]], 2); c.globalAlpha = 1;
}

function drawFlagPole(flag, camX) {
  const rx = flag.x - camX;
  drawEndDoor(flag, rx);
  if (lanternMode) { drawLantern(flag, rx - 44); return; }
  return;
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

function drawLantern(flag, rx) {
  const t = performance.now() / 1000;
  fillRR(T.grass, rx - 14, flag.bottomY - 20, 34, 20, 5);
  strokeRR(T.grassDark, rx - 14, flag.bottomY - 20, 34, 20, 5, 2);
  fillR('#5D4037', rx - 3, flag.topY + 26, 6, flag.bottomY - flag.topY - 26);
  const lx = rx; const ly = flag.topY + 6;
  if (lanternLit) {
    glow(lx, ly, 70 + Math.sin(t * 5) * 6, '#FFD54F', 0.55);
    for (let i = 0; i < 6; i++) {
      const a = t * 1.3 + i * 1.05;
      circ('#FFF59D', 2.4, lx + Math.cos(a) * 34, ly + Math.sin(a * 1.3) * 26);
    }
  }
  fillRR('#3E2723', lx - 15, ly - 30, 30, 8, 3);
  polyFill('#3E2723', [[lx - 6, ly - 38], [lx + 6, ly - 38], [lx + 15, ly - 30], [lx - 15, ly - 30]]);
  fillRR(lanternLit ? '#FFEB3B' : '#6B7280', lx - 12, ly - 22, 24, 38, 6);
  strokeRR('#3E2723', lx - 12, ly - 22, 24, 38, 6, 2.5);
  line('#3E2723', lx, ly - 22, lx, ly + 16, 2);
  line('#3E2723', lx - 12, ly - 3, lx + 12, ly - 3, 2);
  fillRR('#3E2723', lx - 15, ly + 14, 30, 8, 3);
  if (lanternLit) circ('#FFFFFF', 5, lx, ly - 4);
}

// ---------------------------------------------------------------- vie dans le décor et météo (Prairie)
function drawFirefly(coin, camX) {
  const t = performance.now() / 1000;
  const cx = coin.x - camX + coin.width / 2;
  const cy = coin.y + coin.height / 2 + Math.sin(t * 2.2 + coin.animPhase) * 3;
  const pulse = 0.65 + 0.35 * Math.sin(t * 3 + coin.animPhase * 2);
  glow(cx, cy, 30, '#B6FF4D', 0.55 * pulse);
  const wing = Math.sin(t * 40 + coin.animPhase) * 3;
  oval('rgba(220,255,240,0.75)', cx - 9, cy - 10 - wing, 8, 7);
  oval('rgba(220,255,240,0.75)', cx + 1, cy - 10 - wing, 8, 7);
  oval('#3A3A2A', cx - 8, cy - 5, 14, 8);
  circ('#2A2A1E', 3.6, cx - 9, cy - 1);
  oval('#E6FF72', cx + 2, cy - 4, 9, 8);
  glow(cx + 6, cy, 9, '#F4FFB0', 0.9 * pulse);
}

let rainK = 0;
function drawLife(prog, camX, viewW, level) {
  const t = performance.now() / 1000;
  if (prog < 0.55) { // papillons de la matinée
    const a = Math.min(1, (0.55 - prog) / 0.2);
    c.globalAlpha = a;
    for (let i = 0; i < 7; i++) {
      const base = ((i * 337) % 1000) / 1000 * (viewW + 200);
      const x = (((base - camX * (0.5 + (i % 3) * 0.1) + Math.sin(t * 0.7 + i) * 40) % (viewW + 200)) + viewW + 200) % (viewW + 200) - 100;
      const y = 130 + ((i * 53) % 110) + Math.sin(t * 1.6 + i * 2) * 18;
      const f = Math.abs(Math.sin(t * 9 + i)) * 7 + 2;
      const col = ['#FF8A65', '#FFD54F', '#BA68C8', '#4DD0E1'][i % 4];
      oval(col, x - f, y - 4, f, 8); oval(col, x, y - 4, f, 8);
      line('#3E2723', x, y - 4, x, y + 4, 1.6);
    }
    c.globalAlpha = 1;
  }
  if (prog > 0.6) { // lucioles du soir
    const a = Math.min(1, (prog - 0.6) / 0.25);
    for (let i = 0; i < 16; i++) {
      const base = ((i * 251) % 1000) / 1000 * (viewW + 200);
      const x = (((base - camX * (0.35 + (i % 4) * 0.1) + Math.sin(t * 0.5 + i) * 30) % (viewW + 200)) + viewW + 200) % (viewW + 200) - 100;
      const y = 150 + ((i * 71) % 170) + Math.cos(t * 0.8 + i * 1.7) * 14;
      const pulse = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.8 + i));
      glow(x, y, 9, '#E6FF72', 0.5 * pulse * a);
      c.globalAlpha = Math.min(1, pulse * a);
      circ('#F4FFB0', 1.8, x, y);
      c.globalAlpha = 1;
    }
  }
}

function drawRain(engine, viewW, viewH, level) {
  const px = engine.player.x;
  const inZone = (level.rainZones || []).some((z) => px > z.x && px < z.x + z.width);
  rainK += ((inZone ? 1 : 0) - rainK) * 0.04;
  if (rainK < 0.02) return;
  const t = performance.now() / 1000;
  c.fillStyle = `rgba(60,80,110,${(0.16 * rainK).toFixed(3)})`;
  c.fillRect(0, 0, viewW, viewH);
  c.globalAlpha = rainK;
  for (let i = 0; i < 5; i++) { // nuage gris
    const cx = ((i * 190 + t * 14) % (viewW + 260)) - 130;
    oval('#8B97A6', cx - 60, 18, 120, 40); oval('#9DA9B8', cx - 30, 4, 80, 40); oval('#7C8896', cx - 90, 30, 100, 30);
  }
  c.globalAlpha = 0.55 * rainK;
  for (let i = 0; i < 70; i++) {
    const x = (i * 47 + t * 70) % (viewW + 40) - 20;
    const y = ((i * 131 + t * 520) % (viewH - 40)) + 40;
    line('#CFE8FF', x, y, x - 4, y + 12, 1.4);
  }
  c.globalAlpha = 1;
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
export function drawPlayer(player, hero, camX, fx = {}) {
  // Clignotement d'invincibilité
  if (player.invincibilityTimer > 0) {
    const blink = Math.trunc((player.invincibilityTimer * 1000) / 90) % 2 === 0;
    if (blink) return;
  }

  const w = 42; // largeur du dessin : la zone de collision (34 px) est plus étroite que le sprite
  const rx = player.x + player.width / 2 - w / 2 - camX;
  const ry = player.y;
  const h = player.height;
  const facingRight = player.facingRight;

  const isSandyRage = hero.id === 'SANDY' && player.rageTimer > 0;
  const scaleFactor = (isSandyRage ? 2.0 : 1.0) * (fx.big ? 1.22 : 1);
  const isMattSleeping = hero.id === 'MATT' && player.isSleeping;

  if (fx.star) {
    const t = performance.now() / 1000;
    glow(rx + w / 2, ry + h / 2, 56, ['#FFD600', '#FF4081', '#40C4FF', '#69F0AE'][Math.trunc(t * 12) % 4], 0.55);
    for (let i = 0; i < 4; i++) {
      const a = t * 6 + i * (TAU / 4);
      circ('#FFF59D', 3, rx + w / 2 + Math.cos(a) * 30, ry + h / 2 + Math.sin(a) * 34);
    }
  }
  c.save();
  if (player.doorAlpha !== undefined && player.doorAlpha < 1) c.globalAlpha = Math.max(0.05, player.doorAlpha);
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
  if (fx.skate) {
    // skateboard : le héros est monté dessus
    fillRR('#7C4DFF', rx + w * 0.05, ry + h - 2, w * 0.9, 6, 3); strokeRR('#311B92', rx + w * 0.05, ry + h - 2, w * 0.9, 6, 3, 1.6);
    for (const wx of [rx + w * 0.22, rx + w * 0.78]) { circ('#1E1E2A', 4.5, wx, ry + h + 7); circ('#FFD54F', 2, wx, ry + h + 7); }
  }
  if (fx.boots) {
    // bottes à ressort : deux petits ressorts bleus aux pieds
    for (const dx of [w * 0.22, w * 0.62]) {
      const sq = player.isGrounded ? 0 : 3;
      for (let k = 0; k < 3; k++) line('#40C4FF', rx + dx, ry + h - 2 + k * 3 - sq, rx + dx + 8, ry + h + 1 + k * 3 - sq, 2.2);
      fillRR('#0288D1', rx + dx - 2, ry + h + 7 - sq, 12, 4, 2);
    }
  }
  c.restore();

  // Bulle de sieste de Matt
  if (isMattSleeping) {
    const bx = rx + w * 0.7;
    const by = ry - 22;
    circ('#FFFFFF', 4, bx - 10, by + 12);
    circ('#FFFFFF', 6, bx - 4, by + 6);
    fillRR((player.sleepTime || 0) < 2 ? '#00E5FF' : '#FF8A65', bx, by - 14, 36, 20, 10); // bleu = protégé, orange = vulnérable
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


// ---------------------------------------------------------------- scène de victoire de la tour (porte, Concepteur qui pleure, tape dans la main)
function wsTrophy(x, y, s, spin, glowA) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (glowA > 0) { const g = c.createRadialGradient(0, -90, 5, 0, -90, 140); g.addColorStop(0, 'rgba(255,230,120,' + glowA + ')'); g.addColorStop(1, 'rgba(255,230,120,0)'); c.fillStyle = g; c.fillRect(-160, -240, 320, 300); }
  c.scale(Math.max(0.22, Math.abs(Math.cos(spin))), 1);
  const gd = c.createLinearGradient(-40, 0, 40, 0); gd.addColorStop(0, '#FFE082'); gd.addColorStop(0.45, '#FFC107'); gd.addColorStop(1, '#E65100');
  fillRR('#6D4C41', -44, -18, 88, 18, 4); fillRR('#8D6E63', -34, -30, 68, 14, 3);
  c.fillStyle = gd; c.fillRect(-7, -60, 14, 32);
  c.strokeStyle = '#FFB300'; c.lineWidth = 7; c.beginPath(); c.arc(-36, -102, 17, Math.PI / 2, Math.PI * 1.5); c.stroke(); c.beginPath(); c.arc(36, -102, 17, -Math.PI / 2, Math.PI / 2); c.stroke();
  c.fillStyle = gd; c.beginPath(); c.moveTo(-38, -136); c.lineTo(38, -136); c.bezierCurveTo(38, -84, 18, -66, 9, -60); c.lineTo(-9, -60); c.bezierCurveTo(-18, -66, -38, -84, -38, -136); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.moveTo(-28, -130); c.lineTo(-20, -130); c.bezierCurveTo(-20, -90, -12, -76, -6, -70); c.bezierCurveTo(-24, -80, -28, -100, -28, -130); c.fill();
  wsStar(0, -100, 15, '#FFF8E1'); c.restore();
}
function wsStar(x, y, rad, col) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr2 = i % 2 ? rad * 0.45 : rad; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } c.closePath(); c.fill(); }
function wsBack(k) { k = Math.min(1, Math.max(0, k)); const s1 = 1.70158; return 1 + (s1 + 1) * Math.pow(k - 1, 3) + s1 * Math.pow(k - 1, 2); }
function wsEase(k) { k = Math.min(1, Math.max(0, k)); return 1 - Math.pow(1 - k, 3); }
function wsStroked(str, x, y, size, fill, alpha) {
  c.save(); c.globalAlpha = alpha; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `900 ${size}px system-ui, sans-serif`; c.lineWidth = 7; c.strokeStyle = '#4E1A00'; c.lineJoin = 'round'; c.strokeText(str, x, y); c.fillStyle = fill; c.fillText(str, x, y); c.restore();
}
function drawWinScene(engine, viewW, viewH) {
  const ws = engine.winScene; const t = ws.t; const W = 760; const H = 430;
  const s = Math.min(1, viewW / W, viewH / H); const ox = (viewW - W * s) / 2; const oy = (viewH - H * s) / 2;
  const heroIdx = Math.max(0, HEROES.findIndex((h) => h.id === engine.hero.id)); const seb = HEROES.find((h) => h.id === 'SEB') || HEROES[0];
  c.save(); c.fillStyle = '#0D1626'; c.fillRect(0, 0, viewW, viewH);
  c.translate(ox, oy); c.scale(s, s);
  const hole = wsEase((t - 2.5) / 1.6); const open = wsEase((t - 1.6) / 1.2); const zoom = 0.85 + 0.15 * wsEase((t - 1.6) / 2.6);
  const hw = 300 + (W * 1.25 - 300) * hole; const hh = 330 + (H * 1.4 - 330) * hole; const hx = W / 2 - hw / 2; const hy = 70 + (-(hh - H) / 2 - 70) * hole;
  const standT = 6.4; const walkT = 7.0; const hitT = 9.4; const vT = 10.9;
  // salle des trophées
  c.save(); c.translate(W / 2, H * 0.62); c.scale(zoom, zoom); c.translate(-W / 2, -H * 0.62);
  const sky = c.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#5D4037'); sky.addColorStop(1, '#3E2723'); c.fillStyle = sky; c.fillRect(-1500, -1500, W + 3000, H + 3000);
  c.fillStyle = '#4E342E'; c.fillRect(-1500, -1500, W + 3000, 1800); c.fillStyle = '#8D6E63'; c.fillRect(-1500, 300, W + 3000, 1500); c.fillStyle = '#A1887F'; c.fillRect(-1500, 300, W + 3000, 6);
  for (let i = 0; i < 6; i++) {
    const x = i < 3 ? 28 + i * 92 : 480 + (i - 3) * 92; const y = 84; const w = 76; const h = 86;
    fillRR('#FFD54F', x - 4, y - 4, w + 8, h + 8, 6); fillR('#1A237E', x, y, w, h);
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x + w / 2 - 36, y + h - 72); drawHeroAvatar(c, HEROES[i], 72); c.restore();
    c.fillStyle = '#FFF8E1'; c.font = '700 10px system-ui'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText(HEROES[i].displayName.toUpperCase(), x + w / 2, y + h + 16);
  }
  fillRR('#37474F', 322, 262, 116, 50, 4); fillR('#546E7A', 322, 262, 116, 8);
  const rise = wsEase((t - 3.4) / 1.6); const spin = t < 3.4 ? 0 : (t - 3.4) * 2.2;
  if (t > 2.3) wsTrophy(380, 300 + (262 - 300) * rise, 1.15 * (0.8 + 0.2 * rise), spin, 0.55 * rise);
  drawConcepteurDemo(c, 130, 414, 235, t < standT ? 'CRY' : 'EMPTY', true);
  c.restore();
  // la porte et le mur autour
  c.save(); c.beginPath(); c.rect(hx, hy, hw, hh); c.clip();
  const lw = hw / 2; fillR('#1B2A41', hx - open * lw, hy, lw, hh); fillR('#1B2A41', W / 2 + open * lw, hy, lw, hh);
  strokeR('#FFD54F', hx - open * lw + 3, hy + 3, lw - 6, hh - 6, 3); strokeR('#FFD54F', W / 2 + open * lw + 3, hy + 3, lw - 6, hh - 6, 3);
  circ('#FFD54F', 6, W / 2 - 14 - open * lw, hy + hh * 0.5); circ('#FFD54F', 6, W / 2 + 14 + open * lw, hy + hh * 0.5);
  c.restore();
  c.fillStyle = '#0D1626'; c.beginPath(); c.rect(-1500, -1500, W + 3000, H + 3000); c.rect(hx, hy, hw, hh); c.fill('evenodd');
  if (hole < 1) {
    strokeR('#FFD54F', hx, hy, hw, hh, 4);
    const g = c.createLinearGradient(0, hy + hh, 0, hy + hh - 60); g.addColorStop(0, 'rgba(255,224,130,' + (0.2 + 0.5 * Math.min(1, t / 1.4)) * (1 - open) + ')'); g.addColorStop(1, 'rgba(255,224,130,0)'); c.fillStyle = g; c.fillRect(hx, hy + hh - 60, hw, 60);
  }
  // confettis
  for (const p of ws.parts) { c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.fillStyle = p.col; c.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); c.restore(); }
  // ton héros entre par la droite et saute de joie
  const hk = wsEase((t - 3.6) / 0.9);
  const hop = t > hitT ? Math.max(0, Math.sin((t - hitT) * 9)) * (t < hitT + 0.7 ? 26 : 0) : (hk >= 1 ? Math.abs(Math.sin((t - 4.6) * 6)) * (t < standT ? 20 : 6) : 0);
  if (t > 3.6) { const hxp = W + 90 + (655 - W - 90) * hk; c.save(); c.translate(hxp - 85, 412 - 170 - hop); drawHeroAvatar(c, HEROES[heroIdx], 170); c.restore(); }
  // Seb se lève, traverse la salle et tape dans la main
  if (t >= standT) {
    const jump = t < standT + 0.55 ? Math.sin((t - standT) / 0.55 * Math.PI) * 34 : 0;
    const wk = Math.min(1, Math.max(0, (t - walkT) / (hitT - walkT))); const sx = 130 + (505 - 130) * wsEase(wk);
    const step = (t > walkT && t < hitT - 0.2) ? Math.abs(Math.sin((t - walkT) * 9)) * 9 : 0;
    c.save(); c.translate(sx - 125, 412 - 250 * 0.97 - jump - step); drawHeroAvatar(c, seb, 250); c.restore();
    if (t >= hitT) {
      const k = Math.min(1, (t - hitT) / 0.5); c.save(); c.globalAlpha = 1 - Math.min(1, Math.max(0, (t - hitT - 0.6) / 0.5));
      wsStar(590, 318, 34 * wsBack(k), '#FFEB3B'); wsStar(590, 318, 16 * wsBack(k), '#FFFFFF');
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; line('#FFEB3B', 590 + Math.cos(a) * 38 * k, 318 + Math.sin(a) * 38 * k, 590 + Math.cos(a) * 54 * k, 318 + Math.sin(a) * 54 * k, 4); }
      c.restore();
      if (t > hitT + 0.1) {
        const bk = wsBack((t - hitT - 0.1) / 0.4); c.save(); c.translate(500, 150); c.scale(bk, bk);
        fillRR('#FFFFFF', -84, -26, 168, 50, 12); strokeRR('#263238', -84, -26, 168, 50, 12, 3);
        c.fillStyle = '#263238'; c.font = '800 20px system-ui'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillText('Bien joué !', 0, 6);
        polyFill('#FFFFFF', [[-8, 24], [4, 44], [12, 24]]); c.restore();
      }
    }
  }
  // bandeau, puis fondu vers l'écran de fin
  const ba = 1 - Math.min(1, Math.max(0, (t - vT) / 0.5));
  if (t > 4.2) { const k = wsBack((t - 4.2) / 0.6); c.save(); c.translate(W / 2, 60); c.scale(k, k); wsStroked('CONCEPTEUR VAINCU !', 0, 0, 40, '#FFEB3B', ba); c.restore(); }
  if (t > vT) { c.fillStyle = 'rgba(5,8,20,' + (0.6 * Math.min(1, (t - vT) / 0.6)) + ')'; c.fillRect(-1500, -1500, W + 3000, H + 3000); }
  c.restore();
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


// ================================================================ monde 11 : le centre de soins
function drawSpaDecor(x, y, type) {
  if (type === BgType.SPA_PLANT) {
    fillRR('#E0F2F1', x + 6, y - 22, 26, 22, 4); strokeRR('#6FA9B0', x + 6, y - 22, 26, 22, 4, 2);
    for (let k = -2; k <= 2; k++) polyFill('#4DB6AC', [[x + 19, y - 22], [x + 19 + k * 17, y - 62 - Math.abs(k) * -6], [x + 19 + k * 17 + 8, y - 54]]);
    for (let k = -1; k <= 1; k++) polyFill('#26A69A', [[x + 19, y - 22], [x + 19 + k * 11, y - 74], [x + 19 + k * 11 + 6, y - 56]]);
  } else if (type === BgType.SPA_SAUNA) {
    fillR('#B9824B', x, y - 96, 104, 96); strokeR('#6D4C41', x, y - 96, 104, 96, 2.4);
    for (let k = 1; k < 6; k++) line('#8D5F33', x, y - 96 + k * 16, x + 104, y - 96 + k * 16, 1.6);
    fillR('#FFE0B2', x + 62, y - 62, 30, 62); strokeR('#6D4C41', x + 62, y - 62, 30, 62, 2); circ('#6D4C41', 2.4, x + 70, y - 32);
    fillR('#FFCC80', x + 14, y - 74, 30, 24); strokeR('#6D4C41', x + 14, y - 74, 30, 24, 2);
    text('SAUNA', x + 52, y - 90, '#FFF3E0', 12, 'center');
    const t = performance.now() / 1000;
    for (let k = 0; k < 3; k++) { c.globalAlpha = 0.5; circ('#FFFFFF', 7 + k * 2, x + 26 + k * 24 + Math.sin(t * 2 + k) * 4, y - 104 - ((t * 20 + k * 14) % 30)); }
    c.globalAlpha = 1;
  } else if (type === BgType.SPA_TOWELS) {
    const cols = ['#F8BBD0', '#B3E5FC', '#FFF9C4', '#C5E1A5'];
    for (let k = 0; k < 4; k++) { fillRR(cols[k], x, y - 12 - k * 12, 58 - (k % 2) * 4, 12, 4); strokeRR('#90A4AE', x, y - 12 - k * 12, 58 - (k % 2) * 4, 12, 4, 1.6); }
  } else {
    oval('#80DEEA', x, y - 30, 120, 30); ovalS('#00838F', x, y - 30, 120, 30, 3); oval('#B2EBF2', x + 12, y - 25, 96, 18);
    const t = performance.now() / 1000;
    for (let k = 0; k < 4; k++) { c.globalAlpha = 0.7; circS('#FFFFFF', 3, x + 24 + k * 24, y - 18 - ((t * 14 + k * 9) % 16), 1.2); }
    c.globalAlpha = 1;
  }
}

function drawWet(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const wz of level.wet) {
    const x0 = wz.from * TILE_SIZE - camX; const x1 = (wz.to + 1) * TILE_SIZE - camX;
    if (x1 < -20 || x0 > viewW + 20) continue;
    c.globalAlpha = 0.55; fillR('#4FC3F7', x0, GROUND_Y_REF - 2, x1 - x0, 5); c.globalAlpha = 1;
    for (let k = 0; k < Math.floor((x1 - x0) / 28); k++) fillR('rgba(255,255,255,0.8)', x0 + 8 + k * 28 + Math.sin(t * 2 + k) * 3, GROUND_Y_REF - 3, 12, 2);
    // panneau « sol glissant » au début de la flaque
    polyFill('#FFEB3B', [[x0 - 14, GROUND_Y_REF], [x0 - 4, GROUND_Y_REF - 30], [x0 + 6, GROUND_Y_REF]]); polyStroke('#F57F17', [[x0 - 14, GROUND_Y_REF], [x0 - 4, GROUND_Y_REF - 30], [x0 + 6, GROUND_Y_REF]], 1.6);
    text('!', x0 - 4, GROUND_Y_REF - 20, '#3E2723', 14, 'center');
  }
}

function drawSpaClouds(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const cl of level.clouds) {
    const rx = cl.x - camX; if (rx < -120 || rx > viewW + 120) continue;
    const bob = Math.sin(t * 1.6 + cl.id) * 4;
    c.globalAlpha = cl.done ? 0.25 : 0.82;
    circ('#FFFFFF', cl.r * 0.62, rx - 30, cl.y + bob + 8); circ('#FFFFFF', cl.r * 0.78, rx, cl.y + bob); circ('#FFFFFF', cl.r * 0.6, rx + 34, cl.y + bob + 10);
    c.globalAlpha = 1;
    if (cl.done) { text('✔', rx, cl.y + bob + 8, '#2E7D32', 26, 'center'); continue; }
    circS('#4FC3F7', cl.r + 8, rx, cl.y + bob, 2.4);
    // anneau de progression : 3 s à tenir
    const pr = Math.min(1, cl.hold / 3);
    if (pr > 0) { c.beginPath(); c.arc(rx, cl.y + bob, cl.r + 14, -Math.PI / 2, -Math.PI / 2 + pr * Math.PI * 2); c.strokeStyle = '#00E676'; c.lineWidth = 6; c.stroke(); }
    text(pr > 0 ? `${Math.max(0, 3 - cl.hold).toFixed(1)} s` : '☁️ 3 s', rx, cl.y + bob - 6, '#01579B', 16, 'center');
  }
}

function drawSteams(level, camX, viewW) {
  for (const st of level.steams) {
    const rx = st.x - camX; if (rx < -140 || rx > viewW + 140) continue;
    if (st.kind === 'laser') {
      const on = st.phase === 'burst'; const warn = st.phase === 'warn';
      const bx = rx + st.w / 2;
      fillRR('#546E7A', bx - 9, GROUND_Y_REF - 10, 18, 10, 3); fillRR('#546E7A', bx - 9, GROUND_Y_REF - st.h - 6, 18, 10, 3);
      circ(on ? '#FF1744' : warn ? '#FFB300' : '#7F0000', 4, bx, GROUND_Y_REF - 5); circ(on ? '#FF1744' : warn ? '#FFB300' : '#7F0000', 4, bx, GROUND_Y_REF - st.h - 1);
      if (on) { glow(bx, GROUND_Y_REF - st.h / 2, 60, '#FF1744', 0.4); fillR('rgba(255,23,68,0.5)', bx - 7, GROUND_Y_REF - st.h, 14, st.h - 6); fillR('#FFFFFF', bx - 2, GROUND_Y_REF - st.h, 4, st.h - 6); }
      else if (warn) { c.globalAlpha = Math.sin(performance.now() / 50) > 0 ? 0.7 : 0.2; fillR('#FFB300', bx - 1.5, GROUND_Y_REF - st.h, 3, st.h - 6); c.globalAlpha = 1; }
      else { c.globalAlpha = 0.18; fillR('#FF5252', bx - 1, GROUND_Y_REF - st.h, 2, st.h - 6); c.globalAlpha = 1; }
      continue;
    }
    if (st.kind === 'alarm') {
      const hot = st.phase === 'burst'; const warn = st.phase === 'warn';
      fillRR('#CFD8DC', rx + st.w / 2 - 16, GROUND_Y_REF - 12, 32, 12, 4); strokeRR('#546E7A', rx + st.w / 2 - 16, GROUND_Y_REF - 12, 32, 12, 4, 1.8);
      circ(hot ? '#FF1744' : warn ? '#FFB300' : '#B71C1C', 7, rx + st.w / 2, GROUND_Y_REF - 16);
      if (hot) {
        glow(rx + st.w / 2, GROUND_Y_REF - 20, 70, '#FF1744', 0.5);
        c.globalAlpha = 0.55; fillR('#FF5252', rx, GROUND_Y_REF - st.h, st.w, st.h); c.globalAlpha = 1;
        for (let k = 0; k < 3; k++) line('#FFFFFF', rx + 10 + k * 40, GROUND_Y_REF - 6, rx + 24 + k * 40, GROUND_Y_REF - st.h + 6, 3);
        text('⚡', rx + st.w / 2, GROUND_Y_REF - st.h - 6, '#FFEB3B', 18, 'center');
      } else if (warn) text('!', rx + st.w / 2, GROUND_Y_REF - 34, '#FFB300', 18, 'center');
      continue;
    }
    fillRR('#90A4AE', rx - 2, GROUND_Y_REF - 8, st.w + 4, 8, 3); strokeRR('#455A64', rx - 2, GROUND_Y_REF - 8, st.w + 4, 8, 3, 1.6);
    fillR('#37474F', rx + 8, GROUND_Y_REF - 10, st.w - 16, 3);
    if (st.phase === 'warn') {
      const blink = Math.sin(performance.now() / 55) > 0;
      polyFill(blink ? '#FF5252' : '#FFB300', [[rx + st.w / 2, GROUND_Y_REF - 34], [rx + st.w / 2 + 11, GROUND_Y_REF - 14], [rx + st.w / 2 - 11, GROUND_Y_REF - 14]]);
      text('!', rx + st.w / 2, GROUND_Y_REF - 28, '#FFFFFF', 12, 'center');
    } else if (st.phase === 'burst') {
      c.globalAlpha = 0.85;
      polyFill('#F5FBFF', [[rx + 2, GROUND_Y_REF - 8], [rx - 6, GROUND_Y_REF - st.h * 0.5], [rx + 6, GROUND_Y_REF - st.h], [rx + st.w - 6, GROUND_Y_REF - st.h], [rx + st.w + 6, GROUND_Y_REF - st.h * 0.5], [rx + st.w - 2, GROUND_Y_REF - 8]]);
      c.globalAlpha = 0.6; fillR('#B3E5FC', rx + 14, GROUND_Y_REF - st.h + 10, st.w - 28, st.h - 18); c.globalAlpha = 1;
    }
  }
}

function drawTowelSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 8 : 0; const top = sp.y + sq; const gy = GROUND_Y_REF;
  fillRR('#78909C', rx + 2, gy - 6, 36, 6, 3);
  for (let k = 0; k < 3; k++) line('#B0BEC5', rx + 8, top + 8 + k * ((gy - 8 - top) / 3), rx + 32, top + 8 + (k + 0.5) * ((gy - 8 - top) / 3), 3);
  fillRR('#F8BBD0', rx - 2, top - 6, 44, 10, 4); strokeRR('#AD1457', rx - 2, top - 6, 44, 10, 4, 1.6);
  fillRR('#B3E5FC', rx + 1, top - 14, 38, 9, 4); strokeRR('#0277BD', rx + 1, top - 14, 38, 9, 4, 1.6);
}

function drawPolishSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 7 : 0; const gy = GROUND_Y_REF;
  fillRR('#E91E63', rx + 2, gy - 34 + sq, 36, 34 - sq, 8); strokeRR('#880E4F', rx + 2, gy - 34 + sq, 36, 34 - sq, 8, 2);
  fillR('#F8BBD0', rx + 8, gy - 28 + sq, 6, 18 - sq);
  fillRR('#37474F', rx + 12, gy - 50 + sq, 16, 18, 3); strokeRR('#102027', rx + 12, gy - 50 + sq, 16, 18, 3, 1.6);
  text('💅', rx + 20, gy - 14 + sq, '#FFFFFF', 14, 'center');
}

function drawOilBottle(rx, by, t) {
  glow(rx, by - 20, 34, '#FFD54F', 0.35);
  fillRR('#FFB300', rx - 11, by - 32, 22, 32, 7); strokeRR('#8A5A00', rx - 11, by - 32, 22, 32, 7, 2);
  fillRR('#6D4C41', rx - 5, by - 42, 10, 11, 2);
  fillR('#FFF3B0', rx - 7, by - 22, 14, 10);
  circ('#FFE082', 3, rx + Math.sin(t * 3) * 3, by - 48);
}

function drawHotStone(car, camX) {
  const rx = car.x - camX; const cy = car.y + car.height / 2; const cx = rx + car.width / 2; const r = car.width / 2 - 1;
  const t = performance.now() / 1000;
  glow(cx, cy, r * 3, '#FF5722', 0.6);
  c.save(); c.translate(cx, cy); c.rotate(-car.wheel * 0.5);
  polyFill('#8D3B1F', [[-r, 2], [-r * 0.7, -r * 0.8], [0, -r], [r * 0.8, -r * 0.6], [r, 4], [r * 0.5, r], [-r * 0.6, r * 0.9]]);
  polyStroke('#263238', [[-r, 2], [-r * 0.7, -r * 0.8], [0, -r], [r * 0.8, -r * 0.6], [r, 4], [r * 0.5, r], [-r * 0.6, r * 0.9]], 2);
  line('#FFEB3B', -r * 0.4, -r * 0.2, r * 0.3, r * 0.3, 2.4); line('#FFAB00', r * 0.1, -r * 0.6, r * 0.5, -r * 0.1, 2);
  c.restore();
  for (let k = 0; k < 4; k++) { c.globalAlpha = 0.6; circ('#FFFFFF', 4 + k, cx + Math.sin(t * 3 + k * 2) * 4, cy - r - 4 - ((t * 24 + k * 10) % 18)); }
  c.globalAlpha = 1;
}

function drawBathrobe(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const step = Math.sin(t * 5 + en.id) * 3;
  line('#FFCCBC', rx + 13, ry + h - 8, rx + 13 + step, ry + h, 3.4); line('#FFCCBC', rx + w - 13, ry + h - 8, rx + w - 13 - step, ry + h, 3.4);
  fillRR('#F8BBD0', rx + 5, ry + 14, w - 10, h - 20, 8); strokeRR('#AD1457', rx + 5, ry + 14, w - 10, h - 20, 8, 2);
  line('#AD1457', rx + w / 2, ry + 15, rx + w / 2 + 3, ry + h - 8, 1.6); fillR('#EC407A', rx + 7, ry + 28, w - 14, 3);
  line('#F8BBD0', rx + w - 7, ry + 22, rx + w + 10, ry + 22 + Math.sin(t * 3) * 2, 5); // bras tendus : somnambule
  circ('#FFCCBC', 9, rx + w / 2 + 2, ry + 9); fillRR('#FFFFFF', rx + w / 2 - 8, ry - 3, 20, 8, 4); strokeRR('#90A4AE', rx + w / 2 - 8, ry - 3, 20, 8, 4, 1.4); // serviette sur la tête
  circ('#9CCC65', 3.6, rx + w / 2 - 1, ry + 9); circ('#9CCC65', 3.6, rx + w / 2 + 7, ry + 9); circS('#558B2F', 3.6, rx + w / 2 - 1, ry + 9, 1.2); circS('#558B2F', 3.6, rx + w / 2 + 7, ry + 9, 1.2); // concombres
  text('z', rx + 4, ry - 2 - ((t * 18) % 10), '#FFFFFF', 11);
  c.restore();
}

function drawClayMask(en, camX) {
  // Masque d'argile : blob vert sans pattes, serviette-turban sur la tête, rondelles de concombre sur les yeux
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const sq = Math.sin(t * 8 + en.id) * 1.6;
  if (en.isSquished) { oval('#7CB342', rx - 4, ry + h - 8, w + 8, 8); ovalS('#33691E', rx - 4, ry + h - 8, w + 8, 8, 2); return; }
  oval('#7CB342', rx, ry + 10 - sq, w, h - 10 + sq); ovalS('#33691E', rx, ry + 10 - sq, w, h - 10 + sq, 2);
  oval('#9CCC65', rx + 6, ry + 16 - sq, w - 12, 7);
  fillRR('#FFFFFF', rx + 3, ry + 2 - sq, w - 6, 13, 6); strokeRR('#B0BEC5', rx + 3, ry + 2 - sq, w - 6, 13, 6, 1.8);
  line('#CFD8DC', rx + 8, ry + 9 - sq, rx + w - 8, ry + 9 - sq, 1.6);
  circ('#A5D6A7', 5.6, rx + w * 0.3, ry + 24); circS('#2E7D32', 5.6, rx + w * 0.3, ry + 24, 1.6); circ('#C8E6C9', 2.4, rx + w * 0.3, ry + 24);
  circ('#A5D6A7', 5.6, rx + w * 0.7, ry + 24); circS('#2E7D32', 5.6, rx + w * 0.7, ry + 24, 1.6); circ('#C8E6C9', 2.4, rx + w * 0.7, ry + 24);
  line('#33691E', rx + w * 0.34, ry + 34, rx + w * 0.66, ry + 34, 2.4);
}

function drawEsthet(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const run = Math.sin(t * 14 + en.id) * 5;
  line('#455A64', rx + 14, ry + h - 10, rx + 14 + run, ry + h, 3.4); line('#455A64', rx + w - 14, ry + h - 10, rx + w - 14 - run, ry + h, 3.4);
  fillRR('#FFFFFF', rx + 6, ry + 14, w - 12, h - 22, 7); strokeRR('#26A69A', rx + 6, ry + 14, w - 12, h - 22, 7, 2);
  fillR('#26A69A', rx + 10, ry + 22, w - 20, 3);
  line('#FFCCBC', rx + w - 8, ry + 22, rx + w + 6, ry + 18 + Math.sin(t * 14) * 3, 3.2);
  line('#CFD8DC', rx + w + 6, ry + 18 + Math.sin(t * 14) * 3, rx + w + 14, ry + 12, 2); // lime à ongles
  circ('#FFCCBC', 8, rx + w / 2 + 2, ry + 9); polyFill('#26A69A', [[rx + w / 2 - 7, ry + 5], [rx + w / 2 + 11, ry + 5], [rx + w / 2 + 6, ry - 3], [rx + w / 2 - 2, ry - 3]]);
  circ('#1B1B1B', 1.6, rx + w / 2 + 6, ry + 9); line('#C62828', rx + w / 2 + 3, ry + 13, rx + w / 2 + 8, ry + 13, 1.6);
  text('!', rx + 2, ry - 2, '#FF5252', 14);
  c.restore();
}

function drawSteamCloudEnemy(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = performance.now() / 1000;
  const puff = Math.sin(t * 2 + en.id) * 2;
  c.globalAlpha = 0.92;
  circ('#FFFFFF', 12, rx + 12, ry + 14 + puff); circ('#FFFFFF', 15, rx + 28, ry + 12 - puff); circ('#F1F8FF', 11, rx + 42, ry + 16 + puff);
  c.globalAlpha = 1;
  circS('#B0BEC5', 15, rx + 28, ry + 12 - puff, 1.6);
  circ('#1B1B1B', 2.2, rx + 22, ry + 12); circ('#1B1B1B', 2.2, rx + 34, ry + 12);
  line('#37474F', rx + 19, ry + 7, rx + 25, ry + 9, 1.8); line('#37474F', rx + 37, ry + 7, rx + 31, ry + 9, 1.8);
}

function drawMasseuse(boss, rx, ry, w, h) {
  const t = performance.now() / 1000; const st = boss.state;
  const fall = st === 'FALL'; const slide = st === 'SLIDE'; const th = st === 'THROW';
  c.save();
  if (fall) { c.translate(rx + w / 2, ry + h); c.rotate(0.22); c.translate(-(rx + w / 2), -(ry + h)); }
  if (slide) { c.translate(rx + w / 2, ry + h); c.rotate(-0.18); c.translate(-(rx + w / 2), -(ry + h)); }
  const sw = (st === 'WALK') ? Math.sin(t * 9) * 5 : 0;
  line('#455A64', rx + 24, ry + h - 22, rx + 24 + sw, ry + h, 5); line('#455A64', rx + w - 24, ry + h - 22, rx + w - 24 - sw, ry + h, 5);
  fillRR('#FFFFFF', rx + 8, ry + 34, w - 16, h - 52, 14); strokeRR('#26A69A', rx + 8, ry + 34, w - 16, h - 52, 14, 3);
  fillR('#26A69A', rx + 14, ry + 56, w - 28, 5);
  fillRR('#F8BBD0', rx + w - 18, ry + 36, 12, 34, 5); strokeRR('#AD1457', rx + w - 18, ry + 36, 12, 34, 5, 1.6); // serviette sur l'épaule
  // bras gauche : tient une bouteille d'huile quand elle lance
  const ax = rx + 4; const ay = ry + (th ? 28 : 54 + Math.sin(t * 4) * 3);
  line('#FFCCBC', rx + 12, ry + 44, ax, ay, 7);
  fillRR('#FFB300', ax - 6, ay - 14, 12, 18, 4); strokeRR('#8A5A00', ax - 6, ay - 14, 12, 18, 4, 1.6);
  line('#FFCCBC', rx + w - 12, ry + 44, rx + w + 2, ry + 58, 7);
  circ('#FFCCBC', 17, rx + w / 2, ry + 20); circS('#D7A98C', 17, rx + w / 2, ry + 20, 1.6);
  circ('#6D4C41', 11, rx + w / 2 + 2, ry + 0); circ('#6D4C41', 6, rx + w / 2 + 2, ry - 10); // chignon
  fillR('#26A69A', rx + w / 2 - 17, ry + 9, 34, 5); // bandeau
  if (fall) { text('x', rx + w / 2 - 6, ry + 26, '#1B1B1B', 12, 'center'); text('x', rx + w / 2 + 8, ry + 26, '#1B1B1B', 12, 'center'); }
  else { circ('#1B1B1B', 2.4, rx + w / 2 - 6, ry + 21); circ('#1B1B1B', 2.4, rx + w / 2 + 7, ry + 21); line('#C62828', rx + w / 2 - 4, ry + 29, rx + w / 2 + 7, ry + 29, 2); }
  if (slide) for (let k = 0; k < 3; k++) { c.globalAlpha = 0.6; oval('#FFD54F', rx + w - 4 + k * 18, ry + h - 6, 22, 6); } 
  c.globalAlpha = 1;
  c.restore();
}


// ================================================================ monde 12 : l'hôpital
function drawHospDecor(x, y, type) {
  if (type === BgType.HOSP_BED) {
    fillR('#90A4AE', x, y - 28, 6, 28); fillR('#90A4AE', x + 84, y - 28, 6, 28); fillR('#90A4AE', x, y - 38, 6, 14);
    fillRR('#FFFFFF', x + 4, y - 26, 82, 12, 4); strokeRR('#90A4AE', x + 4, y - 26, 82, 12, 4, 1.6);
    fillRR('#80DEEA', x + 28, y - 30, 58, 10, 4); circ('#90A4AE', 4, x + 8, y); circ('#90A4AE', 4, x + 82, y);
  } else if (type === BgType.HOSP_DRIP) {
    line('#90A4AE', x + 14, y, x + 14, y - 100, 3); line('#90A4AE', x + 2, y - 100, x + 26, y - 100, 3);
    fillRR('#E1F5FE', x + 6, y - 98, 16, 26, 4); strokeRR('#4FC3F7', x + 6, y - 98, 16, 26, 4, 1.6); fillR('#4FC3F7', x + 8, y - 86, 12, 12);
    line('#B3E5FC', x + 14, y - 72, x + 30, y - 40, 1.6);
    circ('#90A4AE', 5, x + 14, y - 2);
  } else {
    fillRR('#FFFFFF', x, y - 40, 62, 56, 8); strokeRR('#90A4AE', x, y - 40, 62, 56, 8, 2);
    fillR('#E53935', x + 24, y - 32, 14, 40); fillR('#E53935', x + 11, y - 19, 40, 14);
  }
}

function drawPatients(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const pt of level.patients) {
    const rx = pt.x - camX; if (rx < -120 || rx > viewW + 120) continue;
    const sq = pt.squash > 0 ? 5 : 0; const gy = GROUND_Y_REF;
    fillR('#90A4AE', rx, gy - 34, 5, 34); fillR('#90A4AE', rx + pt.w - 5, gy - 28, 5, 28);
    fillRR('#FFFFFF', rx + 2, gy - 26 + sq, pt.w - 4, 14 - sq, 5); strokeRR('#90A4AE', rx + 2, gy - 26 + sq, pt.w - 4, 14 - sq, 5, 1.8);
    circ('#90A4AE', 4, rx + 8, gy - 2); circ('#90A4AE', 4, rx + pt.w - 8, gy - 2);
    // le patient : pâle et malade, puis rose et content
    const col = pt.done ? '#FFCCBC' : '#C5E1A5';
    fillRR(pt.done ? '#80DEEA' : '#B0BEC5', rx + 22, gy - 38 + sq, pt.w - 30, 16, 7); strokeRR('#546E7A', rx + 22, gy - 38 + sq, pt.w - 30, 16, 7, 1.6);
    circ(col, 10, rx + 16, gy - 34 + sq); circS('#8D6E63', 10, rx + 16, gy - 34 + sq, 1.6);
    if (pt.done) { circ('#1B1B1B', 1.6, rx + 13, gy - 36 + sq); circ('#1B1B1B', 1.6, rx + 19, gy - 36 + sq); line('#C62828', rx + 12, gy - 30 + sq, rx + 20, gy - 30 + sq, 1.6); fillR('#FFFFFF', rx + 8, gy - 46 + sq, 16, 6); }
    else {
      line('#1B1B1B', rx + 11, gy - 36 + sq, rx + 15, gy - 35 + sq, 1.6); line('#1B1B1B', rx + 17, gy - 35 + sq, rx + 21, gy - 36 + sq, 1.6);
      line('#C62828', rx + 12, gy - 29 + sq, rx + 20, gy - 31 + sq, 1.6);
      fillR('#FFFFFF', rx + 8, gy - 46 + sq, 16, 6); fillR('#E53935', rx + 15, gy - 46 + sq, 2, 6);
      text('🌡️', rx + pt.w / 2 + 6, gy - 56 - Math.sin(t * 3 + pt.id) * 2, '#FFFFFF', 14, 'center');
      text('SAUTE !', rx + pt.w / 2, gy - 72, '#00838F', 13, 'center');
    }
  }
}

function drawBedSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 8 : 0; const top = sp.y + sq; const gy = GROUND_Y_REF;
  fillRR('#78909C', rx + 2, gy - 6, 36, 6, 3);
  for (let k = 0; k < 3; k++) line('#B0BEC5', rx + 8, top + 8 + k * ((gy - 8 - top) / 3), rx + 32, top + 8 + (k + 0.5) * ((gy - 8 - top) / 3), 3);
  fillRR('#FFFFFF', rx - 4, top - 6, 48, 12, 5); strokeRR('#546E7A', rx - 4, top - 6, 48, 12, 5, 1.8);
  fillRR('#80DEEA', rx + 12, top - 9, 30, 8, 4);
}

function drawDefibSpring(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 6 : 0; const gy = GROUND_Y_REF;
  fillRR('#E53935', rx - 2, gy - 30 + sq, 44, 30 - sq, 6); strokeRR('#7F0000', rx - 2, gy - 30 + sq, 44, 30 - sq, 6, 2);
  fillR('#FFFFFF', rx + 15, gy - 26 + sq, 10, 20 - sq); fillR('#FFFFFF', rx + 10, gy - 21 + sq, 20, 10 - sq * 0.5);
  circ('#FFEB3B', 5, rx + 6, gy - 34 + sq); circ('#FFEB3B', 5, rx + 34, gy - 34 + sq);
  text('⚡', rx + 20, gy - 42 + sq, '#FFEB3B', 16, 'center');
}

function drawGurney(car, camX) {
  const rx = car.x - camX; const ry = car.y; const w = car.width; const h = car.height;
  oval('rgba(0,0,0,0.2)', rx + 4, ry + h - 3, w - 8, 6);
  fillRR('#ECEFF1', rx, ry + 6, w, 12, 5); strokeRR('#546E7A', rx, ry + 6, w, 12, 5, 2);
  fillRR('#80DEEA', rx + 18, ry + 1, w - 20, 10, 5); strokeRR('#00838F', rx + 18, ry + 1, w - 20, 10, 5, 1.6);
  circ('#FFCCBC', 7, rx + 10, ry + 6); // la tête du patient, qui regarde, effaré
  line('#546E7A', rx + 18, ry + 18, rx + 18, ry + h - 4, 2.4); line('#546E7A', rx + w - 18, ry + 18, rx + w - 18, ry + h - 4, 2.4);
  for (const wx of [rx + 18, rx + w - 18]) { circ('#37474F', 6, wx, ry + h - 4); circ('#B0BEC5', 2, wx, ry + h - 4); }
  line('#546E7A', rx + w, ry + 8, rx + w + 8, ry - 2, 2.4);
}

function drawNurse(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const run = Math.sin(t * 16 + en.id) * 6;
  line('#FFFFFF', rx + 14, ry + h - 10, rx + 14 + run, ry + h, 3.4); line('#FFFFFF', rx + w - 14, ry + h - 10, rx + w - 14 - run, ry + h, 3.4);
  polyFill('#F8BBD0', [[rx + 8, ry + 14], [rx + w - 8, ry + 14], [rx + w - 4, ry + h - 8], [rx + 4, ry + h - 8]]); polyStroke('#AD1457', [[rx + 8, ry + 14], [rx + w - 8, ry + 14], [rx + w - 4, ry + h - 8], [rx + 4, ry + h - 8]], 2);
  line('#FFCCBC', rx + w - 8, ry + 22, rx + w + 8, ry + 20 + Math.sin(t * 16) * 3, 3.2);
  fillRR('#FFFFFF', rx + w + 4, ry + 12 + Math.sin(t * 16) * 3, 12, 14, 2); fillR('#E53935', rx + w + 9, ry + 14 + Math.sin(t * 16) * 3, 2, 10); // seringue brandie
  circ('#FFCCBC', 8, rx + w / 2 + 2, ry + 9); fillRR('#FFFFFF', rx + w / 2 - 7, ry - 3, 18, 7, 3); strokeRR('#90A4AE', rx + w / 2 - 7, ry - 3, 18, 7, 3, 1.2); fillR('#E53935', rx + w / 2 + 1, ry - 2, 2, 5);
  circ('#1B1B1B', 1.6, rx + w / 2 + 6, ry + 9); line('#C62828', rx + w / 2 + 2, ry + 14, rx + w / 2 + 8, ry + 14, 1.6);
  text('!', rx + 2, ry - 2, '#FF5252', 14);
  c.restore();
}

function drawMadDoc(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  fillRR('#FFFFFF', rx + 3, ry + 12, w - 6, h - 12, 7); strokeRR('#546E7A', rx + 3, ry + 12, w - 6, h - 12, 7, 2);
  fillR('#80DEEA', rx + w / 2 - 3, ry + 14, 6, h - 14);
  circ('#FFCCBC', 9, rx + w / 2, ry + 7); // cheveux en pétard
  for (let k = -2; k <= 2; k++) line('#ECEFF1', rx + w / 2 + k * 3, ry - 1, rx + w / 2 + k * 5, ry - 9 + Math.sin(t * 10 + k) * 2, 2);
  circ('#FFFFFF', 3.4, rx + w / 2 - 3, ry + 6); circ('#FFFFFF', 3.4, rx + w / 2 + 5, ry + 6); circ('#1B1B1B', 1.2, rx + w / 2 - 3 + Math.sin(t * 8), ry + 6); circ('#1B1B1B', 1.2, rx + w / 2 + 5 + Math.cos(t * 8), ry + 6);
  circS('#546E7A', 3.4, rx + w / 2 - 3, ry + 6, 1); circS('#546E7A', 3.4, rx + w / 2 + 5, ry + 6, 1);
  line('#C62828', rx + w / 2 - 3, ry + 12, rx + w / 2 + 5, ry + 12, 1.8);
  fillR('#CFD8DC', rx + w - 4, ry + 18, 14, 3); fillR('#E53935', rx + w - 4, ry + 17, 4, 5); // grosse seringue
  c.restore();
}

function drawMicrobe(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = performance.now() / 1000;
  const cx = rx + 22; const cy = ry + 16 + Math.sin(t * 3 + en.id) * 3;
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + t; line('#558B2F', cx + Math.cos(a) * 12, cy + Math.sin(a) * 12, cx + Math.cos(a) * 19, cy + Math.sin(a) * 19, 3); circ('#9CCC65', 3, cx + Math.cos(a) * 20, cy + Math.sin(a) * 20); }
  circ('#8BC34A', 14, cx, cy); circS('#33691E', 14, cx, cy, 2);
  circ('#FFFFFF', 3.6, cx - 5, cy - 2); circ('#FFFFFF', 3.6, cx + 5, cy - 2); circ('#1B1B1B', 1.6, cx - 5, cy - 2); circ('#1B1B1B', 1.6, cx + 5, cy - 2);
  line('#33691E', cx - 6, cy + 6, cx + 6, cy + 6, 2);
}

function drawSurgeon(boss, rx, ry, w, h) {
  const t = performance.now() / 1000; const st = boss.state;
  const crash = st === 'CRASH'; const dash = st === 'DASH'; const wind = st === 'WINDUP'; const th = st === 'THROW';
  c.save();
  if (crash) { c.translate(rx + w / 2, ry + h); c.rotate(0.25); c.translate(-(rx + w / 2), -(ry + h)); }
  if (dash) { c.translate(rx + w / 2, ry + h); c.rotate(-0.22); c.translate(-(rx + w / 2), -(ry + h)); }
  const sw = (st === 'WALK') ? Math.sin(t * 9) * 5 : dash ? Math.sin(t * 30) * 8 : 0;
  line('#00838F', rx + 24, ry + h - 22, rx + 24 + sw, ry + h, 5); line('#00838F', rx + w - 24, ry + h - 22, rx + w - 24 - sw, ry + h, 5);
  fillRR('#26C6DA', rx + 8, ry + 34, w - 16, h - 52, 12); strokeRR('#006064', rx + 8, ry + 34, w - 16, h - 52, 12, 3);
  fillR('#B2EBF2', rx + 14, ry + 56, w - 28, 4);
  fillRR('#C62828', rx + 12, ry + 44, 14, 24, 4); // tablier éclaboussé
  circ('#C62828', 3, rx + 40, ry + 50); circ('#C62828', 2.4, rx + 50, ry + 62);
  // bras : scalpel levé quand il lance
  const ax = rx + 2; const ay = ry + (th ? 24 : 56 + Math.sin(t * 4) * 3);
  line('#FFCCBC', rx + 12, ry + 44, ax, ay, 7);
  fillR('#ECEFF1', ax - 3, ay - 22, 6, 22); polyFill('#CFD8DC', [[ax - 3, ay - 22], [ax + 3, ay - 22], [ax, ay - 32]]);
  line('#FFCCBC', rx + w - 12, ry + 44, rx + w + 2, ry + 58, 7);
  circ('#FFCCBC', 16, rx + w / 2, ry + 20); circS('#D7A98C', 16, rx + w / 2, ry + 20, 1.6);
  fillRR('#26C6DA', rx + w / 2 - 17, ry - 4, 34, 14, 7); strokeRR('#006064', rx + w / 2 - 17, ry - 4, 34, 14, 7, 2); // calot
  const mk = wind ? (Math.sin(t * 30) > 0 ? '#FF5252' : '#FFFFFF') : '#B2EBF2';
  fillRR(mk, rx + w / 2 - 14, ry + 22, 28, 12, 5); strokeRR('#006064', rx + w / 2 - 14, ry + 22, 28, 12, 5, 1.6); // masque
  if (crash) { text('x', rx + w / 2 - 6, ry + 20, '#1B1B1B', 12, 'center'); text('x', rx + w / 2 + 8, ry + 20, '#1B1B1B', 12, 'center'); }
  else { circ('#FFFFFF', 4.4, rx + w / 2 - 6, ry + 17); circ('#FFFFFF', 4.4, rx + w / 2 + 7, ry + 17); circ('#1B1B1B', 1.8, rx + w / 2 - 6 + Math.sin(t * 9), ry + 17); circ('#1B1B1B', 1.8, rx + w / 2 + 7 + Math.cos(t * 9), ry + 17); }
  c.restore();
}


// ================================================================ monde 11 : le parc à balles
function drawPlayDecor(x, y, type) {
  if (type === BgType.PLAY_SLIDE) {
    fillR('#42A5F5', x, y - 100, 8, 100); fillR('#42A5F5', x + 34, y - 100, 8, 100); fillR('#FFEE58', x - 4, y - 104, 50, 8);
    for (let k = 1; k < 5; k++) line('#1E88E5', x + 4, y - 100 + k * 20, x + 38, y - 100 + k * 20, 3);
    polyFill('#EF5350', [[x + 42, y - 100], [x + 110, y], [x + 80, y], [x + 42, y - 76]]); polyStroke('#B71C1C', [[x + 42, y - 100], [x + 110, y], [x + 80, y], [x + 42, y - 76]], 2);
  } else if (type === BgType.PLAY_FRAME) {
    const cols = ['#EF5350', '#FFEE58', '#42A5F5', '#66BB6A'];
    for (let k = 0; k < 3; k++) for (let j = 0; j <= k; j++) { fillRR(cols[(k + j) % 4], x + j * 36 - k * 18 + 36, y - 34 - k * 34, 32, 32, 6); strokeRR('rgba(0,0,0,0.3)', x + j * 36 - k * 18 + 36, y - 34 - k * 34, 32, 32, 6, 2); }
  } else {
    const cols = ['#EF5350', '#42A5F5', '#FFEE58', '#66BB6A', '#AB47BC'];
    fillRR('#7E57C2', x, y - 26, 110, 26, 5); strokeRR('#4527A0', x, y - 26, 110, 26, 5, 2);
    for (let k = 0; k < 11; k++) { circ(cols[k % 5], 6, x + 8 + k * 9, y - 28 - (k % 2) * 4); circS('rgba(0,0,0,0.25)', 6, x + 8 + k * 9, y - 28 - (k % 2) * 4, 1); }
  }
}

function drawSlides(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const sl of level.slides) {
    const x0 = sl.from * TILE_SIZE - camX; const x1 = (sl.to + 1) * TILE_SIZE - camX;
    if (x1 < -20 || x0 > viewW + 20) continue;
    fillR('#FF7043', x0, GROUND_Y_REF - 5, x1 - x0, 5); fillR('#FFAB91', x0, GROUND_Y_REF - 5, x1 - x0, 2);
    for (let k = 0; k < Math.floor((x1 - x0) / 36); k++) {
      const cx = x0 + 10 + ((k * 36 + t * 120) % (x1 - x0 - 20));
      polyFill('#FFEB3B', [[cx, GROUND_Y_REF - 4], [cx + 9, GROUND_Y_REF - 4], [cx + 15, GROUND_Y_REF - 14], [cx + 6, GROUND_Y_REF - 14]]);
    }
    text('TOBOGGAN ➜', x0 + 4, GROUND_Y_REF - 24, '#E64A19', 12);
  }
}

function drawTramp(sp, camX) {
  const rx = sp.x - camX; const sq = sp.squash > 0 ? 8 : 0; const top = sp.y + sq; const gy = GROUND_Y_REF;
  fillRR('#455A64', rx - 2, gy - 6, 44, 6, 3);
  line('#90A4AE', rx + 2, top + 8, rx + 2, gy - 6, 3); line('#90A4AE', rx + 38, top + 8, rx + 38, gy - 6, 3);
  fillRR(sp.counted ? '#9E9E9E' : '#42A5F5', rx - 6, top - 4, 52, 10, 5); strokeRR('#0D47A1', rx - 6, top - 4, 52, 10, 5, 1.8);
  fillRR(sp.counted ? '#BDBDBD' : '#FFEE58', rx - 6, top - 2, 52, 4, 2);
  text(sp.counted ? '✔' : '⭐', rx + 20, top - 12, '#FFFFFF', 14, 'center');
}

function drawLogCar(car, camX) {
  const rx = car.x - camX; const ry = car.y; const w = car.width; const h = car.height;
  fillRR('#8D6E63', rx, ry + 2, w, h - 2, 10); strokeRR('#4E342E', rx, ry + 2, w, h - 2, 10, 2.4);
  for (let i = 0; i < 3; i++) line('#6D4C41', rx + 10, ry + 9 + i * 7, rx + w - 10, ry + 9 + i * 7, 1.6);
  oval('#D7B98E', rx + w - 12, ry + 4, 14, h - 6); ovalS('#4E342E', rx + w - 12, ry + 4, 14, h - 6, 2);
  circS('#8D6E63', 3, rx + w - 5, ry + h / 2 + 1, 1.4);
}

function drawBigBall(car, camX) {
  const cx = car.x - camX + car.width / 2; const cy = car.y + car.height / 2; const r = car.width / 2;
  oval('rgba(0,0,0,0.2)', cx - r + 4, car.y + car.height - 4, car.width - 8, 6);
  c.save(); c.translate(cx, cy); c.rotate(-car.wheel * 0.4);
  circ('#FFFFFF', r, 0, 0);
  const cols = ['#EF5350', '#42A5F5', '#FFEE58', '#66BB6A'];
  for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r, k * Math.PI / 2, k * Math.PI / 2 + Math.PI / 4); c.closePath(); c.fillStyle = cols[k]; c.fill(); }
  circS('#37474F', r, 0, 0, 2.2); circ('#FFFFFF', 4, 0, 0);
  c.restore();
}

function drawKidRun(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const run = Math.sin(t * 16 + en.id) * 6;
  line('#1565C0', rx + 14, ry + h - 10, rx + 14 + run, ry + h, 3.6); line('#1565C0', rx + w - 14, ry + h - 10, rx + w - 14 - run, ry + h, 3.6);
  fillRR('#FF7043', rx + 7, ry + 14, w - 14, h - 24, 7); strokeRR('#BF360C', rx + 7, ry + 14, w - 14, h - 24, 7, 2);
  line('#FFCCBC', rx + w - 8, ry + 20, rx + w + 8, ry + 10 + Math.sin(t * 16) * 4, 3.4); line('#FFCCBC', rx + 8, ry + 20, rx - 6, ry + 12 - Math.sin(t * 16) * 4, 3.4); // bras en l'air
  circ('#FFCCBC', 9, rx + w / 2 + 2, ry + 8); polyFill('#FFEB3B', [[rx + w / 2 - 6, ry + 1], [rx + w / 2 + 10, ry + 1], [rx + w / 2 + 2, ry - 8]]);
  circ('#1B1B1B', 1.7, rx + w / 2 + 6, ry + 8); circ('#C62828', 3, rx + w / 2 + 4, ry + 13);
  text('!!', rx + 2, ry - 2, '#FF5252', 13);
  c.restore();
}

function drawBallMon(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const cols = ['#EF5350', '#42A5F5', '#AB47BC']; const col = cols[en.id % 3]; const cx = rx + w / 2; const cy = ry + h / 2 + 2;
  const r = Math.max(w, h) / 2;
  oval('rgba(0,0,0,0.18)', rx, ry + h - 3, w, 6);
  circ(col, r, cx, cy); circS('rgba(0,0,0,0.35)', r, cx, cy, 2); circ('rgba(255,255,255,0.6)', r * 0.25, cx - r * 0.4, cy - r * 0.45);
  circ('#FFFFFF', 4, cx - 5, cy - 2); circ('#FFFFFF', 4, cx + 5, cy - 2); circ('#1B1B1B', 1.8, cx - 5 + Math.sin(t * 6), cy - 2); circ('#1B1B1B', 1.8, cx + 5 + Math.sin(t * 6), cy - 2);
  line('#1B1B1B', cx - 6, cy + 6, cx - 2, cy + 9, 1.8); line('#1B1B1B', cx - 2, cy + 9, cx + 2, cy + 6, 1.8); line('#1B1B1B', cx + 2, cy + 6, cx + 6, cy + 9, 1.8);
}

function drawBalloonEnemy(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = performance.now() / 1000;
  const cx = rx + 24; const cy = ry + 14 + Math.sin(t * 2.4 + en.id) * 3;
  line('#90A4AE', cx, cy + 16, cx + Math.sin(t * 3) * 4, cy + 36, 1.6);
  polyFill('#E91E63', [[cx, cy + 14], [cx - 4, cy + 20], [cx + 4, cy + 20]]);
  oval('#FF4081', cx - 17, cy - 18, 34, 36); ovalS('#880E4F', cx - 17, cy - 18, 34, 36, 2); circ('rgba(255,255,255,0.65)', 4, cx - 8, cy - 8);
  circ('#FFFFFF', 3.6, cx - 5, cy - 1); circ('#FFFFFF', 3.6, cx + 5, cy - 1); circ('#1B1B1B', 1.6, cx - 5, cy - 1); circ('#1B1B1B', 1.6, cx + 5, cy - 1);
  line('#1B1B1B', cx - 9, cy - 7, cx - 3, cy - 4, 1.8); line('#1B1B1B', cx + 9, cy - 7, cx + 3, cy - 4, 1.8);
}

function drawClown(boss, rx, ry, w, h) {
  const t = performance.now() / 1000; const st = boss.state;
  const jump = st === 'JUMP'; const dizzy = st === 'DIZZY'; const jug = st === 'JUGGLE';
  c.save();
  if (dizzy) { c.translate(rx + w / 2, ry + h); c.rotate(0.2); c.translate(-(rx + w / 2), -(ry + h)); }
  const sw = st === 'WALK' ? Math.sin(t * 8) * 5 : 0;
  fillRR('#EF5350', rx + 6, ry + h - 18 + (jump ? -6 : 0), 26, 18, 8); fillRR('#42A5F5', rx + w - 32, ry + h - 18 + (jump ? -6 : 0), 26, 18, 8); // gros souliers
  line('#FFEE58', rx + 22, ry + h - 28, rx + 22 + sw, ry + h - 14, 6); line('#66BB6A', rx + w - 22, ry + h - 28, rx + w - 22 - sw, ry + h - 14, 6);
  polyFill('#AB47BC', [[rx + 14, ry + 44], [rx + w - 14, ry + 44], [rx + w - 6, ry + h - 26], [rx + 6, ry + h - 26]]); polyStroke('#4A148C', [[rx + 14, ry + 44], [rx + w - 14, ry + 44], [rx + w - 6, ry + h - 26], [rx + 6, ry + h - 26]], 3);
  for (let k = 0; k < 3; k++) circ(['#FFEE58', '#66BB6A', '#EF5350'][k], 5, rx + 22 + k * 18, ry + 62 + (k % 2) * 8);
  const ay = jug ? ry + 22 + Math.sin(t * 14) * 6 : ry + 62;
  line('#FFFFFF', rx + 12, ry + 50, rx - 2, ay, 7); line('#FFFFFF', rx + w - 12, ry + 50, rx + w + 2, ay, 7);
  if (jug) for (let k = 0; k < 3; k++) circ(['#EF5350', '#42A5F5', '#FFEE58'][k], 8, rx + w / 2 + Math.cos(t * 6 + k * 2.1) * 34, ry - 6 + Math.sin(t * 6 + k * 2.1) * 14);
  circ('#FFFFFF', 22, rx + w / 2, ry + 28); circS('#BDBDBD', 22, rx + w / 2, ry + 28, 2); // visage blanc
  circ('#EF5350', 11, rx + w / 2 - 28, ry + 12); circ('#EF5350', 11, rx + w / 2 + 28, ry + 12); circ('#66BB6A', 10, rx + w / 2 - 24, ry + 4); circ('#66BB6A', 10, rx + w / 2 + 24, ry + 4); // cheveux
  polyFill('#42A5F5', [[rx + w / 2 - 14, ry + 10], [rx + w / 2 + 14, ry + 10], [rx + w / 2, ry - 22]]); polyStroke('#0D47A1', [[rx + w / 2 - 14, ry + 10], [rx + w / 2 + 14, ry + 10], [rx + w / 2, ry - 22]], 2); // chapeau pointu
  circ('#FFEE58', 4, rx + w / 2, ry - 22);
  circ('#EF5350', 6, rx + w / 2, ry + 30); // nez rouge
  if (dizzy) { text('@', rx + w / 2 - 8, ry + 26, '#1B1B1B', 14, 'center'); text('@', rx + w / 2 + 9, ry + 26, '#1B1B1B', 14, 'center'); }
  else { circ('#1B1B1B', 2.6, rx + w / 2 - 9, ry + 24); circ('#1B1B1B', 2.6, rx + w / 2 + 9, ry + 24); }
  line('#C62828', rx + w / 2 - 10, ry + 40, rx + w / 2 + 10, ry + 38, 3);
  c.restore();
}


// ================================================================ monde 14 : le bureau (escape game) et le PDG
function drawOfficeDecor(x, y, type) {
  if (type === BgType.OFF_DESK) {
    fillRR('#8D6E63', x, y - 42, 96, 8, 3); fillR('#6D4C41', x + 6, y - 34, 6, 34); fillR('#6D4C41', x + 84, y - 34, 6, 34);
    fillRR('#37474F', x + 18, y - 76, 38, 30, 4); fillR('#4FC3F7', x + 22, y - 72, 30, 21); fillR('#37474F', x + 34, y - 46, 6, 6);
    fillRR('#FFFFFF', x + 66, y - 52, 14, 10, 2); fillRR('#FFEB3B', x + 62, y - 62, 10, 10, 1);
  } else if (type === BgType.OFF_CLOCK) {
    const t = performance.now() / 1000;
    circ('#FFFFFF', 30, x, y); circS('#37474F', 30, x, y, 4);
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; line('#37474F', x + Math.cos(a) * 24, y + Math.sin(a) * 24, x + Math.cos(a) * 28, y + Math.sin(a) * 28, 2); }
    line('#37474F', x, y, x + Math.cos(t * 0.5) * 16, y + Math.sin(t * 0.5) * 16, 3); line('#C62828', x, y, x + Math.cos(t * 3) * 24, y + Math.sin(t * 3) * 24, 1.6);
  } else {
    fillRR('#546E7A', x, y - 86, 56, 86, 4); strokeRR('#263238', x, y - 86, 56, 86, 4, 3);
    fillRR('#FFC107', x + 18, y - 52, 20, 16, 3); c.beginPath(); c.arc(x + 28, y - 52, 7, Math.PI, 0); c.strokeStyle = '#8A5A00'; c.lineWidth = 3; c.stroke();
    fillR('#263238', x + 62, y - 64, 14, 22); for (let k = 0; k < 6; k++) circ('#4FC3F7', 1.8, x + 66 + (k % 2) * 6, y - 60 + Math.floor(k / 2) * 6);
  }
}

const CLUE_COLS = ['#E53935', '#1E88E5', '#43A047', '#FDD835'];
function drawTowerKeys(level, camX, viewW, engine) {
  const t = performance.now() / 1000;
  for (const k of level.keys) {
    const rx = k.x - camX; if (rx < -60 || rx > viewW + 60) continue;
    const bob = Math.sin(t * 2.6 + k.id) * 4;
    if (k.got || !k.dropped) continue;
    glow(rx, k.y + bob, 36, '#40C4FF', 0.5);
    fillRR('#37474F', rx - 12, k.y - 9 + bob, 24, 18, 3); strokeRR('#80D8FF', rx - 12, k.y - 9 + bob, 24, 18, 3, 2);
    fillR('#B0BEC5', rx + 12, k.y - 5 + bob, 9, 10); fillR('#263238', rx + 15, k.y - 2 + bob, 2, 2); fillR('#263238', rx + 15, k.y + 2 + bob, 2, 2);
    circ('#69F0AE', 2.2, rx - 6, k.y + bob);
  }
  if (engine && engine.floorIdx === 4) { // étage du Concepteur : plus de compteur de clés (il cachait l'écran géant), mais les trois essais
    const tries = engine.bossTry || 0; const x0 = 14; const y0 = 58;
    fillRR('rgba(30,40,50,0.82)', x0, y0, 118, 24, 12); strokeRR('#FFD54F', x0, y0, 118, 24, 12, 1.4);
    text('ESSAI', x0 + 8, y0 + 5, '#FFD54F', 12, 'left');
    for (let i = 0; i < 3; i++) {
      const cxp = x0 + 68 + i * 16; const cyp = y0 + 12;
      if (i < tries) { circ('#455A64', 6, cxp, cyp); line('#B0BEC5', cxp - 3, cyp - 3, cxp + 3, cyp + 3, 1.6); line('#B0BEC5', cxp + 3, cyp - 3, cxp - 3, cyp + 3, 1.6); }
      else if (i === tries) { circ('#FFD54F', 6.5, cxp, cyp); circS('#FFFFFF', 6.5, cxp, cyp, 1.4); }
      else circS('#FFD54F', 5.5, cxp, cyp, 1.6);
    }
    return;
  }
  // compteur de clés
  fillRR('rgba(30,40,50,0.85)', viewW / 2 - 52, 100, 104, 24, 12); strokeRR('#40C4FF', viewW / 2 - 52, 100, 104, 24, 12, 1.6);
  text('🔑 ' + level.keys.filter((k) => k.got).length + ' / ' + level.keys.length, viewW / 2, 105, '#80D8FF', 14, 'center');
}

function drawClues(level, camX, viewW) {
  const t = performance.now() / 1000;
  for (const cl of level.clues) {
    const rx = cl.x - camX; if (rx < -80 || rx > viewW + 80) continue;
    const bob = Math.sin(t * 2.4 + cl.id) * 4;
    const col = CLUE_COLS[cl.idx ?? 0];
    const locked = cl.lock === 'safe';
    if (cl.got) { c.globalAlpha = 0.35; }
    else if (!locked) glow(rx, cl.y + bob, 40, col, 0.4);
    fillRR(locked ? '#90A4AE' : '#FFFDE7', rx - 20, cl.y - 20 + bob, 40, 40, 4); strokeRR(col, rx - 20, cl.y - 20 + bob, 40, 40, 4, 3.4);
    text(locked ? '🔒' : cl.got ? String(cl.digit) : '?', rx, cl.y - 7 + bob, locked ? '#37474F' : '#37474F', 24, 'center');
    c.globalAlpha = 1;
  }
  for (const d of level.decoys || []) { // faux indices : papier banal, bord orangé
    const rx = d.x - camX; if (rx < -80 || rx > viewW + 80) continue;
    const bob = Math.sin(t * 2.2 + d.id) * 4;
    if (d.got) c.globalAlpha = 0.3; else glow(rx, d.y + bob, 36, '#FFAB91', 0.3);
    fillRR('#FFFDE7', rx - 20, d.y - 20 + bob, 40, 40, 4); strokeRR('#FF8A65', rx - 20, d.y - 20 + bob, 40, 40, 4, 3);
    text(d.got ? '✗' : '?', rx, d.y - 7 + bob, '#BF360C', 24, 'center');
    c.globalAlpha = 1;
  }
  // le code en cours, en haut de l'écran : chaque case a la couleur de son papier
  const bx = viewW / 2 - 78;
  fillRR('rgba(30,40,50,0.85)', bx, 100, 156, 26, 13); strokeRR('#FFC107', bx, 100, 156, 26, 13, 1.6);
  level.clues.forEach((q, i) => { circ(q.got ? CLUE_COLS[q.idx ?? i] : '#546E7A', 9, bx + 26 + i * 35, 113); text(q.got ? String(q.digit) : '_', bx + 26 + i * 35, 106, q.got ? '#111' : '#CFD8DC', 14, 'center'); });
  if (level.sheetShown && level.order) { // la feuille du boss : l'ordre de saisie reste affiché toute la partie
    const by = 130; fillRR('rgba(30,40,50,0.85)', bx, by, 156, 24, 12); strokeRR('#FFEB3B', bx, by, 156, 24, 12, 1.4);
    text('SAISIE', bx + 8, by + 6, '#FFEB3B', 9, 'left');
    level.order.forEach((ci, i) => { circ(CLUE_COLS[ci], 7, bx + 64 + i * 27, by + 12); text(String(i + 1), bx + 64 + i * 27, by + 5, '#111', 10, 'center'); });
  }
}

function drawSuit(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  const st = Math.sin(t * 8 + en.id) * 4;
  line('#263238', rx + 14, ry + h - 10, rx + 14 + st, ry + h, 3.6); line('#263238', rx + w - 14, ry + h - 10, rx + w - 14 - st, ry + h, 3.6);
  fillRR('#546E7A', rx + 6, ry + 14, w - 12, h - 24, 6); strokeRR('#263238', rx + 6, ry + 14, w - 12, h - 24, 6, 2);
  polyFill('#E53935', [[rx + w / 2, ry + 16], [rx + w / 2 + 4, ry + 24], [rx + w / 2, ry + 36], [rx + w / 2 - 4, ry + 24]]);
  fillRR('#6D4C41', rx + w - 6, ry + h - 22, 16, 12, 2); strokeRR('#3E2723', rx + w - 6, ry + h - 22, 16, 12, 2, 1.4); // mallette
  circ('#FFCCBC', 9, rx + w / 2 + 2, ry + 8); line('#37474F', rx + w / 2 - 6, ry + 2, rx + w / 2 + 10, ry + 2, 3);
  circ('#1B1B1B', 1.7, rx + w / 2 + 6, ry + 8); line('#C62828', rx + w / 2 + 2, ry + 13, rx + w / 2 + 8, ry + 12, 1.6);
  c.restore();
}

function drawIntern(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  const dir = en.vx >= 0 ? 1 : -1; const cx = rx + w / 2;
  c.save(); c.translate(cx, 0); c.scale(dir, 1); c.translate(-cx, 0);
  fillRR('#FFFFFF', rx + 5, ry + 10, w - 10, h - 10, 6); strokeRR('#546E7A', rx + 5, ry + 10, w - 10, h - 10, 6, 2); fillR('#42A5F5', rx + w / 2 - 2, ry + 12, 4, h - 14);
  circ('#FFCCBC', 8, rx + w / 2, ry + 6); line('#6D4C41', rx + w / 2 - 7, ry - 1, rx + w / 2 + 7, ry - 1, 3);
  circ('#1B1B1B', 1.6, rx + w / 2 + 4, ry + 6); circS('#1B1B1B', 3, rx + w / 2 + 4, ry + 14, 1.4);
  fillRR('#FFFFFF', rx + w - 6, ry + 14, 12, 12, 2); strokeRR('#546E7A', rx + w - 6, ry + 14, 12, 12, 2, 1.4); fillR('#6D4C41', rx + w - 4, ry + 16 + Math.sin(t * 12), 8, 3); // tasse de café
  c.restore();
}

function drawCamera(en, camX) {
  const rx = en.x - camX; const ry = en.y; const t = performance.now() / 1000;
  const bob = Math.sin(t * 2 + en.id) * 3; const cx = rx + 22; const cy = ry + 14 + bob;
  line('#546E7A', cx, cy - 14, cx, cy - 24, 3);
  fillRR('#ECEFF1', cx - 20, cy - 10, 40, 22, 6); strokeRR('#37474F', cx - 20, cy - 10, 40, 22, 6, 2);
  circ('#263238', 8, cx - 8, cy + 1); circ(Math.sin(t * 6) > 0 ? '#FF1744' : '#7F0000', 3, cx - 8, cy + 1); circ('#FFFFFF', 1.2, cx - 9, cy);
  circ(Math.sin(t * 6) > 0 ? '#FF1744' : '#7F0000', 2, cx + 12, cy - 5);
}

function drawGameMaster(boss, rx, ry, w, h) {
  c.globalAlpha = Math.max(0, Math.min(1, boss.alpha));
  const t = performance.now() / 1000; const st = boss.state; const dizzy = st === 'DIZZY';
  polyFill('#4A148C', [[rx + w / 2 - 12, ry + 20], [rx + w / 2 + 12, ry + 20], [rx + w + 4, ry + h], [rx - 4, ry + h]]); polyStroke('#1A0033', [[rx + w / 2 - 12, ry + 20], [rx + w / 2 + 12, ry + 20], [rx + w + 4, ry + h], [rx - 4, ry + h]], 2.4);
  for (let k = 0; k < 3; k++) circ('#FFD54F', 2.4, rx + 14 + k * 18, ry + 50 + k * 10);
  line('#4A148C', rx + 8, ry + 40, rx - 6, ry + 60 + Math.sin(t * 5) * 3, 7);
  fillRR('#FFC107', rx - 16, ry + 54 + Math.sin(t * 5) * 3, 18, 14, 3); strokeRR('#8A5A00', rx - 16, ry + 54 + Math.sin(t * 5) * 3, 18, 14, 3, 1.6); // cadenas en main
  c.beginPath(); c.arc(rx - 7, ry + 54 + Math.sin(t * 5) * 3, 6, Math.PI, 0); c.strokeStyle = '#8A5A00'; c.lineWidth = 2.6; c.stroke();
  circ('#311B92', 22, rx + w / 2, ry + 18); circS('#1A0033', 22, rx + w / 2, ry + 18, 2); // capuche
  oval('#000000', rx + w / 2 - 14, ry + 8, 28, 22);
  if (dizzy) { text('@', rx + w / 2 - 6, ry + 14, '#FFD54F', 12, 'center'); text('@', rx + w / 2 + 8, ry + 14, '#FFD54F', 12, 'center'); }
  else { circ('#FFEB3B', 3, rx + w / 2 - 6, ry + 18); circ('#FFEB3B', 3, rx + w / 2 + 6, ry + 18); glow(rx + w / 2, ry + 18, 16, '#FFEB3B', 0.3); }
  text('?', rx + w / 2, ry - 10 - Math.sin(t * 4) * 3, '#FFD54F', 18, 'center');
  c.globalAlpha = 1;
}

/** Dessin du Concepteur : Seb géant de profil sur sa chaise de bureau (repère de dessin 130×225, mis à l'échelle de la boîte du boss). */
const CONC_V = { dh: 225, tw: 70, seat: 158, thigh: 66, base: 67 };
function drawConcepteur(boss, rx, ry, w, h) {
  if (boss.ia) return drawConcepteurBody(boss, rx, ry, w, h, null);
  const V = CONC_V; const dh = V.dh;
  const k = h / dh;
  c.save(); c.translate(rx + w / 2, ry + h); c.scale(k, k);
  drawConcepteurBody(boss, -65, -dh, 130, dh, V);
  c.restore();
}
/** Scène de victoire : le Concepteur assis (state 'CRY'), ou sa chaise vide ('EMPTY'). Pieds au sol en (cx, floor), hauteur h, tourné vers la droite si flip. */
export function drawConcepteurDemo(ctx, cx, floor, h, state, flip) {
  c = ctx; const k = h / CONC_V.dh;
  c.save(); c.translate(cx, floor); if (flip) c.scale(-1, 1); c.scale(k, k);
  drawConcepteurBody({ concepteur: true, tower: true, state, health: 1, maxHealth: 7 }, -65, -CONC_V.dh, 130, CONC_V.dh, CONC_V);
  c.restore();
}
function drawConcepteurBody(boss, rx, ry, w, h, V) {
  const t = performance.now() / 1000; const st = boss.state; const cx = rx + w / 2;
  if (boss.ia) { // l'IA : un écran-visage géant qui flotte
    const hover = Math.sin(t * 2) * 6; const fire = st === 'AIM' || st === 'BEAM' || st === 'THROW';
    glow(cx, ry + h * 0.4, 130, fire ? '#FF1744' : '#40C4FF', 0.45);
    fillRR('#1B2733', rx + 8, ry + 10 + hover, w - 16, h * 0.62, 14); strokeRR('#40C4FF', rx + 8, ry + 10 + hover, w - 16, h * 0.62, 14, 4);
    fillRR('#0A1620', rx + 18, ry + 22 + hover, w - 36, h * 0.62 - 24, 8);
    circ(fire ? '#FF1744' : '#69F0AE', 15, cx - 22, ry + 62 + hover); circ(fire ? '#FF1744' : '#69F0AE', 15, cx + 22, ry + 62 + hover);
    circ('#0A1620', 6, cx - 22, ry + 62 + hover); circ('#0A1620', 6, cx + 22, ry + 62 + hover);
    line('#40C4FF', cx - 24, ry + 100 + hover, cx + 24, ry + 100 + hover, 4);
    text('IA', cx, ry + 118 + hover, '#80D8FF', 20, 'center');
    fillRR('#263238', cx - 26, ry + h * 0.62 + 14 + hover, 52, 40, 6);
    for (let i = 0; i < 3; i++) circ(i === 0 ? '#69F0AE' : '#FFEB3B', 3, cx - 14 + i * 14, ry + h * 0.62 + 34 + hover);
    if (st === 'REST') text('💤', cx + 40, ry - 6, '#FFFFFF', 22, 'center');
    return;
  }
  // Seb géant, assis sur une vraie chaise de bureau à roulettes. Dessiné tourné vers la gauche (le dessin du boss se retourne tout seul).
  const seb = HEROES.find((x) => x.id === 'SEB') || HEROES[0];
  const warn = st === 'TICWARN'; const rest = st === 'REST'; const charge = st === 'TIC_CHARGE';
  const cry = st === 'CRY'; const empty = st === 'EMPTY'; // scène de victoire : le Concepteur pleure sur sa chaise, puis la chaise reste vide
  if (boss.alpha !== undefined) c.globalAlpha = Math.max(0.15, boss.alpha);
  glow(cx, ry + h * 0.5, 120, warn || charge ? '#FF5252' : '#B388FF', warn || charge ? 0.6 : 0.3);
  const floor = ry + h; const S = ry + (V ? V.seat : 124); // S = dessus du siège
  const jig = warn ? Math.sin(t * 60) * 3 : cry ? Math.sin(t * 15) * 1.6 : 0;
  const spin = charge ? t * 32 : (st === 'WALK' || st === 'INTRO') ? t * 9 : 0;
  c.save();
  if (charge) { c.translate(cx, floor); c.rotate(-0.07); c.translate(-cx, -floor); } // il se penche en avant en fonçant
  if (rest) { c.translate(cx, floor); c.rotate(0.05); c.translate(-cx, -floor); }
  if (charge) { // traînée de vitesse derrière lui
    c.globalAlpha = 0.5;
    for (let i = 0; i < 4; i++) line('#FFFFFF', cx + 62 + i * 8, ry + 40 + i * 34, cx + 150 + i * 14, ry + 40 + i * 34, 3);
    c.globalAlpha = 1;
  }
  // dossier haut
  fillRR('#37474F', cx + 14, S - 124, 26, 132, 10); strokeRR('#1C2A31', cx + 14, S - 124, 26, 132, 10, 3);
  fillRR('#455A64', cx + 10, S - 140, 34, 22, 9);
  // pied à gaz et étoile à 5 roulettes
  line('#546E7A', cx, floor - 16, cx, S + 22, 11);
  for (const dx of [-52, -26, 0, 26, 52]) {
    line('#455A64', cx, floor - 16, cx + dx, floor - 7, 6);
    circ('#111111', 8, cx + dx, floor - 6); circ('#78909C', 3, cx + dx, floor - 6);
    line('#CFD8DC', cx + dx, floor - 6, cx + dx + Math.cos(spin + dx) * 6, floor - 6 + Math.sin(spin + dx) * 6, 2);
  }
  if (!empty) { // torse dessiné à la main (le dessin du héros est une grosse tête sur un petit corps) : buste, ventre, bras posé
  // Seb de profil, dessiné d'un seul tenant : tête, cou, buste, un bras, une jambe (jambe plus bas)
  const skin = '#FFCCA8'; const outl = '#1C0F2E'; const shirt = seb.primary; const hair = '#6B3F10';
  const hx = cx - 6 + jig, hy = ry + 54; const R = 36;      // centre et rayon de la tête
  const tx0 = cx - 6;                                       // axe du corps : même axe que la tête
  const neckTop = hy + R - 6, shoulderY = hy + R + 8;
  // buste
  fillRR(shirt, tx0 - V.tw / 2, shoulderY, V.tw, S - shoulderY + 12, 22); strokeRR(outl, tx0 - V.tw / 2, shoulderY, V.tw, S - shoulderY + 12, 22, 3.5);
  line('#212121', tx0 - V.tw / 2 + 6, S - 4, tx0 + V.tw / 2 - 6, S - 4, 5);
  // cou
  fillRR(skin, tx0 - 11, neckTop, 22, shoulderY - neckTop + 8, 6); strokeRR(outl, tx0 - 11, neckTop, 22, shoulderY - neckTop + 8, 6, 3);
  fillRR('#FFFFFF', tx0 - 15, shoulderY - 2, 30, 10, 5); // col
  // un seul bras visible, plié, main sur le genou
  { const sx = tx0 - 8, sy = shoulderY + 12; const ex = tx0 - 14, ey = shoulderY + (S - shoulderY) * 0.6; const hx2 = tx0 - 48 - (charge ? 8 : 0), hy2 = S - 24 - (charge ? 8 : 0);
    line(outl, sx, sy, ex, ey, 19); line(shirt, sx, sy, ex, ey, 14);
    line(outl, ex, ey, hx2, hy2, 17); line(shirt, ex, ey, hx2, hy2, 12); circ(skin, 8, hx2, hy2); circS(outl, 8, hx2, hy2, 2.5); }
  // tête
  circ(skin, R, hx, hy); circS(outl, R, hx, hy, 3.5);
  circ(skin, 8, hx + R - 6, hy + 4); circS(outl, 8, hx + R - 6, hy + 4, 2.5);       // oreille (côté arrière)
  // cheveux : calotte et pointes, vers l'arrière
  polyFill(hair, [[hx - R + 6, hy - 14], [hx - R + 2, hy - 34], [hx - 14, hy - R + 2], [hx - 10, hy - R - 18], [hx + 2, hy - R + 2], [hx + 14, hy - R - 22], [hx + 20, hy - R + 4], [hx + R - 2, hy - R - 8], [hx + R + 2, hy + 6], [hx + R - 10, hy - 8], [hx + 8, hy - 18], [hx - 10, hy - 12]]);
  c.save(); c.strokeStyle = outl; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath(); c.moveTo(hx - R + 6, hy - 14); c.lineTo(hx - R + 2, hy - 34); c.lineTo(hx - 14, hy - R + 2); c.lineTo(hx - 10, hy - R - 18); c.lineTo(hx + 2, hy - R + 2); c.lineTo(hx + 14, hy - R - 22); c.lineTo(hx + 20, hy - R + 4); c.lineTo(hx + R - 2, hy - R - 8); c.lineTo(hx + R + 2, hy + 6); c.stroke(); c.restore();
  // visage tourné vers la gauche : deux yeux côté avant, nez, bouche, joue
  const eyeY = hy - 2;
  if (rest || cry) { line(outl, hx - 26, eyeY, hx - 14, eyeY + 2, 3.5); line(outl, hx - 8, eyeY, hx + 4, eyeY + 2, 3.5); }
  else {
    oval('#FFFFFF', hx - 33, eyeY - 10, 17, 20); oval('#FFFFFF', hx - 12, eyeY - 10, 15, 20);
    circ(outl, 5, hx - 27, eyeY + 1); circ(outl, 5, hx - 8, eyeY + 1);
    if (warn || charge) { line(outl, hx - 36, eyeY - 14, hx - 14, eyeY - 6, 4); line(outl, hx - 14, eyeY - 6, hx + 4, eyeY - 12, 4); }
  }
  circ(skin, 5, hx - R + 1, hy + 8); circS(outl, 5, hx - R + 1, hy + 8, 2.2);        // nez
  circ('rgba(255,120,140,0.55)', 7, hx - 14, hy + 14);                                // joue
  if (charge) { line(outl, hx - 26, hy + 22, hx - 12, hy + 20, 3.5); } else if (cry) {
    c.save(); c.strokeStyle = outl; c.lineWidth = 3.2; c.lineCap = 'round'; c.beginPath(); c.arc(hx - 19, hy + 31, 8, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); c.restore();
    line(outl, hx - 38, eyeY - 10, hx - 22, eyeY - 14, 3); line(outl, hx - 2, eyeY - 14, hx + 12, eyeY - 8, 3); // sourcils tristes
    for (let e = 0; e < 2; e++) for (let i = 0; i < 3; i++) { // larmes qui coulent
      const ph = (t * 1.4 + i / 3 + e * 0.17) % 1; const ex = hx - 20 + e * 18 - ph * 3; const ey = eyeY + 6 + ph * 40;
      c.globalAlpha = 1 - ph * 0.8; circ('#4FC3F7', 3.6 - ph, ex, ey); circS('#0288D1', 3.6 - ph, ex, ey, 1.2); c.globalAlpha = 1;
    }
  } else line(outl, hx - 24, hy + 22, hx - 14, hy + 23, 3);
  // cuisses sur le siège, jambes qui pendent, chaussure
  { const th = V.thigh, lw = 19; line(seb.secondary, cx + 6, S - 8, cx - th, S - 6, lw); circ(seb.secondary, lw * 0.55, cx - th, S - 6);
  const dropY = Math.min(V.base + 10, floor - S - 12); line(seb.secondary, cx - th, S - 4, cx - th - 6, S + dropY, lw * 0.9);
  fillRR('#212121', cx - th - 26, S + dropY - 4, 34, 14, 6); }
  } // fin du personnage (absent quand la chaise est vide)
  // siège rembourré et accoudoir
  fillRR('#263238', cx - 50, S, 100, 22, 11); line('#455A64', cx - 38, S + 5, cx + 36, S + 5, 3);
  line('#455A64', cx + 14, S - 26, cx + 14, S + 2, 6); fillRR('#546E7A', cx - 24, S - 30, 46, 9, 4);
  c.restore();
  c.globalAlpha = 1;
  if (boss.ticWord) { // le mot du tic, bien lisible
    fillRR('rgba(183,28,28,0.92)', cx - 90, ry - 44, 180, 28, 8); strokeRR('#FFEB3B', cx - 90, ry - 44, 180, 28, 8, 2);
    text(boss.ticWord, cx, ry - 38, '#FFEB3B', 15, 'center');
  }
  if (rest) text('💫', cx, ry - 14, '#FFFFFF', 22, 'center');
}

function drawPdg(boss, rx, ry, w, h) {
  const t = performance.now() / 1000; const st = boss.state; const ph = boss.phaseNo || 1;
  const rest = st === 'REST'; const dash = st === 'DASH'; const wind = st === 'WINDUP'; const thr = st === 'THROW'; const aim = st === 'AIM' || st === 'BEAM';
  const sc = ph === 3 ? 1 + Math.sin(t * 6) * 0.03 : 1;
  c.save();
  c.translate(rx + w / 2, ry + h); c.scale(sc, sc); c.translate(-(rx + w / 2), -(ry + h));
  if (dash) { c.translate(rx + w / 2, ry + h); c.rotate(-0.12); c.translate(-(rx + w / 2), -(ry + h)); }
  if (rest) { c.translate(rx + w / 2, ry + h); c.rotate(0.1); c.translate(-(rx + w / 2), -(ry + h)); }
  const sw = st === 'WALK' ? Math.sin(t * 7) * 6 : dash ? Math.sin(t * 28) * 8 : 0;
  line('#1C2833', rx + 40, ry + h - 52, rx + 40 + sw, ry + h - 6, 12); line('#1C2833', rx + w - 40, ry + h - 52, rx + w - 40 - sw, ry + h - 6, 12);
  fillRR('#000000', rx + 24 + sw, ry + h - 12, 36, 12, 5); fillRR('#000000', rx + w - 60 - sw, ry + h - 12, 36, 12, 5);
  fillRR(ph === 3 ? '#4A0E0E' : '#2C3E50', rx + 10, ry + 62, w - 20, h - 114, 16); strokeRR('#0B1620', rx + 10, ry + 62, w - 20, h - 114, 16, 3);
  fillR('#ECEFF1', rx + w / 2 - 12, ry + 64, 24, 36);
  polyFill('#FFC107', [[rx + w / 2, ry + 66], [rx + w / 2 + 9, ry + 78], [rx + w / 2 + 5, ry + 128], [rx + w / 2, ry + 136], [rx + w / 2 - 5, ry + 128], [rx + w / 2 - 9, ry + 78]]); // cravate dorée
  text('$', rx + w / 2, ry + 90, '#5D4037', 16, 'center');
  // bras
  const ay = thr ? ry + 40 + Math.sin(t * 16) * 8 : ry + 96;
  line('#2C3E50', rx + 14, ry + 76, rx - 8, ay, 14); circ('#FFCCBC', 8, rx - 8, ay);
  line('#2C3E50', rx + w - 14, ry + 76, rx + w + 8, ry + 104, 14); circ('#FFCCBC', 8, rx + w + 8, ry + 104);
  if (thr) { fillRR('#FFFFFF', rx - 22, ay - 16, 16, 16, 3); strokeRR('#546E7A', rx - 22, ay - 16, 16, 16, 3, 1.6); }
  if (ph >= 2) { line('#B0BEC5', rx - 8, ay, rx - 32, ay - 10, 4); circ(aim ? '#FF1744' : '#7F0000', 4, rx - 33, ay - 10); }
  // tête
  circ('#FFCCBC', 30, rx + w / 2, ry + 34); circS('#D7A98C', 30, rx + w / 2, ry + 34, 2);
  fillRR('#B0BEC5', rx + w / 2 - 30, ry + 2, 60, 16, 8); // cheveux gris plaqués
  const eyec = ph === 3 ? '#FF1744' : '#1B1B1B';
  if (rest) { text('x', rx + w / 2 - 11, ry + 30, '#1B1B1B', 16, 'center'); text('x', rx + w / 2 + 11, ry + 30, '#1B1B1B', 16, 'center'); }
  else { circ('#FFFFFF', 6, rx + w / 2 - 11, ry + 31); circ('#FFFFFF', 6, rx + w / 2 + 11, ry + 31); circ(eyec, 3, rx + w / 2 - 11, ry + 31); circ(eyec, 3, rx + w / 2 + 11, ry + 31);
    line('#1B1B1B', rx + w / 2 - 19, ry + 20, rx + w / 2 - 4, ry + 26, 3); line('#1B1B1B', rx + w / 2 + 19, ry + 20, rx + w / 2 + 4, ry + 26, 3); }
  if (rest) { oval('#C62828', rx + w / 2 - 10, ry + 46, 20, 14); for (let k = 0; k < 3; k++) { c.globalAlpha = 0.6; circ('#FFFFFF', 5 + k * 2, rx + w / 2 + 28 + k * 14, ry + 52 - k * 6); c.globalAlpha = 1; } } // il souffle
  else line('#8D2A2A', rx + w / 2 - 12, ry + 52, rx + w / 2 + 12, ry + 52, 4);
  if (ph === 3) for (let k = 0; k < 3; k++) { c.globalAlpha = 0.55; circ('#FFFFFF', 6, rx + w / 2 - 34 + k * 34, ry - 6 - ((t * 40 + k * 14) % 24)); c.globalAlpha = 1; } // la vapeur lui sort des oreilles
  if (wind) text('!!!', rx + w / 2, ry - 22, '#FF1744', 24, 'center');
  c.restore();
}

function drawNightmare(e, camX) {
  const rx = e.x - camX; const by = e.y;
  if (e.warn > 0) {
    // avertissement : yeux qui clignotent au bord gauche de l'écran
    if (Math.sin(e.warn * 26) > -0.2) {
      circ('#FFEB3B', 5, 12, GROUND_Y_REF - 24); circ('#FFEB3B', 5, 28, GROUND_Y_REF - 24);
      text('!', 20, GROUND_Y_REF - 62, '#FF5252', 30, 'center');
    }
    return;
  }
  c.globalAlpha = 0.9;
  polyFill('#6A1B9A', [[rx + 4, by + 8], [rx - 30, by + 18], [rx - 8, by + 24], [rx - 34, by + 36], [rx + 4, by + 34]]);
  oval('#4A148C', rx, by, 48, 42);
  c.globalAlpha = 1;
  circ('#FFEB3B', 5, rx + 30, by + 15); circ('#FFEB3B', 5, rx + 41, by + 15);
  circ('#111', 2, rx + 32, by + 15); circ('#111', 2, rx + 43, by + 15);
  line('#FF5252', rx + 26, by + 30, rx + 31, by + 26, 2); line('#FF5252', rx + 31, by + 26, rx + 36, by + 31, 2); line('#FF5252', rx + 36, by + 31, rx + 42, by + 26, 2);
}

function drawZombie(en, camX) {
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const cx = rx + w / 2;
  if (en.hidden) {
    // tertre de terre et main verte qui sort quand l'avertissement commence
    oval('#4E342E', cx - 22, GROUND_Y_REF - 8, 44, 12);
    if (en.warn !== undefined) {
      const rise = Math.min(1, (1 - en.warn) * 1.4); const sh = Math.sin(beat2() * 30) * 2;
      line('#7CB342', cx + sh, GROUND_Y_REF - 6, cx + sh, GROUND_Y_REF - 6 - 26 * rise, 5);
      for (const dx of [-5, -2, 2, 5]) line('#7CB342', cx + sh + dx, GROUND_Y_REF - 6 - 26 * rise, cx + sh + dx * 1.3, GROUND_Y_REF - 14 - 26 * rise, 2.4);
    }
    return;
  }
  if (en.isSquished) { oval('#7CB342', rx, ry + h - 8, w, 8); return; }
  const dir = en.vx >= 0 ? 1 : -1; const sw = Math.sin(en.animTimer * 0.9);
  line('#37474F', cx - 5, ry + 32, cx - 8 + sw * 5, ry + h, 5); line('#37474F', cx + 5, ry + 32, cx + 8 - sw * 5, ry + h, 5);
  fillRR('#5D4037', cx - 11, ry + 14, 22, 22, 4);
  line('#7CB342', cx + dir * 9, ry + 20, cx + dir * 24, ry + 22 + sw * 2, 4.5); line('#7CB342', cx + dir * 9, ry + 27, cx + dir * 24, ry + 28 - sw * 2, 4.5);
  circ('#8BC34A', 11, cx, ry + 9);
  circ('#FFFFFF', 3.2, cx - 4 + dir * 2, ry + 7); circ('#FFFFFF', 3.2, cx + 5 + dir * 2, ry + 7);
  circ('#B71C1C', 1.4, cx - 4 + dir * 3, ry + 7); circ('#B71C1C', 1.4, cx + 5 + dir * 3, ry + 7);
  line('#33691E', cx - 4, ry + 14, cx + 5, ry + 14, 1.6);
}

function drawFog(level, camX, viewW) {
  const t = beat2();
  for (const z of level.fogZones || []) {
    if (z.x + z.w < camX - 60 || z.x > camX + viewW + 60) continue;
    const x0 = z.x - camX; const x1 = x0 + z.w;
    for (let i = 0; i < Math.ceil(z.w / 70); i++) {
      const bx = x0 + 35 + i * 70 + Math.sin(t * 0.6 + i) * 18;
      if (bx < -90 || bx > viewW + 90) continue;
      // les bords s'estompent : brume plus légère aux extrémités de la zone
      const edge = Math.min(1, Math.min(bx - x0, x1 - bx) / 120);
      c.globalAlpha = 0.5 * Math.max(0.15, edge);
      oval('#CFD8E3', bx - 80, GROUND_Y_REF - 150 + (i % 2) * 20, 160, 150 - (i % 3) * 14);
    }
    c.globalAlpha = 1;
  }
}

function drawHazards(level, camX, viewW) {
  const t = beat2();
  for (const h of level.hazards || []) {
    if (h.x + h.w < camX - 60 || h.x > camX + viewW + 60) continue;
    const rx = h.x - camX; const warn = h.phase === 'warn'; const on = h.phase === 'on';
    const blink = Math.sin(t * 30) > 0;
    if (h.kind === 'ball') {
      if (h.warn && blink && h.x < camX + viewW + 400) { // alerte sur le bord droit de l'écran
        const ax = viewW - 26;
        polyFill('#FF5252', [[ax - 14, GROUND_Y_REF - 8], [ax + 14, GROUND_Y_REF - 8], [ax, GROUND_Y_REF - 40]]);
        text('!', ax, GROUND_Y_REF - 34, 18, '#FFFFFF', 'center');
      }
      continue;
    }
    if (h.kind === 'slip') {
      oval('#FFB300', rx, GROUND_Y_REF - 5, h.w, 9);
      c.globalAlpha = 0.5; oval('#FFFFFF', rx + 14, GROUND_Y_REF - 4, h.w * 0.35, 3); c.globalAlpha = 1;
      continue;
    }
    if (h.kind === 'beam') {
      const a = on ? 0.55 : warn ? (blink ? 0.3 : 0.1) : 0.07;
      c.globalAlpha = a; polyFill('#B2FF59', [[rx + 20, 0], [rx + h.w - 20, 0], [rx + h.w, GROUND_Y_REF], [rx, GROUND_Y_REF]]); c.globalAlpha = 1;
      oval(on ? '#E6FF9E' : '#7CB342', rx + 4, GROUND_Y_REF - 6, h.w - 8, 8);
      continue;
    }
    if (h.kind === 'stone') {
      circ(on ? '#FF5722' : warn && blink ? '#FF8A65' : '#6D4C41', 14, rx + h.w / 2 - 10, GROUND_Y_REF - 12);
      circ(on ? '#FF5722' : warn && blink ? '#FF8A65' : '#795548', 12, rx + h.w / 2 + 12, GROUND_Y_REF - 10);
      if (on) glow(rx + h.w / 2, GROUND_Y_REF - 14, 44, '#FF6D00', 0.45);
      else if (warn) text('!', rx + h.w / 2, GROUND_Y_REF - 56, 20, blink ? '#FF5252' : '#FFFFFF', 'center');
      continue;
    }
    if (h.kind === 'door') {
      fillRR('#ECEFF1', rx, GROUND_Y_REF - 76, 10, 76, 2); strokeRR('#78909C', rx, GROUND_Y_REF - 76, 10, 76, 2, 2);
      if (on) { c.globalAlpha = 0.9; fillRR('#E53935', rx - 6, GROUND_Y_REF - 76, 22, 76, 3); c.globalAlpha = 1; }
      else if (warn && blink) fillRR('#FF8A80', rx - 3, GROUND_Y_REF - 76, 16, 76, 3);
      continue;
    }
    if (h.kind === 'drop') {
      if (h.phase === 'warn') { // ombre d'alerte au sol
        const a = blink ? 0.55 : 0.25; c.globalAlpha = a; oval('#B71C1C', rx, GROUND_Y_REF - 6, h.w, 10); c.globalAlpha = 1;
        line('#FF5252', rx + 6, GROUND_Y_REF - 12, rx + h.w - 6, GROUND_Y_REF - 2, 2.4); line('#FF5252', rx + h.w - 6, GROUND_Y_REF - 12, rx + 6, GROUND_Y_REF - 2, 2.4);
      } else if (h.phase === 'on') { // chute
        const k = 1 - Math.max(0, h.t) / 0.4; const y = -40 + k * (GROUND_Y_REF - 20);
        fillRR(h.skin === 'box' ? '#C69C6D' : '#CFD8DC', rx + 4, y, h.w - 8, 36, 4); strokeRR('#455A64', rx + 4, y, h.w - 8, 36, 4, 2);
        line('#455A64', rx + 8, y + 18, rx + h.w - 8, y + 18, 2);
      }
      continue;
    }
    const ly = GROUND_Y_REF - 34; // laser de sécurité
    fillRR('#455A64', rx - 4, ly - 8, 10, 16, 3); fillRR('#455A64', rx + h.w - 6, ly - 8, 10, 16, 3);
    if (on) { line('#FF1744', rx + 6, ly, rx + h.w - 2, ly, 4); glow(rx + h.w / 2, ly, 50, '#FF1744', 0.35); }
    else if (warn && blink) line('#FF8A80', rx + 6, ly, rx + h.w - 2, ly, 2);
  }
}

function drawAlienRay(r, camX) {
  const x0 = r.ex - camX; const y0 = r.ey;
  const x1 = x0 + Math.cos(r.ang) * 760; const y1 = y0 + Math.sin(r.ang) * 760;
  if (!r.on) { // charge visible : trait fin qui clignote
    c.globalAlpha = 0.35 + 0.35 * Math.sin(performance.now() / 45);
    line('#FF4D6D', x0, y0, x1, y1, 2);
    c.globalAlpha = 1;
    glow(x0, y0, 30, '#FF1744', 0.6);
    return;
  }
  const flick = 0.75 + 0.25 * Math.sin(performance.now() / 30);
  c.globalAlpha = 0.5 * flick; line('#FF1744', x0, y0, x1, y1, 16); c.globalAlpha = 1;
  line('#FF4D6D', x0, y0, x1, y1, 8); line('#FFFFFF', x0, y0, x1, y1, 3);
}

// ---------------------------------------------------------------- briques cassables propres à chaque monde
function drawWorldBrick(id, rx, ry, w, h) {
  const x = rx + 1; const y = ry + 1; const W = w - 2; const H = h - 2;
  const crack = (col) => { line(col, rx + w * 0.55, ry + 3, rx + w * 0.42, ry + h * 0.45, 2); line(col, rx + w * 0.42, ry + h * 0.45, rx + w * 0.56, ry + h * 0.62, 2); line(col, rx + w * 0.56, ry + h * 0.62, rx + w * 0.46, ry + h - 3, 2); };
  switch (id) {
    case 'prairie': fillRR('#7A4B22', x, y, W, H, 6); fillRR('#5FBF4A', x, y, W, 12, 6); for (let i = 0; i < 5; i++) line('#8EDB6A', x + 5 + i * 7, y + 11, x + 6 + i * 7, y + 3, 2); strokeRR('#4A2C12', x, y, W, H, 6, 2); crack('#3B2210'); return true;
    case 'nuit': fillRR('#5C6575', x, y, W, H, 6); strokeRR('#2C3340', x, y, W, H, 6, 2); circ('#C6FF4D', 2.2, x + 10, y + 12); circ('#C6FF4D', 2.2, x + 28, y + 26); glow(x + 10, y + 12, 9, '#C6FF4D', 0.5); crack('#2C3340'); return true;
    case 'rue': fillRR('#9AA0A6', x, y, W, H, 3); strokeRR('#5F6368', x, y, W, H, 3, 2); circ('#5F6368', 4, x + 10, y + 12); circ('#5F6368', 4, x + 30, y + 12); circ('#5F6368', 4, x + 10, y + 28); circ('#5F6368', 4, x + 30, y + 28); crack('#444'); return true;
    case 'maison': fillRR('#F48FB1', x, y, W, H, 12); strokeRR('#AD1457', x, y, W, H, 12, 2); circ('#AD1457', 2, x + W / 2, y + H / 2); line('#F8BBD0', x + 6, y + 8, x + W - 6, y + 8, 3); crack('#AD1457'); return true;
    case 'plage': fillRR('#E8C77E', x, y, W, H, 4); strokeRR('#B58A3C', x, y, W, H, 4, 2); polyFill('#D4A94F', [[x + 6, y + H], [x + 6, y + 18], [x + 12, y + 18], [x + 12, y + 12], [x + 18, y + 12], [x + 18, y + 18], [x + 24, y + 18], [x + 24, y + 12], [x + 30, y + 12], [x + 30, y + 18], [x + 34, y + 18], [x + 34, y + H]]); crack('#8A6420'); return true;
    case 'espace': fillRR('#78909C', x, y, W, H, 4); strokeRR('#37474F', x, y, W, H, 4, 2); for (const [a, b] of [[7, 7], [W - 7, 7], [7, H - 7], [W - 7, H - 7]]) circ('#CFD8DC', 2.4, x + a, y + b); line('#37474F', x + 4, y + H / 2, x + W - 4, y + H / 2, 1.5); crack('#263238'); return true;
    case 'volcan': fillRR('#4E342E', x, y, W, H, 5); strokeRR('#1B0F0C', x, y, W, H, 5, 2); line('#FF6D00', x + W * 0.3, y + 4, x + W * 0.5, y + H * 0.5, 3); line('#FF6D00', x + W * 0.5, y + H * 0.5, x + W * 0.35, y + H - 4, 3); line('#FFD54F', x + W * 0.7, y + 6, x + W * 0.62, y + H * 0.4, 2); return true;
    case 'reves': fillRR('#FFFFFF', x, y, W, H, 14); strokeRR('#A9C2E4', x, y, W, H, 14, 2); circ('#FFFFFF', 9, x + 10, y + 8); circ('#FFFFFF', 9, x + W - 10, y + 8); crack('#A9C2E4'); return true;
    case 'cimetiere': fillRR('#78788C', x, y, W, H, 12); strokeRR('#3C3C50', x, y, W, H, 12, 2); line('#3C3C50', x + W / 2, y + 8, x + W / 2, y + 26, 3); line('#3C3C50', x + W / 2 - 7, y + 14, x + W / 2 + 7, y + 14, 3); crack('#3C3C50'); return true;
    case 'vaches': fillRR('#E0B84A', x, y, W, H, 4); strokeRR('#8A6A1A', x, y, W, H, 4, 2); for (let i = 0; i < 5; i++) line('#B8922E', x + 4, y + 6 + i * 7, x + W - 4, y + 6 + i * 7, 1.5); line('#8A6A1A', x + 12, y, x + 12, y + H, 2); line('#8A6A1A', x + W - 12, y, x + W - 12, y + H, 2); crack('#6B4F10'); return true;
    case 'parc': { fillRR('#42A5F5', x, y, W / 2, H / 2, 4); fillRR('#EF5350', x + W / 2, y, W / 2, H / 2, 4); fillRR('#FFEE58', x, y + H / 2, W / 2, H / 2, 4); fillRR('#66BB6A', x + W / 2, y + H / 2, W / 2, H / 2, 4); strokeRR('#37474F', x, y, W, H, 4, 2); crack('#37474F'); return true; }
    case 'soins': fillRR('#F8BBD0', x, y, W, H, 8); strokeRR('#C2185B', x, y, W, H, 8, 2); circ('#FFFFFF', 3, x + 10, y + 10); circ('#FFFFFF', 2, x + 28, y + 20); circ('#FFFFFF', 2.5, x + 14, y + 29); line('#C2185B', x + 6, y + H / 2, x + W - 6, y + H / 2, 1.2); crack('#C2185B'); return true;
    case 'hopital': fillRR('#F5F7FA', x, y, W, H, 3); strokeRR('#90A4AE', x, y, W, H, 3, 2); line('#CFD8DC', x + W / 2, y, x + W / 2, y + H, 1.5); line('#CFD8DC', x, y + H / 2, x + W, y + H / 2, 1.5); fillR('#E53935', x + W / 2 - 2, y + 9, 4, 10); fillR('#E53935', x + W / 2 - 5, y + 12, 10, 4); crack('#90A4AE'); return true;
    case 'bureau': fillRR('#C69C6D', x, y, W, H, 3); strokeRR('#7A5A33', x, y, W, H, 3, 2); fillRR('#ECE0CB', x + 8, y + 8, W - 16, 12, 2); line('#7A5A33', x + W / 2 - 5, y + 14, x + W / 2 + 5, y + 14, 2); crack('#7A5A33'); return true;
    case 'pdg': fillRR('#F2EFE9', x, y, W, H, 5); strokeRR('#B59A5A', x, y, W, H, 5, 2.5); line('#C8C3BA', x + 6, y + 8, x + 18, y + H - 8, 1.4); line('#C8C3BA', x + 22, y + 6, x + 30, y + H - 12, 1.2); strokeRR('#D4AF37', x + 4, y + 4, W - 8, H - 8, 3, 1.4); return true;
    default: return false;
  }
}

// ---------------------------------------------------------------- porte de fin (même silhouette partout, un look par monde)
const DOOR_SKINS = {
  prairie: { fr: '#8D5A2B', pn: '#C68642', ac: '#FFD54F', deco: 'bell' },
  nuit: { fr: '#3E2723', pn: '#5D4037', ac: '#FFEB3B', deco: 'lanterns' },
  rue: { fr: '#37474F', pn: '#263238', ac: '#43A047', deco: 'light' },
  maison: { fr: '#6D4C41', pn: '#A1887F', ac: '#F06292', deco: 'mat' },
  plage: { fr: '#FFFFFF', pn: '#EF5350', ac: '#FFFFFF', deco: 'stripes' },
  espace: { fr: '#546E7A', pn: '#263238', ac: '#40C4FF', deco: 'sas' },
  volcan: { fr: '#3E3A39', pn: '#1B1110', ac: '#FF6D00', deco: 'arch' },
  reves: { fr: '#7E57C2', pn: '#B39DDB', ac: '#FFF59D', deco: 'moon' },
  cimetiere: { fr: '#4A4A5C', pn: '#2B2B3A', ac: '#B0BEC5', deco: 'crypt' },
  vaches: { fr: '#B71C1C', pn: '#E57373', ac: '#FFFFFF', deco: 'barn' },
  parc: { fr: '#1E88E5', pn: '#FFEE58', ac: '#EF5350', deco: 'slide' },
  soins: { fr: '#80CBC4', pn: '#E0F2F1', ac: '#F8BBD0', deco: 'spa' },
  hopital: { fr: '#ECEFF1', pn: '#B0BEC5', ac: '#E53935', deco: 'cross' },
  bureau: { fr: '#78909C', pn: '#B0BEC5', ac: '#FFC107', deco: 'lift' },
  pdg: { fr: '#B8860B', pn: '#FFD54F', ac: '#FFFFFF', deco: 'gold' },
};
function drawEndDoor(flag, rx) {
  const sk = DOOR_SKINS[curLevelId] || DOOR_SKINS.prairie;
  const eng = curEngine; const ms = eng && eng.def && eng.def.mission;
  const locked = !!(ms && eng.missionCount < ms.need);
  const open = !!flag.isTriggered;
  const by = flag.bottomY; const dx = rx - 15; const dw = 60; const dh = 104; const top = by - dh;
  if (sk.deco === 'slide') { polyFill('#FF7043', [[dx - 6, top + 10], [dx + 14, top - 6], [dx + 66, by], [dx + 40, by]]); }
  if (sk.deco === 'arch') { fillRR(sk.fr, dx - 8, top - 8, dw + 16, dh + 8, 26); }
  else if (sk.deco === 'barn') polyFill(sk.fr, [[dx - 6, top + 14], [dx + dw / 2, top - 14], [dx + dw + 6, top + 14], [dx + dw + 6, by], [dx - 6, by]]);
  else fillRR(sk.fr, dx - 6, top - 6, dw + 12, dh + 6, 6);
  fillRR(open ? '#10151A' : sk.pn, dx + 2, top + 2, dw - 4, dh - 2, sk.deco === 'arch' ? 20 : 4);
  if (!open) { line(sk.fr, dx + dw / 2, top + 4, dx + dw / 2, by, 2); fillRR(sk.ac, dx + dw / 2 - 9, by - 52, 5, 10, 2); fillRR(sk.ac, dx + dw / 2 + 4, by - 52, 5, 10, 2); }
  else { polyFill(sk.pn, [[dx + 2, top + 2], [dx + 16, top + 8], [dx + 16, by - 4], [dx + 2, by]]); glow(dx + dw / 2, by - 40, 44, '#FFF59D', 0.35); }
  switch (sk.deco) {
    case 'bell': circ('#FFD54F', 7, dx + dw / 2, top - 12); line('#8D5A2B', dx + dw / 2, top - 6, dx + dw / 2, top - 1, 2); break;
    case 'lanterns': for (const lx of [dx - 4, dx + dw + 4]) { line('#3E2723', lx, top - 6, lx, top + 8, 2); fillRR('#FFEB3B', lx - 5, top + 8, 10, 14, 3); glow(lx, top + 15, 22, '#FFEB3B', 0.5); } break;
    case 'light': circ('#E53935', 6, dx + dw / 2, top + 14); circ('#FFB300', 6, dx + dw / 2, top + 30); circ('#43A047', 6, dx + dw / 2, top + 46); break;
    case 'mat': fillRR('#C2185B', dx + 4, by - 6, dw - 8, 6, 2); break;
    case 'stripes': for (let i = 0; i < 6; i++) if (i % 2 === 0) fillR('#FFFFFF', dx + 2 + i * 9, top + 2, 9, dh - 2); break;
    case 'sas': circ('#40C4FF', 5, dx + dw / 2, top + 14); glow(dx + dw / 2, top + 14, 22, '#40C4FF', 0.5); break;
    case 'moon': circ('#FFF59D', 9, dx + dw / 2, top + 16); circ(sk.pn, 7, dx + dw / 2 + 4, top + 14); break;
    case 'crypt': line('#B0BEC5', dx + dw / 2, top - 22, dx + dw / 2, top - 6, 3); line('#B0BEC5', dx + dw / 2 - 6, top - 16, dx + dw / 2 + 6, top - 16, 3); break;
    case 'barn': line('#FFFFFF', dx + 6, top + 24, dx + dw - 6, by - 6, 3); line('#FFFFFF', dx + dw - 6, top + 24, dx + 6, by - 6, 3); break;
    case 'spa': circ('#F8BBD0', 7, dx + dw / 2, top + 18); circ('#FFFFFF', 3, dx + dw / 2, top + 18); break;
    case 'cross': fillR('#E53935', dx + dw / 2 - 3, top + 8, 6, 18); fillR('#E53935', dx + dw / 2 - 9, top + 14, 18, 6); break;
    case 'lift': fillRR('#263238', dx + dw / 2 - 12, top - 14, 24, 10, 3); circ('#FFC107', 3, dx + dw / 2, top - 9); break;
    case 'gold': circ('#FFFFFF', 4, dx + dw / 2, top + 14); for (let i = -2; i <= 2; i++) line('#FFFFFF', dx + dw / 2 + i * 10, top - 6, dx + dw / 2 + i * 10, top - 14 - (2 - Math.abs(i)) * 3, 3); break;
    default: break;
  }
  if (eng && eng.doorReady && !open) { // flèche ↓ clignotante : on peut entrer
    const bl = (Math.trunc(performance.now() / 320) % 2 === 0) ? 1 : 0.35; c.globalAlpha = bl; polyFill('#FFEB3B', [[dx + dw / 2 - 9, top - 30], [dx + dw / 2 + 9, top - 30], [dx + dw / 2, top - 14]]); polyStroke('#8A6D00', [[dx + dw / 2 - 9, top - 30], [dx + dw / 2 + 9, top - 30], [dx + dw / 2, top - 14]], 2); c.globalAlpha = 1;
  }
  if (locked && !open) { fillRR('#FFC107', dx + dw / 2 - 9, top + 46, 18, 14, 3); strokeRR('#8A5A00', dx + dw / 2 - 9, top + 46, 18, 14, 3, 2); c.strokeStyle = '#8A5A00'; c.lineWidth = 3; c.beginPath(); c.arc(dx + dw / 2, top + 46, 6, Math.PI, 0); c.stroke(); }
}

// ================================================================== LA TOUR DU CONCEPTEUR (v2.25) : décors d'étage, ascenseurs, ventilateurs, scènes
const GY = GROUND_Y_REF;

/** Décor de fond de l'étage en cours (parallaxe douce). */
function drawTowerBackdrop(engine, camX, viewW) {
  const f = Math.max(0, Math.min(4, engine.floorIdx || 0));
  const t = performance.now() / 1000;
  const par = 0.45;
  const ox = camX * par;
  const first = (period) => Math.floor(ox / period) - 1;
  const last = (period) => Math.ceil((ox + viewW) / period) + 1;
  // mur de fond
  const wallTop = { 0: '#EFE6D8', 1: '#ECEFF1', 2: '#14202B', 3: '#141036', 4: '#4E342E' }[f];
  const wallBot = { 0: '#D7CCC8', 1: '#CFD8DC', 2: '#0B141C', 3: '#0A0824', 4: '#3E2723' }[f];
  const g = c.createLinearGradient(0, 0, 0, GY); g.addColorStop(0, wallTop); g.addColorStop(1, wallBot); c.fillStyle = g; c.fillRect(0, 0, viewW, GY);
  if (f === 0) { // accueil : baies vitrées sur la ville, comptoir, plantes, portes tournantes
    for (let k = first(360); k <= last(360); k++) {
      const x = k * 360 - ox;
      fillR('#B3E5FC', x + 30, 40, 150, 190); for (let b = 0; b < 5; b++) fillR('#81A9C0', x + 44 + b * 26, 120 + (b % 3) * 22, 18, 110 - (b % 3) * 22);
      strokeR('#8D6E63', x + 30, 40, 150, 190, 5); line('#8D6E63', x + 105, 40, x + 105, 230, 4);
      fillRR('#6D4C41', x + 200, GY - 74, 130, 26, 4); fillR('#8D6E63', x + 204, GY - 48, 122, 48); text('ACCUEIL', x + 265, GY - 70, '#FFE082', 11, 'center');
      circ('#2E7D32', 17, x + 18, GY - 52); circ('#388E3C', 12, x + 8, GY - 64); fillR('#8D6E63', x + 8, GY - 36, 20, 36);
    }
    for (let k = first(1100); k <= last(1100); k++) { const x = k * 1100 + 500 - ox; circS('#546E7A', 36, x, GY - 38, 4); for (let a = 0; a < 3; a++) { const an = t * 0.8 + a * 2.09; line('#90A4AE', x, GY - 38, x + Math.cos(an) * 34, GY - 38 + Math.sin(an) * 34, 4); } }
  } else if (f === 1) { // bureaux high-tech : open space vitré, écrans, cloisons de verre
    for (let k = first(300); k <= last(300); k++) {
      const x = k * 300 - ox;
      fillR('#B3E5FC', x + 10, 30, 90, 200); fillR('#E1F5FE', x + 10, 30, 90, 30); strokeR('#90A4AE', x + 10, 30, 90, 200, 3);
      fillRR('#37474F', x + 130, GY - 100, 70, 44, 4); fillR('#263238', x + 138, GY - 94, 54, 30); const blink = Math.trunc(t * 1.5 + k) % 3;
      fillR(['#69F0AE', '#40C4FF', '#FFAB40'][blink], x + 142, GY - 88, 20, 4); fillR('#40C4FF', x + 142, GY - 80, 38, 3); fillR('#B0BEC5', x + 160, GY - 56, 10, 14);
      fillR('#CFD8DC', x + 110, GY - 44, 120, 8); fillR('#90A4AE', x + 120, GY - 36, 6, 36); fillR('#90A4AE', x + 214, GY - 36, 6, 36);
      c.globalAlpha = 0.25; fillR('#FFFFFF', x + 240, 30, 50, 200); c.globalAlpha = 1;
    }
  } else if (f === 2) { // salle des serveurs : baies à LED bleues, câbles, grands ventilateurs muraux
    for (let k = first(130); k <= last(130); k++) {
      const x = k * 130 - ox;
      fillRR('#1C2B36', x + 8, GY - 190, 78, 190, 4); strokeRR('#455A64', x + 8, GY - 190, 78, 190, 4, 2);
      for (let r = 0; r < 9; r++) { fillR('#0A1218', x + 14, GY - 182 + r * 20, 66, 14); const on = Math.sin(t * 3 + r * 1.7 + k * 2.3) > -0.2; fillR(on ? '#40C4FF' : '#0D3B52', x + 18, GY - 178 + r * 20, 5, 4); fillR(((r + k) % 4 === 0) ? '#69F0AE' : '#0D3B52', x + 27, GY - 178 + r * 20, 5, 4); }
    }
    for (let k = first(520); k <= last(520); k++) { const x = k * 520 + 260 - ox; circ('#0A1218', 54, x, 130); circS('#607D8B', 54, x, 130, 5); for (let a = 0; a < 4; a++) { const an = t * 9 + a * 1.571; polyFill('#78909C', [[x, 130], [x + Math.cos(an) * 48, 130 + Math.sin(an) * 48], [x + Math.cos(an + 0.55) * 44, 130 + Math.sin(an + 0.55) * 44]]); } circ('#37474F', 7, x, 130); }
    for (let k = first(260); k <= last(260); k++) { const x = k * 260 - ox; c.beginPath(); c.moveTo(x, 14); c.quadraticCurveTo(x + 130, 60, x + 260, 14); c.strokeStyle = '#37474F'; c.lineWidth = 6; c.stroke(); }
  } else if (f === 3) { // IA et robots : écrans-visages, circuits lumineux
    for (let k = first(340); k <= last(340); k++) {
      const x = k * 340 - ox;
      fillRR('#0B0F2A', x + 20, 40, 150, 150, 10); strokeRR('#40C4FF', x + 20, 40, 150, 150, 10, 3);
      const a = 0.5 + 0.5 * Math.sin(t * 2 + k); circ('#40C4FF', 15, x + 70, 100); circ('#40C4FF', 15, x + 120, 100); circ('#0B0F2A', 5 + a * 3, x + 70 + Math.sin(t) * 4, 100); circ('#0B0F2A', 5 + a * 3, x + 120 + Math.sin(t) * 4, 100);
      line('#40C4FF', x + 70, 152, x + 120, 152 + Math.sin(t * 3) * 4, 4);
      line('#7986CB', x + 175, 70, x + 300, 70, 3); line('#7986CB', x + 300, 70, x + 300, 160, 3); circ('#69F0AE', 4, x + 300, 160); line('#7986CB', x + 175, 130, x + 250, 130, 3); circ('#FF5252', 4, x + 250, 130);
      fillRR('#1A1446', x + 220, GY - 110, 44, 110, 6); circ('#9FA8DA', 14, x + 242, GY - 124); circ(Math.sin(t * 5 + k) > 0 ? '#FF1744' : '#7F0000', 4, x + 242, GY - 124); // silhouette de robot au repos
    }
  } else { // étage 4 : bureau géant, boiseries, cadres avec les héros, grande fenêtre (à gauche, en coordonnées du monde)
    const L = engine.level; const fl = L.floors[4]; const wx0 = fl.from * TILE_SIZE - camX;
    for (let k = first(200); k <= last(200); k++) { const x = k * 200 - ox; fillR('#5D4037', x, 0, 8, GY); fillR('#3E2723', x + 8, 0, 3, GY); }
    fillR('#3E2723', 0, 0, viewW, 22); fillR('#FFD54F', 0, 22, viewW, 3);
    // portraits de tous les héros jouables
    const heroes = HEROES.filter((h) => h.id !== undefined);
    const span = 150;
    for (let k = first(span); k <= last(span); k++) {
      const x = k * span - ox + 30; const h = heroes[((k % heroes.length) + heroes.length) % heroes.length];
      fillRR('#FFD54F', x - 6, 46, 96, 116, 5); fillRR('#3E2723', x, 52, 84, 104, 3); fillRR(h.secondary || '#78909C', x + 4, 56, 76, 96, 2);
      c.save(); c.beginPath(); c.rect(x + 4, 56, 76, 96); c.clip();
      drawCartoonHero(h, x + 16, 66, 52, 86, { walk: 0, airborne: false, vy: 0, sleeping: false, rage: false, pColor: h.primary, sColor: h.secondary });
      c.restore();
      fillRR('#FFD54F', x + 12, 160, 60, 10, 2); text((h.displayName || '').toUpperCase().slice(0, 9), x + 42, 161, '#3E2723', 8, 'center');
    }
    // grande fenêtre sur la nuit
    fillR('#0B1030', wx0 + 10, 60, 130, 250); for (let b = 0; b < 8; b++) fillR('#26376B', wx0 + 16 + b * 15, 140 + (b * 37) % 90, 11, 170 - ((b * 37) % 90)); for (let b = 0; b < 14; b++) fillR('#FFE082', wx0 + 20 + (b * 23) % 110, 160 + (b * 31) % 130, 3, 3);
    strokeR('#FFD54F', wx0 + 10, 60, 130, 250, 5); line('#FFD54F', wx0 + 75, 60, wx0 + 75, 310, 4);
    if (engine.winFall && engine.winFall.phase === 'fall') { for (let b = 0; b < 9; b++) { const a = b * 0.7; line('#0B1030', wx0 + 75, 185, wx0 + 75 + Math.cos(a) * 70, 185 + Math.sin(a) * 100, 18); } }
    // écran géant derrière le Concepteur : il s'allume selon l'attaque
    { const ar = engine.level.arenaC; const bs = engine.level.bossC || engine.level.boss; const sx = viewW / 2 - 190; const sy = 34;
      const word = bs.ticWord; const rest = bs.state === 'REST'; const col = word ? '#FF1744' : rest ? '#2979FF' : '#00E676';
      fillRR('#10161C', sx - 8, sy - 8, 396, 196, 10); strokeRR('#455A64', sx - 8, sy - 8, 396, 196, 10, 3);
      fillR(word ? '#2A0A0F' : rest ? '#0A1A33' : '#06210F', sx, sy, 380, 180);
      for (let y = 0; y < 180; y += 6) fillR('rgba(255,255,255,0.04)', sx, sy + y, 380, 2);
      glow(sx + 190, sy + 90, 200, col, word && Math.trunc(t * 8) % 2 ? 0.35 : 0.15);
      text(word || (rest ? 'ERREUR 500' : 'CONCEPTEUR OS'), sx + 190, sy + 66, col, word ? 30 : 24, 'center');
      text(word ? '⚠ ⚠ ⚠' : rest ? '[ système en panne ]' : '> tout est sous contrôle_', sx + 190, sy + 112, col, 14, 'center'); }
    // bibliothèque et grand bureau à l'arrière-plan, côté arène
    for (let k = first(700); k <= last(700); k++) { const x = k * 700 + 260 - ox; fillRR('#4E342E', x, GY - 150, 120, 150, 3); for (let r = 0; r < 4; r++) { fillR('#3E2723', x + 4, GY - 144 + r * 36, 112, 3); for (let b = 0; b < 8; b++) fillR(['#C62828', '#1565C0', '#F9A825', '#2E7D32'][(b + r) % 4], x + 8 + b * 13, GY - 142 + r * 36 + (b % 2) * 3, 9, 30 - (b % 2) * 3); } }
  }
  // plinthe
  fillR('rgba(0,0,0,0.12)', 0, GY - 14, viewW, 14);
}

/** Ascenseurs : portes d'acier, afficheur d'étage, flèche clignotante quand on peut monter. */
function drawElevators(level, camX, viewW, engine) {
  const t = performance.now() / 1000;
  for (const e of level.elevators) {
    const rx = e.x - camX; if (rx < -120 || rx > viewW + 120) continue;
    const open = engine.elev && engine.elev.from === e.floor && engine.elev.t < 0.4;
    fillRR('#455A64', rx - 8, GY - 128, e.w + 16, 128, 5); strokeRR('#263238', rx - 8, GY - 128, e.w + 16, 128, 5, 2);
    fillRR('#0A1218', rx + 2, GY - 122, e.w - 4, 20, 4); text(`${e.floor}  ▲  ${e.floor + 1}`, rx + e.w / 2, GY - 118, '#69F0AE', 12, 'center');
    const gap = open ? 8 : 0;
    fillR('#B0BEC5', rx + 2, GY - 100, e.w / 2 - 2 - gap, 100); fillR('#90A4AE', rx + e.w / 2 + gap, GY - 100, e.w / 2 - 2 - gap, 100);
    line('#546E7A', rx + e.w / 2, GY - 100, rx + e.w / 2, GY, 2);
    fillR('rgba(255,255,255,0.35)', rx + 8, GY - 92, 6, 70);
    const k = level.keys.find((q) => q.floor === e.floor);
    if (engine.elevNear === e.floor) { // clignotant : vert = prêt, rouge = verrouillé
      const bl = Math.trunc(t * 2.6) % 2 === 0;
      const col = engine.elevReady ? '#69F0AE' : '#FF5252'; c.globalAlpha = bl ? 1 : 0.35;
      polyFill(col, [[rx + e.w / 2 - 12, GY - 146], [rx + e.w / 2 + 12, GY - 146], [rx + e.w / 2, GY - 130]]); c.globalAlpha = 1;
      if (!engine.elevReady) text('🔒', rx + e.w / 2, GY - 176, '#FFFFFF', 18, 'center');
    }
    circ(k && k.got ? '#69F0AE' : '#FF5252', 3.5, rx + e.w + 2, GY - 60);
  }
}

/** Gros ventilateurs de la salle des serveurs : ils soufflent par séquences. */
function drawWinds(level, camX, viewW, engine) {
  const t = performance.now() / 1000;
  for (const w of level.winds) {
    const x0 = w.x - camX; if (x0 + w.w < -40 || x0 > viewW + 40) continue;
    const cx = w.dir < 0 ? x0 + w.w - 10 : x0 + 10; const cy = GY - 120;
    glow(cx, cy, 70, w.active ? '#80D8FF' : (w.warn ? '#FFD54F' : '#455A64'), w.active ? 0.35 : 0.2);
    fillRR('#263238', cx - 46, cy - 46, 92, 92, 10); strokeRR('#607D8B', cx - 46, cy - 46, 92, 92, 10, 3); circ('#0A1218', 38, cx, cy);
    const sp = w.active ? 22 : (w.warn ? 6 : 1.2);
    for (let a = 0; a < 4; a++) { const an = t * sp + a * 1.571; polyFill('#90A4AE', [[cx, cy], [cx + Math.cos(an) * 36, cy + Math.sin(an) * 36], [cx + Math.cos(an + 0.6) * 32, cy + Math.sin(an + 0.6) * 32]]); }
    circ('#455A64', 6, cx, cy);
    if (w.active) {
      c.globalAlpha = 0.5;
      for (let k = 0; k < 7; k++) { const ph = ((t * 1.8 + k * 0.31) % 1); const y = GY - 20 - ((k * 37) % 140); const x = w.dir < 0 ? x0 + w.w - ph * w.w : x0 + ph * w.w; line('#E1F5FE', x, y, x - w.dir * -26 * -1, y, 2.5); }
      c.globalAlpha = 1;
    }
    if (w.warn) text('⚠', cx, cy - 66, '#FFD54F', 18, 'center');
  }
}

/** Arc électrique (remplace la colonne de feu dans la salle des serveurs). */
function drawArcTrap(trap, rx, ry, w, phase) {
  const t = performance.now() / 1000; const cx = rx + w / 2;
  fillRR('#263238', rx + 3, ry - 12, w - 6, 12, 3); fillR('#40C4FF', cx - 3, ry - 16, 6, 6); circ('#80D8FF', 4, cx, ry - 18);
  if (phase === FireTrapPhase.WARNING) { if (Math.sin(t * 24) > 0) { glow(cx, ry - 18, 34, '#FFD54F', 0.7); line('#FFD54F', cx, ry - 18, cx + 6, ry - 44, 2); } return; }
  if (phase !== FireTrapPhase.ERUPTING) { c.globalAlpha = 0.5 + 0.3 * Math.sin(t * 5); circ('#40C4FF', 3, cx, ry - 18); c.globalAlpha = 1; return; }
  const top = ry - trap.geyserHeight;
  glow(cx, (top + ry) / 2, 90, '#40C4FF', 0.35);
  for (let k = 0; k < 3; k++) {
    c.beginPath(); c.moveTo(cx, ry - 18);
    const n = 9;
    for (let i = 1; i <= n; i++) { const yy = ry - 18 - (i / n) * (ry - 18 - top); const jx = Math.sin(t * 50 + i * 2.3 + k * 1.9) * (14 - k * 3); c.lineTo(cx + jx, yy); }
    c.strokeStyle = k === 0 ? '#FFFFFF' : '#40C4FF'; c.lineWidth = k === 0 ? 2.4 : 4; c.globalAlpha = k === 0 ? 1 : 0.65; c.stroke(); c.globalAlpha = 1;
  }
}

function drawCleanBot(en, camX) { // robot de ménage : disque qui lisse le sol
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  oval('#37474F', rx - 2, ry + h - 24, w + 4, 24); oval('#ECEFF1', rx + 2, ry + h - 34, w - 4, 26); ovalS('#78909C', rx + 2, ry + h - 34, w - 4, 26, 2);
  circ(Math.sin(t * 6) > 0 ? '#69F0AE' : '#1B5E20', 4, rx + w / 2, ry + h - 24); circ('#263238', 5, rx + 9, ry + h - 20); circ('#263238', 5, rx + w - 9, ry + h - 20);
  line('#FFD54F', rx + w / 2, ry + h - 34, rx + w / 2, ry + h - 46, 3); circ('#FF7043', 4, rx + w / 2, ry + h - 48);
}
function drawPrinterMon(en, camX) { // imprimante qui saute et crache des feuilles
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000;
  fillRR('#CFD8DC', rx, ry + 8, w, h - 8, 5); strokeRR('#455A64', rx, ry + 8, w, h - 8, 5, 2); fillR('#263238', rx + 5, ry + 14, w - 10, 6);
  const p = (t * 4 + en.id) % 1; fillR('#FFFFFF', rx + 7, ry - 4 - p * 6, w - 14, 14); line('#90A4AE', rx + 10, ry + 1 - p * 6, rx + w - 10, ry + 1 - p * 6, 1.2);
  circ('#EF5350', 2.6, rx + w - 8, ry + 28); circ('#FFFFFF', 3, rx + 10, ry + 26); circ('#FFFFFF', 3, rx + 22, ry + 26); circ('#1B1B1B', 1.4, rx + 11, ry + 26); circ('#1B1B1B', 1.4, rx + 23, ry + 26);
}
function drawZapBot(en, camX) { // petit robot à antenne, des étincelles lui sortent de la tête
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000; const dir = en.vx >= 0 ? 1 : -1;
  fillRR('#546E7A', rx + 4, ry + 14, w - 8, h - 24, 6); strokeRR('#263238', rx + 4, ry + 14, w - 8, h - 24, 6, 2); fillRR('#37474F', rx + 8, ry + 18, w - 16, 12, 3);
  circ('#FFEB3B', 3.5, rx + w / 2 + dir * 5, ry + 24); circ('#FFEB3B', 3.5, rx + w / 2 - dir * 5, ry + 24);
  line('#90A4AE', rx + w / 2, ry + 14, rx + w / 2, ry + 3, 2.4); circ('#FFEB3B', 3, rx + w / 2, ry + 2);
  if (Math.sin(t * 18 + en.id) > 0.3) { line('#80D8FF', rx + w / 2, ry + 2, rx + w / 2 + 9, ry - 5, 2); line('#80D8FF', rx + w / 2 + 9, ry - 5, rx + w / 2 + 5, ry - 11, 2); }
  const st = Math.sin(t * 8) * 3; fillRR('#263238', rx + 6 + st, ry + h - 10, 12, 10, 3); fillRR('#263238', rx + w - 18 - st, ry + h - 10, 12, 10, 3);
}
function drawPatrolRobot(en, camX) { // robot patrouilleur : visière rouge
  const rx = en.x - camX; const ry = en.y; const w = en.width; const h = en.height; const t = performance.now() / 1000; const dir = en.vx >= 0 ? 1 : -1;
  fillRR('#9FA8DA', rx + 3, ry + 16, w - 6, h - 28, 6); strokeRR('#283593', rx + 3, ry + 16, w - 6, h - 28, 6, 2);
  fillRR('#C5CAE9', rx + 7, ry + 1, w - 14, 18, 6); strokeRR('#283593', rx + 7, ry + 1, w - 14, 18, 6, 2);
  fillRR('#1A1446', rx + 9 + (dir > 0 ? 6 : 0), ry + 6, w - 24, 7, 3); fillR(Math.sin(t * 6) > 0 ? '#FF1744' : '#B71C1C', rx + 11 + (dir > 0 ? 8 : 0) + Math.sin(t * 3) * 2, ry + 8, w - 30, 3);
  const st = Math.sin(t * 7) * 4; line('#283593', rx + 10, ry + h - 14, rx + 10 + st, ry + h - 1, 6); line('#283593', rx + w - 10, ry + h - 14, rx + w - 10 - st, ry + h - 1, 6);
  circ('#69F0AE', 2.5, rx + w / 2, ry + 26);
}

/** Cabine d'ascenseur plein écran : authentification de la clé USB, montée, « ding ». */
function drawElevatorScene(engine, viewW, viewH) {
  const e = engine.elev; const t = e.t;
  const a = t < 0.4 ? t / 0.4 : t < 9.4 ? 1 : Math.max(0, 1 - (t - 9.4) / 0.6);
  if (a <= 0) return;
  c.save(); c.globalAlpha = a;
  const shake = t > 1.6 && t < 9.2 ? Math.sin(t * 60) * 0.9 : 0;
  c.translate(shake, 0);
  const g = c.createLinearGradient(0, 0, viewW, 0); g.addColorStop(0, '#78909C'); g.addColorStop(0.5, '#CFD8DC'); g.addColorStop(1, '#78909C'); c.fillStyle = g; c.fillRect(-10, 0, viewW + 20, viewH);
  for (let x = 0; x < viewW; x += 90) fillR('rgba(0,0,0,0.12)', x, 0, 3, viewH);
  const fy = viewH - 70;
  fillR('#455A64', -10, fy, viewW + 20, 80); fillR('#263238', -10, fy, viewW + 20, 5);
  line('#B0BEC5', 20, viewH * 0.48, viewW - 20, viewH * 0.48, 8); line('#78909C', 20, viewH * 0.48 + 5, viewW - 20, viewH * 0.48 + 5, 2);
  // afficheur d'étage
  const dispW = 150; const dx = viewW / 2 - dispW / 2;
  fillRR('#0A1218', dx, 18, dispW, 64, 8); strokeRR('#546E7A', dx, 18, dispW, 64, 8, 3);
  const asc = t > 1.7 && t < 9.3; const shown = t < 4.6 ? e.from : (t < 7.4 ? (e.to > e.from ? e.from + 0.5 : e.from) : e.to);
  const label = Number.isInteger(shown) ? String(shown) : `${e.from}→${e.to}`;
  text(label, viewW / 2, 26, '#FF9100', 40, 'center');
  text(asc ? (Math.trunc(t * 4) % 2 ? '▲' : '△') : '•', dx + 20, 32, '#FF9100', 22, 'center');
  // lecteur USB et message
  const px = viewW - 180; fillRR('#37474F', px, viewH * 0.3, 140, 120, 8); strokeRR('#90A4AE', px, viewH * 0.3, 140, 120, 8, 2);
  fillRR('#B0BEC5', px + 50, viewH * 0.3 + 14, 40, 18, 3); fillR('#263238', px + 56, viewH * 0.3 + 18, 28, 10); 
  const auth = t < 0.5 ? 0 : t < 1.1 ? 1 : 2;
  if (auth === 1) { text('LECTURE…', px + 70, viewH * 0.3 + 46, '#FFEB3B', 12, 'center'); fillR('#263238', px + 14, viewH * 0.3 + 70, 112, 8); fillR('#FFEB3B', px + 14, viewH * 0.3 + 70, 112 * Math.min(1, (t - 0.5) / 0.6), 8); }
  if (auth === 2) { text('ACCÈS', px + 70, viewH * 0.3 + 44, '#69F0AE', 15, 'center'); text('AUTORISÉ ✔', px + 70, viewH * 0.3 + 66, '#69F0AE', 15, 'center'); circ('#69F0AE', 5, px + 70, viewH * 0.3 + 100); }
  if (auth === 0) text('CLÉ USB', px + 70, viewH * 0.3 + 52, '#80D8FF', 13, 'center');
  // le héros dans la cabine
  const hero = engine.hero; const hw = 46; const hh = 70;
  if (hero) drawCartoonHero(hero, viewW * 0.34, fy - hh + 6, hw, hh, { walk: 0, airborne: false, vy: 0, sleeping: false, rage: false, pColor: hero.primary, sColor: hero.secondary });
  if (t > 1.5 && t < 9.2) for (let k = 0; k < 3; k++) { const u = ((t * 0.35 + k / 3) % 1); text(k % 2 ? '♫' : '♪', viewW * (0.2 + k * 0.25) + Math.sin(t * 2 + k) * 10, viewH * 0.5 - u * 110, 'rgba(38,50,56,' + (0.55 * (1 - u)).toFixed(2) + ')', 22, 'center'); } // musique d'ascenseur
  // « ding » : flash blanc très court
  if (t > 9.3 && t < 9.5) { c.globalAlpha = 0.35; fillR('#FFFFFF', -10, 0, viewW + 20, viewH); }
  c.restore();
}

/** Chute par la fenêtre : façade qui défile, le héros tournoie et rapetisse, éclats de verre. */
function drawFallScene(engine, viewW, viewH) {
  const f = engine.winFall; if (f.phase !== 'fall') return;
  const t = f.t; const a = Math.min(1, t / 0.25);
  c.save(); c.globalAlpha = a;
  const g = c.createLinearGradient(0, 0, 0, viewH); g.addColorStop(0, '#0B1030'); g.addColorStop(1, '#26376B'); c.fillStyle = g; c.fillRect(0, 0, viewW, viewH);
  // façade et fenêtres qui remontent
  const sp = 900 + t * 500;
  for (let col = 0; col < 3; col++) for (let k = -1; k < 14; k++) {
    const y = ((k * 120 - t * sp) % 1560 + 1560) % 1560 - 120; const x = viewW * (0.12 + col * 0.38);
    fillR('#1E2A55', x, y, 70, 80); fillR(((k + col) % 3 === 0) ? '#FFE082' : '#0F1736', x + 6, y + 6, 58, 68);
  }
  // le héros
  const hero = engine.hero; const hy = viewH * 0.12 + t * (viewH * 0.3); const sc = Math.max(0.3, 1 - t * 0.28); const cx = viewW / 2; 
  if (hero) { c.save(); c.translate(cx, hy); c.rotate(t * 7); c.scale(sc, sc); drawCartoonHero(hero, -30, -45, 60, 90, { walk: t * 20, airborne: true, vy: 500, sleeping: false, rage: false, pColor: hero.primary, sColor: hero.secondary }); c.restore(); }
  if (t < 1.4) text('AAAAAH !', cx, viewH * 0.06 + 20, '#FFFFFF', 30, 'center');
  if (t < 0.6) { for (let k = 0; k < 12; k++) { const an = k * 0.52; const r = t * 520; polyFill('rgba(200,235,255,0.8)', [[cx + Math.cos(an) * r, viewH * 0.3 + Math.sin(an) * r], [cx + Math.cos(an) * r + 14, viewH * 0.3 + Math.sin(an) * r + 6], [cx + Math.cos(an) * r + 4, viewH * 0.3 + Math.sin(an) * r + 16]]); } }
  const fade = Math.max(0, (t - 2.0) / 0.4); if (fade > 0) { c.globalAlpha = Math.min(1, fade); fillR('#000000', 0, 0, viewW, viewH); }
  c.restore();
}
