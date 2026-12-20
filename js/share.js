// Carte de score partageable (canvas → PNG) + partage natif ou solutions de repli.
import { drawHeroAvatar } from './renderer.js';

const W = 1080;
const H = 1350;

function roundRect(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/**
 * @param {object} d { hero, levelName, score, pigs, stars:boolean[]|null, time:string|null, code, win:boolean }
 * @returns {HTMLCanvasElement}
 */
export function drawShareCard(d) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');

  // fond nuit + halo aux couleurs du héros
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#07191f');
  bg.addColorStop(1, '#153a45');
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  const halo = c.createRadialGradient(W / 2, 470, 20, W / 2, 470, 520);
  halo.addColorStop(0, `${d.hero.primary}55`);
  halo.addColorStop(1, 'transparent');
  c.fillStyle = halo;
  c.fillRect(0, 0, W, H);

  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  const font = (px) => `900 ${px}px ui-monospace, Menlo, Consolas, monospace`;

  c.fillStyle = '#ffcc00';
  c.font = font(64);
  c.fillText('SebForGameTourette', W / 2, 120);
  c.fillStyle = '#00e5ff';
  c.font = font(34);
  c.fillText(d.win ? 'NIVEAU TERMINÉ' : 'PARTIE TERMINÉE', W / 2, 176);

  // avatar
  const size = 340;
  c.save();
  c.translate((W - size) / 2, 250);
  c.fillStyle = '#0d0618';
  roundRect(c, -20, -20, size + 40, size + 40, 40);
  c.fill();
  c.lineWidth = 8;
  c.strokeStyle = d.hero.secondary;
  c.stroke();
  drawHeroAvatar(c, d.hero, size);
  c.restore();

  c.fillStyle = '#ffffff';
  c.font = font(78);
  c.fillText(d.hero.displayName.toUpperCase(), W / 2, 700);
  c.fillStyle = '#ffd54f';
  c.font = font(34);
  c.fillText(d.levelName, W / 2, 750);

  if (d.stars) {
    c.font = font(96);
    d.stars.forEach((on, i) => {
      c.fillStyle = on ? '#ffd700' : '#4a3b6b';
      c.fillText('★', W / 2 + (i - 1) * 120, 860);
    });
  }

  c.fillStyle = '#ffd700';
  c.font = font(120);
  c.fillText(String(d.score), W / 2, 1000);
  c.fillStyle = '#b9a8e0';
  c.font = font(34);
  const sub = [`SCORE`, `${d.pigs} objets`, d.time].filter(Boolean).join('  ·  ');
  c.fillText(sub, W / 2, 1050);

  // code de défi
  c.fillStyle = '#1a1128';
  roundRect(c, 90, 1110, W - 180, 150, 28);
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = '#00e5ff';
  c.stroke();
  c.fillStyle = '#00e5ff';
  c.font = font(28);
  c.fillText('CODE DE DÉFI : BATS MON SCORE !', W / 2, 1165);
  c.fillStyle = '#ffffff';
  c.font = font(52);
  c.fillText(d.code, W / 2, 1231);

  return cv;
}

export const canvasToBlob = (cv) => new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));

/**
 * Essaie le partage natif (image + texte). Renvoie 'shared' | 'cancelled' | 'unsupported'.
 */
export async function nativeShare(blob, text) {
  try {
    const file = new File([blob], 'sebforgametourette-score.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  return 'unsupported';
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { return false; }
}
