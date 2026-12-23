// Générateur de niveaux (équivalent de LevelGenerator.kt).
import {
  Balloon, Bird, Block, Spring, BlockType, BossPig, BossPigState, CoinItem, Enemy, EnemyType, FireTrap, FlagPole, Pipe, SandShark, StreetPole, SwitchBox,
} from './entities.js';

export const TILE_SIZE = 40;
export const GROUND_Y = 360;

export const BgType = Object.freeze({
  CLOUD_SMALL: 'CLOUD_SMALL',
  CLOUD_LARGE: 'CLOUD_LARGE',
  HILL_SMALL: 'HILL_SMALL',
  HILL_LARGE: 'HILL_LARGE',
  BUSH_SMALL: 'BUSH_SMALL',
  BUSH_LARGE: 'BUSH_LARGE',
  TOMB: 'TOMB',
  DEADTREE: 'DEADTREE',
  BARN: 'BARN',
  HAYSTACK: 'HAYSTACK',
  SPA_PLANT: 'SPA_PLANT',
  SPA_SAUNA: 'SPA_SAUNA',
  SPA_TOWELS: 'SPA_TOWELS',
  SPA_BASIN: 'SPA_BASIN',
  HOSP_BED: 'HOSP_BED',
  PLAY_SLIDE: 'PLAY_SLIDE',
  OFF_DESK: 'OFF_DESK',
  OFF_CLOCK: 'OFF_CLOCK',
  OFF_DOOR: 'OFF_DOOR',
  PLAY_POOL: 'PLAY_POOL',
  PLAY_FRAME: 'PLAY_FRAME',
  HOSP_DRIP: 'HOSP_DRIP',
  HOSP_SIGN: 'HOSP_SIGN',
  PILLOWHILL: 'PILLOWHILL',
  NEON_SIGN: 'NEON_SIGN',
  CRANE: 'CRANE',
  WORKSIGN: 'WORKSIGN',
  BUILDING_A: 'BUILDING_A',
  BUILDING_B: 'BUILDING_B',
  BUILDING_C: 'BUILDING_C',
  WINDOW: 'WINDOW',
  SOFA: 'SOFA',
  SHELF: 'SHELF',
  PLANT: 'PLANT',
  FRAME: 'FRAME',
  PALM: 'PALM',
  UMBRELLA: 'UMBRELLA',
  SANDCASTLE: 'SANDCASTLE',
  PLANET: 'PLANET',
  RINGPLANET: 'RINGPLANET',
  ASTEROID: 'ASTEROID',
});

const bg = (x, y, type) => ({ x, y, type });

// ---------------------------------------------------------------- arènes de boss
/** Mur d'entrée (2 de haut) + barrière de sortie (4 de haut, levée à la mort du boss). Renvoie les bornes en px. */
function addArena(blocks, startTile, endTile, idBase) {
  let id = idBase;
  for (let h = 1; h <= 2; h++) {
    blocks.push(new Block({ id: id++, x: startTile * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.CASTLE_WALL }));
  }
  for (let h = 1; h <= 4; h++) {
    blocks.push(new Block({ id: id++, x: endTile * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ARENA_BARRIER }));
  }
  return { left: startTile * TILE_SIZE + 40, right: endTile * TILE_SIZE - 20 };
}

export function makeBoss(kind, arena) {
  const mid = (arena.left + arena.right) / 2;
  const hp = { sandman: 4, vampire: 4, cowship: 5, masseuse: 4, surgeon: 4, clown: 4, gamemaster: 4, pdg: 9 }[kind] ?? 3; // les derniers mondes : boss plus costauds
  const base = { kind, health: hp, maxHealth: hp, state: BossPigState.INTRO };
  switch (kind) {
    case 'bat': return new BossPig({ ...base, x: mid - 48, y: -100, width: 96, height: 56 });
    case 'lamp': return new BossPig({ ...base, x: arena.right - 120, y: GROUND_Y - 170, width: 84, height: 170 });
    case 'cat': return new BossPig({ ...base, x: arena.right - 160, y: GROUND_Y - 96, width: 130, height: 96 });
    case 'shark': return new BossPig({ ...base, x: mid - 48, y: GROUND_Y, width: 96, height: 140 });
    case 'alien': return new BossPig({ ...base, x: mid - 52, y: GROUND_Y - 100, width: 104, height: 100 });
    case 'dragon': return new BossPig({ ...base, x: mid - 75, y: -130, width: 150, height: 88 });
    case 'sandman': return new BossPig({ ...base, x: mid - 55, y: -100, width: 110, height: 76 });
    case 'vampire': return new BossPig({ ...base, x: arena.right - 120, y: GROUND_Y - 104, width: 66, height: 104 });
    case 'cowship': return new BossPig({ ...base, x: mid - 70, y: -100, width: 140, height: 70 });
    case 'masseuse': return new BossPig({ ...base, x: arena.right - 110, y: GROUND_Y - 112, width: 74, height: 112 });
    case 'gamemaster': return new BossPig({ ...base, x: arena.right - 110, y: GROUND_Y - 110, width: 66, height: 110 });
    case 'pdg': return new BossPig({ ...base, x: arena.right - 170, y: GROUND_Y - 190, width: 130, height: 190 });
    case 'clown': return new BossPig({ ...base, x: arena.right - 120, y: GROUND_Y - 120, width: 80, height: 120 });
    case 'surgeon': return new BossPig({ ...base, x: arena.right - 110, y: GROUND_Y - 110, width: 70, height: 110 });
    default: return new BossPig({ x: 92 * TILE_SIZE, y: GROUND_Y - 66, health: 3, maxHealth: 3 });
  }
}

export function generateWorld1_1() {
  const blocks = [];
  const pipes = [];
  const coins = [];
  const enemies = [];
  const fireTraps = [];
  const bgElements = [];

  let blockId = 1;
  let pipeId = 1;
  let coinId = 1;
  let enemyId = 1;

  const levelLengthTiles = 125;
  const levelWidth = levelLengthTiles * TILE_SIZE;

  // 1. Sol avec des trous (tuiles, bornes incluses) : ils remplacent les anciens geysers de feu
  const holeTiles = []; // plus de trous : trampolines, boue et rochers à la place (plus bas)
  const isHole = (tx) => holeTiles.some(([lo, hi]) => tx >= lo && tx <= hi);
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    if (isHole(tx)) continue;
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }

  const addPipe = (tileX, heightInTiles) => {
    const pipeX = tileX * TILE_SIZE;
    const pipeTopY = GROUND_Y - heightInTiles * TILE_SIZE;
    const pipeWidth = 64;
    const totalHeight = heightInTiles * TILE_SIZE;
    pipes.push(new Pipe({ id: pipeId++, x: pipeX, topY: pipeTopY, width: pipeWidth, height: totalHeight }));
    blocks.push(new Block({ id: blockId++, x: pipeX, y: pipeTopY, width: pipeWidth, height: 24, type: BlockType.PIPE_TOP }));
    blocks.push(new Block({ id: blockId++, x: pipeX, y: pipeTopY + 24, width: pipeWidth, height: totalHeight - 24, type: BlockType.PIPE_BODY }));
  };

  // Tuyaux téléporteurs
  addPipe(14, 2);
  addPipe(28, 3);
  addPipe(40, 4);
  addPipe(60, 2);
  addPipe(76, 3);

  const addMystery = (tileX, tileYFromGround, power = null) => {
    blocks.push(new Block({ id: blockId++, x: tileX * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1, power }));
  };
  const addBrick = (tileX, tileYFromGround) => {
    blocks.push(new Block({ id: blockId++, x: tileX * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  };
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));

  // Set 1 (intro)
  addMystery(7, 3, 'grow');
  addBrick(8, 3);
  addMystery(9, 3);
  addBrick(10, 3);
  addMystery(11, 3);
  for (let tx = 8; tx <= 10; tx++) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);

  // Set 2 (blocs hauts)
  addMystery(18, 3);
  addBrick(19, 3);
  addMystery(20, 3);
  addMystery(19, 6, 'boots');

  // Plateforme au-dessus du premier trou
  addBrick(23, 3);
  addPig(23 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);

  // Set 3 (milieu de niveau)
  for (let tx = 32; tx <= 36; tx++) {
    if (tx === 34) addMystery(tx, 3, 'star');
    else addBrick(tx, 3);
  }
  for (let tx = 33; tx <= 35; tx++) addPig(tx * TILE_SIZE + 6, GROUND_Y - 4.5 * TILE_SIZE);

  // Set 4 (au-dessus du deuxième trou)
  addBrick(49, 3);
  addMystery(50, 3, 'life');
  addPig(49.5 * TILE_SIZE, GROUND_Y - 4.5 * TILE_SIZE);

  // Set 5 (canopée)
  for (let tx = 64; tx <= 67; tx++) {
    addBrick(tx, 4);
    if (tx % 2 === 0) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  }

  // Au-dessus du troisième trou
  // (brique à 68 retirée : elle était au-dessus d'un rocher, donc inaccessible)
  addPig(68 * TILE_SIZE + 6, GROUND_Y - 4.5 * TILE_SIZE);

  // 3. Arène du boss (tuiles 85 à 97)
  for (let h = 1; h <= 2; h++) {
    blocks.push(new Block({ id: blockId++, x: 85 * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.CASTLE_WALL }));
  }

  const boss = new BossPig({ x: 92 * TILE_SIZE, y: GROUND_Y - 66, health: 3, maxHealth: 3 });

  // 4. Escalier jusqu'au drapeau
  // (plus d'escalier : on se place devant la porte et on appuie sur ↓)

  // Ennemis avant le boss (la parité de l'id est lue après incrément, comme en Kotlin)
  for (const tile of [8, 12, 17, 26, 33, 38, 44, 55, 63, 73]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -60 : 60, type: EnemyType.GROUND_WALKER }));
  }
  for (const tile of [21, 35, 52]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 110, baseY: GROUND_Y - 110, vx: -45, type: EnemyType.FLYER }));
  }
  for (const tile of [19, 33, 54, 72]) { // grenouilles sauteuses (remplacent les canons) : loin des tuyaux
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 34, vx: 0, type: EnemyType.FROG, height: 34, shootCooldown: 0.6 + (enemyId % 3) * 0.5 }));
  }

  // À la place des anciens trous : trampolines, flaques de boue, rochers à enjamber
  const springs = [25, 57].map((t, i) => new Spring({ id: i + 1, x: t * TILE_SIZE, y: GROUND_Y - 22 }));
  const mud = [{ x: 48 * TILE_SIZE, width: 3 * TILE_SIZE }, { x: 36 * TILE_SIZE, width: 2 * TILE_SIZE }];
  // Averses : zones de pluie légère avec des flaques bleues qui ralentissent un peu (copiées avec le niveau doublé)
  const rainZones = [{ x: 30 * TILE_SIZE, width: 15 * TILE_SIZE }, { x: 62 * TILE_SIZE, width: 20 * TILE_SIZE }];
  for (const t of [31, 43, 64, 72]) mud.push({ x: t * TILE_SIZE, width: 60, kind: 'puddle' });
  for (const t of [46, 68, 81]) {
    blocks.push(new Block({ id: blockId++, x: t * TILE_SIZE, y: GROUND_Y - TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ROCK }));
  }

  // Avions en papier : partent quand le joueur approche, traversent à hauteur de tête (écrasables)
  for (const tile of [30, 58, 78]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 88, baseY: GROUND_Y - 88, vx: -200, type: EnemyType.PLANE, height: 28 }));
  }
  // Oiseaux : patrouillent haut dans le ciel et lâchent des fientes qui ralentissent
  const birds = [[24, 300], [47, 340], [66, 320], [90, 260]].map(([tile, range], i) => new Bird({
    id: i + 1, x: tile * TILE_SIZE, y: GROUND_Y - 140 - (i % 2) * 16, vx: i % 2 ? 80 : -80,
    minX: tile * TILE_SIZE - range, maxX: tile * TILE_SIZE + range, dropTimer: 1.5 + i * 0.7,
  }));
  // Ballons à ramasser
  const balloonColors = ['#FF5252', '#40C4FF', '#FFD600', '#69F0AE', '#E040FB'];
  const balloons = [].map((tile, i) => new Balloon({
    id: i + 1, x: tile * TILE_SIZE + 20, y: GROUND_Y - 130 - (i % 3) * 22, color: balloonColors[i % balloonColors.length],
  }));

  const flagPole = new FlagPole(110 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);

  // Château
  const castleX = 114 * TILE_SIZE;
  for (let cx = 114; cx <= 120; cx++) {
    for (let cy = 1; cy <= 4; cy++) {
      blocks.push(new Block({ id: blockId++, x: cx * TILE_SIZE, y: GROUND_Y - cy * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: cy === 4 && cx % 2 === 1 ? BlockType.CASTLE_BATTLEMENT : BlockType.CASTLE_WALL }));
    }
  }

  // Décor
  for (let i = 0; i < 12; i++) {
    const baseX = i * 400;
    bgElements.push(bg(baseX + 50, 60 + (i % 3) * 20, BgType.CLOUD_LARGE));
    bgElements.push(bg(baseX + 260, 40 + (i % 2) * 25, BgType.CLOUD_SMALL));
    bgElements.push(bg(baseX + 80, GROUND_Y, BgType.HILL_LARGE));
    bgElements.push(bg(baseX + 220, GROUND_Y, BgType.HILL_SMALL));
    bgElements.push(bg(baseX + 130, GROUND_Y, BgType.BUSH_SMALL));
    bgElements.push(bg(baseX + 320, GROUND_Y, BgType.BUSH_LARGE));
  }

  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes, coins, enemies, fireTraps, boss, flagPole,
    springs, mud, rainZones, birds, balloons, holes: holeTiles.map(([lo, hi]) => [lo * TILE_SIZE, (hi + 1) * TILE_SIZE]),
    backgroundElements: bgElements, castleX, levelNumber: 1,
    arena: { left: 85 * TILE_SIZE + 40, right: 97 * TILE_SIZE - 20 },
  };
}

/**
 * Niveau 2 : enfer volcanique. Lave active entre de petites îles, nuées d'ennemis volants,
 * tirs croisés — et le multi-saut aérien est désactivé.
 */
