// Entités du jeu (équivalent de GameEntities.kt).

export const BlockType = Object.freeze({
  GROUND: 'GROUND',
  BRICK: 'BRICK',
  MYSTERY_ACTIVE: 'MYSTERY_ACTIVE',
  MYSTERY_EMPTY: 'MYSTERY_EMPTY',
  PIPE_TOP: 'PIPE_TOP',
  PIPE_BODY: 'PIPE_BODY',
  CASTLE_WALL: 'CASTLE_WALL',
  CASTLE_BATTLEMENT: 'CASTLE_BATTLEMENT',
  ARENA_BARRIER: 'ARENA_BARRIER',
  BENCH: 'BENCH',
  SHOE: 'SHOE',
  PET: 'PET',
  ROCK: 'ROCK',
  CLOUD: 'CLOUD', // nuage-plateforme (peut s'effacer 1 s après qu'on a marché dessus)
});

export const FireTrapPhase = Object.freeze({
  INACTIVE: 'INACTIVE', // ~2.0s : braises inoffensives
  WARNING: 'WARNING', //   ~0.8s : alerte rouge clignotante
  ERUPTING: 'ERUPTING', // ~1.5s : geyser mortel
});

export const EnemyType = Object.freeze({
  GROUND_WALKER: 'GROUND_WALKER',
  FLYER: 'FLYER',
  FROG: 'FROG',
  RAT: 'RAT',
  SHOOTER: 'SHOOTER',
  PLANE: 'PLANE', // avion en papier : traverse l'écran en ligne droite
});

export const BossPigState = Object.freeze({
  INTRO: 'INTRO',
  PREPARE_CHARGE: 'PREPARE_CHARGE',
  CHARGING: 'CHARGING',
  STUNNED: 'STUNNED',
  RAGE_JUMP: 'RAGE_JUMP',
  SHOOTING: 'SHOOTING',
  DEFEATED: 'DEFEATED',
});

// --- Rectangles (même sémantique que androidx.compose.ui.geometry.Rect) ---
export const rect = (left, top, right, bottom) => ({ left, top, right, bottom });

export function overlaps(a, b) {
  if (a.right <= b.left || b.right <= a.left) return false;
  if (a.bottom <= b.top || b.bottom <= a.top) return false;
  return true;
}

export function containsPoint(r, x, y) {
  return x >= r.left && x < r.right && y >= r.top && y < r.bottom;
}

export class Block {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.width = o.width;
    this.height = o.height;
    this.type = o.type;
    this.coinsRemaining = o.coinsRemaining ?? 1;
    this.power = o.power ?? null; // pouvoir caché dans un bloc « ? » : 'grow' | 'star' | 'life' | 'boots'
    this.fade = o.fade ?? false; // nuage qui s'efface
    this.bumpOffset = 0;
    this.bumpVelocity = 0;
  }
  get top() { return this.y - this.bumpOffset; }
  get bottom() { return this.y + this.height - this.bumpOffset; }
  bounds() { return rect(this.x, this.top, this.x + this.width, this.bottom); }
  // Équivalent de pBounds.overlaps(block.bounds()) sans allocation.
  overlapsRect(r) {
    const right = this.x + this.width;
    if (r.right <= this.x || right <= r.left) return false;
    const t = this.top;
    const b = this.bottom;
    if (r.bottom <= t || b <= r.top) return false;
    return true;
  }
}

export class Pipe {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.topY = o.topY;
    this.width = o.width ?? 60;
    this.height = o.height;
  }
}

export class CoinItem {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.width = o.width ?? 32;
    this.height = o.height ?? 26;
    this.collected = false;
    this.animPhase = 0;
  }
  bounds() { return rect(this.x, this.y, this.x + this.width, this.y + this.height); }
}

export class FireTrap {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.width = o.width ?? 64;
    this.geyserHeight = o.geyserHeight ?? 110;
    this.cycleTime = 0;
    this.cycleOffset = o.cycleOffset ?? 0;
    this.isAlwaysActive = o.isAlwaysActive ?? false;
    this.column = o.column ?? false;
    this.skin = o.skin || null; // 'arc' : arc électrique (salle des serveurs)
    this.colPhase = FireTrapPhase.INACTIVE;
    this.colT = 0;
    this.wait = 1.5 + Math.random() * 2.5 + (o.id % 3) * 0.5;
  }
  advance(dt) {
    this.cycleTime += dt;
    if (!this.column) return;
    this.colT += dt;
    if (this.colPhase === FireTrapPhase.INACTIVE && this.colT >= this.wait) { this.colPhase = FireTrapPhase.WARNING; this.colT = 0; }
    else if (this.colPhase === FireTrapPhase.WARNING && this.colT >= 1.0) { this.colPhase = FireTrapPhase.ERUPTING; this.colT = 0; }
    else if (this.colPhase === FireTrapPhase.ERUPTING && this.colT >= 1.0) {
      this.colPhase = FireTrapPhase.INACTIVE; this.colT = 0; this.wait = 1.5 + Math.random() * 2.5;
    }
  }
  currentPhase() {
    if (this.column) return this.colPhase;
    if (this.isAlwaysActive) return FireTrapPhase.ERUPTING;
    const t = (this.cycleTime + this.cycleOffset) % 4.3;
    if (t < 2.0) return FireTrapPhase.INACTIVE;
    if (t < 2.8) return FireTrapPhase.WARNING;
    return FireTrapPhase.ERUPTING;
  }
  lethalBounds() {
    return rect(this.x + 4, this.y - this.geyserHeight, this.x + this.width - 4, this.y + 24);
  }
}

