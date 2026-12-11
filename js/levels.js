// Générateur de niveaux (équivalent de LevelGenerator.kt).
import {
  Block, BlockType, BossPig, BossPigState, CoinItem, Enemy, EnemyType, FireTrap, FlagPole, Pipe, SandShark, StreetPole, SwitchBox,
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
  const base = { kind, health: 3, maxHealth: 3, state: BossPigState.INTRO };
  switch (kind) {
    case 'bat': return new BossPig({ ...base, x: mid - 48, y: -100, width: 96, height: 56 });
    case 'lamp': return new BossPig({ ...base, x: arena.right - 120, y: GROUND_Y - 170, width: 84, height: 170 });
    case 'cat': return new BossPig({ ...base, x: arena.right - 160, y: GROUND_Y - 96, width: 130, height: 96 });
    case 'shark': return new BossPig({ ...base, x: mid - 48, y: GROUND_Y, width: 96, height: 140 });
    case 'alien': return new BossPig({ ...base, x: mid - 52, y: GROUND_Y - 100, width: 104, height: 100 });
    case 'dragon': return new BossPig({ ...base, x: mid - 75, y: -130, width: 150, height: 88 });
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

  // 1. Sol continu sans trou
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }

  // 2. Pièges à feu (geysers de lave) à cycles décalés
  fireTraps.push(new FireTrap({ id: 1, x: 22 * TILE_SIZE, y: GROUND_Y, width: 2 * TILE_SIZE, geyserHeight: 115, cycleOffset: 0 }));
  fireTraps.push(new FireTrap({ id: 2, x: 48 * TILE_SIZE, y: GROUND_Y, width: 2.5 * TILE_SIZE, geyserHeight: 125, cycleOffset: 1.4 }));
  fireTraps.push(new FireTrap({ id: 3, x: 68 * TILE_SIZE, y: GROUND_Y, width: 2 * TILE_SIZE, geyserHeight: 115, cycleOffset: 2.8 }));
  fireTraps.push(new FireTrap({ id: 4, x: 80 * TILE_SIZE, y: GROUND_Y, width: 2 * TILE_SIZE, geyserHeight: 120, cycleOffset: 0.7 }));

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

  const addMystery = (tileX, tileYFromGround) => {
    blocks.push(new Block({ id: blockId++, x: tileX * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.MYSTERY_ACTIVE, coinsRemaining: 1 }));
  };
  const addBrick = (tileX, tileYFromGround) => {
    blocks.push(new Block({ id: blockId++, x: tileX * TILE_SIZE, y: GROUND_Y - tileYFromGround * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK, coinsRemaining: 0 }));
  };
  const addPig = (x, y) => coins.push(new CoinItem({ id: coinId++, x, y }));

  // Set 1 (intro)
  addMystery(7, 3);
  addBrick(8, 3);
  addMystery(9, 3);
  addBrick(10, 3);
  addMystery(11, 3);
  for (let tx = 8; tx <= 10; tx++) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5 * TILE_SIZE);

  // Set 2 (blocs hauts)
  addMystery(18, 3);
  addBrick(19, 3);
  addMystery(20, 3);
  addMystery(19, 6);

  // Plateforme au-dessus du piège 1
  addBrick(23, 2);
  addPig(23 * TILE_SIZE + 6, GROUND_Y - 4 * TILE_SIZE);

  // Set 3 (milieu de niveau)
  for (let tx = 32; tx <= 36; tx++) {
    if (tx === 34) addMystery(tx, 3);
    else addBrick(tx, 3);
  }
  for (let tx = 33; tx <= 35; tx++) addPig(tx * TILE_SIZE + 6, GROUND_Y - 4.5 * TILE_SIZE);

  // Set 4 (au-dessus du piège 2)
  addBrick(49, 3);
  addMystery(50, 3);
  addPig(49.5 * TILE_SIZE, GROUND_Y - 4.5 * TILE_SIZE);

  // Set 5 (canopée)
  for (let tx = 64; tx <= 67; tx++) {
    addBrick(tx, 4);
    if (tx % 2 === 0) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  }

  // Au-dessus du piège 3
  addBrick(68, 3);
  addPig(68 * TILE_SIZE + 6, GROUND_Y - 4.5 * TILE_SIZE);

  // 3. Arène du boss (tuiles 85 à 97)
  for (let h = 1; h <= 2; h++) {
    blocks.push(new Block({ id: blockId++, x: 85 * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.CASTLE_WALL }));
  }
  for (let h = 1; h <= 4; h++) {
    blocks.push(new Block({ id: blockId++, x: 97 * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.ARENA_BARRIER }));
  }

  const boss = new BossPig({ x: 92 * TILE_SIZE, y: GROUND_Y - 66, health: 3, maxHealth: 3 });

  // 4. Escalier jusqu'au drapeau
  const stairStart = 101;
  for (let step = 1; step <= 6; step++) {
    const stepTileX = stairStart + (step - 1);
    for (let h = 1; h <= step; h++) {
      blocks.push(new Block({ id: blockId++, x: stepTileX * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK }));
    }
  }

  // Ennemis avant le boss (la parité de l'id est lue après incrément, comme en Kotlin)
  for (const tile of [8, 12, 17, 26, 33, 38, 44, 55, 63, 73]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -60 : 60, type: EnemyType.GROUND_WALKER }));
  }
  for (const tile of [21, 35, 52]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 110, baseY: GROUND_Y - 110, vx: -45, type: EnemyType.FLYER }));
  }
  for (const tile of [15, 42, 61]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: 0, type: EnemyType.SHOOTER, shootCooldown: 1.5 + (enemyId % 3) * 0.5 }));
  }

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
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: isSafeTile(tx) ? BlockType.GROUND : BlockType.BRICK }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }

  const lavaGaps = [[6, 13], [17, 23], [27, 34], [38, 45], [49, 57], [61, 69], [73, 81], [85, 91]];
  for (const [startTile, endTile] of lavaGaps) {
    fireTraps.push(new FireTrap({
      id: trapId++, x: startTile * TILE_SIZE, y: GROUND_Y, width: (endTile - startTile + 1) * TILE_SIZE,
      geyserHeight: 125, isAlwaysActive: true,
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

  addPlatform(8, 2, 2);
  addPlatform(11, 3, 2);

  addPlatform(19, 3, 2);
  addPlatform(22, 2, 1);

  addPlatform(29, 2, 2);
  addMystery(31, 3);
  addPlatform(33, 2, 2);

  addPlatform(40, 3, 2);
  addPlatform(43, 2, 2);

  addPlatform(51, 2, 2);
  addMystery(53, 4);
  addPlatform(55, 3, 2);

  addPlatform(63, 3, 2);
  addPlatform(66, 2, 2);

  addPlatform(75, 2, 2);
  addPlatform(78, 3, 2);

  addPlatform(87, 2, 2);
  addPlatform(89, 3, 2);

  const pigPositions = [[9, 4], [12, 5], [20, 4.5], [30, 4], [41, 4.5], [52, 4], [64, 4.5], [76, 4], [88, 4.5]];
  for (const [tx, ty] of pigPositions) {
    coins.push(new CoinItem({ id: coinId++, x: tx * TILE_SIZE + 6, y: GROUND_Y - ty * TILE_SIZE }));
  }

  const flyerAlts = [[16, 90], [28, 140], [39, 100], [50, 160], [62, 110], [73, 140], [80, 95], [86, 130]];
  for (const [tile, alt] of flyerAlts) {
    const id = enemyId++;
    enemies.push(new Enemy({
      id, x: tile * TILE_SIZE, y: GROUND_Y - alt, baseY: GROUND_Y - alt,
      vx: enemyId % 2 === 0 ? -85 : 85, type: EnemyType.FLYER,
    }));
  }

  for (const tile of [15, 36, 59, 83]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: 0, type: EnemyType.SHOOTER, shootCooldown: 1.6 }));
  }

  const stairStart = 112;
  for (let step = 1; step <= 6; step++) {
    const stepTileX = stairStart + (step - 1);
    for (let h = 1; h <= step; h++) {
      blocks.push(new Block({ id: blockId++, x: stepTileX * TILE_SIZE, y: GROUND_Y - h * TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.BRICK }));
    }
  }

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
 * Niveau « La Prairie de nuit » : même parcours que le niveau 1, mais dans le noir.
 * Des candélabres éclairent des zones, entre deux il fait sombre ; des ennemis en plus rôdent dans l'ombre.
 * Contrainte finale : enclencher l'armoire électrique avant que le drapeau ne soit atteignable.
 */
export function generateWorldNight() {
  const lvl = generateWorld1_1();
  lvl.levelNumber = 'nuit';
  lvl.boss = makeBoss('bat', lvl.arena);

  let id = Math.max(...lvl.enemies.map((e) => e.id)) + 1;
  for (const tile of [29, 48, 69, 80]) {
    lvl.enemies.push(new Enemy({ id: id++, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: tile % 2 === 0 ? -70 : 70, type: EnemyType.GROUND_WALKER }));
  }
  lvl.enemies.push(new Enemy({ id: id++, x: 58 * TILE_SIZE, y: GROUND_Y - 110, baseY: GROUND_Y - 110, vx: -45, type: EnemyType.FLYER }));

  lvl.lamps = [4, 16, 28, 40, 52, 64, 76, 88, 100, 112].map((t) => ({ x: t * TILE_SIZE + 20 }));
  lvl.switchBox = new SwitchBox(108 * TILE_SIZE - 8, GROUND_Y - 70);
  lvl.lightsOn = false;
  return lvl;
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
  const holes = [[20, 22], [45, 48], [68, 70], [91, 94]];
  const isHole = (tx) => holes.some(([a, b]) => tx >= a && tx <= b);
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    if (isHole(tx)) continue;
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
  // Cochons en arc au-dessus des trous
  for (const [a, b] of holes) {
    const mid = (a + b + 1) / 2;
    for (let k = -1; k <= 1; k++) addPig((mid + k * 1.1) * TILE_SIZE - 16, GROUND_Y - (k === 0 ? 3.1 : 2.4) * TILE_SIZE);
  }

  // Passants hostiles sur les trottoirs (pas dans les zones de circulation)
  for (const tile of [5, 15, 52, 74, 100]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: enemyId % 2 === 0 ? -60 : 60, type: EnemyType.GROUND_WALKER }));
  }
  for (const tile of [30, 63, 88]) {
    enemies.push(new Enemy({ id: enemyId++, x: tile * TILE_SIZE, y: GROUND_Y - 120, baseY: GROUND_Y - 120, vx: -50, type: EnemyType.FLYER }));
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
  }

  const flagPole = new FlagPole(132 * TILE_SIZE, GROUND_Y - 8 * TILE_SIZE, GROUND_Y);
  const arena = addArena(blocks, 113, 127, 9100);
  const boss = makeBoss('lamp', arena);

  return {
    levelWidth, groundY: GROUND_Y, blocks, pipes: [], coins, enemies, fireTraps: [], boss, flagPole,
    backgroundElements: bgElements, castleX: -9999, levelNumber: 'rue', arena,
    cars: [], poles, trafficZones, holes: holes.map(([a, b]) => [a * TILE_SIZE, (b + 1) * TILE_SIZE]),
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
  for (const tx of [16, 17]) addBrick(tx, 3);
  addPig(16 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE); addPig(17 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  for (let tx = 26; tx <= 30; tx++) addBrick(tx, 4);
  for (const tx of [27, 29]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  for (const tx of [39, 40, 41]) addBrick(tx, 3);
  addPig(40 * TILE_SIZE + 6, GROUND_Y - 4.6 * TILE_SIZE);
  addMystery(50, 3); addMystery(51, 3);
  for (let tx = 70; tx <= 74; tx++) addBrick(tx, 4);
  for (const tx of [71, 73]) addPig(tx * TILE_SIZE + 6, GROUND_Y - 5.5 * TILE_SIZE);
  for (const tx of [85, 86, 87]) addBrick(tx, 3);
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
  const isIsland = (tx) => islands.some(([a, b]) => tx >= a && tx <= b);
  for (let tx = 0; tx < levelLengthTiles; tx++) {
    if (!isIsland(tx)) continue;
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y, width: TILE_SIZE, height: TILE_SIZE, type: BlockType.GROUND }));
    blocks.push(new Block({ id: blockId++, x: tx * TILE_SIZE, y: GROUND_Y + TILE_SIZE, width: TILE_SIZE, height: TILE_SIZE * 3, type: BlockType.GROUND }));
  }
  const holes = [];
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
  // Cristaux flottants au milieu des plus grands vides (marchepieds)
  for (const [a, b] of [[21, 25], [47, 51], [73, 77], [94, 98], [113, 117]]) {
    const mid = Math.floor((a + b) / 2);
    addBrick(mid, 2);
  }
  // Cochons en arc au-dessus du vide
  for (const [a, b] of holes) {
    const mid = (a + b + 1) / 2;
    for (let k = -1; k <= 1; k++) addPig((mid + k * 1.3) * TILE_SIZE - 16, GROUND_Y - (k === 0 ? 4.2 : 3.4) * TILE_SIZE);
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
  // Tourelles laser
  for (const tile of [29, 54, 82, 91]) {
    const id = enemyId++;
    enemies.push(new Enemy({ id, x: tile * TILE_SIZE, y: GROUND_Y - 42, vx: 0, type: EnemyType.SHOOTER, shootCooldown: 1.5 + (enemyId % 3) * 0.5 }));
  }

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
    holes: holes.map(([a, b]) => [a * TILE_SIZE, (b + 1) * TILE_SIZE]), holeKind: 'space',
  };
}