export function generateWorld1_2() {
  const blocks = [];
  const pipes = [];
  const coins = [];
  const enemies = [];
  const fireTraps = [];
  const bgElements = [];

  let blockId = 2000;
  let coinId = 2000;
  let enemyId = 2000;
  let trapId = 200;

  const levelLengthTiles = 130;
  const levelWidth = levelLengthTiles * TILE_SIZE;

  const safeIslandSpans = [
    [0, 5], [14, 16], [24, 26], [35, 37], [46, 48], [58, 60], [70, 72], [82, 84], [92, 129],
  ];
  const isSafeTile = (tx) => safeIslandSpans.some(([a, b]) => tx >= a && tx <= b);

  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }

  // Huit colonnes de flamme d'une case : une petite flamme au ras du sol, puis (2 à 6 s plus tard, au hasard)
  // un avertissement d'une seconde, et la colonne monte jusqu'en haut de l'écran pendant une seconde.
  for (const col of [10, 21, 31, 42, 53, 65, 77, 88]) {
    fireTraps.push(new FireTrap({
      id: trapId++, x: col * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, geyserHeight: GROUND_Y + 20, column: true,
    }));
  }

  const addPlatform = (tileX, tileYFromGround, widthTiles = 2) => {
    for (let w = 0; w < widthTiles; w++) {
      blocks.push(new Block({ id: blockId++, x: (tileX + w) * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK }));
    }
  };
  const addMystery = (tileX, tileYFromGround) => {
    blocks.push(new Block({ id: blockId++, x: tileX * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  };

  addPlatform(8, 3, 2);
  addPlatform(11, 3, 2);

  addPlatform(19, 3, 2);
  addPlatform(22, 3, 1);

  addPlatform(29, 3, 2);
  addMystery(31, 3);
  addPlatform(33, 3, 2);

  addPlatform(40, 3, 2);
  addPlatform(43, 3, 2);

  addPlatform(51, 3, 2);
  addMystery(53, 4);
  addPlatform(55, 3, 2);

  addPlatform(63, 3, 2);
  addPlatform(66, 3, 2);

  addPlatform(75, 3, 2);
  addPlatform(78, 3, 2);

  addPlatform(87, 3, 2);
  addPlatform(89, 3, 2);

  const pigPositions = [[9, 4], [12, 5], [20, 4.5], [30, 4], [41, 4.5], [52, 4], [64, 4.5], [76, 4], [88, 4.5]];
  for (const [tx, ty] of pigPositions) {
    coins.push(new CoinItem({ id: coinId++, x: tx * TILE_SIZE + 6, y: GROUND_Y - ty * TILE_SIZE }));
  }

  // Plus d'oiseaux, de chauves-souris ni de canons : seulement des petites bêtes de lave qui marchent
  // Quatre créatures de volcan (+35 % d'ennemis, certains par deux)
  const volcSkins = ['drake', 'lavablob', 'golem', 'imp'];
  [14, 20, 26, 31, 36, 47, 52, 58, 64, 70, 76, 83, 87].forEach((tile, i) => {
    const id = enemyId++; const skin = volcSkins[i % 4];
    const sp = skin === 'golem' ? 42 : skin === 'imp' ? 78 : 60;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 40, vx: enemyId % 2 === 0 ? -sp : sp, type: EnemyType.GROUND_WALKER, skin }));
  });

  // (plus d'escalier : on se place devant la porte et on appuie sur ↓)

  const flagPole = new FlagPole(120 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);

  const castleX = 123 * TILE_SIZE;
  for (let cx = 123; cx <= 127; cx++) {
    for (let cy = 1; cy <= 4; cy++) {
      blocks.push(new Block({ id: blockId++, x: cx * TILE_SIZE, y: GROUND_Y - cy * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: cy === 4 && cx % 2 === 1 ? BlockType.CASTLE_BATTLEMENT : BlockType.CASTLE_WALL }));
    }
  }

  for (let i = 0; i < 14; i++) {
    const baseX = i * 400;
    bgElements.push(bg(baseX + 40, 50 + (i % 3) * 20, BgType.CLOUD_LARGE));
    bgElements.push(bg(baseX + 240, 40 + (i % 2) * 20, BgType.CLOUD_SMALL));
    bgElements.push(bg(baseX + 80, GROUND_Y, BgType.HILL_LARGE));
    bgElements.push(bg(baseX + 220, GROUND_Y, BgType.HILL_SMALL));
  }

  // Boss final : le dragon de lave
  const arena = addArena(blocks, 95, 109, 9500);
  const defeatedBoss = makeBoss('dragon', arena);

  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes, coins, enemies, fireTraps, boss: defeatedBoss, flagPole,
    backgroundElements: bgElements, castleX, levelNumber: 2, arena,
  };
}

/**
 * Niveau « La Rave de la forêt » : une clairière dans le noir où les bêtes font la fête.
 * Hérissons qui dansent, lapins sauteurs, hiboux à lunettes qui lâchent des confettis, enceintes qui rebondissent.
 * Pour atteindre le drapeau, il faut lancer la sono (la table de mixage, ↓ à son contact). Boss : le DJ chauve-souris.
 */
export function generateWorldRave() {
  const blocks = []; const coins = []; const enemies = [];
  let blockId = 1; let coinId = 1; let enemyId = 1;
  const levelLengthTiles = 125;
  const levelWidth = levelLengthTiles * TILE_SIZE;

  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }
  const addMystery = (tx, ty, power = null) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - ty * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1, power }));
  const addBrick = (tx, ty) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - ty * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  const addCoin = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));
  const coinRow = (tx0, tx1, ty) => { for (let tx = tx0; tx <= tx1; tx++) addCoin(tx * TILE_SIZE + 6, GROUND_Y - ty * TILE_SIZE); };

  // Entrée de la fête
  addMystery(6, 3, 'grow'); addBrick(7, 3); addMystery(8, 3); addBrick(9, 3);
  coinRow(7, 9, 5);
  // Première piste de danse : plate-forme de caisses et bottes
  for (let tx = 21; tx <= 24; tx++) { if (tx === 22) addMystery(tx, 3, 'boots'); else addBrick(tx, 3); }
  coinRow(21, 24, 4.5);
  // Deuxième piste : le bloc étoile
  for (const tx of [38, 39, 41, 42]) addBrick(tx, 3);
  addMystery(40, 3, 'star');
  coinRow(38, 42, 4.5);
  // Estrade haute
  for (const tx of [60, 62, 63]) addBrick(tx, 4);
  addMystery(61, 4, 'life');
  coinRow(60, 63, 5.5);
  for (const tx of [76, 77, 78]) addBrick(tx, 3);
  addCoin(77 * TILE_SIZE + 6, GROUND_Y - 4.5 * TILE_SIZE);

  // Piles d'enceintes à enjamber
  for (const tx of [17, 33, 47]) blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ROCK }));

  // Scène cachée de la sono (tuiles 68-72) : un petit podium d'enceintes, la table de mixage est dessus, dans la pénombre
  for (const [tx, hh] of [[68, 1], [69, 2], [70, 2], [71, 2], [72, 1]]) {
    for (let h = 1; h <= hh; h++) blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ROCK }));
  }

  // Scène du DJ : mur d'entrée (tuile 85) puis arène 85-97 ; le boss vole, pas de barrière de sortie
  for (let h = 1; h <= 2; h++) blocks.push(new Block({ id: blockId++, x: 85 * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.CASTLE_WALL }));
  const arena = { left: 85 * TILE_SIZE + 40, right: 97 * TILE_SIZE - 20 };
  const boss = makeBoss('bat', arena);

  // Escalier de gradins jusqu'au drapeau
  const flagPole = new FlagPole(110 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const castleX = 114 * TILE_SIZE;
  for (let cx = 114; cx <= 120; cx++) for (let cy = 1; cy <= 4; cy++) {
    blocks.push(new Block({ id: blockId++, x: cx * TILE_SIZE, y: GROUND_Y - cy * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: cy === 4 && cx % 2 === 1 ? BlockType.CASTLE_BATTLEMENT : BlockType.CASTLE_WALL }));
  }

  // Les fêtards
  for (const tile of [11, 19, 27, 36, 44, 55, 66, 74]) { // hérissons en lunettes de soleil
    enemyId++;
    enemies.push(new Enemy({ id: enemyId, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -60 : 60, type: EnemyType.GROUND_WALKER, skin: 'hedgehog' }));
  }
  for (const tile of [14, 30, 49, 58, 64]) { // lapins qui sautent en rythme
    enemyId++;
    enemies.push(new Enemy({ id: enemyId, x: tile * TILE_SIZE, y: GROUND_Y - 34, vx: 0, type: EnemyType.FROG, height: 34, shootCooldown: 0.5 + (enemyId % 3) * 0.4, skin: 'rabbit' }));
  }
  for (const tile of [23, 43, 67]) { // papillons de nuit
    enemyId++;
    enemies.push(new Enemy({ id: enemyId, x: tile * TILE_SIZE, y: GROUND_Y - 110, baseY: GROUND_Y - 110, vx: -45, type: EnemyType.FLYER, skin: 'moth' }));
  }
  // Hiboux DJ : patrouillent haut, lâchent des confettis qui collent aux pieds (ralentissent)
  const birds = [[25, 300], [45, 340], [64, 320], [81, 240]].map(([tile, range], i) => new Bird({
    id: i + 1, x: tile * TILE_SIZE, y: GROUND_Y - 140 - (i % 2) * 16, vx: i % 2 ? 80 : -80,
    minX: tile * TILE_SIZE - range, maxX: tile * TILE_SIZE + range, dropTimer: 1.5 + i * 0.7,
  }));
  birds.forEach((b) => { b.skin = 'owl'; });

  // Enceintes-trampolines
  const springs = [12, 53].map((t, i) => new Spring({ id: i + 1, x: t * TILE_SIZE, y: GROUND_Y - 22 }));

  const bgElements = [];
  for (let i = 0; i < 12; i++) {
    const baseX = i * 400;
    bgElements.push(bg(baseX + 50, 60 + (i % 3) * 20, BgType.CLOUD_LARGE));
    bgElements.push(bg(baseX + 260, 40 + (i % 2) * 25, BgType.CLOUD_SMALL));
    bgElements.push(bg(baseX + 80, GROUND_Y, BgType.HILL_LARGE));
    bgElements.push(bg(baseX + 220, GROUND_Y, BgType.HILL_SMALL));
    bgElements.push(bg(baseX + 130, GROUND_Y, BgType.BUSH_SMALL));
    bgElements.push(bg(baseX + 320, GROUND_Y, BgType.BUSH_LARGE));
  }

  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    springs, mud: [], rainZones: [], birds, balloons: [], holes: [],
    backgroundElements: bgElements, castleX, levelNumber: 'nuit', arena,
    rave: true, springSkin: 'speaker', rockSkin: 'amp',
    danceFloors: [{ x: 13 * TILE_SIZE, width: 18 * TILE_SIZE }, { x: 35 * TILE_SIZE, width: 14 * TILE_SIZE }, { x: 54 * TILE_SIZE, width: 22 * TILE_SIZE }],
    lamps: [4, 16, 28, 40, 52, 64, 76, 88, 100, 112].map((t) => ({ x: t * TILE_SIZE + 20 })),
    switchBox: new SwitchBox(69 * TILE_SIZE + 4, GROUND_Y - 2 * TILE_SIZE - 70),
    lightsOn: false,
  };
}

/**
 * La rue : trottoirs et bancs, voitures qui déboulent par la droite, candélabres qui tombent sur le joueur
 * et trous dans la chaussée. Pas de boss, pas de lave.
 */
export function generateWorldStreet() {
  const blocks = [];
  const coins = [];
  const enemies = [];
  const bgElements = [];
  let blockId = 3000;
  let coinId = 3000;
  let enemyId = 3000;

  const levelLengthTiles = 138;
  const levelWidth = levelLengthTiles * TILE_SIZE;

  // Trous dans la chaussée (tuiles, bornes incluses)
  // Plus de trous dans la chaussée : on ne tombe plus, tous les blocs sont accessibles
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }

  const addMystery = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  const addBrick = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));
  const addBench = (tx) => {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - 32, width: 2 * TILE_SIZE, height: 32, type: BlockType.BENCH }));
    addPig(tx * TILE_SIZE + 24, GROUND_Y - 32 - 56);
  };

  // Bancs (sur le trottoir, hors des zones de circulation)
  for (const t of [9, 17, 41, 56, 85, 98]) addBench(t);

  // Auvents / enseignes
  addMystery(12, 3); addBrick(13, 3); addMystery(14, 3);
  for (let tx = 13; tx <= 13; tx++) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);
  addBrick(21, 3); addPig(21 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  for (let tx = 33; tx <= 37; tx++) addBrick(tx, 4);
  for (const tx of [34, 36]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addMystery(46, 3); addMystery(47, 3);
  addBrick(69, 3); addPig(69 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  for (let tx = 76; tx <= 80; tx++) addBrick(tx, 4);
  for (const tx of [77, 79]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addMystery(92, 3); addMystery(93, 3);
  addBrick(104, 3); addMystery(105, 3); addBrick(106, 3);
  // Klaxons en arc au-dessus des trottoirs
  for (const mid of [24, 44, 68, 98]) {
    for (let k = -1; k <= 1; k++) addPig((mid + k * 1.1) * TILE_SIZE - 16, GROUND_Y - (k === 0 ? 3.1 : 2.4) * TILE_SIZE);
  }

  // Chantiers : cônes de signalisation (obstacles bas), grue et panneau en décor
  const cones = [43, 45, 68, 70];
  for (const tx of cones) blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ROCK }));
  bgElements.push(bg(41 * TILE_SIZE, GROUND_Y, BgType.CRANE), bg(44 * TILE_SIZE - 20, GROUND_Y, BgType.WORKSIGN));
  bgElements.push(bg(66 * TILE_SIZE, GROUND_Y, BgType.CRANE), bg(69 * TILE_SIZE - 20, GROUND_Y, BgType.WORKSIGN));

  // Bouches d'incendie : elles servent de ressort
  const springs = [7, 28, 53, 64, 84, 100].map((t, i) => new Spring({ id: i + 1, x: t * TILE_SIZE, y: GROUND_Y - 22 }));
  // Skateboards (un petit bonhomme dessus) : vitesse +55 % pendant quelques secondes
  const skates = [22, 48, 74, 95].map((t, i) => ({ id: i + 1, x: t * TILE_SIZE + 20, taken: false }));
  // Passages piétons (sur la chaussée, là où passent les voitures)
  const crosswalks = [31, 58, 82, 103].map((t) => ({ x: t * TILE_SIZE, width: 3 * TILE_SIZE }));
  // Passants hostiles sur les trottoirs (pas dans les zones de circulation)
  for (const tile of [5, 15, 52, 74, 100]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -60 : 60, type: EnemyType.GROUND_WALKER, skin: 'scooter' }));
  }
  // Pigeons : ils rôdent puis piquent en rase-mottes
  for (const tile of [30, 63, 88]) {
    enemies.push(new Enemy({ id: enemyId++, x: tile * TILE_SIZE, y: GROUND_Y - 150, baseY: GROUND_Y - 150, vx: -45, width: 40, height: 30, type: EnemyType.FLYER, skin: 'pigeon' }));
  }
  // Rats d'égout : cachés sous une plaque, ils surgissent et filent sur le trottoir quand on approche
  for (const tile of [14, 52, 78, 106]) {
    const rat = new Enemy({ id: enemyId++, x: tile * TILE_SIZE, y: GROUND_Y - 24, width: 40, height: 24, vx: 0, type: EnemyType.RAT });
    rat.hidden = true; rat.homeX = tile * TILE_SIZE;
    enemies.push(rat);
  }

  // Candélabres qui tombent
  const poles = [18, 38, 59, 80, 103].map((t, i) => new StreetPole({ id: i + 1, x: t * TILE_SIZE + 20, baseY: GROUND_Y }));

  // Zones de circulation (tuiles) : une voiture arrive par la droite toutes les `interval` secondes
  const trafficZones = [
    { from: 25, to: 40, interval: 2.6, speed: 330, timer: 1.0 },
    { from: 50, to: 66, interval: 2.3, speed: 360, timer: 1.0 },
    { from: 72, to: 90, interval: 2.0, speed: 390, timer: 1.0 },
    { from: 96, to: 110, interval: 1.8, speed: 420, timer: 1.0 },
  ];

  // Décor : immeubles, arbres, nuages
  for (let i = 0; i < 14; i++) {
    const baseX = i * 400;
    bgElements.push(bg(baseX + 50, 60 + (i % 3) * 20, BgType.CLOUD_LARGE));
    bgElements.push(bg(baseX + 280, 40 + (i % 2) * 25, BgType.CLOUD_SMALL));
    bgElements.push(bg(baseX + 20, GROUND_Y, [BgType.BUILDING_A, BgType.BUILDING_B, BgType.BUILDING_C][i % 3]));
    bgElements.push(bg(baseX + 200, GROUND_Y, [BgType.BUILDING_C, BgType.BUILDING_A, BgType.BUILDING_B][i % 3]));
    bgElements.push(bg(baseX + 130, GROUND_Y, BgType.BUSH_SMALL));
    bgElements.push(bg(baseX + 350, GROUND_Y, BgType.BUSH_LARGE));
    bgElements.push(bg(baseX + 330, GROUND_Y, [BgType.BUILDING_B, BgType.BUILDING_C, BgType.BUILDING_A][i % 3]));
    bgElements.push(bg(baseX + 215, GROUND_Y, BgType.NEON_SIGN)); // moitié moins d'enseignes qu'avant
    if (i % 2 === 0) bgElements.push(bg(baseX + 340, GROUND_Y, BgType.NEON_SIGN));
  }

  const flagPole = new FlagPole(132 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const arena = addArena(blocks, 113, 127, 9100);
  const boss = makeBoss('lamp', arena);

  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    backgroundElements: bgElements, castleX: -9999, levelNumber: 'rue', arena,
    cars: [], poles, trafficZones, holes: [], springs, springSkin: 'hydrant', rockSkin: 'cone', skates, crosswalks, lights: [],
  };
}