export class Enemy {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.width = o.width ?? 40;
    this.height = o.height ?? 40;
    this.vx = o.vx ?? -70;
    this.vy = 0;
    this.type = o.type ?? EnemyType.GROUND_WALKER;
    this.baseY = o.baseY ?? o.y;
    this.isGrounded = false;
    this.isAlive = true;
    this.isSquished = false;
    this.squishTimer = 0;
    this.animTimer = 0;
    this.shootCooldown = o.shootCooldown ?? 2.0;
    this.stunTimer = 0;
    this.skin = o.skin ?? null;
  }
  bounds() { return rect(this.x, this.y, this.x + this.width, this.y + this.height); }
}

export class EnemyProjectile {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.vx = o.vx;
    this.vy = o.vy ?? 0;
    this.radius = o.radius ?? 9;
    this.g = o.g ?? 0; // gravité propre (os lancés en cloche)
    this.skin = o.skin ?? null;
    this.active = true;
  }
  bounds() {
    return rect(this.x - this.radius, this.y - this.radius, this.x + this.radius, this.y + this.radius);
  }
}

export class BossProjectile {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.vx = o.vx;
    this.vy = o.vy;
    this.radius = o.radius ?? 11;
    this.kind = o.kind ?? 'pig';
    this.ground = o.ground ?? false;
    this.active = true;
  }
  bounds() {
    return rect(this.x - this.radius, this.y - this.radius, this.x + this.radius, this.y + this.radius);
  }
}

export class BossPig {
  constructor(o = {}) {
    this.x = o.x ?? 3600;
    this.y = o.y ?? 300;
    this.width = o.width ?? 88;
    this.height = o.height ?? 66;
    this.vx = 0;
    this.vy = 0;
    this.health = o.health ?? 3;
    this.maxHealth = o.maxHealth ?? 3;
    this.state = o.state ?? BossPigState.INTRO;
    this.stateTimer = 0;
    this.shotsFired = 0;
    this.isInvulnerable = false;
    this.invulnerabilityTimer = 0;
    this.isFacingLeft = true;
    this.shrinkScale = o.shrinkScale ?? 1.0;
    this.rotationDegrees = 0;
    // --- boss « à thème » (chauve-souris, candélabre, chat, requin-roi, cyclope, dragon)
    this.kind = o.kind ?? 'pig';
    this.fullH = this.height;
    this.vulnerable = false;
    this.alpha = 1;
    this.fx = this.x; //        requin-roi : position de l'aileron
    this.curH = this.height; // requin-roi : hauteur sortie du sable
    this.afterLand = null;
    this.targetX = 0;
    this.phase = 0;
    this.fl = 0;
    this.beam = null;
  }
  bounds() { return rect(this.x, this.y, this.x + this.width, this.y + this.height); }
}

export class Particle {
  constructor(x, y, vx, vy, color, life, size) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.color = color;
    this.life = life;
    this.maxLife = life;
    this.size = size;
  }
}

export class FloatingText {
  constructor(x, y, text, color = '#FFEB3B') {
    this.x = x;
    this.y = y;
    this.text = text;
    this.life = 1.0;
    this.color = color;
  }
}

export class FlagPole {
  constructor(x, topY, bottomY) {
    this.x = x;
    this.topY = topY;
    this.bottomY = bottomY;
    this.flagY = topY + 10;
    this.isTriggered = false;
    this.flagLowered = false;
  }
  bounds() { return rect(this.x - 10, this.topY, this.x + 40, this.bottomY); }
}

/** Armoire électrique : à enclencher (↓) pour rallumer l'éclairage du niveau de nuit. */
export class SwitchBox {
  constructor(x, y, width = 56, height = 70) {
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.activated = false;
    this.glowTimer = 0;
  }
  bounds() { return rect(this.x - 6, this.y, this.x + this.width + 6, this.y + this.height); }
}

export class FallingDebris {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.vx = o.vx ?? 0;
    this.vy = o.vy ?? 420;
    this.size = o.size ?? 16;
    this.isDead = false;
  }
  bounds() { return rect(this.x, this.y, this.x + this.size, this.y + this.size); }
}