// ---------------------------------------------------------------- définition des niveaux (ordre de la campagne)
// look : thème visuel · singleJump : pas de multi-saut en l'air · crossFire : tirs croisés · resetLives : repart à 5 vies / 5 cœurs
export const LEVEL_ORDER = ['prairie', 'nuit', 'rue', 'maison', 'plage', 'espace', 'volcan'];
export const LEVEL_DEFS = {
  prairie: {
    id: 'prairie', icon: '🪙', name: 'La Prairie', look: 'day', generate: generateWorld1_1, flagRule: 'lives',
    singleJump: false, crossFire: false, resetLives: false, announce: null,
    thirdStar: { type: 'time', value: 150, label: 'Finir en moins de 2 min 30' },
  },
  nuit: {
    id: 'nuit', icon: '🪙', name: 'La Prairie de nuit', look: 'night', generate: generateWorldNight, flagRule: 'switch',
    singleJump: false, crossFire: false, resetLives: true, darkness: true,
    announce: '★ LA PRAIRIE DE NUIT : RALLUME L\'ÉCLAIRAGE ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  rue: {
    id: 'rue', icon: '📯', name: 'La Rue', look: 'street', generate: generateWorldStreet, flagRule: null,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LA RUE : ATTENTION AUX VOITURES ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  maison: {
    id: 'maison', icon: '🐟', name: 'La Maison', look: 'house', generate: generateWorldHouse, flagRule: null,
    singleJump: false, crossFire: false, resetLives: true,
    announce: '★ LA MAISON : ÇA MIAULE PARTOUT ★',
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
    singleJump: false, crossFire: 'light', resetLives: true, gravityScale: 0.5, jumpScale: 0.8,
    announce: '★ L\'ESPACE : GRAVITÉ RÉDUITE ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
  volcan: {
    id: 'volcan', icon: '♦️', name: 'Enfer volcanique', look: 'volcano', generate: generateWorld1_2, flagRule: null,
    singleJump: false, crossFire: true, resetLives: true,
    announce: '★ ENFER VOLCANIQUE ★',
    thirdStar: { type: 'noDeath', label: 'Finir sans perdre une vie' },
  },
};
export const levelNumber = (id) => LEVEL_ORDER.indexOf(id) + 1;
export const nextLevelId = (id) => LEVEL_ORDER[LEVEL_ORDER.indexOf(id) + 1] || null;