/**
 * La maison : parquet, chaussures qui traînent (obstacles), chats qui font des allers-retours en miaulant
 * et gros chiens / chats gardiens qui dorment en travers du chemin… jusqu'à ce qu'ils se réveillent.
 */
export function generateWorldHouse() {
  const blocks = [];
  const coins = [];
  const enemies = [];
  const pets = [];
  const bgElements = [];
  let blockId = 4000;
  let coinId = 4000;
  let enemyId = 4000;

  const levelLengthTiles = 140;
  const levelWidth = levelLengthTiles * TILE_SIZE;
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }
  const addMystery = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  const addBrick = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));

  // Chaussures qui traînent : baskets (basses) et bottes (hautes), cochon posé dessus
  const addShoe = (tx, boot) => {
    const w = boot ? 48 : 60; const h = boot ? 50 : 32;
    const b = new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h, width: w, height: h, type: BlockType.SHOE });
    b.boot = boot;
    blocks.push(b);
    addPig(tx * TILE_SIZE + w / 2 - 16, GROUND_Y - h - 54);
  };
  [[8, false], [18, true], [30, false], [43, true], [53, false], [64, true], [76, false], [91, true], [99, false]].forEach(([t, b]) => addShoe(t, b));

  // Gardiens : gros chiens et gros chats, endormis en travers du chemin (se réveillent en cycle)
  const addPet = (tx, kind, offset) => {
    const b = new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - 76, width: 3 * TILE_SIZE, height: 76, type: BlockType.PET });
    b.kind = kind; b.offset = offset; b.timer = 0; b.phase = 'sleep';
    blocks.push(b); pets.push(b);
    addPig(tx * TILE_SIZE + 52, GROUND_Y - 76 - 60);
  };
  addPet(24, 'dog', 0); addPet(48, 'cat', 1.8); addPet(70, 'dog', 3.4); addPet(86, 'cat', 0.9); addPet(103, 'dog', 2.6);

  // Étagères / meubles à plateformes
  addMystery(12, 3); addBrick(13, 3); addMystery(14, 3);
  addPig(13 * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);
  for (let tx = 33; tx <= 37; tx++) addBrick(tx, 4);
  for (const tx of [34, 36]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addMystery(58, 3); addBrick(59, 3); addMystery(60, 3);
  for (let tx = 78; tx <= 82; tx++) addBrick(tx, 4);
  for (const tx of [79, 81]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addBrick(94, 3); addMystery(95, 3); addBrick(96, 3);

  // Chats : à la place des méchants, allers-retours + miaulements
  for (const tile of [4, 14, 21, 37, 41, 56, 62, 67, 80, 89, 96, 108]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -75 : 75, type: EnemyType.GROUND_WALKER }));
  }

  // Décor : papier peint, fenêtres, canapés, étagères, plantes, cadres
  for (let i = 0; i < 14; i++) {
    const bx = i * 400;
    bgElements.push(bg(bx + 30, 110, BgType.FRAME));
    bgElements.push(bg(bx + 100, GROUND_Y, [BgType.SOFA, BgType.SHELF, BgType.WINDOW][i % 3]));
    bgElements.push(bg(bx + 230, GROUND_Y, [BgType.WINDOW, BgType.SOFA, BgType.SHELF][i % 3]));
    bgElements.push(bg(bx + 360, GROUND_Y, BgType.PLANT));
    bgElements.push(bg(bx + 300, 90, BgType.FRAME));
  }

  const flagPole = new FlagPole(133 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const arena = addArena(blocks, 114, 128, 9200);
  const boss = makeBoss('cat', arena);
  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    backgroundElements: bgElements, castleX: -9999, levelNumber: 'maison', arena, pets, meowTimer: 1.5,
  };
}

/**
 * La plage : sable, trous d'eau (chute = −1 vie), crabes qui filent, mouettes, et des requins qui
 * jaillissent du sable sous tes pieds.
 */
export function generateWorldBeach() {
  const blocks = [];
  const coins = [];
  const enemies = [];
  const bgElements = [];
  let blockId = 5000;
  let coinId = 5000;
  let enemyId = 5000;

  const levelLengthTiles = 145;
  const levelWidth = levelLengthTiles * TILE_SIZE;
  const holes = [[15, 18], [38, 42], [61, 65], [84, 88]];
  const isHole = (tx) => holes.some(([a, b]) => tx >= a && tx <= b);
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    if (isHole(tx)) continue;
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }
  const addMystery = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  const addBrick = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));

  addMystery(7, 3); addBrick(8, 3); addMystery(9, 3);
  addPig(8 * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);
  // (plus de briques au-dessus des trous : on ne pourrait pas les casser, et elles gêneraient le saut)
  addPig(16 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE); addPig(17 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  for (let tx = 26; tx <= 30; tx++) addBrick(tx, 4);
  for (const tx of [27, 29]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addPig(40 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  addMystery(50, 3); addMystery(51, 3);
  for (let tx = 70; tx <= 74; tx++) addBrick(tx, 4);
  for (const tx of [71, 73]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  addMystery(96, 3); addBrick(97, 3); addMystery(98, 3);
  addBrick(108, 3); addMystery(109, 3); addBrick(110, 3);
  for (const [a, b] of holes) {
    const mid = (a + b + 1) / 2;
    for (let k = -1; k <= 1; k++) addPig((mid + k * 1.2) * TILE_SIZE - 16, GROUND_Y - (k === 0 ? 3.4 : 2.7) * TILE_SIZE);
  }

  // Crabes (rapides) sur le sable, mouettes dans le ciel
  for (const tile of [10, 24, 33, 47, 55, 68, 78, 93, 101, 114]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -95 : 95, type: EnemyType.GROUND_WALKER }));
  }
  for (const tile of [22, 52, 76, 104]) {
    enemies.push(new Enemy({ id: enemyId++, x: tile * TILE_SIZE, y: GROUND_Y - 125, baseY: GROUND_Y - 125, vx: -55, type: EnemyType.FLYER }));
  }

  // Requins : zones (tuiles) où ils surgissent sous le joueur
  const sharks = [[22, 36], [44, 59], [67, 82], [90, 106], [108, 118]].map(([a, b], i) =>
    new SandShark({ id: i + 1, from: a * TILE_SIZE, to: b * TILE_SIZE, delay: 0.8 + i * 0.3 }));

  for (let i = 0; i < 15; i++) {
    const bx = i * 400;
    bgElements.push(bg(bx + 60, 60 + (i % 3) * 18, BgType.CLOUD_LARGE));
    bgElements.push(bg(bx + 290, 45 + (i % 2) * 25, BgType.CLOUD_SMALL));
    bgElements.push(bg(bx + 90, GROUND_Y, BgType.PALM));
    bgElements.push(bg(bx + 230, GROUND_Y, BgType.UMBRELLA));
    bgElements.push(bg(bx + 340, GROUND_Y, BgType.SANDCASTLE));
  }

  const flagPole = new FlagPole(138 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const arena = addArena(blocks, 119, 133, 9300);
  const boss = makeBoss('shark', arena);
  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    backgroundElements: bgElements, castleX: -9999, levelNumber: 'plage', arena, sharks,
    holes: holes.map(([a, b]) => [a * TILE_SIZE, (b + 1) * TILE_SIZE]), holeKind: 'water',
  };
}

/**
 * L'espace : gravité réduite (sauts longs et flottants), îlots d'astéroïdes séparés par le vide (chute = −1 vie),
 * extraterrestres, soucoupes, tourelles laser et une pluie de météorites légère.
 */
export function generateWorldSpace() {
  const blocks = [];
  const coins = [];
  const enemies = [];
  const bgElements = [];
  let blockId = 6000;
  let coinId = 6000;
  let enemyId = 6000;

  const levelLengthTiles = 154;
  const levelWidth = levelLengthTiles * TILE_SIZE;
  const islands = [[0, 9], [14, 20], [26, 31], [37, 46], [52, 56], [62, 72], [78, 83], [89, 93], [99, 112], [118, 152]];
  // Sol de lumière continu (dessiné très fin) : on marche presque dans le vide, sans jamais tomber
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }
  const holes = []; // (anciens vides : gardés seulement pour placer les arcs de cristaux)
  for (let i = 0; i < islands.length - 1; i++) holes.push([islands[i][1] + 1, islands[i + 1][0] - 1]);

  const addMystery = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  const addBrick = (tx, h) => blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));

  addMystery(5, 3); addBrick(6, 3); addMystery(7, 3);
  addPig(6 * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);
  for (let tx = 15; tx <= 17; tx++) addBrick(tx, 4);
  addPig(16 * TILE_SIZE + 6, GROUND_Y - 5.6 * TILE_SIZE);
  addMystery(28, 3); addMystery(29, 3);
  for (let tx = 39; tx <= 44; tx++) addBrick(tx, tx === 41 || tx === 42 ? 5 : 3);
  for (const tx of [40, 43]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  addBrick(54, 3); addPig(54 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  for (let tx = 64; tx <= 70; tx++) addBrick(tx, tx % 2 ? 3 : 4);
  for (const tx of [65, 68]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.6 * TILE_SIZE);
  addMystery(80, 3); addBrick(81, 3);
  addMystery(91, 3);
  for (let tx = 101; tx <= 110; tx += 3) { addBrick(tx, 3); addPig(tx * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE); }
  addMystery(120, 3); addBrick(121, 3); addMystery(122, 3);
  // Cochons en arc au-dessus du vide
  for (const [a, b] of holes) {
    const mid = (a + b + 1) / 2;
    for (let k = -1; k <= 1; k++) addPig((mid + k * 1.3) * TILE_SIZE - 16, GROUND_Y - (k === 0 ? 4.8 : 4.2) * TILE_SIZE);
  }

  // Extraterrestres sur les îlots
  for (const tile of [6, 17, 40, 44, 66, 70, 102, 108, 121]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -70 : 70, type: EnemyType.GROUND_WALKER }));
  }
  // Soucoupes
  for (const tile of [24, 49, 75, 96, 115]) {
    enemies.push(new Enemy({ id: enemyId++, x: tile * TILE_SIZE, y: GROUND_Y - 135, baseY: GROUND_Y - 135, vx: -60, type: EnemyType.FLYER }));
  }
  // (plus de tourelles : elles n'avaient rien à faire dans l'espace)

  // Décor : planètes, planètes à anneaux, astéroïdes
  for (let i = 0; i < 15; i++) {
    const bx = i * 420;
    bgElements.push(bg(bx + 40, 90 + (i % 3) * 40, i % 2 ? BgType.PLANET : BgType.RINGPLANET));
    bgElements.push(bg(bx + 260, 60 + (i % 4) * 45, BgType.ASTEROID));
    bgElements.push(bg(bx + 360, 200 + (i % 3) * 30, BgType.ASTEROID));
  }

  const flagPole = new FlagPole(146 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const arena = addArena(blocks, 126, 140, 9400);
  const boss = makeBoss('alien', arena);
  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    backgroundElements: bgElements, castleX: -9999, levelNumber: 'espace', arena,
    holes: [],
  };
}

// ---------------------------------------------------------------- définition des niveaux (ordre de la campagne)
// look : thème visuel · singleJump : pas de multi-saut en l'air · crossFire : tirs croisés · resetLives : repart à 5 vies / 5 cœurs

// ================================================================ mondes 8, 9, 10 (construits sur un même squelette)
/** Squelette commun : sol plat de 125 cases, scène du boss (case 85), escalier, drapeau et château. `content` pose le reste. */
function buildThemedLevel({ levelNumber, bossKind, bgFn, content }) {
  const blocks = []; const coins = []; const enemies = [];
  let blockId = 1; let coinId = 1; let enemyId = 1;
  const levelLengthTiles = 125;
  const T = TILE_SIZE;
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y, width: T, height: T, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y + T, width: T, height: T * 3, type: BlockType.GROUND }));
  }
  const ctx = {
    blocks, coins, enemies,
    mystery: (tx, ty, power = null) => blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1, power })),
    brick: (tx, ty) => blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.BRICK, coinsRemaining: 0 })),
    rock: (tx) => blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y - T, width: T, height: T, type: BlockType.ROCK })),
    coin: (x, y) => coins.push(new CoinItem({ id: coinId++, x, y })),
    coinRow: (tx0, tx1, ty) => { for (let tx = tx0; tx <= tx1; tx++) coins.push(new CoinItem({ id: coinId++, x: tx * T + 6, y: GROUND_Y - ty * T })); },
    walker: (tile, skin, speed = 60) => { enemyId++; enemies.push(new Enemy({ id: enemyId, x: tile * T, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -speed : speed, type: EnemyType.GROUND_WALKER, skin })); },
    hopper: (tile, skin) => { enemyId++; enemies.push(new Enemy({ id: enemyId, x: tile * T, y: GROUND_Y - 34, vx: 0, type: EnemyType.FROG, height: 34, shootCooldown: 0.5 + (enemyId % 3) * 0.4, skin })); },
    flyer: (tile, skin, h = 110) => { enemyId++; enemies.push(new Enemy({ id: enemyId, x: tile * T, y: GROUND_Y - h, baseY: GROUND_Y - h, vx: -45, type: EnemyType.FLYER, skin })); },
  };
  const extra = content(ctx) || {};

  // Scène du boss : mur d'entrée (case 85), arène 85-97, pas de barrière de sortie
  for (let h = 1; h <= 2; h++) blocks.push(new Block({ id: blockId++, x: 85 * T, y: GROUND_Y - h * T, width: T, height: T, type: BlockType.CASTLE_WALL }));
  const arena = { left: 85 * T + 40, right: 97 * T - 20 };
  const boss = makeBoss(bossKind, arena);
  if (bossKind === 'sandman') {
    for (const [tx, ty] of [[88, 2], [89, 2], [93, 3], [94, 3]]) blocks.push(new Block({ id: blockId++, x: tx * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.CLOUD, fade: false, coinsRemaining: 0 }));
  }
  const flagPole = new FlagPole(110 * T, GROUND_Y - 8 * T, GROUND_Y);
  const castleX = 114 * T;
  for (let cx = 114; cx <= 120; cx++) for (let cy = 1; cy <= 4; cy++) {
    blocks.push(new Block({ id: blockId++, x: cx * T, y: GROUND_Y - cy * T, width: T, height: T, type: cy === 4 && cx % 2 === 1 ? BlockType.CASTLE_BATTLEMENT : BlockType.CASTLE_WALL }));
  }
  const bgElements = [];
  for (let i = 0; i < 12; i++) bgFn(i * 400, bgElements);
  return {
    levelWidth: levelLengthTiles * T, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    springs: [], mud: [], rainZones: [], birds: [], balloons: [], holes: [],
    backgroundElements: bgElements, castleX, levelNumber, arena, ...extra,
  };
}