export class Player {
  constructor() {
    this.width = 34; // zone de collision (le sprite fait 42 px de large) : on passe entre deux blocs séparés d'une tuile
    this.height = 54;
    this.x = 80;
    this.y = 300;
    this.reset(80, 300);
  }
  bounds() { return rect(this.x, this.y, this.x + this.width, this.y + this.height); }
  reset(startX = 80, startY = 300) {
    this.doorAlpha = 1;
    this.x = startX;
    this.y = startY;
    this.vx = 0;
    this.vy = 0;
    this.isGrounded = false;
    this.facingRight = true;
    this.isJumping = false;
    this.jumpHeldTime = 0;
    this.invincibilityTimer = 0;
    this.deathAnimationTimer = 0;
    this.walkCycle = 0;
    this.isVictorySliding = false;
    this.isDead = false;
    this.lastSafeX = startX;
    this.lastSafeY = startY;
    this.lifeLostPopupTimer = 0;
    this.isWarping = false;
    this.warpTimer = 0;
    this.warpCooldown = 0;
    // Traits comiques
    this.rageTimer = 0; //       Sandy : 4 s de rage, invincible, taille x2
    this.idleTimer = 0; //       Matt : compteur d'inactivité avant la sieste
    this.sleepTime = 0; //       Matt : durée de la sieste en cours (protégé les 2 premières secondes)
    this.isSleeping = false; //  Matt : Zzz, 100 % immunisé
    this.orbitingPigs = 0; //    Chacha : 0..3 cochons gardes du corps
  }
}

// ---- La rue : voiture qui arrive (tue au contact de face, rebond si on lui saute dessus)
export class Car {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.y = o.y;
    this.kind = o.kind ?? 'car'; // 'car', 'truck' ou 'vacuum' (aspirateur robot)
    this.width = o.width ?? (this.kind === 'truck' ? 196 : this.kind === 'vacuum' ? 78 : this.kind === 'stone' ? 36 : this.kind === 'gurney' ? 104 : this.kind === 'bigball' ? 44 : this.kind === 'log' ? 64 : this.kind === 'ambulance' ? 150 : 118);
    this.height = o.height ?? (this.kind === 'truck' ? 76 : this.kind === 'vacuum' ? 24 : this.kind === 'stone' ? 34 : this.kind === 'gurney' ? 34 : this.kind === 'bigball' ? 44 : this.kind === 'log' ? 30 : this.kind === 'ambulance' ? 58 : 46);
    this.vx = o.vx;
    this.color = o.color;
    this.active = true;
    this.wheel = 0;
  }
  bounds() { return rect(this.x + 4, this.y + 6, this.x + this.width - 4, this.y + this.height); }
}

// ---- La rue : candélabre qui tombe vers le joueur quand il s'approche
export class StreetPole {
  constructor(o) {
    this.id = o.id;
    this.x = o.x;
    this.baseY = o.baseY;
    this.height = o.height ?? 205;
    this.state = 'idle'; // idle → warning → falling → down
    this.timer = 0;
    this.angle = 0; //      0 = debout, π/2 = couché
    this.dir = -1; //       sens de la chute (vers le joueur)
    this.hit = false;
  }
  tip() {
    return [this.x + this.dir * Math.sin(this.angle) * this.height, this.baseY - Math.cos(this.angle) * this.height];
  }
}

// ---- La plage : requin qui jaillit du sable (aileron qui fonce vers le joueur, puis bond)
export class SandShark {
  constructor(o) {
    this.id = o.id;
    this.from = o.from; //  zone de déclenchement (px)
    this.to = o.to;
    this.fx = o.from;
    this.state = 'idle'; //  idle → swim → burst → cool
    this.timer = o.delay ?? 0;
    this.height = 0;
    this.hit = false;
  }
}

/** Pouvoir qui sort d'un bloc « ? ». */
export class PowerUp {
  constructor(o) {
    this.id = o.id; this.x = o.x; this.y = o.y;
    this.width = 30; this.height = 30;
    this.vx = o.vx ?? 70; this.vy = o.vy ?? -330;
    this.kind = o.kind;
    this.active = true;
    this.age = 0;
  }
  bounds() { return rect(this.x, this.y, this.x + this.width, this.y + this.height); }
}

/** Ballon à ramasser (points bonus, inoffensif). */
export class Balloon {
  constructor(o) {
    this.id = o.id; this.x = o.x; this.baseY = o.y; this.y = o.y;
    this.color = o.color ?? '#FF5252';
    this.alive = true;
    this.phase = (o.id * 1.7) % 6.28;
  }
  bounds() { return rect(this.x - 15, this.y - 20, this.x + 15, this.y + 22); }
}

/** Oiseau décoratif qui lâche des fientes au-dessus du joueur (gênant, jamais mortel). */
export class Bird {
  constructor(o) {
    this.id = o.id; this.x = o.x; this.baseY = o.y; this.y = o.y;
    this.vx = o.vx ?? -70;
    this.minX = o.minX ?? o.x - 400; this.maxX = o.maxX ?? o.x + 400;
    this.dropTimer = o.dropTimer ?? 2;
    this.phase = (o.id * 2.3) % 6.28;
    this.alive = true;
  }
}

export class Spring {
  constructor(o) { this.id = o.id; this.x = o.x; this.y = o.y; this.width = 40; this.height = 22; this.squash = 0; this.cool = 0; }
}

export class Dropping {
  constructor(o) { this.x = o.x; this.y = o.y; this.vy = 0; this.active = true; }
  bounds() { return rect(this.x - 7, this.y - 7, this.x + 7, this.y + 7); }
}