/** Niveau 8 — Le Pays des rêves : on compte les moutons en leur sautant par-dessus ; cauchemars, nuages qui s'effacent. */
export function generateWorldDream() {
  return buildThemedLevel({
    levelNumber: 'reves', bossKind: 'sandman',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 40, 70, BgType.CLOUD_LARGE), bg(x + 250, 45, BgType.CLOUD_SMALL), bg(x + 90, GROUND_Y, BgType.PILLOWHILL),
        bg(x + 230, GROUND_Y, BgType.HILL_SMALL), bg(x + 140, GROUND_Y, BgType.BUSH_SMALL), bg(x + 330, GROUND_Y, BgType.BUSH_LARGE));
    },
    content: (k) => {
      const T = TILE_SIZE;
      let cid = 60000;
      const cloud = (tx, ty, w = 1, fade = false, skip = []) => {
        for (let i = 0; i < w; i++) if (!skip.includes(tx + i)) k.blocks.push(new Block({ id: cid++, x: (tx + i) * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.CLOUD, fade, coinsRemaining: 0 }));
      };
      const fences = [10, 15, 19, 24, 28, 33, 37, 42, 46, 51, 55, 60, 64, 69, 73, 78, 82];
      for (const t of fences) k.rock(t);
      // Moutons au sol : ils trottent, on les compte en leur sautant par-dessus (sans danger : ils poussent juste le héros)
      const sheepHome = [12, 17, 21, 26, 30, 35, 39, 44, 48, 53, 57, 62, 66, 71, 75, 80];
      const sheep = sheepHome.map((t, i) => ({ id: i + 1, x: (t + 0.5) * T, homeX: (t + 0.5) * T, range: 46, vx: (i % 2 ? 1 : -1) * (26 + (i % 3) * 9), counted: false, hop: 0, gold: false, air: 0, t: i }));
      [[23, 50], [49, 56], [68, 62]].forEach(([t, v], i) => sheep.push({ id: 100 + i, x: (t + 0.5) * T, homeX: (t + 0.5) * T, range: 90, vx: v, counted: false, hop: 0, gold: true, air: 0, t: i }));
      k.mystery(12, 4, 'grow'); k.brick(13, 4); k.coinRow(12, 13, 6);
      k.brick(21, 4); k.mystery(22, 4, 'boots'); k.brick(23, 4); k.coinRow(21, 23, 5.7);
      k.brick(43, 4); k.mystery(44, 4, 'life'); k.brick(45, 4); k.coinRow(43, 45, 5.7);
      k.mystery(75, 4); k.brick(76, 4); k.coinRow(75, 76, 5.7);
      // Étage de nuages : un plancher permanent, puis un escalier de nuages qui s'effacent, puis un dernier plancher
      cloud(29, 5, 6, false, [31]); k.mystery(31, 5, 'star'); k.coinRow(29, 34, 6.4);
      cloud(48, 3, 2, true); cloud(51, 4, 2, true); cloud(54, 5, 2, true); cloud(57, 5, 2, true); k.coinRow(48, 58, 6.4);
      cloud(64, 5, 6, false, [66]); k.mystery(66, 5, 'grow'); k.coinRow(64, 69, 6.4);
      for (const [t, sk, sp] of [[14, 'clock', 88], [27, 'clock', 88], [40, 'clock', 88], [53, 'clock', 88], [70, 'clock', 88], [80, 'clock', 88]]) k.walker(t, sk, sp);
      for (const t of [31, 48, 62, 74]) k.hopper(t, 'slipper');
      for (const t of [20, 44, 70]) k.flyer(t, 'zzz', 125);
      // tremplins-oreillers pour monter à l'étage
      const springs = [26, 45, 61].map((t, i) => new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }));
      // zones où des cauchemars (ombres violettes) arrivent par l'arrière
      const nightZones = [[17, 11], [38, 11], [58, 11], [72, 9]].map(([t, w], i) => ({ id: i + 1, x: t * T, w: w * T, timer: 0 }));
      return { springs, springSkin: 'pillow', rockSkin: 'fence', sheep, nightZones };
    },
  });
}

/** Niveau 9 — Le Cimetière fêtard : on rallume des bougies de tombes ; zombies, squelettes lanceurs d'os, fantômes clignotants, brume. */
export function generateWorldGrave() {
  return buildThemedLevel({
    levelNumber: 'cimetiere', bossKind: 'vampire',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 40, 60, BgType.CLOUD_LARGE), bg(x + 280, 40, BgType.CLOUD_SMALL), bg(x + 70, GROUND_Y, BgType.HILL_LARGE),
        bg(x + 190, GROUND_Y, BgType.DEADTREE), bg(x + 260, GROUND_Y, BgType.TOMB), bg(x + 340, GROUND_Y, BgType.TOMB), bg(x + 120, GROUND_Y, BgType.BUSH_SMALL));
    },
    content: (k) => {
      const T = TILE_SIZE;
      for (const t of [9, 18, 29, 48, 57, 66, 75]) k.rock(t);
      k.mystery(13, 3, 'grow'); k.brick(14, 3); k.coinRow(13, 14, 5);
      k.brick(35, 3); k.mystery(36, 3, 'boots'); k.brick(37, 3); k.brick(38, 3); k.coinRow(35, 37, 4.7);
      k.brick(42, 3); k.mystery(43, 3, 'star'); k.brick(44, 3); k.coinRow(42, 44, 4.7);
      k.brick(60, 3); k.mystery(61, 3, 'life'); k.brick(62, 3); k.coinRow(60, 62, 4.7);
      k.mystery(77, 3, 'grow'); k.brick(78, 3); k.coinRow(77, 78, 4.7);
      // bougies toutes au sol, dans un endroit dégagé (rien au-dessus, aucun bloc autour)
      const candles = [{ id: 1, x: 22 * T + 20, y: GROUND_Y, lit: false }, { id: 2, x: 32 * T + 20, y: GROUND_Y, lit: false },
        { id: 3, x: 52 * T + 20, y: GROUND_Y, lit: false }, { id: 4, x: 71 * T + 20, y: GROUND_Y, lit: false }];
      for (const t of [14, 24, 33, 46, 55, 64, 73]) k.walker(t, 'skeleton', 66);
      // un squelette sur deux lance des os en cloche
      k.enemies.filter((e) => e.skin === 'skeleton' && [24, 46, 64, 73].includes(Math.round(e.x / T))).forEach((e) => { e.thrower = true; });
      // zombies : une main sort de terre, puis le zombie surgit
      for (const t of [16, 26, 36, 45, 55, 61, 69]) {
        const z = new Enemy({ id: 8000 + t, x: t * T, y: GROUND_Y - 48, width: 40, height: 48, vx: 0, type: EnemyType.GROUND_WALKER, skin: 'zombie' });
        z.hidden = true; k.enemies.push(z);
      }
      for (const t of [20, 40, 59, 70]) k.hopper(t, 'pumpkin');
      for (const t of [28, 50, 68]) k.flyer(t, 'ghost', 105);
      const springs = [16, 62].map((t, i) => new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }));
      const birds = [[26, 260], [52, 300], [71, 260]].map(([tile, range], i) => new Bird({
        id: i + 1, x: tile * T, y: GROUND_Y - 150 - (i % 2) * 14, vx: i % 2 ? 90 : -90, minX: tile * T - range, maxX: tile * T + range, dropTimer: 9999,
      }));
      birds.forEach((b) => { b.skin = 'bat'; });
      // brume épaisse à deux endroits (jamais sur une bougie ni sur le boss)
      const fogZones = [[36, 11], [58, 10]].map(([t, w], i) => ({ id: i + 1, x: t * T, w: w * T }));
      return { springs, springSkin: 'coffin', rockSkin: 'tomb', candles, birds, fogZones };
    },
  });
}

/** Niveau 10 — Les vaches enlevées : on libère les vaches prisonnières des rayons tracteurs. */
export function generateWorldFarm() {
  return buildThemedLevel({
    levelNumber: 'vaches', bossKind: 'cowship',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 50, 60, BgType.CLOUD_LARGE), bg(x + 260, 40, BgType.CLOUD_SMALL), bg(x + 80, GROUND_Y, BgType.HILL_LARGE),
        bg(x + 200, GROUND_Y, BgType.BARN), bg(x + 340, GROUND_Y, BgType.HAYSTACK), bg(x + 130, GROUND_Y, BgType.BUSH_SMALL));
    },
    content: (k) => {
      const T = TILE_SIZE;
      for (const t of [10, 20, 31, 45, 58, 70, 79]) k.rock(t);
      k.mystery(13, 3, 'grow'); k.brick(14, 3); k.coinRow(13, 14, 5);
      k.brick(35, 3); k.mystery(36, 3, 'boots'); k.brick(37, 3); k.coinRow(35, 37, 4.7);
      k.brick(40, 3); k.mystery(41, 3, 'star'); k.brick(42, 3); k.coinRow(40, 42, 4.7);
      k.brick(61, 4); k.mystery(62, 4, 'life'); k.brick(63, 4); k.coinRow(61, 63, 5.7);
      k.mystery(76, 3, 'grow'); k.brick(77, 3); k.coinRow(76, 77, 4.7);
      const cows = [[14, 130], [27, 175], [38, 135], [50, 190], [63, 135], [75, 175]].map(([t, h], i) => ({ id: i + 1, x: t * T + 20, y: GROUND_Y - h, freed: false }));
      for (const t of [12, 25, 35, 47, 56, 66, 76]) k.walker(t, 'alien', 70);
      for (const t of [18, 40, 61, 72]) k.hopper(t, 'chicken');
      for (const t of [16, 17, 42, 43, 64, 74]) k.walker(t, 'alien', 80);
      for (const t of [22, 46, 69]) k.flyer(t, 'ufo', 115);
      const springs = [24, 52, 74].map((t, i) => new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }));
      const birds = [[24, 300], [48, 320], [67, 300], [81, 200]].map(([tile, range], i) => new Bird({
        id: i + 1, x: tile * T, y: GROUND_Y - 150 - (i % 2) * 14, vx: i % 2 ? 90 : -90, minX: tile * T - range, maxX: tile * T + range, dropTimer: 2 + i * 0.7,
      }));
      birds.forEach((b) => { b.skin = 'crow'; });
      const hazards = [{ id: 1, kind: 'beam', x: 22 * T, w: 3 * T }, { id: 2, kind: 'beam', x: 48 * T, w: 3 * T }, { id: 3, kind: 'beam', x: 67 * T, w: 3 * T }];
      return { springs, springSkin: 'hay', rockSkin: 'hay', cows, birds, hazards };
    },
  });
}

/** Niveau 11 — Le Centre de soins : vapeur, sol mouillé, pierres chaudes ; il faut tenir 3 s dans 3 nuages de vapeur. */
export function generateWorldSpa() {
  return buildThemedLevel({
    levelNumber: 'soins', bossKind: 'masseuse',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 40, GROUND_Y, BgType.SPA_PLANT), bg(x + 150, GROUND_Y, BgType.SPA_SAUNA), bg(x + 290, GROUND_Y, BgType.SPA_TOWELS),
        bg(x + 350, GROUND_Y, BgType.SPA_BASIN), bg(x + 220, 70, BgType.CLOUD_SMALL));
    },
    content: (k) => {
      for (const t of [11, 23, 33, 47, 59, 71, 80]) k.rock(t);
      k.mystery(13, 3, 'grow'); k.brick(14, 3); k.brick(15, 3); k.coinRow(13, 15, 4.7);
      k.brick(26, 4); k.mystery(27, 4, 'boots'); k.brick(28, 4); k.coinRow(26, 28, 5.7);
      k.brick(38, 3); k.mystery(39, 3, 'star'); k.brick(40, 3); k.coinRow(38, 40, 4.7);
      k.brick(52, 4); k.mystery(53, 4, 'life'); k.brick(54, 4); k.coinRow(52, 54, 5.7);
      k.brick(64, 3); k.mystery(65, 3, 'grow'); k.brick(66, 3); k.coinRow(64, 66, 4.7);
      k.brick(75, 4); k.brick(76, 4); k.coinRow(75, 76, 5.7);
      for (const t of [15, 30, 44, 62, 77]) k.walker(t, 'bathrobe', 45);
      for (const t of [20, 36, 55, 72]) k.walker(t, 'claymask', 110);
      for (const t of [25, 50, 68]) k.walker(t, 'esthet', 125);
      for (const t of [18, 42, 60]) k.flyer(t, 'steamcloud', 120);
      for (const t of [18, 19, 40, 52, 53, 66]) k.walker(t, 'bathrobe', 55);
      const T = TILE_SIZE;
      const hazards = [{ id: 1, kind: 'slip', x: 27 * T, w: 6 * T }, { id: 2, kind: 'slip', x: 55 * T, w: 6 * T }, { id: 3, kind: 'slip', x: 73 * T, w: 5 * T }, { id: 4, kind: 'stone', x: 37 * T, w: 2 * T }, { id: 5, kind: 'stone', x: 64 * T, w: 2 * T }];
      return { springs: [], rockSkin: 'cone', hazards };
    },
  });
}

/** Niveau 12 — L'Hôpital : soigner 5 patients en sautant sur leur lit ; brancards, alarmes, docteurs fous. */
export function generateWorldHospital() {
  return buildThemedLevel({
    levelNumber: 'hopital', bossKind: 'surgeon',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 30, GROUND_Y, BgType.HOSP_DRIP), bg(x + 120, GROUND_Y, BgType.HOSP_BED), bg(x + 250, 150, BgType.HOSP_SIGN),
        bg(x + 330, GROUND_Y, BgType.HOSP_DRIP), bg(x + 200, 70, BgType.CLOUD_SMALL));
    },
    content: (k) => {
      for (const t of [12, 24, 34, 48, 60, 72, 81]) k.rock(t);
      k.mystery(14, 3, 'grow'); k.brick(15, 3); k.brick(16, 3); k.coinRow(14, 16, 4.7);
      k.brick(27, 4); k.mystery(28, 4, 'boots'); k.brick(29, 4); k.coinRow(27, 29, 5.7);
      k.brick(39, 3); k.mystery(40, 3, 'star'); k.brick(41, 3); k.coinRow(39, 41, 4.7);
      k.brick(53, 4); k.mystery(54, 4, 'life'); k.brick(55, 4); k.coinRow(53, 55, 5.7);
      k.brick(65, 3); k.mystery(66, 3, 'grow'); k.brick(67, 3); k.coinRow(65, 67, 4.7);
      k.brick(76, 4); k.brick(77, 4); k.coinRow(76, 77, 5.7);
      for (const t of [16, 31, 45, 63, 78]) k.walker(t, 'nurse', 140);
      for (const t of [21, 37, 56, 70]) k.hopper(t, 'madoc');
      for (const t of [19, 43, 61]) k.flyer(t, 'microbe', 115);
      for (const t of [19, 20, 41, 52, 53, 68]) k.walker(t, 'nurse', 150);
      const T = TILE_SIZE;
      const hazards = [{ id: 1, kind: 'door', x: 29 * T, w: 1 * T }, { id: 2, kind: 'door', x: 57 * T, w: 1 * T }, { id: 3, kind: 'door', x: 75 * T, w: 1 * T }, { id: 4, kind: 'ball', x: 40 * T, w: 10 * T, skin: 'stretcher' }, { id: 5, kind: 'ball', x: 66 * T, w: 10 * T, skin: 'stretcher' }];
      return { springs: [], rockSkin: 'cone', hazards };
    },
  });
}

/** Niveau 11 — Le Parc à balles : trampolines, toboggans, piscines à balles ; rebondir sur 6 trampolines. */
export function generateWorldPlay() {
  return buildThemedLevel({
    levelNumber: 'parc', bossKind: 'clown',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 40, GROUND_Y, BgType.PLAY_SLIDE), bg(x + 200, GROUND_Y, BgType.PLAY_FRAME), bg(x + 340, GROUND_Y, BgType.PLAY_POOL),
        bg(x + 120, 60, BgType.CLOUD_SMALL), bg(x + 300, 80, BgType.CLOUD_LARGE));
    },
    content: (k) => {
      for (const t of [12, 25, 35, 49, 61, 73, 82]) k.rock(t);
      k.mystery(14, 3, 'grow'); k.brick(15, 3); k.brick(16, 3); k.coinRow(14, 16, 4.7);
      k.brick(28, 4); k.mystery(29, 4, 'boots'); k.brick(30, 4); k.coinRow(28, 30, 5.7);
      k.brick(40, 3); k.mystery(41, 3, 'star'); k.brick(42, 3); k.coinRow(40, 42, 4.7);
      k.brick(54, 4); k.mystery(55, 4, 'life'); k.brick(56, 4); k.coinRow(54, 56, 5.7);
      k.brick(66, 3); k.mystery(67, 3, 'grow'); k.brick(68, 3); k.coinRow(66, 68, 4.7);
      k.brick(77, 4); k.brick(78, 4); k.coinRow(77, 78, 5.7);
      for (const t of [17, 32, 46, 64, 79]) k.walker(t, 'kidrun', 120);
      for (const t of [22, 38, 57, 71]) k.hopper(t, 'ballmon');
      for (const t of [20, 44, 62]) k.flyer(t, 'balloon', 120);
      for (const t of [20, 21, 43, 52, 53, 68]) k.walker(t, 'kidrun', 130);
      const T = TILE_SIZE;
      const hazards = [{ id: 1, kind: 'ball', x: 30 * T, w: 12 * T }, { id: 2, kind: 'ball', x: 55 * T, w: 12 * T }, { id: 3, kind: 'ball', x: 75 * T, w: 6 * T }];
      return { springs: [], rockSkin: 'cone', hazards };
    },
  });
}

/** Niveau 14 — Le Bureau (escape game) : trouver les 4 chiffres du code, un par salle. */
export function generateWorldOffice() {
  return buildThemedLevel({
    levelNumber: 'bureau', bossKind: 'gamemaster',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 30, GROUND_Y, BgType.OFF_DESK), bg(x + 190, 120, BgType.OFF_CLOCK), bg(x + 280, GROUND_Y, BgType.OFF_DOOR), bg(x + 150, GROUND_Y, BgType.OFF_DESK));
    },
    content: (k) => {
      for (const t of [12, 26, 36, 50, 62, 73, 82]) k.rock(t);
      k.mystery(14, 3, 'grow'); k.brick(15, 3); k.brick(16, 3); k.coinRow(14, 16, 4.7);
      k.brick(29, 4); k.mystery(30, 4, 'boots'); k.brick(31, 4); k.coinRow(29, 31, 5.7);
      k.brick(41, 3); k.mystery(42, 3, 'star'); k.brick(43, 3); k.coinRow(41, 43, 4.7);
      k.brick(55, 4); k.mystery(56, 4, 'life'); k.brick(57, 4); k.coinRow(55, 57, 5.7);
      k.brick(67, 3); k.mystery(68, 3, 'grow'); k.brick(69, 3); k.coinRow(67, 69, 4.7);
      k.brick(77, 4); k.brick(78, 4); k.coinRow(77, 78, 5.7);
      for (const t of [17, 33, 47, 64, 79]) k.walker(t, 'suit', 85);
      for (const t of [22, 39, 58, 71]) k.hopper(t, 'intern');
      for (const t of [20, 45, 62]) k.flyer(t, 'camera', 105);
      for (const t of [21, 22, 44, 53, 54, 70]) k.walker(t, 'suit', 95);
      const T = TILE_SIZE;
      const hazards = [{ id: 1, kind: 'laser', x: 24 * T, w: 2 * T }, { id: 2, kind: 'laser', x: 46 * T, w: 2 * T }, { id: 3, kind: 'laser', x: 66 * T, w: 2 * T }];
      return { springs: [], rockSkin: 'cone', hazards };
    },
  });
}


// ================================================================== LA TOUR DU CONCEPTEUR (v2.25)
/** 5 étages (0 à 4), chacun avec son décor : accueil, bureaux high-tech, salle des serveurs, IA et robots, bureau du Concepteur.
 *  Chaque étage finit devant un ascenseur (clé USB de l'étage). L'IA garde l'étage 3, le Concepteur seul l'étage 4. */
export const TOWER_FLOORS = [
  { name: 'ACCUEIL', from: 0, len: 82 },
  { name: 'BUREAUX HIGH-TECH', from: 82, len: 94 },
  { name: 'SALLE DES SERVEURS', from: 176, len: 98 },
  { name: 'IA ET ROBOTS', from: 274, len: 120 },
  { name: 'LE BUREAU DU CONCEPTEUR', from: 394, len: 48 },
];

export function generateTower() {
  const T = TILE_SIZE;
  const blocks = []; const coins = []; const enemies = [];
  let bid = 1; let cid = 1; let eid = 100;
  const WIDTH = 442;
  for (let tx = 0; tx < WIDTH; tx++) {
    blocks.push(new Block({ id: bid++, x: tx * T, y: GROUND_Y, width: T, height: T, type: BlockType.GROUND }));
    blocks.push(new Block({ id: bid++, x: tx * T, y: GROUND_Y + T, width: T, height: T * 3, type: BlockType.GROUND }));
  }
  const floors = TOWER_FLOORS.map((f, i) => ({ ...f, to: f.from + f.len, idx: i }));
  let off = 0; const at = (f, dx) => floors[f].from + dx + off; // off : décalage de la 2e moitié de l'étage (contenu répété pour allonger)
  const mystery = (tx, ty, power = null) => blocks.push(new Block({ id: bid++, x: tx * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1, power: off > 0 && power === 'life' ? 'grow' : power }));
  const brick = (tx, ty) => blocks.push(new Block({ id: bid++, x: tx * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.BRICK, coinsRemaining: 0 }));
  const rock = (tx) => blocks.push(new Block({ id: bid++, x: tx * T, y: GROUND_Y - T, width: T, height: T, type: BlockType.ROCK }));
  const coinRow = (tx0, tx1, ty) => { for (let tx = tx0; tx <= tx1; tx++) coins.push(new CoinItem({ id: cid++, x: tx * T + 6, y: GROUND_Y - ty * T })); };
  const walker = (tile, skin, speed = 60) => { eid++; enemies.push(new Enemy({ id: eid, x: tile * T, y: GROUND_Y - 42, vx: eid % 2 === 0 ? -speed : speed, type: EnemyType.GROUND_WALKER, skin })); };
  const hopper = (tile, skin) => { eid++; enemies.push(new Enemy({ id: eid, x: tile * T, y: GROUND_Y - 34, vx: 0, type: EnemyType.FROG, height: 34, shootCooldown: 0.5 + (eid % 3) * 0.4, skin })); };
  const drone = (tile, h) => { eid++; const fe = new Enemy({ id: eid, x: tile * T, y: GROUND_Y - h, baseY: GROUND_Y - h, vx: -50, type: EnemyType.FLYER, skin: 'camera' }); fe.shoots = true; enemies.push(fe); };
  const platform = (tx, n, ty = 3) => { for (let i = 0; i < n; i++) brick(tx + i, ty); };
  const hazards = []; let hid = 1;
  const fireTraps = []; let fid = 700;
  const keys = []; const elevators = []; const winds = [];

  // murs de fin d'étage (la caméra ne montre jamais l'étage voisin) + ascenseurs
  for (let f = 0; f < 4; f++) {
    const to = floors[f].to;
    for (let h = 1; h <= 8; h++) blocks.push(new Block({ id: bid++, x: (to - 1) * T, y: GROUND_Y - h * T, width: T, height: T, type: BlockType.CASTLE_WALL }));
    elevators.push({ floor: f, x: (to - 5) * T, w: 2 * T });
  }

  // ---------- étage 0 : accueil (hall, comptoir, chaises) : doux, sol ciré
  for (const o of [0, 30]) { off = o; const first = o === 0;
  for (const d of [12, 24, 37]) rock(at(0, d));
    mystery(at(0, 7), 3, 'grow'); brick(at(0, 8), 3); brick(at(0, 9), 3); coinRow(at(0, 7), at(0, 9), 4.7);
    mystery(at(0, 18), 4, 'boots'); brick(at(0, 19), 4); coinRow(at(0, 18), at(0, 19), 5.7);
    platform(at(0, 28), 3); coinRow(at(0, 28), at(0, 30), 5.2);
    mystery(at(0, 40), 3, 'star'); brick(at(0, 41), 3); coinRow(at(0, 40), at(0, 41), 4.7);
    for (const d of [15, 31]) walker(at(0, d), 'cleanbot', 55);
    walker(at(0, 21), 'suit', 70); walker(at(0, 43), 'suit', 70);
    hazards.push({ id: hid++, kind: 'slip', skin: 'wet', x: at(0, 14) * T, w: 5 * T }, { id: hid++, kind: 'slip', skin: 'wet', x: at(0, 33) * T, w: 5 * T });
  }

  // ---------- étage 1 : bureaux high-tech
  for (const o of [0, 36]) { off = o; const first = o === 0;
  for (const d of [10, 22, 34, 46]) rock(at(1, d));
    mystery(at(1, 8), 3, 'grow'); brick(at(1, 9), 3); brick(at(1, 10), 3); coinRow(at(1, 8), at(1, 10), 4.7);
    mystery(at(1, 17), 4, 'life'); brick(at(1, 18), 4); coinRow(at(1, 17), at(1, 18), 5.7);
    platform(at(1, 26), 3); coinRow(at(1, 26), at(1, 28), 5.2);
    mystery(at(1, 38), 3, 'star'); brick(at(1, 39), 3); brick(at(1, 40), 3); coinRow(at(1, 38), at(1, 40), 4.7);
    for (const d of [13, 29, 41, 50]) walker(at(1, d), 'suit', 70);
    hopper(at(1, 16), 'printer'); hopper(at(1, 44), 'printer');
    drone(at(1, 24), 110); drone(at(1, 37), 150);
    hazards.push({ id: hid++, kind: 'laser', x: at(1, 14) * T, w: 2 * T }, { id: hid++, kind: 'laser', x: at(1, 33) * T, w: 2 * T },
      { id: hid++, kind: 'drop', skin: 'box', x: at(1, 19) * T, w: 7 * T, gap: 4 });
  }

  // ---------- étage 2 : salle des serveurs (ventilateurs qui soufflent, arcs électriques)
  for (const o of [0, 36]) { off = o; const first = o === 0;
  for (const d of [8, 31, 50]) rock(at(2, d));
    mystery(at(2, 11), 3, 'grow'); brick(at(2, 12), 3); brick(at(2, 13), 3); coinRow(at(2, 11), at(2, 13), 4.7);
    mystery(at(2, 27), 4, 'boots'); brick(at(2, 28), 4); coinRow(at(2, 27), at(2, 28), 5.7);
    platform(at(2, 40), 3); coinRow(at(2, 40), at(2, 42), 5.2);
    mystery(at(2, 53), 3, 'star'); brick(at(2, 54), 3); coinRow(at(2, 53), at(2, 54), 4.7);
    for (const d of [16, 20, 36]) fireTraps.push(new FireTrap({ id: fid++, x: at(2, d) * T, y: GROUND_Y, width: T, geyserHeight: GROUND_Y + 20, column: true, skin: 'arc' }));
    winds.push({ x: at(2, 21) * T, w: 6 * T, dir: -1, power: 125, period: 4.4, on: 2.4, t: 0 }, { x: at(2, 44) * T, w: 6 * T, dir: 1, power: 125, period: 4.4, on: 2.4, t: 2.2 });
    for (const d of [14, 25, 46]) walker(at(2, d), 'zapbot', 60);
    drone(at(2, 23), 120); drone(at(2, 48), 150);
    hazards.push({ id: hid++, kind: 'laser', x: at(2, 33) * T, w: 2 * T });
  }

  // ---------- étage 3 : IA et robots, plateformes qui clignotent, puis l'arène de l'IA
  const cloudAt = (tx, ty, n, fade) => { for (let i = 0; i < n; i++) blocks.push(new Block({ id: bid++, x: (tx + i) * T, y: GROUND_Y - ty * T, width: T, height: T, type: BlockType.CLOUD, fade, coinsRemaining: 0 })); };
  for (const o of [0, 40]) { off = o; const first = o === 0;
  for (const d of [9, 25, 40]) rock(at(3, d));
    mystery(at(3, 7), 3, 'grow'); brick(at(3, 8), 3); coinRow(at(3, 7), at(3, 8), 4.7);
    cloudAt(at(3, 14), 3, 3, true); coinRow(at(3, 14), at(3, 16), 4.5);
    cloudAt(at(3, 18), 4, 3, true); coinRow(at(3, 18), at(3, 20), 5.5);
    platform(at(3, 29), 3); coinRow(at(3, 29), at(3, 31), 5.2);
    mystery(at(3, 34), 4, 'life'); coinRow(at(3, 34), at(3, 34), 5.7);
    cloudAt(at(3, 44), 3, 3, true); coinRow(at(3, 44), at(3, 46), 4.5);
    mystery(at(3, 50), 3, 'star'); brick(at(3, 51), 3); coinRow(at(3, 50), at(3, 51), 4.7);
    for (const d of [12, 22, 33, 47]) walker(at(3, d), 'robot', 65);
    drone(at(3, 17), 120); drone(at(3, 30), 150); drone(at(3, 45), 120);
    hazards.push({ id: hid++, kind: 'laser', x: at(3, 21) * T, w: 2 * T }, { id: hid++, kind: 'laser', x: at(3, 37) * T, w: 2 * T }, { id: hid++, kind: 'laser', x: at(3, 48) * T, w: 2 * T });
  }

  // clés USB : une par étage, cachée dans un ennemi tiré au sort au moment de l'arrivée (plus d'objet posé)
  for (let f = 0; f < 4; f++) keys.push({ id: f + 1, floor: f, x: 0, y: 0, got: false, dropped: false, carrier: null });
  // plus d'ennemis au sol (environ un tiers de plus), robots blindés (2 sauts), un faux robot voleur par étage
  const inFloor = (e, f) => e.x >= floors[f].from * T && e.x < floors[f].to * T;
  for (let f = 0; f < 4; f++) {
    const ground = enemies.filter((e) => inFloor(e, f) && (e.type === EnemyType.GROUND_WALKER || e.type === EnemyType.FROG));
    const twins = [];
    ground.forEach((e, i) => {
      if (i % 3 === 2 && e.type === EnemyType.GROUND_WALKER) { eid++; twins.push(new Enemy({ id: eid, x: e.x + 110, y: e.y, vx: eid % 2 === 0 ? -Math.abs(e.vx) : Math.abs(e.vx), type: EnemyType.GROUND_WALKER, skin: e.skin })); }
    });
    enemies.push(...twins);
    enemies.filter((e) => inFloor(e, f) && e.type === EnemyType.GROUND_WALKER).forEach((e, i) => { if (i % 3 === 1) e.twoStomp = true; });
    eid++; const th = new Enemy({ id: eid, x: (floors[f].from + [48, 52, 37, 32][f]) * T, y: GROUND_Y - 38, width: 34, height: 38, vx: -50, type: EnemyType.GROUND_WALKER, skin: 'thief' }); th.thief = true; enemies.push(th);
  }

  // arène de l'IA
  for (let h = 1; h <= 2; h++) blocks.push(new Block({ id: bid++, x: at(3, 55) * T, y: GROUND_Y - h * T, width: T, height: T, type: BlockType.CASTLE_WALL }));
  const arena = { left: at(3, 56) * T + 40, right: at(3, 74) * T - 20 };
  const boss = makeBoss('pdg', arena); boss.health = 4; boss.maxHealth = 4; boss.ia = true; boss.tower = true;

  // ---------- étage 4 : le bureau géant du Concepteur
  off = 0;
  const arenaC = { left: at(4, 6) * T, right: at(4, 30) * T };
  const bossC = makeBoss('pdg', arenaC); bossC.concepteur = true; bossC.tower = true; bossC.health = 7; bossC.maxHealth = 7;
  bossC.height = 215; bossC.fullH = 215; bossC.y = GROUND_Y - 215; // plus grand que les autres boss, mais écrasable avec un saut normal (≈ 220 px)
  bossC.x = arenaC.right - 190;
  coinRow(at(4, 10), at(4, 12), 3.2);
  const flagPole = new FlagPole(at(4, 44) * T, GROUND_Y - 8 * T, GROUND_Y);

  return {
    levelWidth: WIDTH * T, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps, boss, flagPole,
    springs: [], mud: [], rainZones: [], birds: [], balloons: [], holes: [],
    backgroundElements: [], castleX: -9999, levelNumber: 'pdg', arena, rockSkin: 'cone',
    hazards, keys, floors, elevators, winds, bossC, arenaC,
  };
}

/** Niveau 15 — Le bureau du PDG : le méga boss final, dans une salle courte. */
export function generateWorldCeo() {
  return buildThemedLevel({
    levelNumber: 'pdg', bossKind: 'pdg',
    bgFn: (x, bgs) => {
      bgs.push(bg(x + 30, GROUND_Y, BgType.OFF_DESK), bg(x + 190, 120, BgType.OFF_CLOCK), bg(x + 300, GROUND_Y, BgType.OFF_DOOR));
    },
    content: (k) => {
      for (const t of [14, 30, 46, 62]) k.rock(t);
      k.mystery(18, 3, 'grow'); k.brick(19, 3); k.brick(20, 3); k.coinRow(18, 20, 4.7);
      k.brick(36, 4); k.mystery(37, 4, 'star'); k.brick(38, 4); k.coinRow(36, 38, 5.7);
      k.brick(52, 3); k.mystery(53, 3, 'life'); k.brick(54, 3); k.coinRow(52, 54, 4.7);
      k.brick(68, 4); k.mystery(69, 4, 'boots'); k.brick(70, 4); k.coinRow(68, 70, 5.7);
      for (const t of [24, 42, 58, 74]) k.walker(t, 'suit', 85);
      for (const t of [28, 66]) k.hopper(t, 'intern');
      for (const t of [20, 21, 34, 52, 53]) k.walker(t, 'suit', 95);
      const T = TILE_SIZE;
      const hazards = [{ id: 1, kind: 'laser', x: 26 * T, w: 2 * T }, { id: 2, kind: 'laser', x: 40 * T, w: 2 * T }, { id: 3, kind: 'laser', x: 56 * T, w: 2 * T }, { id: 4, kind: 'ball', x: 66 * T, w: 8 * T }];
      return { springs: [], rockSkin: 'cone', hazards };
    },
  });
}

export const LEVEL_ORDER = ['prairie', 'nuit', 'rue', 'maison', 'plage', 'espace', 'volcan', 'reves', 'cimetiere', 'vaches', 'parc', 'soins', 'hopital', 'bureau', 'pdg'];
export const LEVEL_DEFS = {
  prairie: {
    id: 'prairie', icon: '✨', name: 'La Prairie', look: 'day', generate: generateWorld1_1, flagRule: null, coinGate: 70, coinName: 'lucioles',
    singleJump: false, crossFire: false, resetLives: false, announce: '★ ALLUME LA LANTERNE AVANT LA NUIT : 70 LUCIOLES ★',
    thirdStar: { type: 'time', value: 150, label: 'Finir en moins de 2 min 30' },
  },
  nuit: {
    id: 'nuit', icon: '🦉', name: 'La Rave de la forêt', look: 'night', generate: generateWorldRave, flagRule: 'switch',
    singleJump: false, crossFire: false, resetLives: true, darkness: true,
    announce: '★ LA RAVE DE LA FORÊT : TROUVE LA SONO CACHÉE ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  rue: {
    id: 'rue', icon: '📯', name: 'La Rue', look: 'street', generate: generateWorldStreet, flagRule: null,
    singleJump: false, crossFire: false, resetLives: true,
    mission: { need: 3, name: 'feux', icon: '🚦', reject: 'Porte bloquée : mets les feux au vert', rejectFn: (n) => `🚦 Porte bloquée : il reste ${n} feu${n > 1 ? 'x' : ''} à mettre au vert` },
    announce: '🚦 METS LES 3 FEUX AU VERT !', announceTime: 5, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  maison: {
    id: 'maison', icon: '🐟', name: 'La Maison', look: 'house', generate: generateWorldHouse, flagRule: null,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '🧶 TROUVE LES 3 PELOTES DE LAINE !', announceTime: 5, announceBig: true,
    mission: { need: 3, name: 'pelotes', icon: '🧶', reject: 'Porte bloquée : retrouve les pelotes de laine', rejectFn: (n) => `🧶 Porte bloquée : il reste ${n} pelote${n > 1 ? 's' : ''} de laine` },
    post: (L) => placeHouseExtras(L),
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  plage: {
    id: 'plage', icon: '🐚', name: 'La Plage', look: 'beach', generate: generateWorldBeach, flagRule: null,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LA PLAGE : ATTENTION AUX REQUINS ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  espace: {
    id: 'espace', icon: '💎', name: "L'Espace", look: 'space', generate: generateWorldSpace, flagRule: null,
    singleJump: false, crossFire: 'rare', resetLives: true, gravityScale: 0.4, jumpScale: 0.75, speedScale: 0.7, floaty: true,
    announce: '★ L\'ESPACE : TU FLOTTES, SANS RISQUE DE TOMBER ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  volcan: {
    id: 'volcan', icon: '♦️', name: 'Enfer volcanique', look: 'volcano', generate: generateWorld1_2, flagRule: null,
    singleJump: false, crossFire: 'rare', resetLives: true,
    announce: '★ ENFER VOLCANIQUE ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  reves: {
    id: 'reves', icon: '🐑', name: 'Le Pays des rêves', look: 'dream', generate: generateWorldDream, flagRule: null, gravityScale: 0.82,
    mission: { need: 30, name: 'moutons', reject: 'Pas encore endormi : saute plus de moutons' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LE PAYS DES RÊVES : SAUTE 30 MOUTONS POUR T\'ENDORMIR ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  cimetiere: {
    id: 'cimetiere', icon: '🕯️', name: 'Le Cimetière fêtard', look: 'grave', generate: generateWorldGrave, flagRule: null,
    mission: { need: 5, name: 'bougies', reject: 'La grille reste fermée : rallume plus de bougies' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LE CIMETIÈRE FÊTARD : ALLUME 5 BOUGIES ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  vaches: {
    id: 'vaches', icon: '🐄', name: 'Les Vaches enlevées', look: 'farm', generate: generateWorldFarm, flagRule: null,
    mission: { need: 8, name: 'vaches', reject: 'Il reste des vaches prisonnières : libère-en plus' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LES VACHES ENLEVÉES : LIBÈRE 8 VACHES ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  parc: {
    id: 'parc', icon: '🎪', name: 'Le Parc à balles', look: 'playpark', generate: generateWorldPlay, flagRule: null,
    mission: { need: 6, name: 'trampolines', reject: 'Il reste des trampolines : rebondis dessus' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '🎪 PARC À BALLES : REBONDIS SUR 6 TRAMPOLINES !',
    announceTime: 5, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  bureau: {
    id: 'bureau', icon: '🔐', name: "L'Escape game", look: 'office', generate: generateWorldOffice, flagRule: null,
    mission: { need: 4, name: 'chiffres du code', reject: 'La porte est verrouillée : il manque des chiffres du code' }, keypad: true,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '🔐 ESCAPE GAME : TROUVE LES 4 CHIFFRES DU CODE !',
    announceTime: 5, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  pdg: {
    id: 'pdg', icon: '🗼', name: 'La Tour du Concepteur', look: 'executive', generate: generateWorldCeo, flagRule: null, tower: true, noTimer: true,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '🗼 LA TOUR DU CONCEPTEUR : 5 ÉTAGES, 4 CLÉS USB',
    announceTime: 4, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  soins: {
    id: 'soins', icon: '💆', name: 'Le Centre de soins', look: 'spa', generate: generateWorldSpa, flagRule: null,
    mission: { need: 3, name: 'nuages de vapeur', reject: 'Il reste des nuages de vapeur : tiens 3 secondes dedans' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '💆 CENTRE DE SOINS : TIENS 3 SECONDES DANS 3 NUAGES DE VAPEUR !',
    announceTime: 5, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  hopital: {
    id: 'hopital', icon: '🏥', name: "L'Hôpital", look: 'hospital', generate: generateWorldHospital, flagRule: null,
    mission: { need: 5, name: 'patients', reject: 'Il reste des patients à soigner : saute sur leur lit' },
    singleJump: false, crossFire: false, resetLives: true,
    announce: '🏥 HÔPITAL : SOIGNE 5 PATIENTS EN SAUTANT SUR LEUR LIT !',
    announceTime: 5, announceBig: true,
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
};
export const levelNumber = (id) => LEVEL_ORDER.indexOf(id) + 1;
export const nextLevelId = (id) => LEVEL_ORDER[LEVEL_ORDER.indexOf(id) + 1] || null;

// ================================================================ niveaux deux fois plus longs
// On duplique la partie « de parcours » (avant l'arène du boss) : tout ce qui est après le point de coupe S est
// décalé, et la zone [R0, S) est recopiée dans le trou ainsi ouvert (nouveaux identifiants).
const ID_STEP = 100000;

const cloneMemo = new Map(); // un même objet présent dans deux listes (ex. animaux : blocs + pets) reste partagé
function clonePlain(o, dx, copyNo) {
  if (cloneMemo.has(o)) return cloneMemo.get(o);
  const n = Object.assign(Object.create(Object.getPrototypeOf(o)), o);
  if (typeof n.x === 'number') n.x += dx;
  if (typeof n.fx === 'number') n.fx += dx;
  if (typeof n.homeX === 'number') n.homeX += dx;
  if (typeof n.minX === 'number') n.minX += dx;
  if (typeof n.maxX === 'number') n.maxX += dx;
  if (typeof n.id === 'number') n.id += ID_STEP * copyNo;
  cloneMemo.set(o, n);
  return n;
}

function shiftInPlace(o, dx) {
  for (const k of ['x', 'fx', 'minX', 'maxX', 'homeX']) if (typeof o[k] === 'number') o[k] += dx;
}

/** Cherche un couple (R0, S) sans objet à cheval sur la coupure, avec du sol de chaque côté. */
function findSeam(L) {
  const T = TILE_SIZE;
  const sMax = Math.floor(L.arena.left / T) - 1;
  const groundCols = new Set(L.blocks.filter((b) => b.type === BlockType.GROUND).map((b) => Math.round(b.x / T)));
  const straddles = (edgeTile) => {
    const e = edgeTile * T;
    const hit = (a, b) => a < e && b > e;
    for (const key of Object.keys(L)) {
      const v = L[key];
      if (!Array.isArray(v)) continue;
      for (const it of v) {
        if (Array.isArray(it)) { if (hit(it[0], it[1])) return true; continue; }
        if (!it || typeof it !== 'object') continue;
        if (typeof it.from === 'number' && typeof it.to === 'number') {
          const scale = key === 'trafficZones' ? T : 1;
          if (hit(it.from * scale, it.to * scale)) return true;
          continue;
        }
        if (typeof it.x === 'number' && typeof it.width === 'number' && hit(it.x, it.x + it.width)) return true;
      }
    }
    return false;
  };
  for (let S = sMax; S >= sMax - 6; S--) {
    if (!groundCols.has(S - 1) || !groundCols.has(S - 2) || straddles(S)) continue;
    for (let R0 = 9; R0 <= 16; R0++) {
      if (groundCols.has(R0) && groundCols.has(R0 + 1) && groundCols.has(R0 - 1) && !straddles(R0)) return { R0, S };
    }
  }
  return null;
}

const POWER_CYCLE = ['grow', 'boots', 'star', 'grow', 'life', 'boots'];

export function stretchLevel(L, id) {
  const T = TILE_SIZE;
  const seam = findSeam(L);
  if (!seam) { console.warn('stretchLevel : pas de coupure valable pour', id); return L; }
  const { R0, S } = seam;
  const x0 = R0 * T; const xs = S * T; const dx = xs - x0;
  const inZone = (x) => x >= x0 && x < xs;
  cloneMemo.clear();
  const shifted = new Set();

  // 1. recopies de la zone [R0, S)
  const clones = {};
  for (const key of Object.keys(L)) {
    const v = L[key];
    if (!Array.isArray(v) || key === 'backgroundElements') continue;
    if (key === 'holes') { clones[key] = v.filter(([a]) => a >= x0 && a < xs).map(([a, b]) => [a + dx, b + dx]); continue; }
    if (key === 'trafficZones') { clones[key] = v.filter((z) => z.from * T >= x0 && z.to * T <= xs).map((z) => ({ ...z, from: z.from + dx / T, to: z.to + dx / T })); continue; }
    if (key === 'sharks') { clones[key] = v.filter((s) => s.from >= x0 && s.to <= xs).map((s) => Object.assign(Object.create(Object.getPrototypeOf(s)), s, { from: s.from + dx, to: s.to + dx, fx: s.fx + dx, id: s.id + ID_STEP })); continue; }
    clones[key] = v.filter((o) => o && typeof o.x === 'number' && inZone(o.x)).map((o) => clonePlain(o, dx, 1));
  }
  const bgClones = L.backgroundElements.filter((o) => inZone(o.x)).map((o) => ({ ...o, x: o.x + dx }));

  // 2. décalage de tout ce qui est à partir de S (arène, boss, drapeau, château…)
  for (const key of Object.keys(L)) {
    const v = L[key];
    if (!Array.isArray(v)) continue;
    if (key === 'holes') { for (const h of v) if (h[0] >= xs) { h[0] += dx; h[1] += dx; } continue; }
    if (key === 'trafficZones') { for (const z of v) if (z.from * T >= xs) { z.from += dx / T; z.to += dx / T; } continue; }
    if (key === 'sharks') { for (const s of v) if (s.from >= xs) { s.from += dx; s.to += dx; s.fx += dx; } continue; }
    for (const o of v) if (o && typeof o.x === 'number' && o.x >= xs && !shifted.has(o)) { shifted.add(o); shiftInPlace(o, dx); }
  }
  for (const o of [L.boss, L.flagPole, L.switchBox].filter(Boolean)) if (!shifted.has(o)) { shifted.add(o); shiftInPlace(o, dx); }
  if (L.castleX > 0) L.castleX += dx;
  L.arena = { left: L.arena.left + dx, right: L.arena.right + dx };
  L.levelWidth += dx;

  // 3. on range les recopies dans le niveau
  for (const [key, list] of Object.entries(clones)) L[key].push(...list);
  L.backgroundElements.push(...bgClones);

  // 4. pouvoirs dans les blocs « ? » (niveaux qui n'en ont pas encore), ballons à ramasser
  const mystery = L.blocks.filter((b) => b.type === BlockType.MYSTERY_ACTIVE).sort((a, b) => a.x - b.x);
  if (!mystery.some((b) => b.power)) {
    mystery.forEach((b, i) => { if (i % 2 === 1) b.power = POWER_CYCLE[Math.floor(i / 2) % POWER_CYCLE.length]; });
  }
  // plus de cubes à casser : un petit groupe tous les ~11 cases, sur sol plein et sans rien autour
  {
    const nonGround = L.blocks.filter((b) => b.type !== BlockType.GROUND);
    const cols = new Set(L.blocks.filter((b) => b.type === BlockType.GROUND).map((b) => Math.round(b.x / T)));
    const solidKinds = new Set([BlockType.BRICK, BlockType.MYSTERY_ACTIVE, BlockType.MYSTERY_EMPTY]);
    // pas de cubes au-dessus d'un obstacle au sol (tuyau, banc, chaussure, animal, rocher) : on ne pourrait plus sauter par-dessus
    // (un banc fait 2 cases de large : on bloque toutes les cases qu'il couvre, pas seulement la première)
    const busy = (tx) => nonGround.some((b) => {
      const c0 = Math.floor(b.x / T), c1 = Math.max(c0, Math.ceil((b.x + b.width) / T) - 1);
      return tx >= c0 && tx <= c1 && (!solidKinds.has(b.type) || (b.y <= GROUND_Y - 2 * T && b.y >= GROUND_Y - 6 * T));
    });
    const springsMud = [...(L.springs || []), ...(L.mud || []), ...(L.poles || []), ...(L.sharks || [])];
    let bid = 900000; let n = 0;
    for (let tx = 12; tx < L.arena.left / T - 12; tx += 6) {
      const span = [tx - 1, tx, tx + 1, tx + 2, tx + 3];
      if (!span.every((c) => cols.has(c))) continue;
      const wide = [tx - 1, tx, tx + 1, tx + 2, tx + 3, tx + 4];
      if (wide.some(busy)) continue;
      if (springsMud.some((o) => (o.x ?? 0) > (tx - 2) * T && (o.x ?? 0) < (tx + 5) * T)) continue;
      const kinds = [BlockType.BRICK, BlockType.BRICK, BlockType.MYSTERY_ACTIVE, BlockType.BRICK];
      kinds.forEach((type, i) => L.blocks.push(new Block({ id: bid++, x: (tx + i) * T, y: GROUND_Y - 3 * T, width: T, height: T, type, coinsRemaining: type === BlockType.BRICK ? 0 : 1 })));
      n++;
    }
    L.bonusBricks = n;
  }
  L.birds ??= []; L.balloons ??= []; L.powerUps = [];
  if (false) { // ballons supprimés
    const cols = ['#FF5252', '#40C4FF', '#FFD600', '#69F0AE', '#E040FB'];
    let i = 0;
    for (let tx = 12; tx < S; tx += 9) L.balloons.push(new Balloon({ id: ++i, x: tx * T + 20, y: GROUND_Y - 130 - (i % 3) * 22, color: cols[i % cols.length] }));
  }
  L.stretch = { R0, S, dx };
  return L;
}

// objet caché dans une brique (tirée au sort à chaque partie) : sans lui, le drapeau reste bloqué
const HIDDEN_ITEMS = {
  prairie: ['🍀', 'trèfle à quatre feuilles'], nuit: ['💿', 'disque d\'or'], rue: ['🎫', 'ticket doré'],
  maison: ['🔑', 'clé de la porte'], plage: ['🦪', 'perle'], espace: ['🔋', 'pile d\'énergie'],
  volcan: ['💎', 'rubis'], reves: ['🧸', 'doudou'], cimetiere: ['🪦', 'médaillon'], vaches: ['🔔', 'clochette'], parc: ['🎈', 'ballon doré'], soins: ['💅', 'vernis doré'], hopital: ['🩺', 'stéthoscope doré'], bureau: ['🪪', 'badge du directeur'], pdg: ['🏆', 'trophée doré'],
};
for (const [id, [icon, name]] of Object.entries(HIDDEN_ITEMS)) if (LEVEL_DEFS[id]) LEVEL_DEFS[id].hidden = { icon, name };

for (const def of Object.values(LEVEL_DEFS)) {
  const raw = def.generate;
  def.rawGenerate = raw; // version courte, pour les tests
  def.generate = () => { const L0 = raw(); const L = def.noStretch ? L0 : stretchLevel(L0, def.id); return def.post ? def.post(L) : L; };
}
// La rue : 3 feux tricolores posés après l'allongement (sinon ils seraient recopiés), hors des zones de circulation
LEVEL_DEFS.rue.post = (L) => {
  const T = TILE_SIZE;
  // pas de brique basse au-dessus d'un cône : le héros y resterait coincé la tête sous la brique
  const rocks = L.blocks.filter(b => b.type === BlockType.ROCK);
  L.blocks = L.blocks.filter(b => b.type === BlockType.ROCK || b.type === BlockType.GROUND ||
    !(b.y + b.height > GROUND_Y - 4 * T && b.y < GROUND_Y - 2 * T && rocks.some(r => Math.abs(r.x - b.x) <= 3 * T)));
  const limit = Math.floor(L.arena.left / T) - 8;
  const inZone = (t) => L.trafficZones.some((z) => t >= z.from - 1 && t <= z.to + 1);
  const busy = (t) => L.blocks.some((b) => b.type !== BlockType.GROUND && b.x / T > t - 5 && b.x / T < t + 3)
    || L.poles.some((q) => Math.abs(q.x / T - t) < 4) || L.springs.some((q) => Math.abs(q.x / T - t) < 3.5)
    || L.crosswalks.some((q) => t >= q.x / T - 1 && t <= (q.x + q.width) / T + 1);
  const used = [];
  L.lights = [0.2, 0.5, 0.8].map((f, i) => {
    const target = Math.round(f * limit);
    let pick = null;
    for (const strict of [true, false]) {
      for (let d = 0; d <= 40 && pick === null; d++) {
        for (const t of [target + d, target - d]) {
          if (t < 14 || t > limit || used.some((u) => Math.abs(u - t) < 25)) continue;
          if (strict && (inZone(t) || busy(t))) continue;
          if (!strict && busy(t)) continue;
          pick = t; break;
        }
      }
      if (pick !== null) break;
    }
    pick ??= target; used.push(pick);
    // petite plateforme de briques à gauche du feu : il faut grimper dessus pour atteindre la tête du feu
    L.blocks.push(new Block({ id: 950000 + i * 10, x: (pick - 3) * T, y: GROUND_Y - 3 * T, width: T, height: T, type: BlockType.BRICK, coinsRemaining: 0 }));
    L.blocks.push(new Block({ id: 950001 + i * 10, x: (pick - 2) * T, y: GROUND_Y - 3 * T, width: T, height: T, type: BlockType.BRICK, coinsRemaining: 0 }));
    L.blocks.push(new Block({ id: 950002 + i * 10, x: (pick - 1) * T, y: GROUND_Y - 3 * T, width: T, height: T, type: BlockType.BRICK, coinsRemaining: 0 }));
    // plus de banc sous la plateforme : on ne pouvait plus sauter dessous pour casser les briques (ni la pièce du banc, prise dans le cube)
    const px0 = (pick - 3) * T - 4, px1 = pick * T + 4;
    for (const bn of L.blocks.filter((b) => b.type === BlockType.BENCH && b.x < px1 && b.x + b.width > px0)) {
      L.blocks = L.blocks.filter((b) => b !== bn);
      L.coins = L.coins.filter((c) => !(c.x >= bn.x && c.x <= bn.x + bn.width && c.y >= bn.y - 70 && c.y <= bn.y));
    }
    return { id: i + 1, x: pick * T + 20, green: false, done: false };
  });
  return L;
};

/** La maison (après étirement) : 3 pelotes de laine, coussins-ressorts, pointeurs laser, aspirateur robot. */
function placeHouseExtras(L) {
  const T = TILE_SIZE;
  const solid = L.blocks.filter((b) => b.type !== BlockType.GROUND);
  // case libre : rien (chaussure, gardien, étagère, bonus) à moins de 3 cases
  const clear = (t) => !solid.some((b) => b.x / T > t - 3.2 && b.x / T < t + 3.4) && !L.enemies.some((n) => Math.abs(n.x / T - t) < 1.5);
  const nearest = (t) => { for (let d = 0; d < 12; d++) { if (clear(t + d)) return t + d; if (clear(t - d)) return t - d; } return t; };

  // coussins-ressorts : sauter plus haut
  const cushionTiles = [];
  for (const t of [10, 27, 40, 55, 67, 84, 112, 133, 144, 160, 176, 196]) { const c = nearest(t); if (!cushionTiles.some((u) => Math.abs(u - c) < 6) && c < L.arena.left / T - 6) cushionTiles.push(c); }
  L.springs = cushionTiles.map((t, i) => new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }));
  L.springSkin = 'pillow';

  // pointeurs laser (ramassables) : les chats courent après le point rouge
  const laserTiles = [];
  for (const t of [21, 62, 97, 142, 178]) { const c = nearest(t); if (!laserTiles.some((u) => Math.abs(u - c) < 5) && !cushionTiles.some((u) => Math.abs(u - c) < 3)) laserTiles.push(c); }
  L.lasers = laserTiles.map((t, i) => ({ id: i + 1, x: t * T + 20, taken: false }));

  // aspirateur robot : il traverse la pièce de droite à gauche (on peut lui sauter dessus)
  L.cars = []; L.poles = [];
  L.trafficZones = [{ from: 8, to: Math.floor(L.arena.left / T) - 8, interval: 7, speed: 105, timer: 3, kind: 'vacuum' }];

  // les 3 pelotes : en haut d'un meuble, au-dessus d'un coussin, et chez le chat boss
  const shelfTile = (() => { const row4 = L.blocks.filter((b) => b.type === BlockType.BRICK && Math.round((GROUND_Y - b.y) / T) === 4 && b.x / T > 60 && b.x / T < 100).sort((a, b) => a.x - b.x); return row4.length ? Math.round(row4[Math.floor(row4.length / 2)].x / T) : 80; })();
  const cushion2 = cushionTiles.filter((t) => t > 130).sort((a, b) => a - b)[0] ?? 144;
  L.springs.find((sp) => Math.round(sp.x / T) === cushion2); // (le coussin existe déjà)
  const A = L.arena;
  L.yarns = [
    { id: 1, x: shelfTile * T + 20, y: GROUND_Y - 6.4 * T, color: '#FF5C8A', got: false },
    { id: 2, x: cushion2 * T + 20, y: GROUND_Y - 7.2 * T, color: '#40C4FF', got: false },
    { id: 3, x: A.left + 5 * T, cx: A.left + 5 * T, y: GROUND_Y - 40, color: '#FFD54F', got: false, boss: true },
  ];
  return L;
}

// Le centre de soins : jets de vapeur, sol mouillé, pierres chaudes, nuages à tenir, bonus (posés après l'allongement)
LEVEL_DEFS.soins.post = (L) => {
  const T = TILE_SIZE;
  const solid = L.blocks.filter((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 2 * T + 2); // seuls les blocs bas gênent au sol
  const used = [];
  const lim = L.arena.left / T - 6;
  const clear = (t, m, gap) => t > 4 && t < lim - 4 && !solid.some((b) => b.x / T > t - m && b.x / T < t + m + 0.2) && !used.some((u) => Math.abs(u - t) < gap);
  // case libre la plus proche (marges de plus en plus serrées) ; null si rien
  const nearest = (t, gap = 4) => { for (const m of [3.2, 2.2, 1.5]) for (let d = 0; d < 16; d++) { if (clear(t + d, m, gap)) return t + d; if (clear(t - d, m, gap)) return t - d; } return null; };
  const put = (t) => { const c = nearest(t); if (c !== null) used.push(c); return c; };

  // 3 nuages de vapeur (la mission) : un jet de vapeur juste à côté, pour pimenter
  const cloudTiles = [Math.round(lim * 0.2), Math.round(lim * 0.52), Math.round(lim * 0.82)].map((t) => put(t) ?? t);
  L.clouds = cloudTiles.map((t, i) => ({ id: i + 1, x: t * T + 20, y: GROUND_Y - 56, r: 62, hold: 0, done: false }));
  // les flaques ne doivent jamais recouvrir un nuage (sinon l'étoile « aucune flaque » serait impossible) : on les décale à 3 cases au moins
  const cl3 = L.clouds.map((c) => ({ a: (c.x - c.r) / T - 3, b: (c.x + c.r) / T + 3 }));
  const slips = (L.hazards || []).filter((h) => h.kind === 'slip');
  const hitsCloud = (f, t) => cl3.some((c) => f < c.b && t > c.a);
  const hitsSlip = (f, t, me) => slips.some((o) => o !== me && !o.gone && f < (o.x + o.w) / T + 1 && t > o.x / T - 1);
  for (const h of slips) {
    const f0 = h.x / T; const t0 = (h.x + h.w) / T; if (!hitsCloud(f0, t0)) continue;
    let placed = false;
    for (let d = 1; d <= 40 && !placed; d++) for (const s of [-1, 1]) {
      const f = f0 + s * d; const t = t0 + s * d;
      if (f > 6 && t < lim - 4 && !hitsCloud(f, t) && !hitsSlip(f, t, h)) { h.x = f * T; placed = true; break; }
    }
    if (!placed) h.gone = true;
  }
  if (L.hazards) L.hazards = L.hazards.filter((h) => !h.gone);

  // pas d'ennemi posté sur un nuage (sinon impossible à tenir) : seuls les jets de vapeur et les pierres chaudes y rôdent
  L.enemies = L.enemies.filter((n) => !cloudTiles.some((t) => Math.abs(n.x / T - t) < 7));

  // jets de vapeur qui crachent au rythme (1,2 s de jet toutes les 4,2 s)
  L.steams = [];
  const jetTiles = [];
  for (let t = 14; t < lim; t += 17) jetTiles.push(put(t));
  jetTiles.filter((t) => t !== null).forEach((t, i) => L.steams.push({ id: i + 1, x: t * T, w: 44, h: 125, period: 4.2, off: i * 0.9 }));

  // sol mouillé glissant
  L.wet = [];
  for (let t = 20; t < lim; t += 27) { const c = nearest(t, 7); if (c !== null) { L.wet.push({ from: c - 3, to: c + 3 }); used.push(c); } }

  // serviettes-ressorts et grosses bouteilles de vernis qui projettent en l'air
  L.springs = []; L.springSkin = 'towel';
  const spTiles = []; for (let t = 9; t < lim; t += 21) spTiles.push(put(t));
  spTiles.filter((t) => t !== null).forEach((t, i) => L.springs.push(Object.assign(new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }), i % 3 === 2 ? { skin: 'polish', power: 1650 } : {})));

  // huiles : on glisse (très vite) un moment
  L.skates = [];
  const oilTiles = []; for (let t = 35; t < lim; t += 38) oilTiles.push(put(t));
  oilTiles.filter((t) => t !== null).forEach((t, i) => L.skates.push({ id: i + 1, x: t * T + 20, taken: false, kind: 'oil' }));

  // pierres chaudes qui roulent (on peut leur sauter dessus)
  L.cars = []; L.poles = [];
  L.trafficZones = [{ from: 8, to: Math.floor(L.arena.left / T) - 8, interval: 6.5, speed: 120, timer: 3, kind: 'stone' }];
  return L;
};

// L'hôpital : 5 lits de patients à soigner, alarmes au sol qui pulsent, brancards, défibrillateurs-ressorts
LEVEL_DEFS.hopital.post = (L) => {
  const T = TILE_SIZE;
  const solid = L.blocks.filter((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 2 * T + 2);
  const used = [];
  const lim = L.arena.left / T - 6;
  const clear = (t, m, gap) => t > 4 && t < lim - 4 && !solid.some((b) => b.x / T > t - m && b.x / T < t + m + 0.2) && !used.some((u) => Math.abs(u - t) < gap);
  const nearest = (t, gap = 4) => { for (const m of [3.2, 2.2, 1.5]) for (let d = 0; d < 16; d++) { if (clear(t + d, m, gap)) return t + d; if (clear(t - d, m, gap)) return t - d; } return null; };
  const put = (t, gap) => { const c = nearest(t, gap); if (c !== null) used.push(c); return c; };

  // 5 patients couchés : on saute sur le lit pour les soigner (le lit rebondit)
  const bedTiles = [0.1, 0.3, 0.5, 0.7, 0.88].map((f) => put(Math.round(lim * f), 6) ?? Math.round(lim * f));
  L.patients = bedTiles.map((t, i) => ({ id: i + 1, x: t * T - 10, w: 80, top: GROUND_Y - 30, done: false, squash: 0 }));
  L.enemies = L.enemies.filter((n) => !bedTiles.some((t) => Math.abs(n.x / T - t) < 4));

  // alarmes au sol : pulsent en rythme, rouge = choc (il faut sauter ou attendre)
  L.steams = [];
  const alarmTiles = []; for (let t = 12; t < lim; t += 17) alarmTiles.push(put(t));
  alarmTiles.filter((t) => t !== null).forEach((t, i) => L.steams.push({ id: i + 1, kind: 'alarm', x: t * T - 30, w: 110, h: 48, period: 4, off: i * 0.8 }));

  // défibrillateurs (gros ressorts) et lits rebondissants
  L.springs = []; L.springSkin = 'bed';
  const spTiles = []; for (let t = 9; t < lim; t += 23) spTiles.push(put(t));
  spTiles.filter((t) => t !== null).forEach((t, i) => L.springs.push(Object.assign(new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }), i % 3 === 2 ? { skin: 'defib', power: 1650 } : {})));

  // brancards qui traversent (on peut leur sauter dessus)
  L.cars = []; L.poles = [];
  // brancards lancés à fond (un feu rouge clignote sur le bord de l'écran juste avant) ; une ambulance traverse de temps en temps, sirène et cloche avant d'accélérer
  const zEnd = Math.floor(L.arena.left / T) - 8;
  L.trafficZones = [{ from: 8, to: zEnd, interval: 5, speed: 175, timer: 3, kind: 'gurney' }, { from: 14, to: zEnd, interval: 15, speed: 85, timer: 9, kind: 'ambulance' }];
  // infirmières lanceuses : une sur deux lance une seringue en cloche (avertissement avant le tir)
  L.enemies.filter((n) => n.skin === 'nurse').forEach((n, i) => { if (i % 2 === 0) n.thrower = true; });
  return L;
};

// Le parc à balles : 8 trampolines (6 à toucher), toboggans qui propulsent, piscines à balles qui ralentissent, gros ballons
LEVEL_DEFS.parc.post = (L) => {
  const T = TILE_SIZE;
  const solid = L.blocks.filter((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 2 * T + 2);
  const used = [];
  const lim = L.arena.left / T - 6;
  const clear = (t, m, gap) => t > 4 && t < lim - 4 && !solid.some((b) => b.x / T > t - m && b.x / T < t + m + 0.2) && !used.some((u) => Math.abs(u - t) < gap);
  const nearest = (t, gap = 4) => { for (const m of [3.2, 2.2, 1.5]) for (let d = 0; d < 16; d++) { if (clear(t + d, m, gap)) return t + d; if (clear(t - d, m, gap)) return t - d; } return null; };
  const put = (t, gap) => { const c = nearest(t, gap); if (c !== null) used.push(c); return c; };

  L.slides = [];
  for (let t = 24; t < lim; t += 30) { const c = put(t, 8); if (c !== null) L.slides.push({ from: c - 3, to: c + 3 }); }

  L.springs = []; L.springSkin = 'tramp';
  // Pas de trampoline sous un bloc : on exige 5 tuiles de dégagement au-dessus
  const solidHigh = L.blocks.filter((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 5 * T + 2);
  const clearTr = (t) => !solidHigh.some((b) => b.x / T > t - 1.6 && b.x / T < t + 1.8);
  const putTr = (t0) => { for (let d = 0; d < 16; d++) for (const s of [d, -d]) { const t = t0 + s; if (clear(t, 1.5, 6) && clearTr(t)) { used.push(t); return t; } } return null; };
  const trTiles = []; for (let i = 0; i < 8; i++) trTiles.push(putTr(Math.round(8 + (lim - 14) * (i / 7))));
  trTiles.filter((t) => t !== null).forEach((t, i) => L.springs.push(Object.assign(new Spring({ id: i + 1, x: t * T, y: GROUND_Y - 22 }), { skin: 'tramp', power: 1500 })));

  L.mud = [];
  for (let t = 15; t < lim; t += 24) { const c = put(t, 7); if (c !== null) L.mud.push({ x: c * T, width: 4 * T, kind: 'balls' }); }

  L.cars = []; L.poles = [];
  L.trafficZones = [{ from: 8, to: Math.floor(L.arena.left / T) - 8, interval: 6.5, speed: 110, timer: 3, kind: 'bigball' }];
  return L;
};

// Le bureau : 4 indices (un chiffre chacun) gardés par des lasers qui clignotent en rythme
LEVEL_DEFS.bureau.post = (L) => {
  const T = TILE_SIZE;
  const solid = L.blocks.filter((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 2 * T + 2);
  const used = [];
  const lim = L.arena.left / T - 6;
  const clear = (t, m, gap) => t > 4 && t < lim - 4 && !solid.some((b) => b.x / T > t - m && b.x / T < t + m + 0.2) && !used.some((u) => Math.abs(u - t) < gap);
  const nearest = (t, gap = 4) => { for (const m of [3.2, 2.2, 1.5]) for (let d = 0; d < 16; d++) { if (clear(t + d, m, gap)) return t + d; if (clear(t - d, m, gap)) return t - d; } return null; };
  const put = (t, gap) => { const c = nearest(t, gap); if (c !== null) used.push(c); return c; };

  // code secret tiré au sort à chaque partie ; 4 indices, 4 défis différents :
  //   1) chiffre en hauteur (trampoline)  2) chiffre entre deux lasers  3) chiffre porté par un stagiaire qui fuit  4) chiffre dans le coffre (s'ouvre quand on a les trois autres)
  L.code = [0, 1, 2, 3].map(() => Math.floor(Math.random() * 10));
  L.order = [0, 1, 2, 3].sort(() => Math.random() - 0.5); // ordre de saisie donné par la feuille que lâche le boss
  L.clues = [0.2, 0.4, 0.62, 0.84].map((f, i) => {
    const t = put(Math.round(lim * f), 8) ?? Math.round(lim * f);
    return { id: i + 1, idx: i, x: t * T + 20, y: GROUND_Y - 120, digit: L.code[i], got: false, tile: t, lock: i === 2 ? 'carrier' : i === 3 ? 'safe' : null };
  });
  L.enemies = L.enemies.filter((n) => !L.clues.some((c) => Math.abs(n.x - c.x) < 4 * T));
  // 1) en hauteur : un trampoline juste dessous
  L.clues[0].y = GROUND_Y - 175;
  L.springs = [new Spring({ id: 1, x: L.clues[0].tile * T - 6, y: GROUND_Y - 22 })]; L.springs[0].power = 1500; L.springs[0].skin = 'bed';
  // 3) le stagiaire qui porte le chiffre
  const carrier = new Enemy({ id: 9001, x: L.clues[2].tile * T, y: GROUND_Y - 42, vx: 90, type: EnemyType.GROUND_WALKER, skin: 'intern' });
  carrier.carrier = true; L.enemies.push(carrier); L.clues[2].carrierId = 9001;

  // faux indices : des papiers qui ressemblent aux vrais mais ne donnent aucun chiffre (ils font perdre du temps)
  const FAKE = ['une recette de quiche', 'le menu de la cantine', 'une facture de photocopieuse', 'une note : « ne pas déranger »'];
  L.decoys = [0.1, 0.32, 0.52, 0.74].map((f, i) => { const t = put(Math.round(lim * f), 4); return t === null ? null : { id: 50 + i, x: t * T + 20, y: GROUND_Y - (i % 2 ? 60 : 150), got: false, msg: FAKE[i] }; }).filter(Boolean);

  // lasers : un faisceau vertical qui s'allume en rythme (alerte avant) ; à enjamber d'un saut
  L.steams = [];
  const laserTiles = []; for (let t = 11; t < lim; t += 12) laserTiles.push(put(t, 4)); // un laser toutes les 12 cases environ
  laserTiles.filter((t) => t !== null).forEach((t, i) => L.steams.push({ id: i + 1, kind: 'laser', x: t * T + 12, w: 16, h: 105, period: 4.4, off: i * 0.9 }));

  // 2) deux lasers de part et d'autre du chiffre n°2
  const c2 = L.clues[1].tile;
  [c2 - 2, c2 + 2].forEach((t, i) => L.steams.push({ id: 90 + i, kind: 'laser', x: t * T + 12, w: 16, h: 105, period: 4.4, off: i * 2.2 }));
  L.springSkin = 'bed';
  L.cars = []; L.poles = []; L.trafficZones = [];
  return L;
};


// Défi de la 3e étoile, propre à chaque monde (v2.21)
LEVEL_DEFS.prairie.thirdStar = { type: 'time', value: 120, label: 'Finir en moins de 2 minutes' };
LEVEL_DEFS.rue.thirdStar = { type: 'stomps', value: 10, label: 'Écraser 10 ennemis' };
LEVEL_DEFS.maison.thirdStar = { type: 'bossClean', value: 0, label: 'Battre le boss sans être touché' };
LEVEL_DEFS.plage.thirdStar = { type: 'time', value: 180, label: 'Finir en moins de 3 minutes' };
LEVEL_DEFS.volcan.thirdStar = { type: 'flame', value: 0, label: 'Ne toucher aucune colonne de flamme' };
LEVEL_DEFS.vaches.thirdStar = { type: 'bossHitsMax', value: 1, label: 'Battre le boss en étant touché 1 fois maximum' };
LEVEL_DEFS.parc.thirdStar = { type: 'time', value: 150, label: 'Finir en moins de 2 min 30' };
LEVEL_DEFS.soins.thirdStar = { type: 'slip', value: 0, label: 'Ne glisser sur aucune flaque' };
LEVEL_DEFS.hopital.thirdStar = { type: 'bossClean', value: 0, label: 'Battre le boss sans être touché' };
LEVEL_DEFS.bureau.thirdStar = { type: 'codeErr', value: 0, label: 'Trouver le code sans aucune erreur' };
LEVEL_DEFS.pdg.thirdStar = { type: 'bossClean', value: 0, label: 'Battre le Concepteur sans être touché' };
// Part d'objets à ramasser pour la 2e étoile (100 % pour les bougies et les vaches)
// Seuil de l'étoile « objets » (part des vrais objets : pièces + blocs à pièce). Plus bas là où le chrono presse.
// Étoile « objets » : 75 % partout, sauf 55 % dans les trois mondes dont la 3e étoile est un chrono (prairie, plage, parc)
LEVEL_DEFS.prairie.pigRatio = 0.55; LEVEL_DEFS.plage.pigRatio = 0.55; LEVEL_DEFS.parc.pigRatio = 0.55;

// Vaches : rondins qui roulent, chargent un ennemi, rebondissent puis s'arrêtent au premier obstacle (v2.21)
LEVEL_DEFS.vaches.post = (L) => {
  const T = TILE_SIZE; const lim = Math.floor(L.arena.left / T) - 10; L.logs = [];
  const solidT = L.blocks.filter((b) => b.type !== BlockType.GROUND).map((b) => b.x / T);
  const springT = (L.springs || []).map((s) => s.x / T);
  const free = (c) => !solidT.some((x) => Math.abs(x - c) < 3) && !springT.some((x) => Math.abs(x - c) < 3.5);
  let last = -99;
  for (let c = 16; c < lim && L.logs.length < 5; c++) {
    if (c - last < 24 || !free(c)) continue;
    L.logs.push({ x: c * T, y: GROUND_Y - 30, width: 64, height: 30, vx: 0 }); last = c;
  }
  return L;
};

// Menaces venues d'en haut (v2.21) : objets qui tombent du plafond (ombre d'alerte d'1 s), dans les mondes 11 à 15
function addDrops(id, skin, from, step) {
  const def = LEVEL_DEFS[id]; const prev = def.post;
  def.post = (L) => {
    const out = prev ? prev(L) : L;
    out.hazards = out.hazards || [];
    let hid = 900;
    const lim = out.arena ? Math.floor(out.arena.left / TILE_SIZE) - 10 : 100;
    for (let t = from; t < lim; t += step) out.hazards.push({ id: hid++, kind: 'drop', skin, x: t * TILE_SIZE, w: 7 * TILE_SIZE });
    return out;
  };
}
addDrops('parc', 'box', 22, 30);
addDrops('soins', 'box', 24, 30);
addDrops('hopital', 'box', 24, 28);
addDrops('bureau', 'box', 22, 26);

// Plus de volatiles dans les mondes 11 à 15 : deux hauteurs (bas : à enjamber en sautant, haut : à éviter) (v2.21)
function addFlyers(id, skin, tiles) {
  const def = LEVEL_DEFS[id]; const prev = def.post;
  def.post = (L) => {
    const out = prev ? prev(L) : L; const lim = out.arena ? Math.floor(out.arena.left / TILE_SIZE) - 12 : 100;
    let eid = 95000 + id.length * 100;
    tiles.forEach((t, i) => { if (t >= lim) return; const y = GROUND_Y - (i % 2 ? 150 : 95); const fe = new Enemy({ id: eid++, x: t * TILE_SIZE, y, baseY: y, vx: -50, type: EnemyType.FLYER, skin }); if (id === 'pdg' && t >= 36) fe.shoots = true; out.enemies.push(fe); });
    return out;
  };
}
addFlyers('parc', 'balloon', [30, 52, 75, 100, 125]);
addFlyers('soins', 'steamcloud', [34, 58, 84, 110, 132]);
addFlyers('hopital', 'microbe', [28, 50, 72, 96, 120, 140]);
addFlyers('bureau', 'camera', [34, 60, 90, 118, 138]);
{ // caméras de surveillance du bureau : un faisceau qui balaie le sol, être repéré déclenche l'alarme (10 s, robots de sécurité)
  const prevPost = LEVEL_DEFS.bureau.post;
  LEVEL_DEFS.bureau.post = (L) => { const out = prevPost ? prevPost(L) : L; out.enemies.forEach((e) => { if (e.skin === 'camera') e.beam = true; }); return out; };
}

// La Tour (v2.25) : niveau construit à la main (5 étages), sans allongement automatique ni ajouts de post-traitement
LEVEL_DEFS.pdg.noStretch = true;
LEVEL_DEFS.pdg.post = null;
LEVEL_DEFS.pdg.rawGenerate = generateTower;
LEVEL_DEFS.pdg.generate = () => generateTower();
LEVEL_DEFS.pdg.thirdStar = { type: 'none', value: 0, label: '' }; // la Tour n'a qu'une étoile : battre le Concepteur
// La Tour : plus d'objet caché (on ne peut pas revenir à un étage déjà quitté, il aurait pu bloquer la porte finale)
delete LEVEL_DEFS.pdg.hidden;
