// Moteur de jeu (port fidèle de GameEngine.kt).
import {
  BlockType, BossPigState, Car, CoinItem, Enemy, EnemyProjectile, BossProjectile, EnemyType, FallingDebris,
  FireTrapPhase, FloatingText, Particle, Player, overlaps, containsPoint, PowerUp, Dropping,
} from './entities.js';
import { GROUND_Y, TILE_SIZE, LEVEL_DEFS, levelNumber, nextLevelId } from './levels.js';

export const GameStatus = Object.freeze({ PLAYING: 'PLAYING', GAME_OVER: 'GAME_OVER', VICTORY: 'VICTORY' });

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Générateur pseudo-aléatoire à graine (mulberry32) : sert aux défis, pour que deux joueurs affrontent les mêmes aléas.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rnd = Math.random;
const CAR_COLORS = ['#E53935', '#1E88E5', '#FDD835', '#43A047', '#8E24AA', '#FB8C00'];

// distance d'un point à un segment (candélabre qui tombe)
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax; const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

const MATT_NAP_IMMUNITY = 2.0; // secondes d'invincibilité au début de la sieste de Matt
const ELEV_MOVE_T = 9.4; const ELEV_END_T = 10.0; // la scène dure 10 s (ding à 9,4 s)

export class GameEngine {
  /**
   * @param hero      objet héros (voir heroes.js)
   * @param audio     RetroAudio
   * @param onLifeLost callback appelé à chaque vie perdue
   * @param opts       { startLevel, seed, onLevelComplete(stats) }
   */
  constructor(hero, audio, onLifeLost = null, opts = {}) {
    this.hero = hero;
    this.startLevel = LEVEL_DEFS[opts.startLevel] ? opts.startLevel : 'prairie';
    this.seed = (opts.seed ?? Math.floor(Math.random() * 4294967296)) >>> 0;
    this.onLevelComplete = opts.onLevelComplete || null;
    this.challenge = !!opts.challenge; // mode Défi : ennemis plus malins, moins de cadeaux
    this.kid = opts.kid !== false; // mode enfant : ni chrono, ni condition d'étoiles contre le Concepteur
    this.towerCp = opts.towerCp || 0; this.onCheckpoint = opts.onCheckpoint || null; this.onShield = opts.onShield || null;
    this.concAbsorb = opts.concAbsorb !== false; this.concMob = opts.concMob || 2; this.concPhase2 = opts.concPhase2 !== false; this.concRestP1 = opts.concRestP1 || 1.6; this.concRestP2 = opts.concRestP2 || 1.1; this.onBossWord = opts.onBossWord || null; this.bossTry = 0; this._bossInit = null; // Concepteur : réglages de la v2.27 (mode enfant : comportement d'origine) // Concepteur : absorbe une vie perdue par le joueur ; mobilité (×1 = d'origine)
    this.towerTest = !!opts.towerTest; // page de test : démarre directement au combat du Concepteur
    this.towerStarsOk = !!opts.towerStarsOk; // assez d'étoiles ? (valeur de départ, pour les tests)
    this.towerStarsCheck = opts.towerStarsCheck || null; // relu au moment de l'ascenseur : les étoiles gagnées pendant la partie comptent
    this.timeLimit = 240; // 4 minutes par monde (hors mode enfant et hors niveau 15)
    this.timeLeft = this.timeLimit;
    this.timeUp = false;
    this.doorTimer = 0; this.doorNear = false; this.doorReady = false;
    this.objGoalHit = false; this.objGoalDelay = 0; this.objAnnounced = false; this.objDelay = 0; this.bossArrow = 0; this.vortexArrow = 0; this.vortexSeen = false; this.vortex = null; this.vortexNear = false; this.teleportFx = 0;
    this.levelTime = 0;
    this.levelStartLives = 5;
    this.levelStartCoins = 0;
    this.hiddenBlock = null; // brique qui cache l'objet du niveau (tirée au sort à chaque partie)
    this.hiddenFound = false;
    this.levelTotalPigs = 0;
    this.heroId = hero.id;
    this.audio = audio;
    this.onLifeLostCallback = onLifeLost;

    this.currentLevel = 'prairie';
    this.def = LEVEL_DEFS.prairie;
    this.level = this.def.generate();
    this.player = new Player();
    this.status = GameStatus.PLAYING;

    this.lives = 5;
    this.hearts = 5;
    this.score = 0;
    this.coinCount = 0; // nombre de cochons roses ramassés

    this.flagRejectionMessage = null;
    this.flagRejectionTimer = 0;
    this.coinWarned = false;
    this.lanternLit = false;
    this.skyFlight = false;
    this.levelAnnouncementMessage = null;
    this.levelAnnouncementTimer = 0;

    // Entrées virtuelles
    this.inputLeft = false;
    this.inputRight = false;
    this.inputDown = false;
    this.inputJump = false;

    this.cameraX = 0;
    this.viewW = 680; // largeur visible en unités du monde (mise à jour par le rendu)

    this.floatingTexts = [];
    this.particles = [];
    this.projectiles = [];
    this.bossProjectiles = [];
    this.fallingDebris = [];
    this.droppings = [];
    this.big = false; // pouvoir « Grossir » : encaisse un coup
    this.starTimer = 0; // pouvoir « Étoile » : invincible
    this.bootTimer = 0; // pouvoir « Bottes à ressort » : super-saut
    this.skateTimer = 0; // skateboard (la rue) : vitesse +55 %
    this.laser = null; // pointeur laser (la maison) : les chats courent après le point rouge
    this.slowTimer = 0; // fiente d'oiseau : ralenti
    this.jumpQuota = null; // nombre de sauts d'affilée autorisés (tiré au décollage)
    this.jumpsUsed = 0;

    this.projectileIdCounter = 1;
    this.carIdCounter = 1;
    this.bossProjectileIdCounter = 100;
    this.debrisIdCounter = 1;
    this.level2HazardTimer = 0;
    this.arthurPipeCooldown = 0;
    this.mattZzzParticleTimer = 0;

    this.resetGame();
  }

  /** Aléa de gameplay (graine du défi) : tuyaux, gravats d'Arthur, météores. Le reste (particules) reste libre. */
  grnd() { return this.rng(); }

  setViewWidth(w) {
    this.viewW = w;
  }

  // ---------------------------------------------------------------- niveaux
  /** Numéro affiché du niveau (1, 2, 3…). */
  get levelNumber() { return levelNumber(this.currentLevel); }

  /** Un objet caché dans une brique tirée au sort (jamais un « ? ») : sans lui, le drapeau reste bloqué. */
  pickHiddenBrick() {
    this.hiddenFound = false; this.hiddenBlock = null;
    if (!this.def.hidden) { this.hiddenFound = true; return; }
    const T = TILE_SIZE;
    const end = this.level.arena ? this.level.arena.left - 3 * T : this.level.flagPole.x - 8 * T;
    // accessible d'un saut depuis le sol : pas trop haut, et rien d'autre dessous
    const reach = (b) => (b.y + b.height) >= GROUND_Y - 190 && b.y + b.height <= GROUND_Y - 78
      && this.level.blocks.some((o) => o.type === BlockType.GROUND && o.x < b.x + b.width - 4 && o.x + o.width > b.x + 4 && o.y >= GROUND_Y - 2)
      && !this.level.blocks.some((o) => o !== b && o.type !== BlockType.GROUND && o.x < b.x + b.width + 36 && o.x + o.width > b.x - 36 && o.y > b.y && o.y < GROUND_Y - 2);
    const cands = this.level.blocks.filter((b) => b.type === BlockType.BRICK && b.id < 900000 && b.x > 8 * T && b.x < end && reach(b));
    if (!cands.length) { this.hiddenFound = true; return; }
    this.hiddenBlock = cands[Math.floor(Math.random() * cands.length)];
  }

  checkHiddenFound() {
    if (this.hiddenFound || !this.hiddenBlock || this.level.blocks.includes(this.hiddenBlock)) return;
    const b = this.hiddenBlock; const h = this.def.hidden;
    this.hiddenFound = true;
    this.score += 500;
    this.audio.playWarp?.();
    this.floatingTexts.push(new FloatingText(b.x - 40, b.y - 34, `${h.icon} ${h.name.toUpperCase()} TROUVÉ !`, '#FFE14D'));
    for (let i = 0; i < 16; i++) this.particles.push(new Particle(b.x + 20, b.y + 10, (Math.random() - 0.5) * 260, -120 - Math.random() * 220, i % 2 ? '#FFE14D' : '#FFFFFF', 0.8, 5));
  }

  loadLevel(levelId) {
    this.currentLevel = levelId;
    this.def = LEVEL_DEFS[levelId];
    this.level = this.def.generate();
    if (this.challenge && this.level.arena && this.level.boss) { // boss plus costaud : un coup de plus
      this.level.boss.health++; this.level.boss.maxHealth++;
    }
    if (this.challenge) this.addChallengeEnemies();
    if (this.challenge) { // moins de cadeaux : un bloc à pouvoir sur trois seulement
      this.level.blocks.filter((b) => b.power).sort((a, b) => a.x - b.x).forEach((b, i) => { if (i % 3 !== 0) b.power = null; });
    }
    this.player.reset(80, GROUND_Y - 60);
    this.doorTimer = 0; this.player.doorAlpha = 1; // jamais de héros resté transparent
    this.roomIdx = -1; this.roomGrav = 1; this.ticGravT = 0; this.shieldHits = 0; this.shieldMsgTimer = 0;
    this.towerOverDone = false; this.bossTry = 0; this._bossInit = null; this.winScene = null; this.floorIdx = 0; this.elev = null; this.refusal = null; this.winFall = null; this.elevNear = -1; this.elevReady = false; this.towerRefused = false;
    if (this.def.tower) this.setupTower();
    this.cameraX = Math.max(0, this.player.x - 120);
    this.floatingTexts.length = 0;
    this.particles.length = 0;
    this.projectiles.length = 0;
    this.bossProjectiles.length = 0;
    this.fallingDebris.length = 0;
    this.droppings.length = 0;
    this.level.powerUps = [];
    this.level.birds ??= [];
    this.level.balloons ??= [];
    this.big = false; this.starTimer = 0; this.bootTimer = 0; this.slowTimer = 0; this.skateTimer = 0; this.laser = null; this.jumpQuota = null;
    this.missionCount = 0; // niveaux à mission : moutons / bougies / vaches
    this.pickHiddenBrick();
    this.flagRejectionMessage = null;
    this.flagRejectionTimer = 0;
    this.coinWarned = false;
    this.lanternLit = false;
    this.skyFlight = false;

    // Les vies et les cœurs sont conservés d'un niveau à l'autre (voir completeLevel / passage de drapeau)
    this.levelStartLives = this.lives;
    this.audio.setScene?.(this.currentLevel);
    // mode enfant : on n'annonce pas de condition de victoire (la porte ne demande que le boss)
    if (this.def.announce && !(this.kid && (this.def.coinGate || this.def.mission || this.def.flagRule))) {
      this.levelAnnouncementMessage = this.def.announce;
      this.levelAnnouncementTimer = this.def.announceTime || 3.2;
    }
    this.levelTime = 0;
    this.keypadOpen = false; this.keypadOk = false; this.keypadErr = 0; this.alarmTimer = 0; this.alarmCool = 0; this.alarmGuardT = 0; this.guardId = 96000;
    this.lvlStats = { flame: 0, slip: 0, stomps: 0, bossHits: 0, codeErr: 0, deaths: 0, objects: 0 };
    this.objGoalHit = false; this.objGoalDelay = 0;
    // objectifs, flèche, vortex et voile blanc repartent de zéro à chaque monde (le moteur est réutilisé d'un monde à l'autre)
    this.objAnnounced = false; this.objDelay = 0; this.bossArrow = 0; this.vortexArrow = 0; this.vortexSeen = false;
    this.vortex = null; this.vortexNear = false; this.teleportFx = 0;
    this.timeLeft = this.timeLimit; this.timeUp = false; this._tempoSent = 1; this.audio.setTempo?.(1);
    this.levelStartCoins = this.coinCount;
    // les « vrais objets » : pièces + blocs mystère qui donnent une pièce (ni briques, ni écrasements, ni blocs à pouvoir)
    this.levelTotalPigs = this.level.coins.length
      + this.level.blocks.filter((b) => b.type === BlockType.MYSTERY_ACTIVE && !b.power).length;
    this.audio.startBgm();
  }

  // ---- étoile « objets » : seuil, pourcentage et badge de réussite (pas de condition en mode enfant)
  objRatio() { return this.def.pigRatio || 0.75; }
  objNeed() { return Math.max(1, Math.ceil(this.objRatio() * this.levelTotalPigs)); }
  objPercent() { return this.levelTotalPigs > 0 ? Math.min(100, Math.floor(100 * this.lvlStats.objects / this.levelTotalPigs)) : 0; }
  /** Pourcentage affiché pour l'objectif : jamais au-dessus du pourcentage réellement atteint quand l'étoile est gagnée. */
  objGoalPercent() { return this.levelTotalPigs > 0 ? Math.min(100, Math.floor(100 * this.objNeed() / this.levelTotalPigs)) : 0; }
  objReached() { return this.lvlStats.objects >= this.objNeed(); }
  noteObject() {
    this.lvlStats.objects++;
    if (!this.kid && !this.objGoalHit && this.objReached()) {
      this.objGoalHit = true; this.objGoalDelay = 0.55; // le jingle arrive juste après le son de la pièce
    }
  }

  timerActive() { return !this.kid && !this.def.noTimer && !!this.timeLimit; }

  resetGame(seed = this.seed) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.currentLevel = this.startLevel;
    this.flagRejectionMessage = null;
    this.flagRejectionTimer = 0;
    this.coinWarned = false;
    this.lanternLit = false;
    this.skyFlight = false;
    this.levelAnnouncementMessage = null;
    this.levelAnnouncementTimer = 0;
    this.loadLevel(this.startLevel);
    this.lives = 5;
    this.hearts = 5;
    this.score = 0;
    this.coinCount = 0;
    this.levelStartCoins = 0;
    this.levelStartLives = this.lives;
    this.levelTime = 0;
    this.status = GameStatus.PLAYING;
  }

  // ---------------------------------------------------------------- saut
  /**
   * Niveau 1 : multi-saut / vol par rebonds aériens actif.
   * Niveau 2 : multi-saut neutralisé, saut uniquement depuis le sol.
   */
  onJumpPressed() {
    const p = this.player;
    if (this.status !== GameStatus.PLAYING || p.isDead || p.isWarping) return;

    if (p.isSleeping) {
      p.isSleeping = false;
      p.idleTimer = 0;
    }

    if (this.def.singleJump && !p.isGrounded) return;

    // Quota aléatoire de sauts d'affilée (3 à 10), tiré à chaque décollage : on croit voler à l'infini, mais non.
    // Les bottes à ressort lèvent la limite le temps de leur effet.
    if (this.bootTimer <= 0) {
      if (p.isGrounded || this.jumpQuota === null) {
        this.jumpQuota = 3 + Math.floor(Math.random() * 8);
        this.jumpsUsed = 0;
      }
      if (this.jumpsUsed >= this.jumpQuota) return;
      this.jumpsUsed++;
    }
    const bootsBoost = this.bootTimer > 0 ? 1.25 : 1;

    if (this.heroId === 'SEB') {
      // Propulsion au gaz : +40 % d'impulsion + prout + fumée + onde de choc
      p.vy = -820 * 1.4 * (this.def.jumpScale ?? 1) * bootsBoost;
      this.audio.playFartSound();

      for (let i = 0; i < 9; i++) {
        this.particles.push(new Particle(
          p.x + p.width / 2 + (rnd() * 24 - 12),
          p.y + p.height - 2,
          rnd() * 80 - 40,
          rnd() * 60 + 40,
          '#AAAAAA', 0.5, rnd() * 8 + 6,
        ));
      }

      for (const enemy of this.level.enemies) {
        if (enemy.isAlive
          && Math.abs((enemy.x + enemy.width / 2) - (p.x + p.width / 2)) < 130
          && enemy.y >= p.y - 10 && enemy.y <= p.y + 220) {
          this.particles.push(new Particle(
            enemy.x + enemy.width / 2, enemy.y - 6, rnd() * 40 - 20, -30, '#FFEB3B', 0.6, 5,
          ));
        }
      }
    } else {
      p.vy = -820 * (this.def.jumpScale ?? 1) * bootsBoost;
      this.audio.playJump();
    }

    p.isGrounded = false;
    p.isJumping = true;
    p.jumpHeldTime = 0;
  }

  onJumpReleased() {
    this.player.isJumping = false;
  }

  // ---------------------------------------------------------------- boucle
  update(dt) {
    const safeDt = clamp(dt, 0.001, 0.05);
    const p = this.player;
    const hero = this.heroId;
    if (this.status === GameStatus.PLAYING && !p.isDead) this.levelTime += safeDt;
    if (this.teleportFx > 0) this.teleportFx = Math.max(0, this.teleportFx - safeDt);
    if (this.liftSoundCd > 0) this.liftSoundCd -= safeDt; // le flash du vortex : décompté ici, jamais bloqué par un return plus loin
    if (this.def.tower && (this.elev || this.refusal || this.winFall)) { this.updateTowerScene(safeDt); return; }
    // Chrono : 4 minutes par monde. Ne repart pas à zéro à la mort, le boss est inclus, la pause le suspend (update n'est pas appelé).
    if (this.timerActive() && this.status === GameStatus.PLAYING && !p.isDead && !p.isWarping) {
      this.timeLeft -= safeDt;
      this.updateMusicTempo();
      if (this.timeLeft <= 0) {
        this.timeLeft = 0; this.timeUp = true; this.lives = 0; this.hearts = 0;
        this.audio.stopBgm?.(); this.audio.playGameOver?.();
        this.status = GameStatus.GAME_OVER;
      }
    }

    // La lanterne s'allume dès que le compte est bon
    if (this.def.coinGate && !this.lanternLit && this.coinCount - this.levelStartCoins >= this.def.coinGate) {
      this.lanternLit = true;
      this.levelAnnouncementMessage = this.lanternMessage();
      this.levelAnnouncementTimer = 3.5;
      this.audio.playVictory && this.audio.playVictory();
    }
    // Avertissement : pas assez de pièces à l'approche de l'arène / du drapeau
    if (!this.kid && this.def.coinGate && !this.coinWarned && this.level.arena && p.x > this.level.arena.left - 900) {
      const have = this.coinCount - this.levelStartCoins;
      this.coinWarned = true;
      if (have < this.def.coinGate) {
        this.flagRejectionMessage = `Il faut ${this.def.coinGate} ${this.def.coinName || 'pièces'} pour la lanterne (tu en as ${have}) !`;
        this.flagRejectionTimer = 4.5;
      }
    }
    if (this.flagRejectionTimer > 0) {
      this.flagRejectionTimer -= safeDt;
      if (this.flagRejectionTimer <= 0) this.flagRejectionMessage = null;
    }
    if (this.levelAnnouncementTimer > 0) {
      this.levelAnnouncementTimer -= safeDt;
      if (this.levelAnnouncementTimer <= 0) this.levelAnnouncementMessage = null;
    }

    if (p.lifeLostPopupTimer > 0) p.lifeLostPopupTimer -= safeDt;
    if (p.warpCooldown > 0) p.warpCooldown -= safeDt;
    if (p.rageTimer > 0) p.rageTimer -= safeDt;
    if (this.arthurPipeCooldown > 0) this.arthurPipeCooldown -= safeDt;
    if (this.starTimer > 0) this.starTimer -= safeDt;
    if (this.bootTimer > 0) this.bootTimer -= safeDt;
    if (this.skateTimer > 0) this.skateTimer -= safeDt;
    if (this.slowTimer > 0) this.slowTimer -= safeDt;
    if (p.isGrounded) this.jumpQuota = null;

    // Niveau 2 : projectiles croisés
    if (this.def.crossFire && this.status === GameStatus.PLAYING && !p.isDead
      && !(this.level.arena && p.x > this.level.arena.left - 250)) {
      this.level2HazardTimer += safeDt;
      if (this.level2HazardTimer >= (this.def.crossFire === 'rare' ? 4.5 : this.def.crossFire === 'light' ? 1.7 : 0.85)) {
        this.level2HazardTimer = 0;
        this.spawnLevel2CrossProjectiles();
      }
    }

    this.updateEffects(safeDt);
    this.updateProjectiles(safeDt);
    this.updateBossProjectiles(safeDt);
    this.updateFallingDebris(safeDt);

    // Rebond des blocs frappés
    for (const block of this.level.blocks) {
      if (block.bumpOffset > 0 || block.bumpVelocity !== 0) {
        block.bumpOffset -= block.bumpVelocity * safeDt;
        block.bumpVelocity += 900 * safeDt;
        if (block.bumpOffset <= 0) {
          block.bumpOffset = 0;
          block.bumpVelocity = 0;
        }
      }
    }

    // Rotation des cochons roses
    for (const coin of this.level.coins) {
      if (!coin.collected) coin.animPhase = (coin.animPhase + safeDt * 7) % (2 * Math.PI);
    }

    this.updateFireTraps(safeDt);
    this.updateStreet(safeDt);
    this.updateHouse(safeDt);
    this.updateBeach(safeDt);

    if (this.status === GameStatus.VICTORY) {
      this.updateVictorySequence(safeDt);
      return;
    }

    if (p.isDead) {
      p.deathAnimationTimer += safeDt;
      p.vy += 1500 * safeDt;
      p.y += p.vy * safeDt;
      if (p.deathAnimationTimer > 0.9) this.handlePostDeathResolution();
      return;
    }

    // Téléportation par tuyau
    if (p.isWarping) {
      p.warpTimer += safeDt;
      p.vx = 0;
      p.vy = 0;
      if (p.warpTimer > 0.4) {
        p.isWarping = false;
        p.warpTimer = 0;
        p.vy = -500;
        p.invincibilityTimer = 1.0;
        this.audio.playJump();
      }
      return;
    }

    if (this.inputDown && p.isGrounded && p.warpCooldown <= 0 && !p.isWarping) {
      this.checkPipeEntry();
    }

    if (this.inputLeft || this.inputRight || this.inputDown) {
      if (p.isSleeping) {
        p.isSleeping = false;
        p.idleTimer = 0;
      }
    }

    // Matt : 1,5 s immobile au sol → sieste
    if (hero === 'MATT') {
      if (p.isGrounded && !this.inputLeft && !this.inputRight && !this.inputJump && !this.inputDown && Math.abs(p.vx) < 5) {
        p.idleTimer += safeDt;
        if (p.idleTimer >= 1.5 && !p.isSleeping) {
          p.isSleeping = true; p.sleepTime = 0;
          this.floatingTexts.push(new FloatingText(p.x + 8, p.y - 18, 'Zzz...', '#00E5FF'));
        }
      } else if (this.inputLeft || this.inputRight || this.inputJump || this.inputDown || Math.abs(p.vx) >= 5) {
        p.idleTimer = 0;
      }

      if (p.isSleeping) {
        const wasProtected = p.sleepTime < MATT_NAP_IMMUNITY; p.sleepTime = (p.sleepTime || 0) + safeDt;
        if (wasProtected && p.sleepTime >= MATT_NAP_IMMUNITY) this.floatingTexts.push(new FloatingText(p.x - 10, p.y - 30, 'Plus protégé !', '#FF8A65'));
        this.mattZzzParticleTimer += safeDt;
        if (this.mattZzzParticleTimer >= 0.85) {
          this.mattZzzParticleTimer = 0;
          this.floatingTexts.push(new FloatingText(p.x + 12, p.y - 14, 'Zzz', '#00E5FF'));
        }
      }
    }

    // Vitesse : Max +60 %, Matt -20 %
    const heroMoveSpeed = (hero === 'MAX' ? 260 * 1.6 : hero === 'MATT' ? 260 * 0.8 : 260) * (this.skateTimer > 0 ? 1.55 : 1) * (this.def.speedScale ?? 1);

    const pcxMud = p.x + p.width / 2;
    const inMud = p.isGrounded && (this.level.mud || []).some((m) => pcxMud > m.x && pcxMud < m.x + m.width);
    const slowFactor = (this.slowTimer > 0 || inMud) ? 0.55 : 1;
    let targetVx = 0;
    if (p.isSleeping) {
      targetVx = 0;
    } else if (this.inputLeft && !this.inputRight) {
      p.facingRight = false;
      targetVx = -heroMoveSpeed * slowFactor;
    } else if (this.inputRight && !this.inputLeft) {
      p.facingRight = true;
      targetVx = heroMoveSpeed * slowFactor;
    }

    if (targetVx !== 0) {
      // monde lunaire : la vitesse monte et retombe doucement (on flotte)
      p.vx = this.def.floaty ? p.vx + (targetVx - p.vx) * Math.min(1, safeDt * 7) : targetVx;
      p.walkCycle += safeDt * 12;
    } else {
      // Max : inertie de patinoire. Friction par frame à 60 Hz, ramenée au temps réel
      // pour que le ressenti soit identique sur écrans 60/90/120/144 Hz.
      const onWet = p.isGrounded && (this.level.wet || []).some((wz) => pcxMud > wz.from * TILE_SIZE && pcxMud < (wz.to + 1) * TILE_SIZE);
      const friction = hero === 'MAX' ? 0.965 : onWet ? 0.955 : this.def.floaty ? 0.9 : 0.65;
      p.vx *= Math.pow(friction, safeDt * 60);
      if (Math.abs(p.vx) < 4) p.vx = 0;
    }

    // Assistance de vol tant que le saut est maintenu
    if (this.inputJump && p.isJumping && p.vy < 0 && p.jumpHeldTime < 0.25) {
      p.vy -= 420 * safeDt;
      p.jumpHeldTime += safeDt;
    }

    // Gravité
    p.vy += 1800 * (this.def.gravityScale ?? 1) * (this.roomGrav ?? 1) * safeDt;
    if (p.vy > 950) p.vy = 950;

    if (p.invincibilityTimer > 0) p.invincibilityTimer -= safeDt;

    // Intégration X + collisions
    p.x += p.vx * safeDt;
    p.x = Math.max(0, Math.min(p.x, this.level.levelWidth - p.width));
    this.resolveHorizontalBlockCollisions();

    // Intégration Y + collisions
    p.isGrounded = false;
    p.y += p.vy * safeDt;
    this.resolveVerticalBlockCollisions();

    // Trou dans la route : chute mortelle
    if (p.y > GROUND_Y + 70 && !p.isDead) {
      if (this.level.holeKind === 'water') {
        this.audio.playSplash();
        for (let i = 0; i < 14; i++) {
          this.particles.push(new Particle(p.x + p.width / 2, GROUND_Y + 10, rnd() * 220 - 110, -120 - rnd() * 220, '#7FD6FF', 0.7, 6));
        }
      }
      this.triggerLifeLoss(true);
    }

    // Plafond : le héros ne sort jamais de l'écran par le haut, sauf après un trampoline
    if (p.isGrounded) this.skyFlight = false;
    if (p.y < 0 && !this.skyFlight) {
      p.y = 0;
      if (p.vy < 0) p.vy = 0;
    }

    // Points de réapparition sûrs
    if (p.isGrounded && p.y <= GROUND_Y - p.height + 2) {
      const cx = p.x + p.width / 2;
      const hasGroundBeneath = this.level.blocks.some((b) =>
        b.type === BlockType.GROUND && Math.abs(b.y - GROUND_Y) < 5 && cx >= b.x && cx <= b.x + b.width);
      const onFireTrap = this.level.fireTraps.some((t) => {
        const trapCenter = t.x + t.width / 2;
        return Math.abs(cx - trapCenter) < (t.width / 2 + 16);
      });
      if (hasGroundBeneath && !onFireTrap) {
        p.lastSafeX = p.x;
        p.lastSafeY = GROUND_Y - p.height;
      }
    }

    this.checkPigCollisions();
    this.updateEnemies(safeDt);
    this.updatePowerUps(safeDt);
    this.updateSky(safeDt);
    this.updateGadgets(safeDt);
    this.checkProjectileCollisions();
    this.updateBoss(safeDt);
    if (this.level.arena && this.audio.setScene) {
      const bb = this.level.boss;
      const fighting = bb.state !== BossPigState.DEFEATED && this.player.x > this.level.arena.left - 300;
      this.audio.setScene(fighting ? 'boss' : this.currentLevel);
    }
    this.updateSwitchBox(safeDt);
    this.updateMission(safeDt);
    this.updateDream(safeDt);
    this.updateHazards(safeDt);
    this.updateSpa(safeDt);
    this.updateHospital(safeDt);
    this.updatePark(safeDt);
    this.updateLogs(safeDt);
    this.updateEmbers(safeDt);
    this.updateOffice(safeDt);
    this.updateTower(safeDt);
    this.updateSkates();
    this.updateLasers(safeDt);
    this.checkHiddenFound();
    this.updateObjectives(safeDt);
    if (this.objGoalDelay > 0) { this.objGoalDelay -= safeDt; if (this.objGoalDelay <= 0) this.audio.playVictory?.(); }
    this.updateDoorEntry(safeDt);
    this.checkFlagPoleCollision();

    // Caméra
    const targetCamX = clamp(p.x - this.viewW * 0.41, 0, Math.max(0, this.level.levelWidth - this.viewW));
    this.cameraX += (targetCamX - this.cameraX) * (1 - Math.pow(0.001, safeDt));
    if (this.def.tower) this.clampTowerCamera();
  }

  // ---------------------------------------------------------------- pouvoirs des blocs « ? »
  updatePowerUps(dt) {
    const p = this.player;
    const list = this.level.powerUps;
    if (!list.length) return;
    const blocks = this.level.blocks;
    for (const pu of list) {
      if (!pu.active) continue;
      pu.age += dt;
      pu.vy = Math.min(pu.vy + 1500 * dt, 900);
      const oldX = pu.x;
      pu.x += pu.vx * dt;
      let b = pu.bounds();
      for (const block of blocks) {
        if (!block.overlapsRect(b)) continue;
        if (block.top < pu.y + pu.height - 8) { pu.x = oldX; pu.vx = -pu.vx; break; }
      }
      pu.y += pu.vy * dt;
      b = pu.bounds();
      for (const block of blocks) {
        if (!block.overlapsRect(b)) continue;
        if (pu.vy >= 0 && (pu.y + pu.height - block.top) < 26) { pu.y = block.top - pu.height; pu.vy = 0; }
      }
      if (pu.y > GROUND_Y + 200) { pu.active = false; continue; }
      if (pu.age > 0.4 && !p.isDead && overlaps(p.bounds(), pu.bounds())) {
        pu.active = false;
        this.applyPower(pu.kind);
      }
    }
    this.level.powerUps = list.filter((pu) => pu.active);
  }

  applyPower(kind) {
    const p = this.player;
    const say = (t, col) => this.floatingTexts.push(new FloatingText(p.x - 10, p.y - 28, t, col));
    this.audio.playWarp();
    this.score += 300;
    switch (kind) {
      case 'grow': this.big = true; say('GRAND ! 🍄 +1 coup', '#FF5252'); break;
      case 'star': this.starTimer = this.challenge ? 5 : 8; say('ÉTOILE ! ⭐ invincible', '#FFD600'); break;
      case 'boots': this.bootTimer = this.challenge ? 6 : 10; say('BOTTES ! 🥾 super-saut', '#40C4FF'); break;
      case 'life':
        { // cœurs remplis ET une vie en plus ; tout est déjà au maximum : bonus de score
          const heal = this.hearts < 5; const gain = this.lives < 5;
          if (heal) this.hearts = 5;
          if (gain) this.lives++;
          if (heal && gain) say('CŒURS PLEINS + 1 VIE ! ❤️', '#69F0AE');
          else if (gain) say('+1 VIE ! ❤️', '#69F0AE');
          else if (heal) say('CŒURS PLEINS ! ❤️', '#69F0AE');
          else { this.score += 700; say('VIES AU MAX ! +1000', '#69F0AE'); }
        }
        break;
      default: break;
    }
    for (let i = 0; i < 14; i++) {
      this.particles.push(new Particle(p.x + p.width / 2, p.y + p.height / 2, rnd() * 260 - 130, rnd() * 260 - 130, '#FFFFFF', 0.6, 6));
    }
  }

  // ---------------------------------------------------------------- trampolines
  updateGadgets(dt) {
    const p = this.player;
    for (const sp of this.level.springs || []) {
      if (sp.squash > 0) sp.squash -= dt;
      if (p.isDead || sp.cool > 0) { sp.cool = Math.max(0, (sp.cool || 0) - dt); continue; }
      const foot = p.y + p.height;
      const overX = p.x + p.width > sp.x + 4 && p.x < sp.x + sp.width - 4;
      if (overX && foot > sp.y && foot < sp.y + sp.height + 14 && p.vy >= 0) {
        p.vy = -(sp.power || 1400);
        p.isGrounded = false;
        this.skyFlight = true;
        this.jumpQuota = null;
        sp.squash = 0.25; sp.cool = 0.3;
        this.audio.playWarp();
        this.floatingTexts.push(new FloatingText(sp.x - 6, sp.y - 24, 'BOING !', '#FF4081'));
        if (sp.skin === 'tramp' && !sp.counted && this.def.mission) {
          sp.counted = true; this.missionCount++; this.score += 100;
          this.floatingTexts.push(new FloatingText(sp.x - 30, sp.y - 50, `🤸 TRAMPOLINE ${this.missionCount}/${this.def.mission.need}`, '#FFEB3B'));
        }
      }
    }
  }

  // ---------------------------------------------------------------- ciel : oiseaux, ballons, fientes
  updateSky(dt) {
    const p = this.player;
    const lvl = this.level;
    const pcx = p.x + p.width / 2;
    for (const bird of lvl.birds) {
      if (!bird.alive) continue;
      // Écrasable d'un saut (compte comme une pièce) ; sur les côtés, il ne fait pas de dégâts
      if (!p.isDead) {
        const hit = { left: bird.x - 22, right: bird.x + 24, top: bird.y - 14, bottom: bird.y + 14 };
        if (overlaps(p.bounds(), hit) && p.vy > 0 && (p.y + p.height) - hit.top < 42) {
          bird.alive = false;
          p.vy = -750;
          this.jumpQuota = null;
          this.score += 200;
          this.coinCount++;
          this.lvlStats.stomps++;
          this.audio.playStomp();
          this.floatingTexts.push(new FloatingText(bird.x - 10, bird.y - 22, '+200 · +1 pièce', '#FF9800'));
          for (let i = 0; i < 10; i++) this.particles.push(new Particle(bird.x, bird.y, rnd() * 200 - 100, rnd() * 160 - 80, '#FFFFFF', 0.5, 5));
          continue;
        }
      }
      bird.x += bird.vx * dt * (this.challenge ? 1.4 : 1);
      if (bird.x < bird.minX || bird.x > bird.maxX) bird.vx = -bird.vx;
      bird.phase += dt * 3;
      bird.y = bird.baseY + Math.sin(bird.phase) * 12;
      bird.dropTimer -= dt;
      if (bird.dropTimer <= 0) {
        if (!p.isDead && Math.abs(bird.x - pcx) < (this.challenge ? 170 : 120) && bird.y < p.y) {
          this.droppings.push(new Dropping({ x: bird.x + 6, y: bird.y + 14 }));
          bird.dropTimer = (this.challenge ? 1.8 : 3) + Math.random() * 2;
        } else bird.dropTimer = 0.25;
      }
    }
    for (const d of this.droppings) {
      if (!d.active) continue;
      d.vy += 650 * dt;
      d.y += d.vy * dt;
      if (!p.isDead && p.invincibilityTimer <= 0 && overlaps(p.bounds(), d.bounds())) {
        d.active = false;
        this.slowTimer = 2.2;
        this.audio.playBump();
        this.floatingTexts.push(new FloatingText(p.x - 10, p.y - 24, 'BEURK ! 💩', '#A1887F'));
        for (let i = 0; i < 8; i++) {
          this.particles.push(new Particle(p.x + p.width / 2, p.y + 6, rnd() * 160 - 80, rnd() * -120, '#F5F0E6', 0.5, 5));
        }
      } else if (d.y >= GROUND_Y - 2) {
        d.active = false;
        for (let i = 0; i < 4; i++) this.particles.push(new Particle(d.x, GROUND_Y - 4, rnd() * 80 - 40, -rnd() * 80, '#F5F0E6', 0.35, 4));
      }
    }
    if (this.droppings.length > 40 || this.droppings.some((d) => !d.active)) this.droppings = this.droppings.filter((d) => d.active);

    for (const bl of lvl.balloons) {
      if (!bl.alive) continue;
      bl.phase += dt * 1.6;
      bl.y = bl.baseY + Math.sin(bl.phase) * 8;
      if (!p.isDead && overlaps(p.bounds(), bl.bounds())) {
        bl.alive = false;
        this.coinCount++;
        const kinds = ['grow', 'star', 'boots', 'boots', 'grow', 'star', 'life'];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        this.applyPower(kind);
        for (let i = 0; i < 10; i++) {
          this.particles.push(new Particle(bl.x, bl.y, rnd() * 240 - 120, rnd() * 240 - 120, bl.color, 0.5, 6));
        }
      }
    }
  }

  // ---------------------------------------------------------------- pièges
  updateFireTraps(dt) {
    const p = this.player;
    const pBounds = p.bounds();
    for (const trap of this.level.fireTraps) {
      const prevPhase = trap.currentPhase();
      trap.advance(dt);
      const currentPhase = trap.currentPhase();

      if (prevPhase !== FireTrapPhase.ERUPTING && currentPhase === FireTrapPhase.ERUPTING) {
        if (Math.abs(trap.x - p.x) < 550) this.audio.playFlameWhoosh();
      }

      switch (currentPhase) {
        case FireTrapPhase.INACTIVE:
          if (rnd() < 0.08) {
            this.particles.push(new Particle(
              trap.x + rnd() * trap.width, trap.y - 3, rnd() * 16 - 8, -20, '#FF9800', 0.3, 3,
            ));
          }
          break;
        case FireTrapPhase.WARNING:
          if (rnd() < 0.35) {
            this.particles.push(new Particle(
              trap.x + rnd() * trap.width, trap.y - 8, rnd() * 26 - 13, -50, '#FF3D00', 0.45, 5,
            ));
          }
          break;
        case FireTrapPhase.ERUPTING: {
          for (let i = 0; i < 2; i++) {
            this.particles.push(new Particle(
              trap.x + rnd() * trap.width,
              trap.y - rnd() * trap.geyserHeight,
              rnd() * 50 - 25,
              -150 - rnd() * 80,
              rnd() < 0.5 ? '#FFD600' : '#FF1744', 0.35, 6.5,
            ));
          }

          // Contact : -1 vie. Matt immunisé en sieste, Sandy immunisée en rage.
          const isImmune = (this.heroId === 'MATT' && this.mattNapShield()) || (this.heroId === 'SANDY' && p.rageTimer > 0);
          if (!isImmune && overlaps(pBounds, trap.lethalBounds()) && p.invincibilityTimer <= 0 && !p.isDead) {
            this.lvlStats.flame++;
            this.triggerLifeLoss(false);
          }
          break;
        }
        default:
          break;
      }
    }
  }

  // ---------------------------------------------------------------- La rue : voitures + candélabres
  updateStreet(dt) {
    const lvl = this.level;
    if (!lvl.cars) return;
    const p = this.player;
    const pcx = p.x + p.width / 2;
    const alive = this.status === GameStatus.PLAYING && !p.isDead;

    // Circulation : tant que le joueur est dans une zone de passage, des voitures arrivent par la droite
    lvl.gurneyWarn = false;
    if (alive) {
      for (const z of lvl.trafficZones) {
        if (pcx < z.from * TILE_SIZE || pcx > z.to * TILE_SIZE) continue;
        z.timer -= dt;
        if (z.kind === 'gurney' && z.timer > 0 && z.timer < 1.0) lvl.gurneyWarn = true; // feu rouge : un brancard arrive
        if (z.kind === 'ambulance' && z.timer > 0 && z.timer < 1.2) lvl.gurneyWarn = true;
        if (z.timer > 0) continue;
        z.timer = z.interval * (0.8 + this.grnd() * 0.5);
        z.count = (z.count ?? 0) + 1;
        const vac = z.kind === 'vacuum' || z.kind === 'stone' || z.kind === 'gurney' || z.kind === 'bigball' || z.kind === 'ambulance'; // petits mobiles : aspirateur robot (maison), pierre chaude (soins)
        const truck = !vac && z.count % 2 === 0; // une voiture, un camion, une voiture…
        const speed = (z.speed + this.grnd() * (vac ? 30 : 70)) * (truck ? 1.12 : 1);
        const color = CAR_COLORS[Math.floor(this.grnd() * CAR_COLORS.length)];
        const car = new Car({ id: this.carIdCounter++, x: this.cameraX + this.viewW + 90, y: 0, vx: -speed, color, kind: vac ? z.kind : truck ? 'truck' : 'car' });
        car.y = GROUND_Y - car.height;
        lvl.cars.push(car);
        if (!vac && (truck || this.grnd() < 0.5)) this.audio.playHonk();
      }
    }

    // Déplacement + contact
    const pb = p.bounds();
    for (const car of lvl.cars) {
      if (!car.active) continue;
      if (car.kind === 'ambulance') { // ambulance : roule doucement, sirène et cloche, puis fonce un instant
        car.t = (car.t ?? 0) + dt; car.baseV = car.baseV ?? car.vx; const ph = car.t % 5;
        car.siren = ph > 2.4; car.rush = ph > 3.3 && ph < 4.5;
        if (car.siren && !car.sirenPlayed) { car.sirenPlayed = true; this.audio.playBump?.(); }
        if (!car.siren) car.sirenPlayed = false;
        car.vx = car.baseV * (car.rush ? 2.7 : 1);
      }
      car.x += car.vx * dt;
      car.wheel += dt * 14;
      if (car.x < this.cameraX - 320) { car.active = false; continue; }
      if (!alive || !overlaps(pb, car.bounds())) continue;

      const roof = car.y + 6;
      if (p.vy > 0 && (p.y + p.height - roof) < 26) {
        p.y = roof - p.height;
        p.vy = -700;
        this.audio.playStomp();
        this.particles.push(new Particle(car.x + car.width / 2, roof, rnd() * 40 - 20, -60, '#FFFFFF', 0.3, 5));
      } else if (this.heroId === 'SANDY' && p.rageTimer > 0) {
        car.active = false;
        this.score += 300;
        this.audio.playCrash();
        this.floatingTexts.push(new FloatingText(car.x, car.y - 10, 'EMBOUTIE ! 💢', '#FF5252'));
        for (let i = 0; i < 14; i++) {
          this.particles.push(new Particle(car.x + rnd() * car.width, car.y + rnd() * car.height, rnd() * 240 - 120, -rnd() * 200, car.color, 0.7, 7));
        }
      } else if (p.invincibilityTimer <= 0) {
        if (car.kind === 'car' || car.kind === 'truck') this.audio.playHonk();
        this.takeHeartDamage();
        if (p.invincibilityTimer > 0) { p.vy = -380; p.vx = -240; p.isGrounded = false; }
      }
    }
    if (lvl.arena && p.x > lvl.arena.left - 40) for (const cr of lvl.cars) if ((cr.kind === 'gurney' || cr.kind === 'ambulance') && cr.x > this.cameraX + this.viewW) cr.active = false; // rien ne roule hors écran pendant le combat de boss (étoile « sans être touché »)
    lvl.cars = lvl.cars.filter((c) => c.active);

    // Candélabres : alerte (1 s) puis chute vers le joueur
    const pcy = p.y + p.height / 2;
    for (const pole of lvl.poles) {
      const hitCheck = () => {
        if (pole.hit || p.isDead || p.invincibilityTimer > 0) return;
        const [tx, ty] = pole.tip();
        if (segDist(pcx, pcy, pole.x, pole.baseY, tx, ty) < 26) {
          pole.hit = true;
          this.takeHeartDamage();
        }
      };
      switch (pole.state) {
        case 'idle': {
          const d = pole.x - pcx;
          if (alive && d > -10 && d < 310) {
            pole.state = 'warning';
            pole.timer = 0;
            this.floatingTexts.push(new FloatingText(pole.x - 40, pole.baseY - pole.height - 20, '⚠ ÇA VA TOMBER !', '#FFB300'));
          }
          break;
        }
        case 'warning':
          pole.timer += dt;
          if (rnd() < 0.5) this.particles.push(new Particle(pole.x + (rnd() * 20 - 10), pole.baseY - pole.height + 6, rnd() * 120 - 60, 40 + rnd() * 60, '#FFE14D', 0.35, 3));
          if (pole.timer >= 1.0) { pole.state = 'falling'; pole.timer = 0; }
          break;
        case 'falling': {
          pole.timer += dt;
          const t = Math.min(1, pole.timer / 0.55);
          pole.angle = (Math.PI / 2) * t * t;
          hitCheck();
          if (t >= 1) {
            pole.state = 'down';
            pole.timer = 0;
            pole.angle = Math.PI / 2;
            this.audio.playCrash();
            const [tx, ty] = pole.tip();
            for (let i = 0; i < 12; i++) this.particles.push(new Particle(tx, ty, rnd() * 200 - 100, -rnd() * 140, '#FFE14D', 0.5, 5));
          }
          break;
        }
        case 'down':
          pole.timer += dt;
          if (pole.timer < 0.25) hitCheck();
          break;
        default: break;
      }
    }
  }

  // ---------------------------------------------------------------- La maison : gardiens + miaulements
  updateHouse(dt) {
    const lvl = this.level;
    if (!lvl.pets) return;
    const p = this.player;
    const pcx = p.x + p.width / 2;
    const alive = this.status === GameStatus.PLAYING && !p.isDead;

    for (const pet of lvl.pets) {
      pet.timer += dt;
      const t = (pet.timer + pet.offset) % 5.4;
      const phase = t < 3.2 ? 'sleep' : (t < 4.1 ? 'warn' : 'awake');
      if (phase !== pet.phase) {
        pet.phase = phase;
        if (phase === 'warn' && Math.abs(pet.x - pcx) < 520) {
          this.floatingTexts.push(new FloatingText(pet.x + 20, pet.y - 12, pet.kind === 'dog' ? 'GRRR…' : 'SSSSS…', '#FF8A65'));
        }
        if (phase === 'awake' && Math.abs(pet.x - pcx) < 520) {
          if (pet.kind === 'dog') this.audio.playBark(); else this.audio.playMeow();
        }
      }
      if (phase === 'awake' && alive && p.invincibilityTimer <= 0) {
        const hit = {
          left: pet.x - 4, right: pet.x + pet.width + 4, top: pet.y - 8, bottom: pet.y + pet.height,
        };
        if (overlaps(p.bounds(), hit)) {
          this.takeHeartDamage();
          if (p.invincibilityTimer > 0) {
            p.vy = -460;
            p.vx = pcx < pet.x + pet.width / 2 ? -320 : 320;
            p.isGrounded = false;
          }
        }
      }
    }

    // Les chats miaulent quand on passe près d'eux
    lvl.meowTimer -= dt;
    if (alive && lvl.meowTimer <= 0) {
      const cat = this.level.enemies.find((e) => e.isAlive && !e.isSquished && Math.abs(e.x - pcx) < 420);
      if (cat) {
        this.audio.playMeow();
        this.floatingTexts.push(new FloatingText(cat.x - 6, cat.y - 16, 'Miaou !', '#FFB74D'));
        lvl.meowTimer = 1.8 + this.grnd() * 2.4;
      } else {
        lvl.meowTimer = 0.6;
      }
    }
  }

  // ---------------------------------------------------------------- La plage : requins sous le sable
  updateBeach(dt) {
    const lvl = this.level;
    if (!lvl.sharks) return;
    const p = this.player;
    const pcx = p.x + p.width / 2;
    const alive = this.status === GameStatus.PLAYING && !p.isDead;

    for (const sh of lvl.sharks) {
      sh.timer += dt;
      switch (sh.state) {
        case 'idle':
          if (alive && p.isGrounded && pcx > sh.from && pcx < sh.to && sh.timer > 0) {
            sh.state = 'swim';
            sh.timer = 0;
            sh.fx = clamp(pcx + 280, sh.from, sh.to);
            sh.hit = false;
          }
          break;
        case 'swim': {
          const dir = Math.sign(pcx - sh.fx) || 1;
          sh.fx += dir * 240 * dt;
          if (rnd() < 0.6) this.particles.push(new Particle(sh.fx + (rnd() * 24 - 12), GROUND_Y - 2, rnd() * 50 - 25, -60 - rnd() * 40, '#E8CF8A', 0.35, 4));
          if (Math.abs(pcx - sh.fx) < 70 || sh.timer > 1.9) {
            sh.state = 'burst';
            sh.timer = 0;
            this.audio.playSplash();
            for (let i = 0; i < 12; i++) this.particles.push(new Particle(sh.fx + (rnd() * 40 - 20), GROUND_Y - 4, rnd() * 240 - 120, -140 - rnd() * 200, '#E8CF8A', 0.6, 6));
          }
          break;
        }
        case 'burst': {
          const t = sh.timer;
          sh.height = t < 0.22 ? (t / 0.22) * 150 : (t < 0.8 ? 150 : Math.max(0, 150 * (1 - (t - 0.8) / 0.3)));
          if (alive && !sh.hit && sh.height > 40) {
            const body = { left: sh.fx - 32, right: sh.fx + 32, top: GROUND_Y - sh.height, bottom: GROUND_Y };
            if (overlaps(p.bounds(), body)) {
              if (p.vy > 0 && (p.y + p.height - body.top) < 30) {
                // On lui saute sur la tête
                p.vy = -720;
                sh.hit = true;
                sh.timer = Math.max(sh.timer, 0.8);
                this.score += 200;
                this.audio.playStomp(); this.lvlStats.stomps++;
                this.floatingTexts.push(new FloatingText(sh.fx - 20, body.top - 10, 'REQUIN ÉCRASÉ ! +200', '#4FC3F7'));
              } else if (p.invincibilityTimer <= 0) {
                sh.hit = true;
                this.takeHeartDamage();
                if (p.invincibilityTimer > 0) { p.vy = -420; p.vx = pcx < sh.fx ? -300 : 300; p.isGrounded = false; }
              }
            }
          }
          if (t >= 1.1) { sh.state = 'cool'; sh.timer = 0; sh.height = 0; }
          break;
        }
        case 'cool':
          if (sh.timer > 2.2) { sh.state = 'idle'; sh.timer = 0.01; }
          break;
        default: break;
      }
    }
  }

  checkPipeEntry() {
    const p = this.player;
    const currentPipe = this.level.pipes.find((pipe) => {
      const onTopX = (p.x + p.width > pipe.x + 4) && (p.x < pipe.x + pipe.width - 4);
      const onTopY = Math.abs((p.y + p.height) - pipe.topY) < 12;
      return onTopX && onTopY;
    });
    if (!currentPipe) return;

    const otherPipes = this.level.pipes.filter((pipe) => pipe.id !== currentPipe.id);
    const destinationPipe = otherPipes.length ? otherPipes[Math.floor(this.grnd() * otherPipes.length)] : currentPipe;

    p.isWarping = true;
    p.warpTimer = 0;
    p.warpCooldown = 2.0;
    this.audio.playWarp();

    p.x = destinationPipe.x + (destinationPipe.width - p.width) / 2;
    p.y = destinationPipe.topY - p.height;

    this.floatingTexts.push(new FloatingText(p.x, p.y - 20, 'TUYAU PIÈGE ! 🌀', '#00E5FF'));

    for (let i = 0; i < 12; i++) {
      this.particles.push(new Particle(
        p.x + p.width / 2, p.y + p.height / 2, rnd() * 180 - 90, rnd() * 180 - 90, '#00E5FF', 0.5, 7,
      ));
    }
  }

  // ---------------------------------------------------------------- collisions
  resolveHorizontalBlockCollisions() {
    const p = this.player;
    const pBounds = p.bounds();
    for (const block of this.level.blocks) {
      if (!block.overlapsRect(pBounds)) continue;
      const overlapLeft = (p.x + p.width) - block.x;
      const overlapRight = (block.x + block.width) - p.x;
      const isPipe = block.type === BlockType.PIPE_TOP || block.type === BlockType.PIPE_BODY;
      if (p.vx > 0 && overlapLeft < 18) {
        p.x = block.x - p.width;
        p.vx = 0;
        if (this.heroId === 'ARTHUR' && this.arthurPipeCooldown <= 0 && isPipe) {
          this.arthurPipeCooldown = 1.0;
          this.triggerArthurDebris();
        }
      } else if (p.vx < 0 && overlapRight < 18) {
        p.x = block.x + block.width;
        p.vx = 0;
        if (this.heroId === 'ARTHUR' && this.arthurPipeCooldown <= 0 && isPipe) {
          this.arthurPipeCooldown = 1.0;
          this.triggerArthurDebris();
        }
      }
    }
  }

  resolveVerticalBlockCollisions() {
    const p = this.player;
    const pBounds = p.bounds();
    const blocksToRemove = new Set();

    // Tête contre un rang de blocs : on traite d'abord le bloc le plus recouvert par la tête, pas celui qui vient en premier dans la liste
    // (sinon un nuage ou une brique voisine « mange » le coup et le point d'interrogation ne réagit pas)
    const touching = this.level.blocks.filter((bk) => bk.overlapsRect(pBounds));
    if (p.vy < 0 && touching.length > 1) {
      const ov = (bk) => Math.min(pBounds.right, bk.x + bk.width) - Math.max(pBounds.left, bk.x);
      touching.sort((m, n) => ov(n) - ov(m));
    }
    for (const block of touching) {
      const bTop = block.top;
      const bBottom = block.bottom;

      if (p.vy >= 0 && (p.y + p.height - bTop) < 26) {
        // Atterrissage sur le dessus
        p.y = bTop - p.height;
        p.vy = 0;
        p.isGrounded = true;
        p.isJumping = false;
      } else if (p.vy < 0 && (bBottom - p.y) < 22) {
        // Tête contre le dessous
        p.y = bBottom;
        p.vy = 40;

        if (this.heroId === 'ARTHUR') this.triggerArthurDebris();

        if (block.type === BlockType.BRICK) {
          blocksToRemove.add(block);
          this.score += 50;
          this.coinCount++; // un cube cassé = une pièce
          this.audio.playBump();
          this.spawnBrickDebris(block.x + block.width / 2, block.y + block.height / 2);
        } else if (block.type === BlockType.MYSTERY_ACTIVE) {
          block.bumpOffset = 12;
          block.bumpVelocity = -120;
          block.type = BlockType.MYSTERY_EMPTY;
          if (block.power) {
            // Surprise : un pouvoir sort du bloc
            this.level.powerUps.push(new PowerUp({ id: this.projectileIdCounter++, x: block.x + 5, y: block.y - 32, kind: block.power, vx: 80, vy: -320 }));
            this.audio.playWarp();
            this.particles.push(new Particle(block.x + block.width / 2, block.y - 10, 0, -300, '#FFFFFF', 0.4, 12));
          } else {
            this.score += 100;
            this.coinCount++; this.noteObject();
            this.audio.playCoin();
            this.floatingTexts.push(new FloatingText(block.x + 8, block.y - 20, `+100 ${this.def.icon || '🪙'}`, '#FFD54F'));
            this.particles.push(new Particle(block.x + block.width / 2, block.y - 10, 0, -400, '#FFD54F', 0.5, 14));
          }
        }
      }
    }

    if (blocksToRemove.size) {
      this.level.blocks = this.level.blocks.filter((b) => !blocksToRemove.has(b));
    }
  }

  spawnBrickDebris(bx, by) {
    for (const [vx, vy] of [[-120, -280], [120, -280], [-70, -180], [70, -180]]) {
      this.particles.push(new Particle(bx, by, vx, vy, '#B84418', 0.6, 8));
    }
  }

  // Arthur : gravats qui tombent du ciel
  triggerArthurDebris() {
    const p = this.player;
    this.audio.playDebrisSound();
    const count = 2 + Math.floor(this.grnd() * 2); // 2 ou 3 blocs
    for (let i = 0; i < count; i++) {
      const spawnX = clamp(this.cameraX + 60 + this.grnd() * Math.max(100, this.viewW - 100), 0, this.level.levelWidth - 25);
      this.fallingDebris.push(new FallingDebris({
        id: this.debrisIdCounter++, x: spawnX, y: -20, vx: this.grnd() * 60 - 30, vy: 400 + this.grnd() * 160, size: 18,
      }));
    }
    this.floatingTexts.push(new FloatingText(p.x, p.y - 22, 'OUPS ! GRAVATS ! 💥', '#FFB300'));
  }

  updateFallingDebris(dt) {
    for (let i = this.fallingDebris.length - 1; i >= 0; i--) {
      const debris = this.fallingDebris[i];
      if (debris.isDead) {
        this.fallingDebris.splice(i, 1);
        continue;
      }
      debris.x += debris.vx * dt;
      debris.y += debris.vy * dt;

      if (debris.y >= GROUND_Y - debris.size) {
        debris.isDead = true;
        for (let k = 0; k < 5; k++) {
          this.particles.push(new Particle(debris.x + debris.size / 2, GROUND_Y - 4, rnd() * 80 - 40, -40, '#8D6E63', 0.35, 5));
        }
        continue;
      }

      const dBounds = debris.bounds();
      for (const enemy of this.level.enemies) {
        if (enemy.isAlive && !enemy.isSquished && overlaps(dBounds, enemy.bounds())) {
          debris.isDead = true;
          enemy.isSquished = true;
          enemy.squishTimer = 0.5;
          this.score += 200;
          this.audio.playStomp(); this.lvlStats.stomps++;
          this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, '+200 ÉCRASÉ !', '#FFB300'));
          break;
        }
      }
    }
  }

  checkPigCollisions() {
    const p = this.player;
    const pBounds = p.bounds();
    for (const coin of this.level.coins) {
      if (coin.collected || !overlaps(pBounds, coin.bounds())) continue;
      coin.collected = true;
      this.score += 100;
      this.coinCount++; this.noteObject();
      this.audio.playCoin();

      if (this.heroId === 'CHACHA') {
        // Le cochon ramassé devient un bouclier sacrificiel (max 3)
        p.orbitingPigs = Math.min(3, p.orbitingPigs + 1);
        this.floatingTexts.push(new FloatingText(coin.x, coin.y - 28, 'COCHON BOUCLIER (+1) 🛡️', '#FF4081'));
      } else {
        this.floatingTexts.push(new FloatingText(coin.x, coin.y - 12, `+100 ${this.def.icon || '🪙'}`, '#FFD54F'));
      }
      for (let i = 0; i < 6; i++) {
        this.particles.push(new Particle(coin.x + 10, coin.y + 10, rnd() * 140 - 70, rnd() * 140 - 70, '#FFD54F', 0.4, 6));
      }
    }
  }

  // ---------------------------------------------------------------- ennemis
  updateEnemies(dt) {
    const p = this.player;
    const pBounds = p.bounds();
    const blocks = this.level.blocks;

    for (const enemy of this.level.enemies) {
      if (!enemy.isAlive) continue;

      if (enemy.isSquished) {
        enemy.squishTimer -= dt;
        if (enemy.squishTimer <= 0) enemy.isAlive = false;
        continue;
      }

      if (enemy.skin === 'zombie' && enemy.hidden) {
        // une main sort de terre, puis le zombie surgit une seconde plus tard
        if (enemy.warn !== undefined || Math.abs(enemy.x - p.x) < 400) {
          enemy.warn = (enemy.warn ?? 1.0) - dt;
          if (enemy.warn <= 0) { enemy.hidden = false; enemy.vy = -380; enemy.vx = (p.x < enemy.x ? -1 : 1) * 70; this.audio.playBump(); }
        }
        continue;
      }
      // Onde de choc de Seb : l'ennemi reste figé
      if (enemy.type === EnemyType.RAT && enemy.hidden) {
        // sous sa plaque d'égout : surgit quand le joueur approche
        if (Math.abs(enemy.x - p.x) < 430) {
          enemy.hidden = false;
          enemy.vy = -420;
          enemy.vx = (p.x < enemy.x ? -1 : 1) * 190;
          this.audio.playBump();
        }
        continue;
      }
      const stunned = enemy.stunTimer > 0;
      if (stunned) enemy.stunTimer -= dt;
      else enemy.animTimer += dt * 8;

      this.updateSpecialEnemy(enemy, dt, stunned);
      switch (stunned ? 'STUNNED' : enemy.type) {
        case EnemyType.RAT:
        case EnemyType.FROG:
        case EnemyType.GROUND_WALKER: {
          if (enemy.skin === 'nightmare') {
            if (enemy.warn > 0) {
              enemy.warn -= dt; enemy.x = this.cameraX - 40;
              if (enemy.warn <= 0) enemy.vx = 300;
            } else {
              enemy.x += enemy.vx * dt;
              enemy.y = GROUND_Y - enemy.height + Math.sin(enemy.animTimer * 0.9) * 3;
              if (enemy.x > this.cameraX + this.viewW + 140) enemy.isAlive = false;
            }
            break;
          }
          if (enemy.thrower && !stunned) {
            enemy.cd = (enemy.cd ?? 1.2 + (enemy.id % 3) * 0.5) - dt;
            const dxb = p.x - enemy.x;
            if (enemy.cd <= 0 && Math.abs(dxb) < 480 && Math.abs(dxb) > 130 && !p.isDead) {
              enemy.cd = 3.0;
              this.projectiles.push(new EnemyProjectile({
                id: this.projectileIdCounter++, x: enemy.x + enemy.width / 2, y: enemy.y + 6,
                vx: Math.sign(dxb) * (120 + Math.min(170, Math.abs(dxb) * 0.35)), vy: -360, g: 900, radius: 8, skin: 'bone',
              }));
              this.audio.playBump();
            }
          }
          if (enemy.type === EnemyType.FROG) {
            // Grenouille : attend, puis bondit vers le joueur quand il est à portée
            const onGround = enemy.vy === 0;
            if (onGround) {
              enemy.vx = 0;
              enemy.shootCooldown -= dt;
              if (enemy.shootCooldown <= 0 && Math.abs(enemy.x - p.x) < (this.challenge ? 640 : 520)) {
                enemy.vy = -560;
                enemy.vx = (p.x < enemy.x ? -1 : 1) * (110 + Math.random() * 60);
                enemy.shootCooldown = (1.1 + Math.random() * 0.9) * (this.challenge ? 0.6 : 1);
                if (this.challenge) enemy.vx *= 1.35;
              }
            }
          }
          if (this.challenge && (enemy.type === EnemyType.GROUND_WALKER || (enemy.type === EnemyType.RAT && !enemy.hidden)) && !stunned) {
            // plus malins : plus rapides, et ils foncent sur le joueur quand il est à portée
            const dxp = p.x - enemy.x;
            if (Math.abs(dxp) < 280 && Math.abs(p.y - enemy.y) < 90 && !p.isDead) enemy.vx = Math.sign(dxp) * (enemy.type === EnemyType.RAT ? 250 : 135);
            else enemy.vx = Math.sign(enemy.vx || 1) * (enemy.type === EnemyType.RAT ? 190 : 80);
          }
          if (this.laser && !stunned && enemy.type === EnemyType.GROUND_WALKER && Math.abs(enemy.x - this.laser.x) < 520) {
            // les chats foncent sur le point rouge
            enemy.vx = (Math.abs(enemy.x - this.laser.x) < 14 ? 0 : Math.sign(this.laser.x - enemy.x)) * 270;
          }
          enemy.x += enemy.vx * dt;
          enemy.vy += 1500 * dt;
          enemy.y += enemy.vy * dt;

          // Détection de bord
          const probeX = enemy.x + (enemy.vx > 0 ? enemy.width + 12 : -12);
          const probeY = enemy.y + enemy.height + 10;
          let groundAhead = false;
          for (const b of blocks) {
            if (containsPoint(b.bounds(), probeX, probeY)) { groundAhead = true; break; }
          }
          if (!groundAhead && enemy.type !== EnemyType.FROG) enemy.vx = -enemy.vx;

          // Collisions avec les blocs
          const eBounds = enemy.bounds();
          for (const block of blocks) {
            if (!block.overlapsRect(eBounds)) continue;
            const bTop = block.top;
            if (enemy.vy >= 0 && (enemy.y + enemy.height - bTop) < 22) {
              enemy.y = bTop - enemy.height;
              enemy.vy = 0;
              enemy.isGrounded = true;
            }
            if (bTop >= enemy.y + enemy.height - 8) continue; // le sol sous les pieds n'est pas un mur
            const overlapLeft = (enemy.x + enemy.width) - block.x;
            const overlapRight = (block.x + block.width) - enemy.x;
            if (enemy.vx > 0 && overlapLeft < 14) {
              enemy.x = block.x - enemy.width;
              enemy.vx = -enemy.vx;
            } else if (enemy.vx < 0 && overlapRight < 14) {
              enemy.x = block.x + block.width;
              enemy.vx = -enemy.vx;
            }
          }
          break;
        }

        case EnemyType.FLYER:
          if (enemy.skin === 'ghost') {
            enemy.blinkT = (enemy.blinkT ?? (enemy.id % 4)) + dt;
            enemy.faded = (enemy.blinkT % 4.2) > 3.1;
            // fantôme timide : il se fige (et pâlit) quand on le regarde, il approche quand on lui tourne le dos
            const dxg = enemy.x - p.x;
            enemy.shy = Math.abs(dxg) < 520 && (p.facingRight ? dxg > 0 : dxg < 0);
            if (!enemy.shy && Math.abs(dxg) < 700) enemy.x -= Math.sign(dxg) * (this.challenge ? 95 : 62) * dt;
            enemy.y = enemy.baseY + Math.sin(enemy.animTimer * 0.45) * 30;
            break;
          }
          if (enemy.skin === 'pigeon') {
            // pigeon : il rôde, puis pique en rase-mottes sur le joueur et remonte
            enemy.cd = (enemy.cd ?? 1.5) - dt;
            if (enemy.dive) {
              const d = enemy.dive; d.t += dt / (this.challenge ? 0.8 : 1.05);
              const u = Math.min(1, d.t);
              enemy.x = d.sx + (d.tx - d.sx) * u;
              enemy.y = d.sy + (GROUND_Y - enemy.height - 6 - d.sy) * Math.sin(Math.PI * u);
              enemy.dir = Math.sign(d.tx - d.sx) || -1;
              if (u >= 1) { enemy.dive = null; enemy.cd = this.challenge ? 1.6 : 2.6; enemy.baseY = enemy.y; enemy.vx = Math.abs(enemy.vx) * enemy.dir; }
              break;
            }
            enemy.x += enemy.vx * dt;
            enemy.y = enemy.baseY + Math.sin(enemy.animTimer * 0.9) * 12;
            enemy.dir = Math.sign(enemy.vx) || -1;
            if (enemy.x < 100 || enemy.x > this.level.levelWidth - 200) enemy.vx = -enemy.vx;
            const dxp = p.x - enemy.x;
            if (enemy.cd <= 0 && Math.abs(dxp) < 380 && Math.abs(dxp) > 120 && !p.isDead) {
              enemy.dive = { t: 0, sx: enemy.x, sy: enemy.y, tx: enemy.x + dxp * 1.5 };
            }
            break;
          }
          enemy.x += enemy.vx * dt * (this.challenge ? 1.5 : 1);
          enemy.y = enemy.baseY + Math.sin(enemy.animTimer * 0.45) * 45;
          if (enemy.x < 100 || enemy.x > this.level.levelWidth - 200) enemy.vx = -enemy.vx;
          break;

        case EnemyType.PLANE:
          // Part quand le joueur approche, puis traverse en ligne droite
          if (!enemy.launched) {
            if (enemy.x - p.x < 720 && enemy.x - p.x > -200) enemy.launched = true;
            else break;
          }
          enemy.x += enemy.vx * dt;
          enemy.y = enemy.baseY + Math.sin(enemy.animTimer * 0.35) * 10;
          if (enemy.x < -80) enemy.isAlive = false;
          break;

        case EnemyType.SHOOTER:
          enemy.shootCooldown -= dt;
          if (enemy.shootCooldown <= 0) {
            enemy.shootCooldown = 2.4;
            if (Math.abs(enemy.x - p.x) < 550) {
              const shootDir = p.x < enemy.x ? -260 : 260;
              this.projectiles.push(new EnemyProjectile({
                id: this.projectileIdCounter++, x: enemy.x + enemy.width / 2, y: enemy.y + enemy.height / 2, vx: shootDir,
              }));
              this.audio.playBump();
            }
          }
          break;

        default:
          break;
      }

      // Contact avec le joueur : écrasement ou dégât
      if (enemy.skin === 'nightmare' && enemy.warn > 0) continue;
      if (enemy.skin === 'ghost' && enemy.faded) continue; // fantôme invisible : ni dégâts ni écrasement
      if (enemy.puddle) continue; // monstre de lave fondu en flaque : inoffensif
      if (overlaps(pBounds, enemy.bounds())) {
        // Sandy en rage : pulvérise tout
        if ((this.heroId === 'SANDY' && p.rageTimer > 0) || this.starTimer > 0) {
          enemy.isSquished = true;
          enemy.squishTimer = 0.4;
          this.score += 200;
          this.coinCount++; this.lvlStats.stomps++;
          this.audio.playStomp();
          this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, this.starTimer > 0 ? 'ÉTOILE ! ⭐ +200' : 'PULVÉRISÉ ! 💢', this.starTimer > 0 ? '#FFD600' : '#FF1744'));
          for (let i = 0; i < 8; i++) {
            this.particles.push(new Particle(
              enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, rnd() * 200 - 100, rnd() * 200 - 100, '#FF1744', 0.5, 7,
            ));
          }
          continue;
        }

        // Matt en sieste : immunisé
        if (this.heroId === 'MATT' && this.mattNapShield()) continue;

        const playerFoot = p.y + p.height;
        const isDownwardStomp = p.vy > 0 && (playerFoot - enemy.y) < 24 && enemy.type !== EnemyType.SHOOTER;
        if (isDownwardStomp && (enemy.skin === 'golem' || enemy.twoStomp) && !(enemy.stunTimer > 0)) { // golem de roche : 1er saut = étourdi, 2e saut = il s'écroule
          enemy.stunTimer = 2.2; p.vy = -750; this.score += 100; this.audio.playStomp();
          this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, 'ÉTOURDI ! saute encore', '#FFCA28'));
          continue;
        }
        if (isDownwardStomp) {
          enemy.isSquished = true;
          enemy.squishTimer = 0.5;
          p.vy = -750;
          this.jumpQuota = null;
          this.score += 200;
          this.coinCount++; this.lvlStats.stomps++;
          this.audio.playStomp();
        } else if ((enemy.skin === 'golem' || enemy.twoStomp) && enemy.stunTimer > 0) {
          // golem ou robot blindé étourdi : inoffensif, le deuxième saut l'écroule
        } else if (enemy.thief) {
          // le faux robot voleur ne fait pas de mal : il fuit
        } else if (p.invincibilityTimer <= 0 && !p.isDead) {
          this.takeHeartDamage();
        }
      }
    }
  }

  /** Créatures du volcan, drones de la tour : comportements propres (avec signal avant chaque attaque). */
  updateSpecialEnemy(en, dt, stunned) {
    const p = this.player; const dx = p.x - en.x;
    if (en.skin === 'drake' && !stunned) { // petit dragon : gonfle et clignote, puis crache une courte boule de feu en cloche
      if (Math.abs(dx) < 460 && !p.isDead) {
        en.cd = (en.cd ?? 1.5 + (en.id % 3) * 0.6) - dt;
        en.warn = en.cd < 0.7 && en.cd > 0;
        if (en.warn) { if (en.baseVx === undefined) en.baseVx = en.vx; en.vx = 0; }
        if (en.cd <= 0) {
          en.cd = 3.4; en.warn = false; if (en.baseVx !== undefined) { en.vx = en.baseVx * (dx < 0 ? -1 : 1); en.baseVx = undefined; }
          this.projectiles.push(new EnemyProjectile({ id: this.projectileIdCounter++, x: en.x + en.width / 2, y: en.y + 12, vx: Math.sign(dx || 1) * 190, vy: -250, g: 720, radius: 9, skin: 'fireball' }));
          this.audio.playFlameWhoosh();
        }
      } else if (en.warn) { en.warn = false; if (en.baseVx !== undefined) { en.vx = en.baseVx; en.baseVx = undefined; } }
    }
    if (en.skin === 'lavablob' && !stunned) { // monstre de lave : fond en flaque inoffensive, puis se reforme
      en.mt = (en.mt ?? 2 + (en.id % 3)) - dt;
      if (en.mt <= 0) {
        if (!en.puddle) { en.puddle = true; en.mt = 1.3; en.savedVx = en.vx; en.vx = 0; }
        else { en.puddle = false; en.mt = 3.5 + (en.id % 3) * 0.5; en.vx = en.savedVx || 60; }
      }
    }
    if (en.skin === 'imp' && !stunned) { // diablotin : petits sauts, laisse une brève traînée de braise
      en.trailT = (en.trailT ?? 0) - dt;
      if (en.vy === 0) { en.hopT = (en.hopT ?? 0.4 + (en.id % 3) * 0.2) - dt; if (en.hopT <= 0) { en.vy = -300; en.hopT = 0.9; } }
      if (en.trailT <= 0 && Math.abs(en.x - p.x) < 600) {
        en.trailT = 0.4; this.level.embers = this.level.embers || [];
        this.level.embers.push({ x: en.x + en.width / 2, y: en.y + en.height, t: 1.0 });
      }
    }
    if (en.shoots && !stunned) { // drone de la tour : il vise une seule fois, clignote 0,7 s, puis tire droit sur la ligne tracée (on peut l'éviter)
      if (Math.abs(dx) < 520 && !p.isDead) {
        en.cd = (en.cd ?? 1.5 + (en.id % 3) * 0.5) - dt;
        en.warn = en.cd < 0.7 && en.cd > 0;
        if (en.warn && !en.aim) {
          const ax = (p.x + p.width / 2) - (en.x + en.width / 2); const ay = (p.y + p.height / 2) - (en.y + en.height / 2); const d = Math.hypot(ax, ay) || 1;
          en.aim = { x: ax / d, y: ay / d };
        }
        if (en.cd <= 0) {
          en.cd = 3.2; en.warn = false;
          const a = en.aim || { x: 0, y: 1 }; en.aim = null;
          this.projectiles.push(new EnemyProjectile({ id: this.projectileIdCounter++, x: en.x + en.width / 2, y: en.y + en.height, vx: a.x * 230, vy: a.y * 230, radius: 7, skin: 'bolt' }));
          this.audio.playBump();
        }
      } else { en.warn = false; en.aim = null; }
    }
    if (en.beam && !this.kid && !en.isSquished) { // caméra de surveillance : le faisceau balaie le sol, être repéré = alarme
      en.beamT = (en.beamT ?? en.id) + dt; en.beamAng = Math.sin(en.beamT * 0.95) * 0.72;
      if (!p.isDead && this.alarmTimer <= 0 && this.alarmCool <= 0) {
        const cx = en.x + 22; const cy = en.y + 14; const ddx = p.x + p.width / 2 - cx; const ddy = p.y + p.height / 2 - cy;
        if (ddy > 0 && Math.hypot(ddx, ddy) < 300 && Math.abs(Math.atan2(ddx, ddy) - en.beamAng) < 0.2) this.startAlarm();
      }
    }
    if (en.thrower && !stunned) { // infirmière lanceuse : clignote, puis lance une seringue en cloche vers le joueur
      if (Math.abs(dx) < 480 && Math.abs(dx) > 130 && !p.isDead) {
        en.cd = (en.cd ?? 1.4 + (en.id % 3) * 0.5) - dt;
        en.warn = en.cd < 0.7 && en.cd > 0;
        if (en.cd <= 0) {
          en.cd = 3.4; en.warn = false;
          this.projectiles.push(new EnemyProjectile({ id: this.projectileIdCounter++, x: en.x + en.width / 2, y: en.y + 6, vx: Math.max(-310, Math.min(310, dx / 0.9)), vy: -380, g: 900, radius: 6, skin: 'syringe' }));
          this.audio.playBump?.();
        }
      } else en.warn = false;
    }
    if (en.guard && !stunned) en.vx = (dx >= 0 ? 1 : -1) * 105;
    if (en.thief && !stunned) { // faux robot voleur : il file loin du joueur
      const d = en.x - p.x;
      en.vx = Math.abs(d) < 380 ? (d >= 0 ? 135 : -135) : Math.sign(en.vx || 1) * 45;
    }
  }

  updateEmbers(dt) {
    const L = this.level; if (!L.embers || !L.embers.length) return;
    const p = this.player;
    for (let i = L.embers.length - 1; i >= 0; i--) {
      const em = L.embers[i]; em.t -= dt;
      if (em.t <= 0) { L.embers.splice(i, 1); continue; }
      if (!p.isDead && p.invincibilityTimer <= 0 && overlaps(p.bounds(), { left: em.x - 9, right: em.x + 9, top: em.y - 16, bottom: em.y })) { this.takeHeartDamage(); } // les braises ne comptent pas pour l'étoile du volcan
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
      if (proj.g) proj.vy += proj.g * dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;
      const pb = proj.bounds();
      for (const block of this.level.blocks) {
        if (block.overlapsRect(pb)) {
          proj.active = false;
          break;
        }
      }
      if (proj.x < this.cameraX - 100 || proj.x > this.cameraX + this.viewW + 120 || proj.y > GROUND_Y + 40 || proj.y < -60) proj.active = false;
    }
  }

  checkProjectileCollisions() {
    const p = this.player;
    const pBounds = p.bounds();
    for (const proj of this.projectiles) {
      if (proj.active && overlaps(pBounds, proj.bounds())) {
        proj.active = false;
        if (this.heroId === 'SANDY' && p.rageTimer > 0) {
          this.floatingTexts.push(new FloatingText(proj.x, proj.y, 'DÉTRUIT ! 💢', '#FF5252'));
          continue;
        }
        if (p.invincibilityTimer <= 0 && !p.isDead) {
          this.takeHeartDamage();
          break;
        }
      }
    }
  }

  /** Mode Défi : chaque ennemi ordinaire a un « jumeau » posé plus loin, qui patrouille dans l'autre sens. */
  addChallengeEnemies() {
    const L = this.level;
    const limit = (L.arena ? L.arena.left : (L.flag ? L.flag.x : 4000)) - 320;
    const ground = (x) => L.blocks.some((b) => b.type === 'GROUND' && x >= b.x && x < b.x + b.width && b.y >= 300);
    let nextId = Math.max(0, ...L.enemies.map((e) => e.id)) + 1000;
    const added = [];
    let n = 0;
    for (const en of [...L.enemies]) {
      if (![EnemyType.GROUND_WALKER, EnemyType.FROG, EnemyType.FLYER].includes(en.type)) continue;
      n++;
      const off = (n % 2 ? 1 : -1) * (150 + (n % 3) * 30);
      const x = en.x + off;
      if (x < 520 || x > limit) continue;
      if (en.type !== EnemyType.FLYER) {
        if (!ground(x + 4) || !ground(x + en.width - 4)) continue;
        const box = { left: x, right: x + en.width, top: en.y, bottom: en.y + en.height };
        if (L.blocks.some((b) => b.type !== 'GROUND' && b.x < box.right && b.x + b.width > box.left && b.y < box.bottom && b.y + b.height > box.top)) continue;
        if (L.pipes?.some((q) => q.x < box.right + 10 && q.x + (q.width ?? 60) > box.left - 10)) continue;
      }
      if ([...L.enemies, ...added].some((o) => Math.abs(o.x - x) < 90)) continue;
      added.push(new Enemy({ id: nextId++, x, y: en.y, baseY: en.baseY, vx: -en.vx || 60, width: en.width, height: en.height, type: en.type, skin: en.skin, shootCooldown: en.shootCooldown }));
    }
    L.enemies.push(...added);
  }

  // ---------------------------------------------------------------- boss
  /** Mode Défi : le boss saute, avance vers toi et te vise. Le reste de son comportement ne change pas. */
  updateBoss(dt) {
    const boss = this.level.boss;
    if (!this.challenge || !boss) { this.updateBossCore(dt); return; }
    if (boss.hopOff) { boss.y -= boss.hopOff; boss.hopOff = 0; } // retire le saut de l'image d'avant
    this.updateBossCore(dt);
    const st = boss.state;
    const p = this.player; const A = this.level.arena;
    if (st === BossPigState.DEFEATED || st === BossPigState.INTRO || boss.vulnerable || st === BossPigState.STUNNED) { boss.hopT = 0; return; }
    if (p.x < A.left - 80 || boss.shrinkScale <= 0) return;
    const bcx = boss.x + boss.width / 2; const pcx = p.x + p.width / 2;
    const grounded = boss.y + boss.height >= GROUND_Y - 3;
    // tir visé : une boule d'énergie qui retombe sur toi
    boss.rageShot = (boss.rageShot ?? 3) - dt;
    if (boss.rageShot <= 0) {
      boss.rageShot = 2.4 + Math.random() * 1.2;
      const sx = bcx; const sy = boss.y + boss.height * 0.4;
      const dx = pcx - sx; const dy = (p.y + p.height / 2) - sy;
      const tt = Math.max(0.5, Math.min(1.3, Math.abs(dx) / 330));
      this.bossShot(sx, sy, dx / tt, (dy - 0.5 * 800 * tt * tt) / tt, 'wave', { radius: 10 });
    }
    if (boss.kind === 'pig' || !grounded) return;
    // il se rapproche, et saute vers toi de temps en temps
    const dir = Math.sign(pcx - bcx) || 1;
    if (!boss.hopT) {
      boss.hopWait = (boss.hopWait ?? 2.2) - dt;
      boss.x = Math.max(A.left, Math.min(A.right - boss.width, boss.x + dir * 55 * dt));
      if (boss.hopWait <= 0) { boss.hopT = 0.01; boss.hopWait = 2.6 + Math.random() * 1.4; }
    } else {
      boss.hopT += dt;
      boss.x = Math.max(A.left, Math.min(A.right - boss.width, boss.x + dir * 200 * dt));
      if (boss.hopT >= 0.75) boss.hopT = 0;
      else { boss.hopOff = -Math.sin(Math.PI * boss.hopT / 0.75) * 90; boss.y += boss.hopOff; }
    }
  }

  /** Cochon : fin d'une charge. Parfois il enchaîne (saut + tirs), parfois il s'assomme après un signal. */
  pigAfterCharge(boss) {
    boss.stateTimer = 0;
    if (this.moreAttacks(boss)) {
      boss.state = BossPigState.RAGE_JUMP; boss.vy = -550;
      boss.vx = boss.x < 91 * TILE_SIZE ? 180 : -180;
    } else { boss.state = 'TELL'; }
  }

  updateBossCore(dt) {
    const boss = this.level.boss;
    if (boss.state === BossPigState.DEFEATED && boss.shrinkScale <= 0) return;
    if (this.challenge) dt *= 1.45; // mode Défi : le boss agit beaucoup plus vite
    if (boss.kind !== 'pig') { this.updateKindBoss(boss, dt); return; }

    const p = this.player;
    const pBounds = p.bounds();
    const arenaLeft = this.level.arena.left;
    const arenaRight = this.level.arena.right;

    if (boss.invulnerabilityTimer > 0) {
      boss.invulnerabilityTimer -= dt;
      if (boss.invulnerabilityTimer <= 0) boss.isInvulnerable = false;
    }

    boss.stateTimer += dt;

    switch (boss.state) {
      case BossPigState.INTRO:
        if (boss.stateTimer > 1.2) {
          boss.state = BossPigState.PREPARE_CHARGE;
          boss.stateTimer = 0;
        }
        break;

      case BossPigState.PREPARE_CHARGE:
        boss.isFacingLeft = p.x < boss.x;
        if (rnd() < 0.4) {
          this.particles.push(new Particle(
            boss.isFacingLeft ? boss.x + boss.width : boss.x, boss.y + boss.height - 6,
            boss.isFacingLeft ? 50 : -50, -20, '#DDDDDD', 0.3, 5,
          ));
        }
        if (boss.stateTimer > 1.1) {
          boss.state = BossPigState.CHARGING;
          boss.stateTimer = 0;
          boss.vx = boss.isFacingLeft ? -320 : 320;
          this.audio.playBump();
        }
        break;

      case BossPigState.CHARGING:
        boss.x += boss.vx * dt;
        if (boss.vx < 0 && boss.x <= arenaLeft) {
          boss.x = arenaLeft;
          boss.vx = 0;
          this.audio.playBump();
          this.pigAfterCharge(boss);
        } else if (boss.vx > 0 && boss.x + boss.width >= arenaRight) {
          boss.x = arenaRight - boss.width;
          boss.vx = 0;
          this.audio.playBump();
          this.pigAfterCharge(boss);
        }
        break;

      case 'TELL':
        if (rnd() < 0.45) this.particles.push(new Particle(boss.x + rnd() * boss.width, boss.y + 10, rnd() * 60 - 30, -50, '#FFF59D', 0.4, 4));
        if (boss.stateTimer > 0.45) { boss.state = BossPigState.STUNNED; boss.stateTimer = 0; this.spawnStunnedStars(boss.x + boss.width / 2, boss.y - 12); }
        break;

      case BossPigState.STUNNED:
        if (boss.stateTimer > 2.0) {
          boss.state = BossPigState.RAGE_JUMP;
          boss.stateTimer = 0;
          boss.vy = -550;
          boss.vx = boss.x < 91 * TILE_SIZE ? 180 : -180;
        }
        break;

      case BossPigState.RAGE_JUMP:
        boss.vy += 1500 * dt;
        boss.y += boss.vy * dt;
        boss.x += boss.vx * dt;
        if (boss.y >= GROUND_Y - boss.height) {
          boss.y = GROUND_Y - boss.height;
          boss.vy = 0;
          boss.vx = 0;
          boss.state = BossPigState.SHOOTING;
          boss.stateTimer = 0;
          boss.shotsFired = 0;
          this.audio.playBump();
        }
        break;

      case BossPigState.SHOOTING:
        boss.isFacingLeft = p.x < boss.x;
        if (boss.shotsFired === 0 && boss.stateTimer >= 0.4) {
          boss.shotsFired = 1;
          this.fireBossProjectile(boss, -230, -240);
        }
        if (boss.shotsFired === 1 && boss.stateTimer >= 0.85) {
          boss.shotsFired = 2;
          this.fireBossProjectile(boss, -310, -320);
        }
        if (boss.stateTimer > 1.8) {
          boss.state = BossPigState.PREPARE_CHARGE;
          boss.stateTimer = 0;
        }
        break;

      case BossPigState.DEFEATED:
        boss.shrinkScale = Math.max(0, boss.shrinkScale - dt * 0.7);
        boss.rotationDegrees += dt * 720;
        break;

      default:
        break;
    }

    // Écrasement de la tête / contact
    if (boss.state !== BossPigState.DEFEATED && overlaps(pBounds, boss.bounds())) {
      const playerFoot = p.y + p.height;
      const isHeadStomp = p.vy > 0 && (playerFoot - boss.y) < 28;

      if (boss.state === BossPigState.STUNNED && isHeadStomp && !boss.isInvulnerable) {
        boss.health--;
        boss.isInvulnerable = true;
        boss.invulnerabilityTimer = 1.0;
        p.vy = -750;
        this.audio.playBossHit();
        this.score += 500;
        this.floatingTexts.push(new FloatingText(boss.x + 10, boss.y - 20, '-1 BOSS HIT! 💥', '#FF5252'));

        if (boss.health <= 0) {
          boss.state = BossPigState.DEFEATED;
          boss.stateTimer = 0;
          this.score += 2000;
          this.audio.playBossDefeated();
          this.floatingTexts.push(new FloatingText(boss.x, boss.y - 40, 'BOSS VAINCU ! +2000 👑', '#FFD700'));

          // Ouvre la barrière de l'arène
          this.level.blocks = this.level.blocks.filter((b) => b.type !== BlockType.ARENA_BARRIER);

          // Explosion en 15 cochons roses à ramasser
          for (let i = 0; i < 15; i++) {
            const angle = (i / 15) * 2 * Math.PI;
            const speed = 120 + (i % 3) * 50;
            const vx = Math.cos(angle) * speed;
            const vy = Math.sin(angle) * speed - 100;
            this.level.coins.push(new CoinItem({
              id: 900 + i,
              x: boss.x + boss.width / 2 + vx * 0.45,
              y: Math.min(boss.y + boss.height / 2 + vy * 0.45, GROUND_Y - 30),
            }));
          }
        } else {
          boss.state = BossPigState.RAGE_JUMP;
          boss.stateTimer = 0;
          boss.vy = -600;
          boss.vx = boss.x < 91 * TILE_SIZE ? 200 : -200;
        }
      } else if (p.invincibilityTimer <= 0 && !p.isDead) {
        this.takeHeartDamage();
      }
    }
  }

  // ---------------------------------------------------------------- boss à thème (un par monde)
  bossShot(x, y, vx, vy, kind, extra = {}) {
    this.bossProjectiles.push(new BossProjectile({
      id: this.projectileIdCounter++, x, y, vx, vy, kind, radius: extra.radius ?? 11, ground: extra.ground ?? false,
    }));
  }

  bossStars(boss) {
    if (Math.random() < 0.3) this.spawnStunnedStars(boss.x + boss.width / 2, boss.y - 12);
  }

  bossHit(boss) {
    const p = this.player;
    boss.health--;
    boss.isInvulnerable = true;
    boss.invulnerabilityTimer = 1.0;
    p.vy = -750;
    this.audio.playBossHit();
    this.score += 500;
    this.floatingTexts.push(new FloatingText(boss.x + 10, boss.y - 20, '-1 BOSS HIT! 💥', '#FF5252'));

    if (boss.health <= 0) {
      boss.state = BossPigState.DEFEATED;
      boss.stateTimer = 0;
      boss.vulnerable = false;
      boss.beam = null; boss.cray = null;
      boss.alpha = 1;
      boss.curH = boss.fullH;
      boss.height = boss.fullH;
      boss.y = Math.min(boss.y, GROUND_Y - boss.fullH);
      this.score += 2000;
      this.audio.playBossDefeated();
      this.floatingTexts.push(new FloatingText(boss.x, boss.y - 40, 'BOSS VAINCU ! +2000 👑', '#FFD700'));
      this.level.blocks = this.level.blocks.filter((b) => b.type !== BlockType.ARENA_BARRIER);
      this.bossProjectiles.length = 0;
      for (let i = 0; i < 15; i++) {
        const angle = (i / 15) * 2 * Math.PI;
        const speed = 120 + (i % 3) * 50;
        const vx = Math.cos(angle) * speed;
        const vy = Math.sin(angle) * speed - 100;
        this.level.coins.push(new CoinItem({
          id: 900 + i,
          x: boss.x + boss.width / 2 + vx * 0.45,
          y: Math.min(boss.y + boss.height / 2 + vy * 0.45, GROUND_Y - 30),
        }));
      }
      return;
    }
    // réaction propre à chaque boss
    const set = (st) => { boss.state = st; boss.stateTimer = 0; boss.fl = 0; };
    switch (boss.kind) {
      case 'bat': case 'dragon': set('ASCEND'); break;
      case 'lamp': boss.height = boss.fullH; boss.y = GROUND_Y - boss.fullH; set('WALK'); break;
      case 'cat':
        boss.vy = -600; boss.vx = boss.x + boss.width / 2 < (this.level.arena.left + this.level.arena.right) / 2 ? 220 : -220;
        boss.afterLand = 'HAIR'; set('LEAP'); break;
      case 'shark': boss.atk = 0; set('SINK'); break;
      case 'alien': boss.beams = 0; boss.wt = null; set('VANISH'); break;
      case 'vampire': case 'gamemaster': set('VANISH'); break;
      case 'sandman': case 'cowship': set('ASCEND'); break;
      case 'masseuse': case 'surgeon': case 'clown': case 'pdg': set('WALK'); break;
      default: break;
    }
  }

  /** Tirage du nombre d'attaques avant la prochaine fenêtre vulnérable : 1 (20 %), 2 (50 %), 3 (30 %), jamais deux séries de 3 de suite. */
  /** Phase 2 du Concepteur : dès qu'il lui reste 4 points de vie ou moins (pas en mode enfant). Elle peut s'arrêter si l'absorption le fait remonter. */
  /** Durée du repos du Concepteur : 1,6 s en phase 1, 1,1 s en phase 2 (2 s en mode enfant). */
  concRestDur(boss) { if (this.kid) return 2.0; return this.concP2(boss) ? this.concRestP2 : this.concRestP1; }
  concP2(boss) { return !this.kid && !!this.concPhase2 && !!boss.concepteur && boss.health <= 4; }

  drawAttacks(boss) {
    if (this.concP2(boss)) return Math.random() < 0.3 ? 2 : 3; // phase 2 : au moins deux attaques d'affilée
    const r = Math.random();
    if (boss.lastNeed === 3) return r < 20 / 70 ? 1 : 2;
    return r < 0.2 ? 1 : r < 0.7 ? 2 : 3;
  }

  /** À appeler à la fin d'une attaque : true = enchaîner une autre attaque, false = ouvrir la fenêtre (après un signal). */
  moreAttacks(boss) {
    boss.done = (boss.done || 0) + 1;
    if (!boss.need) boss.need = this.drawAttacks(boss);
    if (boss.done < boss.need) return true;
    boss.lastNeed = boss.need; boss.need = 0; boss.done = 0;
    return false;
  }

  updateKindBoss(boss, dt) {
    const p = this.player;
    const arena = this.level.arena;
    const AL = arena.left; const AR = arena.right;
    const mid = (AL + AR) / 2; const half = (AR - AL) / 2;
    const pcx = p.x + p.width / 2;

    if (boss.state === BossPigState.DEFEATED) {
      boss.shrinkScale = Math.max(0, boss.shrinkScale - dt * 0.7);
      boss.rotationDegrees += dt * 720;
      return;
    }
    if (boss.state === BossPigState.INTRO && p.x < AL - 380) { boss.stateTimer = 0; return; }
    if (boss.invulnerabilityTimer > 0) {
      boss.invulnerabilityTimer -= dt;
      if (boss.invulnerabilityTimer <= 0) boss.isInvulnerable = false;
    }
    boss.stateTimer += dt;
    const t = boss.stateTimer;
    const w = boss.width;
    const go = (st) => { boss.state = st; boss.stateTimer = 0; boss.fl = 0; };
    const face = () => { boss.isFacingLeft = pcx < boss.x + w / 2; };
    const cx = () => boss.x + w / 2;
    boss.vulnerable = false;
    boss.phase += dt;

    if (boss.state === 'TELL') { // signal discret : le boss clignote une demi-seconde avant de se laisser toucher
      boss.vulnerable = false;
      if (boss.alpha !== undefined) boss.alpha = 1;
      if (t < 0.04) this.audio.playPowerUp?.();
      if (Math.random() < 0.45) this.particles.push(new Particle(cx() + (Math.random() * w - w / 2), boss.y + boss.height * 0.3, Math.random() * 60 - 30, -50, '#FFF59D', 0.4, 4));
      if (t > 0.45) go(boss.afterTell || 'DIZZY');
    } else switch (boss.kind) {
      // ---- Comte Chauve-souris : plane, tire des ondes, pique sur le joueur puis s'écrase au sol
      case 'bat': {
        switch (boss.state) {
          case 'INTRO':
            boss.y = -100 + Math.min(1, t / 1.2) * 210; face();
            if (t >= 1.2) go('HOVER');
            break;
          case 'HOVER': {
            const tx = mid - w / 2 + Math.sin(boss.phase * 1.5) * half * 0.55;
            boss.x += (tx - boss.x) * Math.min(1, dt * 4);
            boss.y = 110 + Math.sin(t * 4) * 12; face();
            if (t > 1.0 && boss.fl < 1) { boss.fl = 1; this.bossShot(cx(), boss.y + 40, clamp((pcx - cx()) * 0.8, -240, 240), -60, 'wave'); this.audio.playBump(); }
            if (t > 1.7 && boss.fl < 2) { boss.fl = 2; this.bossShot(cx(), boss.y + 40, clamp((pcx - cx()) * 0.8, -240, 240), -60, 'wave'); this.audio.playBump(); }
            if (t > 2.4) go('TELEGRAPH');
            break;
          }
          case 'TELEGRAPH':
            boss.x += Math.sin(t * 70) * 1.6; face();
            if (Math.random() < 0.3) this.particles.push(new Particle(cx() + (Math.random() * 40 - 20), boss.y + 10, Math.random() * 60 - 30, -40, '#FF1744', 0.35, 3));
            if (t > 0.9) { boss.targetX = clamp(pcx - w / 2, AL, AR - w); go('DIVE'); this.audio.playFlameWhoosh(); }
            break;
          case 'DIVE': {
            const dx = boss.targetX - boss.x; const dy = (GROUND_Y - boss.height) - boss.y;
            const dist = Math.hypot(dx, dy); const step = 560 * dt;
            if (dist <= step) {
              boss.x = boss.targetX; boss.y = GROUND_Y - boss.height;
              this.audio.playBump();
              if (this.moreAttacks(boss)) { go('ASCEND'); } // passage rasant : il repart aussitôt
              else { this.spawnStunnedStars(cx(), boss.y - 12); boss.afterTell = 'LANDED'; go('TELL'); }
            } else { boss.x += (dx / dist) * step; boss.y += (dy / dist) * step; }
            break;
          }
          case 'LANDED':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.0) go('ASCEND');
            break;
          case 'ASCEND':
            boss.y -= 330 * dt; boss.x += (mid - w / 2 - boss.x) * Math.min(1, dt * 2);
            if (boss.y <= 110) go('HOVER');
            break;
          default: break;
        }
        break;
      }
      // ---- Candélabre géant : marche, lâche des ampoules, puis se penche (tête à portée)
      case 'lamp': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('WALK'); break;
          case 'WALK': {
            const dir = pcx < cx() ? -1 : 1;
            boss.x = clamp(boss.x + dir * 72 * dt, AL, AR - w); boss.isFacingLeft = dir < 0;
            if (t > (boss.done > 0 ? 1.3 : 2.4)) go('BULBS');
            break;
          }
          case 'BULBS': {
            face();
            const sx = cx() + (boss.isFacingLeft ? -34 : 34);
            for (const [k, at] of [[1, 0.3], [2, 0.75], [3, 1.2]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                this.bossShot(sx, boss.y + 24, clamp((pcx - sx) * 0.8 + (k - 2) * 60, -230, 230), -90, 'bulb', { radius: 10 });
                this.audio.playBump();
              }
            }
            if (t > 1.7) { if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'BOW'; go('TELL'); } }
            break;
          }
          case 'BOW':
            boss.height = 90; boss.y = GROUND_Y - 90; boss.vulnerable = true; face();
            if (Math.random() < 0.25) this.particles.push(new Particle(cx() + (Math.random() * 50 - 25), boss.y + 6, Math.random() * 140 - 70, -120, '#FFE14D', 0.35, 3));
            if (t > 2.0) { boss.height = boss.fullH; boss.y = GROUND_Y - boss.fullH; go('WALK'); }
            break;
          default: break;
        }
        break;
      }
      // ---- Chat géant : s'accroupit, bondit sur le joueur, s'assomme, crache des boules de poils
      case 'cat': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('PREP'); break;
          case 'PREP':
            face();
            if (t > 0.8) {
              boss.vy = -700; boss.vx = clamp((pcx - cx()) / 0.95, -380, 380);
              boss.afterLand = 'STUN'; go('LEAP'); this.audio.playBump();
            }
            break;
          case 'LEAP':
            boss.vy += 1500 * dt; boss.y += boss.vy * dt; boss.x += boss.vx * dt;
            if (boss.x < AL) { boss.x = AL; boss.vx = 0; }
            if (boss.x + w > AR) { boss.x = AR - w; boss.vx = 0; }
            if (boss.vy > 0 && boss.y >= GROUND_Y - boss.height) {
              boss.y = GROUND_Y - boss.height; boss.vy = 0; boss.vx = 0;
              this.audio.playBump();
              if (boss.afterLand === 'STUN') {
                if (this.moreAttacks(boss)) go('HAIR'); // second bond / boules de poils avant de s'assommer
                else { this.spawnStunnedStars(cx(), boss.y - 12); boss.afterTell = 'STUN'; go('TELL'); }
              } else go(boss.afterLand || 'STUN');
            }
            break;
          case 'STUN':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.0) go('HAIR');
            break;
          case 'HAIR':
            face();
            if (t >= 0.4 && boss.fl < 1) { boss.fl = 1; this.bossShot(cx(), boss.y + 30, (boss.isFacingLeft ? -1 : 1) * 230, -240, 'hair'); }
            if (t >= 0.9 && boss.fl < 2) { boss.fl = 2; this.bossShot(cx(), boss.y + 30, (boss.isFacingLeft ? -1 : 1) * 310, -320, 'hair'); }
            if (t > 1.7) go('PREP');
            break;
          default: break;
        }
        break;
      }
      // ---- Requin-roi : aileron sous le sable, jaillit sous le joueur, vulnérable la gueule ouverte
      case 'shark': {
        const full = boss.fullH;
        const setH = (hh) => { boss.curH = hh; boss.height = Math.max(1, hh); boss.y = GROUND_Y - hh; };
        // joueur planqué sur le mur ou en hauteur : le requin crache des boules de sable
        const camping = pcx > AR - 30 || (p.y + p.height) < GROUND_Y - 2.6 * TILE_SIZE;
        boss.camp = camping ? (boss.camp || 0) + dt : Math.max(0, (boss.camp || 0) - dt * 2);
        if (boss.camp > 1.6 && boss.state !== 'INTRO' && boss.state !== 'UP' && boss.state !== 'BURST') {
          boss.camp = 0.6;
          const sx = clamp(boss.fx, AL, AR); const sy = GROUND_Y - 40;
          const ddx = pcx - sx; const ddy = (p.y + p.height / 2) - sy; const dd = Math.hypot(ddx, ddy) || 1;
          this.bossShot(sx, sy, (ddx / dd) * 330, (ddy / dd) * 330, 'ball', { radius: 12, ground: true });
          this.audio.playSplash();
        }
        switch (boss.state) {
          case 'INTRO': setH(0); boss.fx = mid; boss.wt = null; if (t >= 1.0) go('SWIM'); break;
          case 'SWIM': {
            setH(0);
            // il ne cesse de bouger : il choisit un point de l'arène (parfois près du joueur, souvent ailleurs)
            if (boss.wt == null) {
              boss.wt = this.grnd() < 0.4
                ? clamp(pcx + (this.grnd() * 240 - 120), AL + 30, AR - 30)
                : AL + 30 + this.grnd() * (AR - AL - 60);
            }
            const spd = 250 + (boss.maxHealth - boss.health) * 45;
            const dxw = boss.wt - boss.fx;
            boss.fx = clamp(boss.fx + Math.sign(dxw || 1) * Math.min(Math.abs(dxw), spd * dt), AL + 30, AR - 30);
            if (Math.random() < 0.6) this.particles.push(new Particle(boss.fx + (Math.random() * 30 - 15), GROUND_Y - 2, Math.random() * 60 - 30, -70 - Math.random() * 40, '#E8CF8A', 0.35, 4));
            if ((Math.abs(dxw) < 8 && t > 0.9) || t > 2.4) go('WARN');
            break;
          }
          case 'WARN': {
            // le sable tremble : une demi-seconde pour s'écarter ou sauter
            setH(0);
            if (Math.random() < 0.9) this.particles.push(new Particle(boss.fx + (Math.random() * 60 - 30), GROUND_Y - 2, Math.random() * 80 - 40, -110 - Math.random() * 50, '#E8CF8A', 0.4, 5));
            if (t >= 0.5) {
              this.audio.playSplash();
              for (let i = 0; i < 14; i++) this.particles.push(new Particle(boss.fx + (Math.random() * 50 - 25), GROUND_Y - 4, Math.random() * 280 - 140, -160 - Math.random() * 220, '#E8CF8A', 0.6, 6));
              go('BURST');
            }
            break;
          }
          case 'BURST':
            boss.x = boss.fx - w / 2; setH(Math.min(full, (t / 0.25) * full)); face();
            if (t >= 0.25) go('UP');
            break;
          case 'UP':
            setH(full); face();
            if (!boss.need) boss.need = this.drawAttacks(boss);
            if ((boss.atk || 0) < boss.need) {
              // attaque : il claque des mâchoires, dangereux, pas touchable
              boss.vulnerable = false;
              boss.fx = clamp(boss.fx + (Math.sign(pcx - boss.fx) || 1) * 110 * dt, AL + 30, AR - 30);
              boss.x = boss.fx - w / 2;
              if (t > 1.2) { boss.atk = (boss.atk || 0) + 1; go('SINK'); }
            } else {
              // 3e sortie : la gueule grande ouverte, il se laisse toucher
              boss.vulnerable = true; boss.x = boss.fx - w / 2; this.bossStars(boss);
              if (t > 2.0) { boss.atk = 0; boss.lastNeed = boss.need; boss.need = 0; go('SINK'); }
            }
            break;
          case 'SINK':
            setH(Math.max(0, full * (1 - t / 0.35)));
            if (t >= 0.35) { setH(0); go('COOL'); }
            break;
          case 'COOL': setH(0); boss.wt = null; if (t > 0.9) go('SWIM'); break;
          default: break;
        }
        break;
      }
      // ---- Cyclope galactique : se téléporte, charge son œil, balaie le sol d'un rayon, s'étourdit
      case 'alien': {
        switch (boss.state) {
          case 'INTRO': face(); boss.alpha = 1; boss.beams = 0; boss.wt = null; if (t >= 1.2) go('ROAM'); break;
          case 'ROAM': {
            // il file d'un mur à l'autre, sans jamais s'arrêter longtemps
            boss.alpha = 1;
            if (boss.wt == null) {
              const far = (boss.x + w / 2 < mid) ? 1 : -1; // va plutôt vers l'autre côté de l'arène
              const lo = far > 0 ? mid : AL + 10; const hi = far > 0 ? AR - w - 10 : mid - w;
              boss.wt = lo + this.grnd() * Math.max(10, hi - lo);
            }
            const spdA = 190 + (boss.maxHealth - boss.health) * 40;
            const dxa = boss.wt - boss.x;
            boss.x += Math.sign(dxa || 1) * Math.min(Math.abs(dxa), spdA * dt);
            boss.isFacingLeft = dxa < 0;
            if (Math.abs(dxa) < 6 || t > 3.0) { boss.wt = null; go('AIM'); }
            break;
          }
          case 'VANISH':
            boss.alpha = Math.max(0, 1 - t / 0.4);
            if (t >= 0.4) {
              let nx = mid - w / 2;
              for (let k = 0; k < 8; k++) {
                const cand = AL + this.grnd() * (AR - AL - w);
                if (Math.abs(cand + w / 2 - pcx) > 170) { nx = cand; break; }
              }
              boss.x = nx; boss.y = GROUND_Y - boss.height;
              this.audio.playWarp();
              go('APPEAR');
            }
            break;
          case 'APPEAR': boss.alpha = Math.min(1, t / 0.4); face(); if (t >= 0.4) { boss.wt = null; go('ROAM'); } break;
          case 'AIM': {
            boss.alpha = 1;
            if (!boss.ray || boss.ray.state !== 'AIM') {
              // joueur immobile : visé ; joueur en mouvement : angle vraiment aléatoire (aucune anticipation)
              const ex = cx(); const ey = boss.y + 42;
              let ang;
              if (Math.abs(p.vx) < 15) ang = Math.atan2((p.y + p.height / 2) - ey, pcx - ex);
              else { const side = this.grnd() < 0.5 ? -1 : 1; const a = (-0.6 + this.grnd() * 1.0); ang = side > 0 ? a : Math.PI - a; }
              boss.ray = { state: 'AIM', ex, ey, ang, on: false };
              boss.isFacingLeft = Math.cos(ang) < 0;
            }
            if (t > 0.9) { boss.ray.state = 'BEAM'; boss.ray.on = true; this.audio.playFlameWhoosh(); go('BEAM'); }
            break;
          }
          case 'BEAM': {
            boss.alpha = 1;
            const r = boss.ray;
            if (r && !p.isDead && p.invincibilityTimer <= 0) {
              const pb = p.bounds();
              for (let d = 20; d < 760; d += 12) {
                const x = r.ex + Math.cos(r.ang) * d; const y = r.ey + Math.sin(r.ang) * d;
                if (x > pb.left - 8 && x < pb.right + 8 && y > pb.top - 8 && y < pb.bottom + 8) { this.takeHeartDamage(); break; }
              }
            }
            if (t > 1.0) { boss.ray = null; boss.beams = (boss.beams || 0) + 1; boss.wt = null; if (!boss.need) boss.need = this.drawAttacks(boss); if (boss.beams >= boss.need) { boss.beams = 0; boss.lastNeed = boss.need; boss.need = 0; boss.afterTell = 'DIZZY'; go('TELL'); } else go('ROAM'); }
            break;
          }
          case 'DIZZY':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.0) { boss.wt = null; go('ROAM'); }
            break;
          default: break;
        }
        break;
      }
      // ---- Marchand de sable : sur son nuage, lance du sable, bâille, puis s'endort au sol
      case 'sandman': {
        switch (boss.state) {
          case 'INTRO':
            boss.y = -100 + Math.min(1, t / 1.2) * 210; face();
            if (t >= 1.2) go('HOVER');
            break;
          case 'HOVER': {
            const tx = mid - w / 2 + Math.sin(boss.phase * 1.2) * half * 0.55;
            boss.x += (tx - boss.x) * Math.min(1, dt * 3);
            boss.y = 110 + Math.sin(t * 3) * 10; face();
            for (const [k, at] of [[1, 0.7], [2, 1.4], [3, 2.1]]) {
              if (t > at && boss.fl < k) { boss.fl = k; this.bossShot(cx(), boss.y + 45, clamp((pcx - cx()) * 0.75 + (k - 2) * 50, -250, 250), -150, 'sand', { radius: 11 }); this.audio.playBump(); }
            }
            if (t > 3.0) { if (this.moreAttacks(boss)) go('HOVER'); else go('YAWN'); }
            break;
          }
          case 'YAWN':
            boss.x += Math.sin(t * 30) * 1.2; face();
            if (Math.random() < 0.35) this.particles.push(new Particle(cx() + (Math.random() * 40 - 20), boss.y + 8, Math.random() * 40 - 20, -50, '#E1BEE7', 0.8, 4));
            if (t > 0.9) go('SINK');
            break;
          case 'SINK':
            boss.y += 260 * dt;
            if (boss.y >= 190) { boss.y = 190; this.audio.playBump(); go('DOZE'); }
            break;
          case 'DOZE':
            // il reste en suspension, à mi-hauteur : « saute-moi dessus »
            boss.y = 190 + Math.sin(t * 3) * 6;
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.6) go('ASCEND');
            break;
          case 'ASCEND':
            boss.y -= 320 * dt; boss.x += (mid - w / 2 - boss.x) * Math.min(1, dt * 2);
            if (boss.y <= 110) go('HOVER');
            break;
          default: break;
        }
        break;
      }
      // ---- Vampire : disparaît en nuée de chauves-souris, réapparaît au bord le plus éloigné, lance deux salves en éventail, puis a le tournis
      case 'vampire': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('VANISH'); break;
          case 'VANISH':
            boss.alpha = Math.max(0, 1 - t / 0.4);
            if (t >= 0.4) {
              boss.x = pcx < mid ? AR - w - 12 : AL + 12; // toujours au bord le plus éloigné du joueur
              boss.y = GROUND_Y - boss.height;
              this.audio.playWarp();
              go('APPEAR');
            }
            break;
          case 'APPEAR': boss.alpha = Math.min(1, t / 0.4); face(); if (t >= 0.4) go('CAST'); break;
          case 'CAST':
            boss.alpha = 1; face();
            for (const [k, at] of [[1, 0.5], [2, 1.7]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                const dirv = boss.isFacingLeft ? -1 : 1;
                // éventail de cinq chauves-souris qui retombent à des distances différentes (de près à loin)
                for (let i = 0; i < 5; i++) {
                  const d = 90 + (k === 1 ? i : 4 - i) * 80;
                  this.bossShot(cx() + dirv * 26, boss.y + 30, dirv * (d / 0.8), -320, 'minibat', { radius: 10 });
                }
                this.audio.playBump();
              }
            }
            if (t > 2.6) { if (this.moreAttacks(boss)) go('VANISH'); else { boss.afterTell = 'DIZZY'; go('TELL'); } }
            break;
          case 'DIZZY':
            boss.alpha = 1; boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.9) go('VANISH');
            break;
          default: break;
        }
        break;
      }
      // ---- Cheffe masseuse : marche vers toi, lance des bouteilles d'huile, glisse sur sa propre huile et tombe
      case 'masseuse': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('WALK'); break;
          case 'WALK': {
            const dir = pcx < cx() ? -1 : 1;
            boss.x = clamp(boss.x + dir * 120 * dt, AL, AR - w); boss.isFacingLeft = dir < 0;
            if (t > (boss.done > 0 ? 0.9 : 1.6)) go('THROW');
            break;
          }
          case 'THROW': {
            face();
            const dirv = boss.isFacingLeft ? -1 : 1;
            for (const [k, at] of [[1, 0.4], [2, 0.9], [3, 1.4]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                this.bossShot(cx() + dirv * 30, boss.y + 30, dirv * (170 + k * 45), -250 + k * 55, 'bottle', { radius: 10 });
                this.audio.playBump();
              }
            }
            if (t > 1.9) { if (this.moreAttacks(boss)) { go('WALK'); } else { boss.slideDir = boss.isFacingLeft ? -1 : 1; go('SLIDE'); } }
            break;
          }
          case 'SLIDE': {
            // elle glisse sur l'huile qu'elle vient de renverser, jusqu'au mur
            boss.x += boss.slideDir * 330 * dt;
            if (Math.random() < 0.5) this.particles.push(new Particle(boss.x + w / 2, GROUND_Y - 4, Math.random() * 40 - 20, -30, '#FFD54F', 0.4, 4));
            if (boss.x <= AL) { boss.x = AL; go('FALL'); this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12); }
            else if (boss.x + w >= AR) { boss.x = AR - w; go('FALL'); this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12); }
            else if (t > 2.4) go('FALL');
            break;
          }
          case 'FALL':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.9) go('WALK');
            break;
          default: break;
        }
        break;
      }
      // ---- Chirurgien fou : lance des scalpels, prépare sa charge (masque qui clignote), fonce dans le mur et s'assomme
      case 'surgeon': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('WALK'); break;
          case 'WALK': {
            const dir = pcx < cx() ? -1 : 1;
            boss.x = clamp(boss.x + dir * 125 * dt, AL, AR - w); boss.isFacingLeft = dir < 0;
            if (t > (boss.done > 0 ? 0.8 : 1.4)) go('THROW');
            break;
          }
          case 'THROW': {
            face();
            const dirv = boss.isFacingLeft ? -1 : 1;
            for (const [k, at] of [[1, 0.4], [2, 0.85], [3, 1.3]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                this.bossShot(cx() + dirv * 30, boss.y + 34, dirv * (200 + k * 40), -200 + k * 40, 'scalpel', { radius: 9 });
                this.audio.playBump();
              }
            }
            if (t > 1.8) { if (this.moreAttacks(boss)) { go('WALK'); } else { go('WINDUP'); } }
            break;
          }
          case 'WINDUP':
            face(); boss.x += Math.sin(t * 50) * 1.4;
            if (t > 0.9) { boss.dashDir = boss.isFacingLeft ? -1 : 1; go('DASH'); this.audio.playFlameWhoosh(); }
            break;
          case 'DASH': {
            boss.x += boss.dashDir * 420 * dt;
            const hitWall = boss.x <= AL || boss.x + w >= AR;
            boss.x = clamp(boss.x, AL, AR - w);
            if (hitWall || t > 2.5) { this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12); go('CRASH'); }
            break;
          }
          case 'CRASH':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.9) go('WALK');
            break;
          default: break;
        }
        break;
      }
      // ---- Roi des balles (clown) : jongle avec des balles, saute à pieds joints, s'étourdit à l'atterrissage
      case 'clown': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('WALK'); break;
          case 'WALK': {
            const dir = pcx < cx() ? -1 : 1;
            boss.x = clamp(boss.x + dir * 115 * dt, AL, AR - w); boss.isFacingLeft = dir < 0;
            if (t > (boss.done > 0 ? 0.7 : 1.3)) go('JUGGLE');
            break;
          }
          case 'JUGGLE': {
            face();
            const dirv = boss.isFacingLeft ? -1 : 1;
            for (const [k, at] of [[1, 0.4], [2, 0.8], [3, 1.2], [4, 1.6]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                this.bossShot(cx() + dirv * 20, boss.y + 10, dirv * (120 + k * 45), -330 + (k % 2) * 80, 'ball', { radius: 12, ground: true });
                this.audio.playBump();
              }
            }
            if (t > 2.2) { boss.vy = -820; boss.vx = clamp((pcx - cx()) / 1.0, -330, 330); go('JUMP'); this.audio.playWarp(); }
            break;
          }
          case 'JUMP':
            boss.vy += 1500 * dt; boss.y += boss.vy * dt; boss.x = clamp(boss.x + boss.vx * dt, AL, AR - w);
            if (boss.vy > 0 && boss.y >= GROUND_Y - boss.height) {
              boss.y = GROUND_Y - boss.height; boss.vy = 0; boss.vx = 0;
              this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12);
              this.bossShot(cx(), GROUND_Y - 12, -200, 0, 'wave', { radius: 11, ground: true });
              this.bossShot(cx(), GROUND_Y - 12, 200, 0, 'wave', { radius: 11, ground: true });
              if (this.moreAttacks(boss)) { go('WALK'); } else { boss.afterTell = 'DIZZY'; go('TELL'); }
            }
            break;
          case 'DIZZY':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.9) go('WALK');
            break;
          default: break;
        }
        break;
      }
      // ---- Maître du jeu : disparaît, réapparaît, lance trois cadenas, puis s'assoit pour réfléchir
      case 'gamemaster': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('VANISH'); break;
          case 'VANISH':
            boss.alpha = Math.max(0, 1 - t / 0.4);
            if (t >= 0.4) {
              let nx = mid - w / 2;
              for (let k = 0; k < 8; k++) {
                const cand = AL + this.grnd() * (AR - AL - w);
                if (Math.abs(cand + w / 2 - pcx) > 190) { nx = cand; break; }
              }
              boss.x = nx; boss.y = GROUND_Y - boss.height;
              this.audio.playWarp();
              go('APPEAR');
            }
            break;
          case 'APPEAR': boss.alpha = Math.min(1, t / 0.4); face(); if (t >= 0.4) go('CAST'); break;
          case 'CAST':
            boss.alpha = 1; face();
            for (const [k, at] of [[1, 0.4], [2, 0.85], [3, 1.3]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                const dirv = boss.isFacingLeft ? -1 : 1;
                this.bossShot(cx() + dirv * 26, boss.y + 30, dirv * (180 + k * 35), -240 + k * 70, 'padlock', { radius: 11 });
                this.audio.playBump();
              }
            }
            if (t > 1.9) { if (this.moreAttacks(boss)) { go('VANISH'); } else { boss.afterTell = 'DIZZY'; go('TELL'); } }
            break;
          case 'DIZZY':
            boss.alpha = 1; boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.7) go('VANISH');
            break;
          default: break;
        }
        break;
      }
      // ---- PDG géant (méga boss, 3 phases selon ses points de vie)
      case 'pdg': {
        if (boss.concepteur) { // Le Concepteur (Seb géant) : tics annoncés, puis il est vidé et vulnérable
          boss.phaseNo = 4;
          switch (boss.state) {
            case 'INTRO': case 'WALK': {
              face(); const dirw = pcx < cx() ? -1 : 1;
              const p2 = this.concP2(boss); const sp2 = (p2 ? 1.3 : 1) * (this.kid ? 1 : (this.concMob || 1));
              if (p2 && !boss.p2seen) { boss.p2seen = true; this.floatingTexts.push(new FloatingText(boss.x + w / 2 - 50, boss.y - 24, 'PHASE 2 !', '#FF1744')); this.audio.playFlameWhoosh(); for (let i = 0; i < 16; i++) this.particles.push(new Particle(cx(), boss.y + boss.height * 0.4, Math.random() * 260 - 130, -40 - Math.random() * 160, '#FF5252', 0.8, 6)); }
              boss.x = clamp(boss.x + dirw * 115 * sp2 * dt, AL, AR - w); boss.alpha = 1;
              if (boss.state === 'INTRO') { if (t >= 1.8) go('WALK'); break; }
              if (t > (boss.done > 0 ? 0.3 : 0.7) / sp2) {
                // La charge sur sa chaise est son attaque principale : environ une fois sur deux, jamais plus de deux de suite
                let tics = ['CHARGE', 'CHARGE', 'CHARGE', 'CHARGE', 'TP', 'BURST', 'THROW', 'GRAV'];
                tics = tics.filter((x) => (x === 'CHARGE' ? (boss.chargeRun || 0) < 2 : x !== boss.lastTic));
                boss.tic = tics[Math.floor(Math.random() * tics.length)]; boss.lastTic = boss.tic;
                boss.chargeRun = boss.tic === 'CHARGE' ? (boss.chargeRun || 0) + 1 : 0;
                boss.ticWord = { TP: 'TÉLÉPORTATION !', GRAV: 'GRAVITÉ ×2 !', BURST: 'RAFALE !', THROW: 'ORDINATEURS !', CHARGE: null }[boss.tic]; // la charge ne s'affiche pas : il dit un mot à voix haute
                go('TICWARN');
              }
              break;
            }
            case 'TICWARN': face(); boss.x += Math.sin(t * 60) * 1.4; if (t > (this.concP2(boss) ? 0.8 : 1.0)) { this.audio.playFlameWhoosh(); go('TIC_' + boss.tic); } break;
            case 'TIC_TP': {
              face(); boss.alpha = t < 0.3 ? 0.2 : 1;
              if (t >= 0.3 && !boss.fl) { boss.fl = 1; boss.x = clamp(pcx < mid ? AR - w - 20 : AL + 20, AL, AR - w); this.bossShot(cx(), GROUND_Y - 12, -230, 0, 'wave', { radius: 12, ground: true }); this.bossShot(cx(), GROUND_Y - 12, 230, 0, 'wave', { radius: 12, ground: true }); }
              if (t > 0.9) { boss.alpha = 1; boss.ticWord = null; if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'REST'; go('TELL'); } }
              break;
            }
            case 'TIC_GRAV':
              face(); if (!boss.fl) { boss.fl = 1; this.ticGravT = 2.2; }
              boss.x = clamp(boss.x + (pcx < cx() ? -1 : 1) * 130 * dt, AL, AR - w);
              if (t > 2.2) { boss.ticWord = null; if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'REST'; go('TELL'); } }
              break;
            case 'TIC_BURST': {
              face();
              if (t > 0.25 && !boss.fl) { boss.fl = 1; this.audio.playBump(); for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.1 + 0.8 * i / 8); const sgn = boss.isFacingLeft ? -1 : 1; this.bossShot(cx() + sgn * 40, boss.y + 50, Math.cos(a) * 240 * sgn * -1 * -1, Math.sin(a) * 240 - 40, 'plane', { radius: 10 }); } }
              if (t > 1.1) { boss.ticWord = null; if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'REST'; go('TELL'); } }
              break;
            }
            case 'TIC_CHARGE': { // il roule sur sa chaise droit sur le joueur, plus vite que n'importe quel autre boss
              if (!boss.fl) { boss.fl = 1; boss.dashDir = pcx < cx() ? -1 : 1; boss.isFacingLeft = boss.dashDir < 0; if (this.onBossWord) this.onBossWord(); }
              boss.x += boss.dashDir * 600 * dt;
              const wall = boss.x <= AL || boss.x + w >= AR;
              boss.x = clamp(boss.x, AL, AR - w);
              if (wall || t > 1.8) {
                this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12); boss.ticWord = null;
                if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'REST'; go('TELL'); }
              }
              break;
            }
            case 'TIC_THROW': { // il balance ordinateurs, tablettes et crayons
              face(); const dirv = boss.isFacingLeft ? -1 : 1;
              for (const [k, at] of [[1, 0.35], [2, 0.75], [3, 1.15], [4, 1.55]]) {
                if (t > at && boss.fl < k) {
                  boss.fl = k; this.audio.playBump();
                  this.bossShot(cx() + dirv * 60, boss.y + 50, dirv * (210 + k * 25), -260 + (k % 2) * 110, ['laptop', 'tablet', 'pen', 'laptop'][k - 1], { radius: 11 });
                }
              }
              if (t > 2.1) { boss.ticWord = null; if (this.moreAttacks(boss)) go('WALK'); else { boss.afterTell = 'REST'; go('TELL'); } }
              break;
            }
            case 'REST': boss.vulnerable = true; this.bossStars(boss); boss.ticWord = null; if (t > this.concRestDur(boss)) go('WALK'); break;
            default: break;
          }
          break;
        }
        const ph = boss.ia ? (boss.health > 2 ? 2 : 3) : (boss.health > 6 ? 1 : boss.health > 3 ? 2 : 3);
        boss.phaseNo = ph;
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.8) go('WALK'); break;
          case 'WALK': {
            const dir = pcx < cx() ? -1 : 1;
            boss.x = clamp(boss.x + dir * (75 + ph * 30) * dt, AL, AR - w); boss.isFacingLeft = dir < 0;
            if (t > (boss.done > 0 ? 0.5 : 1.1)) go(boss.tower ? (Math.random() < 0.5 ? 'THROW' : 'AIM') : ph === 1 ? 'THROW' : ph === 2 ? 'AIM' : 'WINDUP');
            break;
          }
          case 'THROW': { // la réunion : avions en papier et mugs de café
            face();
            const dirv = boss.isFacingLeft ? -1 : 1;
            for (const [k, at] of [[1, 0.4], [2, 0.8], [3, 1.2], [4, 1.6]]) {
              if (t > at && boss.fl < k) {
                boss.fl = k;
                this.bossShot(cx() + dirv * 50, boss.y + 60, dirv * (200 + k * 30), -240 + (k % 2) * 90, k % 2 ? 'plane' : 'mug', { radius: 10 });
                this.audio.playBump();
              }
            }
            if (t > 2.3) { if (this.moreAttacks(boss)) { go('WALK'); } else { boss.afterTell = 'REST'; go('TELL'); } }
            break;
          }
          case 'AIM': // la restructuration : pointeur laser (alerte), puis faisceau bas à enjamber
            face(); boss.x += Math.sin(t * 40) * 0.8;
            if (t > 0.9) { boss.beamDir = boss.isFacingLeft ? -1 : 1; this.audio.playFlameWhoosh(); go('BEAM'); }
            break;
          case 'BEAM': {
            const d = boss.beamDir; const ex = cx() + d * 40;
            boss.beam = { left: d < 0 ? AL - 60 : ex, right: d < 0 ? ex : AR + 60, top: GROUND_Y - 56, bottom: GROUND_Y - 34 };
            if (!p.isDead && p.invincibilityTimer <= 0 && overlaps(p.bounds(), boss.beam)) this.takeHeartDamage();
            if (t > 1.2) {
              boss.beam = null;
              if (this.moreAttacks(boss)) { this.spawnIntern(cx()); go('WALK'); } else { boss.afterTell = 'REST'; go('TELL'); }
            }
            break;
          }
          case 'WINDUP': // la fusion : il charge… 
            face(); boss.x += Math.sin(t * 50) * 1.6;
            if (t > 0.9) { boss.dashDir = boss.isFacingLeft ? -1 : 1; this.audio.playFlameWhoosh(); go('DASH'); }
            break;
          case 'DASH': {
            boss.x += boss.dashDir * 460 * dt;
            const hitWall = boss.x <= AL || boss.x + w >= AR;
            boss.x = clamp(boss.x, AL, AR - w);
            if (hitWall || t > 2.3) {
              this.audio.playBump();
              this.bossShot(cx(), GROUND_Y - 12, -230, 0, 'wave', { radius: 12, ground: true });
              this.bossShot(cx(), GROUND_Y - 12, 230, 0, 'wave', { radius: 12, ground: true });
              this.spawnStunnedStars(cx(), boss.y - 12);
              if (this.moreAttacks(boss)) { go('WALK'); } else { boss.afterTell = 'REST'; go('TELL'); }
            }
            break;
          }
          case 'REST': // essoufflé : c'est le moment de lui sauter dessus
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.8) go('WALK');
            break;
          default: break;
        }
        break;
      }
      // ---- Vache-soucoupe : survole, verrouille ta position, rayon tracteur, tombe en panne et se pose
      case 'cowship': {
        switch (boss.state) {
          case 'INTRO':
            boss.y = -100 + Math.min(1, t / 1.2) * 200; face();
            if (t >= 1.2) go('FLY');
            break;
          case 'FLY': {
            // mode enfant : comportement d'origine (altitude fixe, rayon vertical). Sinon : altitude et amplitude variables
            if (t <= dt * 1.5 || boss.hy === undefined) {
              const alts = [85, 120, 150]; let hy = alts[Math.floor(Math.random() * alts.length)];
              if (!this.kid && hy === boss.hy) hy = alts[(alts.indexOf(hy) + 1) % alts.length];
              boss.hy = this.kid ? 100 : hy;
            }
            const tx = mid - w / 2 + Math.sin(boss.phase * 1.4) * half * (this.kid ? 0.6 : 0.85);
            boss.x += (tx - boss.x) * Math.min(1, dt * 4);
            const ty = boss.hy + Math.sin(t * 3) * 10;
            if (this.kid) boss.y = ty; else boss.y += (ty - boss.y) * Math.min(1, dt * 5);
            face();
            if (t > (boss.done > 0 ? 0.9 : 1.6)) go('AIM');
            break;
          }
          case 'AIM': {
            if (t <= dt * 1.5) { // nouveau rayon : vertical (V), diagonal visé une seule fois (D) ou colonne qui balaie (S)
              boss.cray = null; boss.beam = null;
              const modes = this.kid ? ['V'] : ['V', 'D', 'S'].filter((m) => m !== boss.lastCm);
              boss.cm = modes[Math.floor(Math.random() * modes.length)];
              if (boss.cm === 'D') boss.dSide = pcx > mid ? -1 : 1; // il se place du côté du centre pour tirer en biais vers toi
              if (boss.cm === 'S') { // la colonne arrive du côté où tu as le moins de place, tu fuis du côté libre
                const flee = (pcx - AL) > (AR - pcx) ? -1 : 1; boss.sdir = flee;
                boss.sx = clamp(pcx - flee * 140, AL + 20, AR - 20);
              }
            }
            const cm = boss.cm || 'V';
            if (cm === 'V') {
              if (t < 0.5) boss.x += (clamp(pcx - w / 2, AL, AR - w) - boss.x) * Math.min(1, dt * 6);
              boss.aimX = cx();
              if (t > 1.1) { this.audio.playFlameWhoosh(); go('BEAM'); }
            } else if (cm === 'D') {
              if (t < 0.5) {
                boss.x += (clamp(pcx + boss.dSide * 230 - w / 2, AL, AR - w) - boss.x) * Math.min(1, dt * 6);
                boss.y += (125 - boss.y) * Math.min(1, dt * 5);
              }
              if (t >= 0.5 && !boss.cray) { // visée unique : si tu es immobile on te vise, sinon angle aléatoire vers le bas (comme le martien)
                const ex = cx(); const ey = boss.y + boss.height - 8;
                let ang = Math.atan2((p.y + p.height / 2) - ey, pcx - ex);
                if (Math.abs(p.vx) >= 15) ang += (this.grnd() - 0.5) * 0.9;
                ang = clamp(ang, 0.38, Math.PI - 0.38);
                boss.cray = { ex, ey, ang, on: false }; boss.isFacingLeft = Math.cos(ang) < 0;
              }
              if (t > 1.3) { boss.cray.on = true; this.audio.playFlameWhoosh(); go('BEAM'); }
            } else { // S
              boss.x += (boss.sx - w / 2 - boss.x) * Math.min(1, dt * 6);
              boss.y += (110 - boss.y) * Math.min(1, dt * 4);
              boss.aimX = boss.sx;
              if (t > 1.1) { this.audio.playFlameWhoosh(); go('BEAM'); }
            }
            break;
          }
          case 'BEAM': {
            const cm = boss.cm || 'V';
            if (cm === 'D' && boss.cray) {
              const r = boss.cray;
              if (!p.isDead && p.invincibilityTimer <= 0) {
                const pb = p.bounds();
                for (let d = 20; d < 760; d += 10) {
                  const x = r.ex + Math.cos(r.ang) * d; const y = r.ey + Math.sin(r.ang) * d;
                  if (y > GROUND_Y) break;
                  if (x > pb.left - 8 && x < pb.right + 8 && y > pb.top - 8 && y < pb.bottom + 8) { this.takeHeartDamage(); break; }
                }
              }
            } else {
              if (cm === 'S') { boss.sx = clamp(boss.sx + boss.sdir * 150 * dt, AL + 10, AR - 10); boss.x = boss.sx - w / 2; boss.aimX = boss.sx; }
              else boss.aimX = cx();
              boss.beam = { left: boss.aimX - 34, right: boss.aimX + 34, top: boss.y + boss.height - 6, bottom: GROUND_Y };
              if (!p.isDead && p.invincibilityTimer <= 0 && overlaps(p.bounds(), boss.beam)) this.takeHeartDamage();
            }
            if (t > (cm === 'S' ? 1.4 : 1.1)) { boss.beam = null; boss.cray = null; boss.lastCm = cm; if (this.moreAttacks(boss)) { go('FLY'); } else { boss.afterTell = 'SINK'; go('TELL'); } }
            break;
          }
          case 'SINK':
            boss.y += 280 * dt;
            if (boss.y >= GROUND_Y - boss.height) { boss.y = GROUND_Y - boss.height; this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12); go('LAND'); }
            break;
          case 'LAND':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 1.9) go('ASCEND');
            break;
          case 'ASCEND':
            boss.y -= 330 * dt; boss.x += (mid - w / 2 - boss.x) * Math.min(1, dt * 2);
            if (boss.y <= 100) go('FLY');
            break;
          default: break;
        }
        break;
      }
      // ---- Dragon de lave : vole en lâchant des boules de feu, pique, atterrit (vagues de flammes)
      case 'dragon': {
        switch (boss.state) {
          case 'INTRO':
            boss.x = mid - w / 2; boss.y = -130 + Math.min(1, t / 1.2) * 230; face();
            if (t >= 1.2) go('FLY');
            break;
          case 'FLY': {
            const tx = mid - w / 2 + Math.sin(boss.phase * 1.3) * half * 0.6;
            boss.x += (tx - boss.x) * Math.min(1, dt * 4);
            boss.y = 100 + Math.sin(t * 2.6) * 12; face();
            const k = Math.floor(t / 0.85) + 1;
            if (k > boss.fl && t < 2.5) { boss.fl = k; this.bossShot(cx(), boss.y + 60, clamp((pcx - cx()) * 0.5, -160, 160), 30, 'fire', { radius: 12 }); this.audio.playFlameWhoosh(); }
            if (t > 2.6) go('ROAR');
            break;
          }
          case 'ROAR':
            boss.x += Math.sin(t * 70) * 1.8; face();
            if (Math.random() < 0.5) this.particles.push(new Particle(cx() + (boss.isFacingLeft ? -60 : 60), boss.y + 40, (boss.isFacingLeft ? -1 : 1) * 80, -30, '#FF9100', 0.4, 5));
            if (t > 0.8) { boss.targetX = clamp(pcx - w / 2 + (Math.random() * 150 - 75), AL, AR - w); go('SWOOP'); this.audio.playRageSound(); }
            break;
          case 'SWOOP': {
            const dx = boss.targetX - boss.x; const dy = (GROUND_Y - boss.height) - boss.y;
            const dist = Math.hypot(dx, dy); const step = 600 * dt;
            if (dist <= step) {
              boss.x = boss.targetX; boss.y = GROUND_Y - boss.height;
              this.audio.playBump(); this.audio.playFlameWhoosh();
              this.bossShot(boss.x, GROUND_Y - 14, -260, 0, 'flame', { ground: true, radius: 13 });
              this.bossShot(boss.x + w, GROUND_Y - 14, 260, 0, 'flame', { ground: true, radius: 13 });
              if (boss.health <= 1) this.spawnDrakeling?.(cx());
              if (this.moreAttacks(boss)) { go('ASCEND'); } // plongeon + vague de flammes, sans s'étourdir
              else { this.spawnStunnedStars(cx(), boss.y - 12); boss.afterTell = 'LAND'; go('TELL'); }
            } else { boss.x += (dx / dist) * step; boss.y += (dy / dist) * step; }
            break;
          }
          case 'LAND':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.0) go('ASCEND');
            break;
          case 'ASCEND':
            boss.y -= 340 * dt; boss.x += (mid - w / 2 - boss.x) * Math.min(1, dt * 2);
            if (boss.y <= 100) go('FLY');
            break;
          default: break;
        }
        break;
      }
      default: break;
    }

    // Contact : écrasement de la tête (quand vulnérable) ou dégâts
    const hurts = boss.state !== BossPigState.DEFEATED && boss.state !== 'INTRO'
      && !((boss.kind === 'alien' || boss.kind === 'vampire') && boss.alpha < 0.6)
      && !(boss.kind === 'shark' && boss.curH < 24);
    if (hurts && overlaps(p.bounds(), boss.bounds())) {
      const isHeadStomp = p.vy > 0 && ((p.y + p.height) - boss.y) < 30;
      if (boss.vulnerable && isHeadStomp && !boss.isInvulnerable) this.bossHit(boss);
      else if (p.invincibilityTimer <= 0 && !p.isDead) this.takeHeartDamage();
    }
  }

  fireBossProjectile(boss, vxBase, vy) {
    const dir = boss.isFacingLeft ? 1 : -1;
    this.bossProjectiles.push(new BossProjectile({
      id: this.bossProjectileIdCounter++,
      x: boss.x + (boss.isFacingLeft ? 0 : boss.width),
      y: boss.y + 24,
      vx: vxBase * dir,
      vy,
    }));
    this.audio.playBump();
  }

  /** Petit dragon lâché par le dragon-boss à son dernier point de vie (un seul à la fois). */
  spawnDrakeling(x) {
    const L = this.level;
    if (L.enemies.some((en) => en.skin === 'drake' && en.isAlive && en.drakeling)) return;
    const id = Math.max(0, ...L.enemies.map((en) => en.id)) + 1;
    const en = new Enemy({ id, x: x - 20, y: GROUND_Y - 40, vx: (Math.random() < 0.5 ? -1 : 1) * 85, type: EnemyType.GROUND_WALKER, skin: 'drake' });
    en.drakeling = true; L.enemies.push(en);
  }

  spawnStunnedStars(x, y) {
    for (let i = 0; i < 8; i++) {
      const angle = (i * 45 * Math.PI) / 180;
      this.particles.push(new Particle(
        x + Math.cos(angle) * 18, y + Math.sin(angle) * 10, Math.cos(angle) * 35, Math.sin(angle) * 20, '#FFEB3B', 0.8, 6,
      ));
    }
  }

  updateBossProjectiles(dt) {
    const pBounds = this.player.bounds();
    for (let i = this.bossProjectiles.length - 1; i >= 0; i--) {
      const bp = this.bossProjectiles[i];
      if (!bp.active) {
        this.bossProjectiles.splice(i, 1);
        continue;
      }
      if (!bp.ground) bp.vy += 800 * dt;
      bp.x += bp.vx * dt;
      bp.y += bp.vy * dt;
      if (bp.ground && this.level.arena && (bp.x < this.level.arena.left - 90 || bp.x > this.level.arena.right + 90)) {
        bp.active = false;
        continue;
      }

      if (bp.y >= GROUND_Y) {
        bp.active = false;
        for (let k = 0; k < 4; k++) {
          this.particles.push(new Particle(bp.x, GROUND_Y - 4, rnd() * 80 - 40, -50, '#FF5722', 0.3, 5));
        }
        continue;
      }

      if (overlaps(pBounds, bp.bounds())) {
        bp.active = false;
        if (this.heroId === 'SANDY' && this.player.rageTimer > 0) {
          this.floatingTexts.push(new FloatingText(bp.x, bp.y, 'DÉTRUIT ! 💢', '#FF5252'));
          continue;
        }
        if (this.player.invincibilityTimer <= 0 && !this.player.isDead) this.takeHeartDamage();
      }
    }
  }

  // ---------------------------------------------------------------- dégâts / vies
  /** Coup reçu pendant le combat de boss (étoile « boss sans être touché »). */
  noteHit() { if (this.level.arena && this.player.x > this.level.arena.left - 40) this.lvlStats.bossHits++; }

  /** Matt : la sieste ne protège que pendant les 2 premières secondes. */
  mattNapShield() { const p = this.player; return !!p.isSleeping && (p.sleepTime || 0) < MATT_NAP_IMMUNITY; }

  takeHeartDamage() {
    const p = this.player;
    const hero = this.heroId;

    if (hero === 'MATT' && this.mattNapShield()) return;
    if (hero === 'SANDY' && p.rageTimer > 0) return;

    if (this.starTimer > 0) return; // étoile : invincible
    this.noteHit();
    if (this.big) {
      // Grossir : le héros rétrécit au lieu de perdre un cœur
      this.big = false;
      p.invincibilityTimer = 1.5;
      this.audio.playHurt();
      this.floatingTexts.push(new FloatingText(p.x, p.y - 20, 'POUF ! 💨', '#FFFFFF'));
      for (let i = 0; i < 12; i++) {
        this.particles.push(new Particle(p.x + p.width / 2, p.y + p.height / 2, rnd() * 220 - 110, rnd() * 220 - 110, '#FFFFFF', 0.5, 7));
      }
      return;
    }

    // Chacha : un cochon garde du corps se sacrifie
    if (hero === 'CHACHA' && p.orbitingPigs > 0) {
      p.orbitingPigs--;
      p.invincibilityTimer = 1.5;
      this.audio.playPigSqueak();
      this.floatingTexts.push(new FloatingText(p.x, p.y - 20, 'COCHON BOUCLIER ! 🐷💥', '#FF80AB'));
      for (let i = 0; i < 14; i++) {
        this.particles.push(new Particle(
          p.x + p.width / 2, p.y + p.height / 2, rnd() * 180 - 90, rnd() * 180 - 90, '#FF80AB', 0.6, 7,
        ));
      }
      return;
    }

    this.hearts--;
    p.invincibilityTimer = 1.5;

    if (hero === 'SANDY') {
      p.rageTimer = 4.0;
      this.audio.playRageSound();
      this.floatingTexts.push(new FloatingText(p.x, p.y - 24, 'CRISE DE NERFS ! 💢', '#FF1744'));
    } else {
      this.audio.playHurt();
    }

    for (let i = 0; i < 6; i++) {
      this.particles.push(new Particle(
        p.x + p.width / 2, p.y + p.height / 2, rnd() * 160 - 80, rnd() * 160 - 80, '#FF1744', 0.4, 7,
      ));
    }

    if (this.hearts <= 0) this.triggerLifeLoss(false);
  }

  /** Le Concepteur absorbe la vie que le joueur vient de perdre : +1 point de vie pour lui, sans dépasser son maximum. */
  concepteurAbsorbs() {
    if (!this.concAbsorb || this.kid || !this.def.tower || this.floorIdx !== 4) return;
    const b = this.level.boss;
    if (!b || !b.concepteur || b.state === 'DEFEATED' || b.health >= b.maxHealth) return;
    b.health++;
    this.floatingTexts.push(new FloatingText(b.x + b.width / 2 - 60, b.y - 24, 'IL ABSORBE TA VIE !', '#FF5252'));
    for (let i = 0; i < 14; i++) this.particles.push(new Particle(this.player.x + 12, this.player.y + 20, (b.x + b.width / 2 - this.player.x) * 0.9 + Math.random() * 60 - 30, -60 - Math.random() * 100, '#FF5252', 0.9, 6));
  }

  triggerLifeLoss(fellInPit) {
    const p = this.player;
    this.noteHit();
    this.lvlStats.deaths++; // vraie mort comptée (une vie gagnée en route n'efface plus une mort)
    this.lives--;
    this.concepteurAbsorbs();
    this.big = false; this.starTimer = 0; this.bootTimer = 0; this.slowTimer = 0; this.skateTimer = 0; this.laser = null;
    p.isDead = true;
    p.deathAnimationTimer = 0;
    p.lifeLostPopupTimer = 2.4;
    p.vy = fellInPit ? 200 : -600;

    if (this.onLifeLostCallback) this.onLifeLostCallback(); // la voix passe d'abord : musique baissée, effets coupés
    this.audio.playGameOver();

    if (this.lives <= 0) this.audio.stopBgm();
  }

  handlePostDeathResolution() {
    const p = this.player;
    if (this.lives > 0) {
      this.hearts = 5;
      if (this.def.tower) { const fl = this.level.floors[this.floorIdx]; p.reset((fl.from + 2) * TILE_SIZE, GROUND_Y - 60); if (this.floorIdx < 4) this.assignKeyCarrier(this.floorIdx); } // retour à l'arrivée de l'ascenseur de l'étage ; le porteur de la clé est retiré au sort
      else p.reset(p.lastSafeX, p.lastSafeY);
      p.invincibilityTimer = 2.0;
      p.lifeLostPopupTimer = 1.8;
    } else if (this.def.tower && this.floorIdx === 4 && !this.winFall && this.bossTry < 2 && this._bossInit) {
      this.bossRetry(); // jusqu'à deux essais directs, sans repasser par les étages
    } else if (this.def.tower && this.floorIdx === 4 && !this.kid && !this.winFall) {
      this.startWindowThrow('death'); // dernière vie perdue face au Concepteur : par la fenêtre
    } else {
      this.towerGameOver();
      this.status = GameStatus.GAME_OVER;
    }
  }

  /** Dernière vie perdue face au Concepteur : jusqu'à 2 essais directs, avec 4 vies pleines et le boss remis à neuf. */
  bossRetry() {
    const L = this.level; const p = this.player; const T = TILE_SIZE; const fl = L.floors[4]; const b = L.boss; const init = this._bossInit;
    this.bossTry++;
    this.lives = 4; this.hearts = 5;
    for (const k of Object.keys(b)) if (!(k in init)) delete b[k];
    Object.assign(b, init); b.state = 'INTRO'; b.stateTimer = 0;
    this.bossProjectiles.length = 0; this.ticGravT = 0; this.roomGrav = 1; this.floatingTexts.length = 0;
    p.reset((fl.from + 2) * T, GROUND_Y - 60); p.invincibilityTimer = 2.5; p.lifeLostPopupTimer = 0;
    this.cameraX = fl.from * T;
    this.levelAnnouncementMessage = `ESSAI ${this.bossTry + 1} SUR 3 · 4 VIES`; this.levelAnnouncementTimer = 3;
    this.audio.startBgm();
  }

  /** Partie perdue dans la Tour : reprise 2 étages plus bas (au même étage en mode enfant). */
  towerGameOver() {
    if (!this.def.tower || this.towerOverDone) return;
    this.towerOverDone = true;
    this.onCheckpoint?.(this.kid ? this.floorIdx : Math.max(0, this.floorIdx - 2));
  }


  // ---------------------------------------------------------------- pays des rêves : moutons au sol, cauchemars, nuages qui s'effacent
  spawnIntern(x) {
    const L = this.level;
    for (const d of [-1, 1]) {
      const e = new Enemy({ id: 91000 + this.projectileIdCounter++, x: x + d * 60, y: GROUND_Y - 42, width: 36, height: 42, vx: d * 110, type: EnemyType.GROUND_WALKER, skin: 'intern' });
      L.enemies.push(e);
    }
  }

  /** Dangers propres aux mondes 10 à 15 : zones qui préviennent (1 s), puis agissent. */
  updateHazards(dt) {
    const L = this.level; const p = this.player;
    if (!L.hazards || p.isDead || this.status !== GameStatus.PLAYING) return;
    const pcx = p.x + p.width / 2; const foot = p.y + p.height;
    for (const h of L.hazards) {
      if (h.kind === 'slip') { // flaque d'huile : le héros glisse un peu dans le sens où il va
        h.on = pcx > h.x && pcx < h.x + h.w && foot >= GROUND_Y - 2;
        if (h.on && !h.counted) { h.counted = true; this.lvlStats.slip++; }
        if (!h.on) h.counted = false;
        if (h.on) { const d = this.inputRight ? 1 : this.inputLeft ? -1 : (h.dir || 1); h.dir = d; p.x += d * 90 * dt; }
        continue;
      }
      if (h.kind === 'ball') { // balle géante : prévient sur le bord droit, puis roule vers la gauche
        const near = pcx > h.x - 100 && pcx < h.x + h.w;
        h.t = (h.t ?? 1.5 + (h.id % 3)) - (near ? dt : 0);
        h.warn = near && h.t < 1.0 && h.t > 0;
        if (near && h.t <= 0) {
          h.t = 4.2;
          this.projectiles.push(new EnemyProjectile({ id: this.projectileIdCounter++, x: this.cameraX + this.viewW + 40, y: GROUND_Y - 24, vx: -250, vy: 0, radius: 24, skin: h.skin || 'bigball' }));
        }
        continue;
      }
      // zones à cycle : attente → avertissement 1 s → actif 1.2 s
      if (h.kind === 'drop') { // objet qui tombe du plafond : ombre d'alerte au sol 1 s, puis chute 0,4 s
        if (h.zx0 === undefined) { h.zx0 = h.x; h.zx1 = h.x + h.w; }
        const near = pcx > h.zx0 - 60 && pcx < h.zx1 + 60;
        if (h.phase === undefined) { h.phase = 'wait'; h.t = 1.5 + (h.id % 3); }
        if (h.phase === 'wait' || near) h.t -= dt;
        if (h.t <= 0) {
          if (h.phase === 'wait' && near) { h.phase = 'warn'; h.t = 1.0; h.x = Math.max(h.zx0, Math.min(h.zx1 - 48, pcx - 24)); h.w = 48; }
          else if (h.phase === 'warn') { h.phase = 'on'; h.t = 0.4; }
          else if (h.phase === 'on') { h.phase = 'wait'; h.t = h.gap ?? 4; this.audio.playBump(); }
          else h.t = 0.2;
        }
        if (h.phase !== 'on') continue;
        if (h.t < 0.15 && p.invincibilityTimer <= 0 && pcx > h.x && pcx < h.x + h.w && foot > GROUND_Y - 60) this.takeHeartDamage();
        continue;
      }
      h.t = (h.t ?? 1 + (h.id % 4) * 0.8) - dt;
      if (h.phase === undefined) h.phase = 'wait';
      if (h.t <= 0) {
        if (h.phase === 'wait') { h.phase = 'warn'; h.t = 1.0; }
        else if (h.phase === 'warn') { h.phase = 'on'; h.t = 1.2; if (h.kind !== 'beam' && Math.abs(h.x + (h.w ?? 40) / 2 - p.x) < 450) this.audio.playFlameWhoosh(); } // rayon tracteur : silencieux ; autres pièges : seulement à proximité
        else { h.phase = 'wait'; h.t = h.gap ?? 2.6; }
      }
      if (h.phase !== 'on') continue;
      const inside = pcx > h.x && pcx < h.x + h.w;
      if (!inside) continue;
      if (h.kind === 'beam') { // rayon tracteur : aucun son
        p.vy = Math.min(p.vy, -260); p.isGrounded = false;
      } // rayon tracteur : soulève, sans mal
      else if (p.invincibilityTimer <= 0 && (h.kind !== 'door' || foot > GROUND_Y - 70)) this.takeHeartDamage(); // laser, pierre chaude, porte
    }
  }

  updateDream(dt) {
    const L = this.level; const p = this.player;
    if (p.isDead || this.status !== GameStatus.PLAYING) return;
    const pcx = p.x + p.width / 2; const foot = p.y + p.height;
    for (const s of L.sheep || []) {
      s.t += dt;
      s.x += s.vx * dt;
      if (Math.abs(s.x - s.homeX) > s.range) { s.vx = -s.vx; s.x += s.vx * dt * 2; }
      s.air = s.gold ? Math.max(0, Math.sin(((s.t * 1.3) % 1) * Math.PI)) * 44 : 0;
      const top = GROUND_Y - 42 - s.air;
      const dx = pcx - s.x;
      if (Math.abs(dx) < 36 && foot > top + 12 && p.y < GROUND_Y) {
        const dir = dx >= 0 ? 1 : -1; // le mouton pousse le héros, sans aucun dégât
        p.x += dir * (36 - Math.abs(dx)) * 0.6;
      } else if (Math.abs(dx) < 30 && p.vy > 0 && foot >= top - 4 && foot <= top + 14) {
        p.vy = -520; this.jumpQuota = null; // rebond sur la laine
      }
    }
    // cauchemars : une ombre arrive par l'arrière (avertissement d'une seconde), puis traverse l'écran
    for (const z of L.nightZones || []) {
      if (pcx < z.x || pcx > z.x + z.w) { z.timer = 0; z.spawned = false; continue; }
      z.timer += dt;
      if (z.timer >= (z.spawned ? 4.6 : 1.8)) {
        z.timer = 0; z.spawned = true;
        const nm = new Enemy({ id: 90000 + this.projectileIdCounter++, x: this.cameraX - 40, y: GROUND_Y - 42, width: 48, height: 42, vx: 0, type: EnemyType.GROUND_WALKER, skin: 'nightmare' });
        nm.warn = 1.0;
        L.enemies.push(nm);
      }
    }
    // nuages qui s'effacent 1 s après qu'on a marché dessus, puis reviennent
    const clouds = L.cloudBlocks || (L.cloudBlocks = L.blocks.filter((b) => b.type === 'CLOUD' && b.fade));
    for (const b of clouds) {
      if (b.gone) { b.backT -= dt; if (b.backT <= 0) { b.gone = false; b.y = b.oy; b.fadeT = 0; } continue; }
      if (b.fadeT > 0) {
        b.fadeT -= dt;
        if (b.fadeT <= 0) { b.gone = true; b.oy = b.y; b.y += 6000; b.backT = 3.2; }
        continue;
      }
      if (p.isGrounded && Math.abs(foot - b.y) < 5 && pcx >= b.x - 4 && pcx <= b.x + b.width + 4) b.fadeT = 1.0;
    }
  }

  // ---------------------------------------------------------------- missions des mondes 8-9-10 : moutons, bougies, vaches
  updateMission(dt) {
    const L = this.level; const ms = this.def.mission; const p = this.player;
    if (!ms || p.isDead) return;
    const pcx = p.x + p.width / 2;
    const win = (x, y, txt, col, n = 1) => {
      this.missionCount += n;
      this.score += 100 * n;
      this.audio.playCoin();
      this.floatingTexts.push(new FloatingText(x - 20, y - 26, `${txt} ${this.missionCount}/${ms.need}`, col));
    };
    for (const s of L.sheep || []) {
      if (s.hop > 0) s.hop -= dt;
      if (s.counted) continue;
      // un mouton compte quand on lui saute par-dessus (le mouton doré en vaut 3)
      const sTop = GROUND_Y - 42 - (s.air || 0); const foot = p.y + p.height;
      if (Math.abs(pcx - s.x) < 28 && foot <= sTop + 6 && foot >= sTop - 150) {
        s.counted = true; s.hop = 0.8;
        if (s.gold) win(s.x, GROUND_Y - 80, '+3 MOUTON DORÉ', '#FFD54F', 3);
        else win(s.x, GROUND_Y - 70, '+1 MOUTON', '#FFFFFF');
      }
    }
    for (const cd of L.candles || []) {
      if (cd.lit) continue;
      if (overlaps(p.bounds(), { left: cd.x - 24, right: cd.x + 24, top: cd.y - 56, bottom: cd.y + 8 })) {
        cd.lit = true;
        win(cd.x, cd.y - 30, '+1 BOUGIE', '#FFD54F');
        for (let i = 0; i < 8; i++) this.particles.push(new Particle(cd.x, cd.y - 22, rnd() * 100 - 50, -rnd() * 120, '#FFD54F', 0.6, 4));
      }
    }
    for (const lt of L.lights || []) {
      if (lt.done) continue;
      // chaque feu alterne : 2 s rouge, 2 s vert (décalés d'une seconde d'un feu à l'autre)
      lt.green = Math.floor((this.levelTime + (lt.id - 1)) / 2) % 2 === 1;
      lt.cool = Math.max(0, (lt.cool ?? 0) - dt);
      // on touche la tête du feu en sautant : si il est vert à cet instant, il reste vert
      if (overlaps(p.bounds(), { left: lt.x - 28, right: lt.x + 28, top: GROUND_Y - 340, bottom: GROUND_Y - 262 })) {
        if (lt.green) {
          lt.done = true;
          win(lt.x, GROUND_Y - 340, '🚦 FEU VERT', '#69F0AE');
          for (let i = 0; i < 10; i++) this.particles.push(new Particle(lt.x, GROUND_Y - 300, rnd() * 140 - 70, -rnd() * 120, '#69F0AE', 0.6, 4));
        } else if (lt.cool <= 0) {
          lt.cool = 1.2;
          this.floatingTexts.push(new FloatingText(lt.x - 24, GROUND_Y - 350, 'ROUGE ! ATTENDS LE VERT', '#FF5252'));
        }
      }
    }
    for (const yn of L.yarns || []) {
      if (yn.got) continue;
      if (yn.boss) { // la dernière pelote : le chat boss joue avec, elle roule et rebondit
        yn.x = yn.cx + Math.sin(this.levelTime * 1.5) * 120;
        yn.y = GROUND_Y - 22 - Math.abs(Math.sin(this.levelTime * 2.6)) * 80;
        if (!yn.seen && Math.abs(pcx - yn.cx) < 620) { yn.seen = true; this.floatingTexts.push(new FloatingText(yn.cx - 120, GROUND_Y - 150, 'LE CHAT JOUE AVEC LA DERNIÈRE PELOTE !', '#FFE14D')); }
      }
      if (overlaps(p.bounds(), { left: yn.x - 26, right: yn.x + 26, top: yn.y - 26, bottom: yn.y + 26 })) {
        yn.got = true;
        win(yn.x, yn.y - 10, '🧶 PELOTE', '#FF80AB');
        for (let i = 0; i < 10; i++) this.particles.push(new Particle(yn.x, yn.y, rnd() * 160 - 80, -rnd() * 140, yn.color, 0.7, 5));
      }
    }
    for (const cw of L.cows || []) {
      if (cw.freed) {
        // la vache libérée retombe, puis s'éloigne en trottinant
        cw.vy = (cw.vy ?? 0) + 900 * dt;
        cw.y = Math.min(GROUND_Y - 22, cw.y + cw.vy * dt);
        if (cw.y >= GROUND_Y - 22) cw.x += 60 * dt;
        continue;
      }
      if (overlaps(p.bounds(), { left: cw.x - 34, right: cw.x + 34, top: cw.y - 26, bottom: cw.y + 26 })) {
        cw.freed = true; cw.vy = -200;
        win(cw.x, cw.y - 20, '+1 VACHE', '#69F0AE');
        for (let i = 0; i < 10; i++) this.particles.push(new Particle(cw.x, cw.y, rnd() * 160 - 80, -rnd() * 140, '#FF80AB', 0.7, 5));
      }
    }
  }

  // ---------------------------------------------------------------- centre de soins : jets de vapeur et nuages à tenir
  updateSpa(dt) {
    const L = this.level; const p = this.player;
    if (p.isDead) return;
    const T = TILE_SIZE;
    for (const st of L.steams || []) {
      const ph = (this.levelTime + st.off) % st.period;
      const prev = st.phase;
      st.phase = ph < 2.2 ? 'idle' : ph < 3.0 ? 'warn' : 'burst';
      const near = Math.abs(st.x - p.x) < 500;
      if (st.phase === 'warn' && Math.random() < 0.4) this.particles.push(new Particle(st.x + Math.random() * st.w, GROUND_Y - 6, Math.random() * 20 - 10, -60, '#FFFFFF', 0.45, 5));
      if (st.phase === 'burst') {
        if (prev !== 'burst' && near) this.audio.playFlameWhoosh();
        for (let i = 0; i < 2; i++) this.particles.push(new Particle(st.x + Math.random() * st.w, GROUND_Y - Math.random() * st.h, Math.random() * 40 - 20, -120 - Math.random() * 60, '#F5FBFF', 0.4, 6));
        if (p.invincibilityTimer <= 0 && overlaps(p.bounds(), { left: st.x + 4, right: st.x + st.w - 4, top: GROUND_Y - st.h, bottom: GROUND_Y })) {
          this.takeHeartDamage();
          if (p.invincibilityTimer > 0) { p.vy = -380; p.vx = -200; p.isGrounded = false; }
        }
      }
    }
    // nuages : 3 s dedans (l'attente ne retombe que doucement si tu sors un instant ; une blessure remet à zéro)
    const ms = this.def.mission;
    if (ms) {
      const pcx = p.x + p.width / 2; const pcy = p.y + p.height / 2;
      if (this.spaHurtMark === undefined || this.spaHurtMark !== p.invincibilityTimer > 0) {
        if (p.invincibilityTimer > 0) for (const cl of L.clouds || []) if (!cl.done) cl.hold *= 0.3;
        this.spaHurtMark = p.invincibilityTimer > 0;
      }
      for (const cl of L.clouds || []) {
        if (cl.done) continue;
        const inside = Math.hypot(pcx - cl.x, pcy - cl.y) < cl.r + 14;
        if (inside && p.invincibilityTimer <= 0) cl.hold = Math.min(3, cl.hold + dt);
        else cl.hold = Math.max(0, cl.hold - dt * (inside ? 3 : 1));
        if (inside && Math.random() < 0.15) this.particles.push(new Particle(cl.x + (Math.random() * 60 - 30), cl.y + 10, Math.random() * 20 - 10, -50, '#FFFFFF', 0.5, 4));
        if (cl.hold >= 3) {
          cl.done = true;
          this.missionCount++;
          this.score += 100;
          this.audio.playCoin();
          this.floatingTexts.push(new FloatingText(cl.x - 40, cl.y - 50, `☁️ NUAGE TENU ${this.missionCount}/${ms.need}`, '#B3E5FC'));
          for (let i = 0; i < 12; i++) this.particles.push(new Particle(cl.x, cl.y, Math.random() * 160 - 80, -Math.random() * 140, '#FFFFFF', 0.7, 5));
        }
      }
    }
  }

  // ---------------------------------------------------------------- parc à balles : les toboggans propulsent
  updatePark(dt) {
    const p = this.player;
    if (!this.level.slides || p.isDead) return;
    const pcx = p.x + p.width / 2;
    if (p.isGrounded && this.level.slides.some((sl) => pcx > sl.from * TILE_SIZE && pcx < (sl.to + 1) * TILE_SIZE)) p.x += 230 * dt;
  }

  // ---------------------------------------------------------------- rondins (vaches) : poussés par le héros ou un ennemi, ils rebondissent au premier obstacle
  updateLogs(dt) {
    const L = this.level; if (!L.logs || this.status !== GameStatus.PLAYING) return;
    const p = this.player;
    const solids = L.blocks.filter((b) => b.type !== BlockType.GROUND);
    for (const lg of L.logs) {
      lg.vx *= Math.max(0, 1 - 0.5 * dt); if (Math.abs(lg.vx) < 8) lg.vx = 0;
      if (lg.bumpCd > 0) lg.bumpCd -= dt;
      const bump = () => { if (!(lg.bumpCd > 0) && Math.abs(lg.x - p.x) < 480) { this.audio.playBump(); lg.bumpCd = 0.6; } }; // un rondin coincé ne fait plus un bruit continu
      const prevX = lg.x; lg.x += lg.vx * dt;
      const lb = { left: lg.x, right: lg.x + lg.width, top: lg.y, bottom: lg.y + lg.height };
      const moving = Math.abs(lg.vx) > 40;
      // un contact (bloc, ennemi, héros) : en mouvement il rebondit, à l'arrêt il se fait pousser
      let hit = null; let dir = 0;
      const wall = solids.find((b) => overlaps(lb, { left: b.x, right: b.x + b.width, top: b.y, bottom: b.y + b.height }));
      if (wall) { hit = 'wall'; dir = (wall.x + wall.width / 2 > lg.x + lg.width / 2) ? 1 : -1; }
      if (!hit) {
        const en = L.enemies.find((e) => e.isAlive && !e.isSquished && overlaps(lb, e.bounds()));
        if (en) { hit = 'enemy'; lg.pushDir = en.x < lg.x ? 1 : -1; }
      }
      if (!hit && !p.isDead && p.y + p.height > lg.y + 10 && overlaps(lb, p.bounds())) {
        hit = 'hero'; const side = p.x + p.width / 2 < lg.x + lg.width / 2 ? 1 : -1; lg.pushDir = side;
        const walking = Math.abs(p.vx) > 20 && Math.sign(p.vx) === side;
        if (walking) { // le héros pousse : le rondin file devant lui, à sa vitesse
          lg.vx = side * Math.max(150, Math.abs(p.vx) * 1.05);
          if (side > 0) p.x = Math.min(p.x, lg.x - p.width); else p.x = Math.max(p.x, lg.x + lg.width);
          continue;
        }
      }
      if (!hit) continue;
      if (hit === 'wall') { lg.x = prevX; lg.vx = -Math.sign(lg.vx || dir * -1) * Math.max(110, Math.abs(lg.vx) * 0.8); if (!moving) lg.vx = -dir * 110; bump(); continue; }
      if (moving && lg.vx * lg.pushDir < 0) { lg.x = prevX; lg.vx = -lg.vx * 0.8; bump(); if (hit === 'hero') { p.x -= lg.pushDir * 28; p.vx = -lg.pushDir * 120; } } // il fonce sur quelqu'un : il rebondit
      else if (moving) lg.vx = Math.max(Math.abs(lg.vx), 150) * lg.pushDir; // déjà en fuite devant celui qui le pousse
      else { lg.vx = lg.pushDir * 150; bump(); } // à l'arrêt : poussé, il part de l'autre côté
    }
  }

  // ---------------------------------------------------------------- La Tour du Concepteur
  /** Le bouclier d'étoiles protège le Concepteur tant que le joueur n'a pas assez d'étoiles (jamais en mode enfant). */
  shieldActive() { return !!this.def.tower && !this.kid && !(this.towerStarsCheck ? this.towerStarsCheck() : this.towerStarsOk); }

  setupTower() {
    const L = this.level; const T = TILE_SIZE;
    if (L.boss) L.boss.tower = true;
    const cp = Math.max(0, Math.min(3, this.towerCp || 0)); // étage de reprise (0 à 2 en pratique)
    L.keys.forEach((k) => { k.got = k.floor < cp; k.dropped = false; k.carrier = null; });
    this.assignKeyCarrier(cp);
    this.floorIdx = cp;
    if (cp > 0) this.player.reset((L.floors[cp].from + 2) * T, GROUND_Y - 60);
    this.levelAnnouncementMessage = `ÉTAGE ${cp} · ${L.floors[cp].name}`; this.levelAnnouncementTimer = 2.6;
    if (this.towerTest) { L.keys.forEach((k) => { k.got = true; }); this.arriveFloor(4, false); }
  }

  /** Tire au sort l'ennemi qui porte la clé USB de l'étage f (jamais un volant, un robot blindé ni le faux voleur). */
  assignKeyCarrier(f) {
    const L = this.level; const T = TILE_SIZE; const fl = L.floors[f]; const k = L.keys.find((q) => q.floor === f);
    if (!k || k.got || k.dropped || !fl) return;
    const pool = L.enemies.filter((e) => e.isAlive && !e.isSquished && !e.thief && !e.twoStomp && (e.type === EnemyType.GROUND_WALKER || e.type === EnemyType.FROG) && e.x >= fl.from * T && e.x < fl.to * T);
    if (pool.length) { k.carrier = pool[Math.floor(Math.random() * pool.length)].id; return; }
    const el = L.elevators[f]; k.carrier = null; k.dropped = true; k.x = (el ? el.x - 60 : (fl.to - 9) * T); k.y = GROUND_Y - 22; // plus aucun ennemi : la clé traîne près de l'ascenseur
  }

  keysGot() { return this.level.keys.filter((k) => k.got).length; }

  /** Pourquoi l'ascenseur de l'étage f reste fermé (null = prêt). */
  elevatorRejection(f) {
    const L = this.level;
    if (!this.kid && !L.keys.find((k) => k.floor === f)?.got) return `Ascenseur verrouillé : la clé USB est cachée dans un des ennemis (${this.keysGot()}/4)`;
    if (f === 3 && L.boss.state !== BossPigState.DEFEATED) return "L'IA bloque l'ascenseur : bats-la d'abord !";
    return null;
  }

  updateTower(dt) {
    if (!this.def.tower || this.player.isDead) return;
    const L = this.level; const p = this.player; const T = TILE_SIZE;
    const pcx = p.x + p.width / 2;
    if (this.ticGravT > 0) this.ticGravT -= dt;
    this.roomGrav = this.ticGravT > 0 ? 1.7 : 1; // tic « gravité ×2 » du Concepteur
    // clés USB (une par étage de 0 à 3)
    for (const k of L.keys) { // la clé tombe quand son porteur est vaincu
      if (k.got || k.dropped || k.carrier == null) continue;
      const e = L.enemies.find((q) => q.id === k.carrier);
      if (e && (!e.isAlive || e.isSquished)) {
        k.dropped = true; k.x = e.x + e.width / 2; k.y = GROUND_Y - 22;
        this.floatingTexts.push(new FloatingText(k.x - 40, k.y - 40, '🔑 La clé USB !', '#80D8FF'));
      }
    }
    for (const e of L.enemies) { // le faux voleur : message une seule fois
      if (e.thief && !e.said && (!e.isAlive || e.isSquished)) { e.said = true; this.floatingTexts.push(new FloatingText(e.x - 20, e.y - 20, 'Fausse clé !', '#FF8A80')); }
    }
    for (const k of L.keys) {
      if (k.got || !k.dropped || k.floor !== this.floorIdx) continue;
      if (overlaps(p.bounds(), { left: k.x - 22, right: k.x + 22, top: k.y - 22, bottom: k.y + 22 })) {
        k.got = true; this.score += 300; this.audio.playCoin();
        this.floatingTexts.push(new FloatingText(k.x - 40, k.y - 30, `🔑 CLÉ USB ${this.keysGot()}/4`, '#80D8FF'));
      }
    }
    // ventilateurs : le souffle pousse quand il est en marche (avertissement 0,8 s avant)
    for (const w of L.winds || []) {
      const ph = (this.levelTime + w.t) % w.period;
      w.active = ph < w.on; w.warn = !w.active && ph > w.period - 0.8;
      if (w.active && pcx > w.x && pcx < w.x + w.w && this.status === GameStatus.PLAYING) p.x += w.dir * w.power * dt;
    }
    // ascenseur de l'étage
    this.elevNear = -1;
    const el = L.elevators[this.floorIdx];
    if (el && this.status === GameStatus.PLAYING) {
      const near = overlaps(p.bounds(), { left: el.x - 6, right: el.x + el.w + 6, top: GROUND_Y - 110, bottom: GROUND_Y });
      if (near) {
        this.elevNear = this.floorIdx;
        const rej = this.elevatorRejection(this.floorIdx);
        this.elevReady = !rej;
        if (this.inputDown) {
          if (rej) { if (this.flagRejectionTimer <= 0) { this.audio.playBump(); this.flagRejectionMessage = rej; this.flagRejectionTimer = 3.0; } }
          else this.startElevator(this.floorIdx);
        }
      }
    }
  }

  startElevator(f) {
    const p = this.player;
    this.inputDown = false; p.vx = 0;
    this.elev = { t: 0, from: f, to: f + 1, refused: f === 3 && this.shieldActive(), moved: false, snd: false };
  }

  clampTowerCamera() {
    const L = this.level; const T = TILE_SIZE; const fl = L.floors[this.floorIdx];
    if (!fl) return;
    const mn = fl.from * T; const mx = Math.max(mn, fl.to * T - this.viewW);
    this.cameraX = clamp(this.cameraX, mn, mx);
  }

  arriveFloor(f, refused) {
    const L = this.level; const p = this.player; const T = TILE_SIZE; const fl = L.floors[f];
    this.floorIdx = f;
    p.reset((fl.from + 2) * T, GROUND_Y - 60);
    p.invincibilityTimer = 1.0;
    this.cameraX = fl.from * T;
    this.levelAnnouncementMessage = `ÉTAGE ${f} · ${fl.name}`; this.levelAnnouncementTimer = 2.8;
    if (f < 4) this.assignKeyCarrier(f);
    if (f === 4) {
      L.boss = L.bossC; L.arena = L.arenaC; L.boss.tower = true;
      if (this.kid) { L.boss.health = 5; L.boss.maxHealth = 5; } // mode enfant : le Concepteur garde ses 5 coups d'origine
      this._bossInit = { ...L.boss }; // état de départ, pour les essais directs
      if (refused) { // pas assez d'étoiles : le Concepteur arrive en riant
        const b = L.boss; b.state = 'WALK'; b.stateTimer = 0; b.x = p.x + 560; b.isFacingLeft = true;
        this.refusal = { t: 0, phase: 'walk' };
        this.audio.playLaugh?.();
      }
    }
  }

  /** Le héros est jeté par la fenêtre (refus du bouclier ou dernière vie perdue). */
  startWindowThrow(kind) {
    this.refusal = null;
    this.winFall = { kind, t: 0, phase: 'fly', done: false };
    this.player.isDead = false; this.player.vx = 0; this.player.vy = 0;
    this.audio.stopBgm?.();
  }

  updateTowerScene(dt) {
    const L = this.level; const p = this.player; const T = TILE_SIZE;
    if (this.elev) {
      const e = this.elev; e.t += dt;
      if (!e.snd) { e.snd = true; this.audio.stopBgm?.(); this.audio.playElevator?.(); this.audio.playElevatorMusic?.(); } // musique du jeu coupée, musique d'ascenseur
      if (!e.moved && e.t >= ELEV_MOVE_T) { e.moved = true; this.audio.stopElevatorMusic?.(); this.audio.playDing?.(); this.arriveFloor(e.to, e.refused); if (!e.refused) this.audio.startBgm?.(); }
      if (e.t >= ELEV_END_T) this.elev = null;
      return;
    }
    if (this.refusal) {
      const r = this.refusal; const b = L.boss; r.t += dt;
      b.stateTimer += dt; b.isFacingLeft = true;
      if (r.phase === 'walk') {
        b.x -= 230 * dt;
        if (b.x - (p.x + p.width) < 110) { r.phase = 'wind'; r.t = 0; }
      } else if (r.phase === 'wind' && r.t > 0.6) {
        this.startWindowThrow('refusal');
      }
      return;
    }
    if (this.winFall) {
      const f = this.winFall; f.t += dt;
      if (f.phase === 'fly') { // le héros traverse la pièce vers la fenêtre
        const wx = this.level.floors[4].from * T + 70;
        p.x += (wx - p.x) * Math.min(1, dt * 7); p.y -= 140 * dt; p.facingRight = false;
        if (f.t > 0.45) { f.phase = 'fall'; f.t = 0; p.doorAlpha = 0; this.audio.playGlass?.(); }
      } else if (f.phase === 'fall' && f.t > 2.4 && !f.done) {
        f.done = true;
        if (f.kind === 'refusal') { this.towerRefused = true; this.onCheckpoint?.(0); this.onShield?.(); }
        else { this.towerGameOver(); this.status = GameStatus.GAME_OVER; this.audio.playGameOver?.(); }
      }
    }
  }

  // ---------------------------------------------------------------- bureau : clavier du code final
  /** Code attendu : les 4 chiffres dans l'ordre donné par la feuille du boss. */
  keypadExpected() { const L = this.level; return (L.order || [0, 1, 2, 3]).map((i) => L.code[i]).join(''); }

  /** @returns {{ok:boolean, alarm?:boolean, left?:number}} */
  keypadSubmit(str) {
    if (str === this.keypadExpected()) {
      this.keypadOk = true; this.keypadOpen = false; this.score += 500; this.audio.playVictory?.();
      this.floatingTexts.push(new FloatingText(this.player.x - 40, this.player.y - 30, '🔓 CODE BON !', '#69F0AE'));
      return { ok: true };
    }
    this.audio.playHurt();
    if (this.kid) return { ok: false, left: Infinity };
    this.keypadErr++; this.lvlStats.codeErr++;
    if (this.keypadErr >= 3) { // alarme : on perd un cœur et on se fait éjecter du clavier
      this.keypadErr = 0; this.keypadOpen = false; this.player.invincibilityTimer = 0; this.takeHeartDamage();
      this.floatingTexts.push(new FloatingText(this.player.x - 40, this.player.y - 30, '🚨 ALARME !', '#FF5252'));
      return { ok: false, alarm: true };
    }
    return { ok: false, left: 3 - this.keypadErr };
  }

  closeKeypad() { this.keypadOpen = false; }

  // ---------------------------------------------------------------- bureau : alarme des caméras (10 s, robots de sécurité)
  startAlarm() {
    this.alarmTimer = 10; this.alarmGuardT = 0.8; this.audio.playBump?.();
    this.floatingTexts.push(new FloatingText(this.player.x - 60, this.player.y - 40, '🚨 REPÉRÉ ! Les robots arrivent', '#FF5252'));
  }

  updateAlarm(dt) {
    if (this.alarmCool > 0) this.alarmCool -= dt;
    if (this.alarmTimer <= 0) return;
    const L = this.level; const p = this.player; const T = TILE_SIZE;
    this.alarmTimer -= dt; this.alarmGuardT -= dt;
    if (this.alarmTimer > 0 && Math.trunc(this.alarmTimer * 2) !== Math.trunc((this.alarmTimer + dt) * 2) && Math.trunc(this.alarmTimer * 2) % 2 === 0) this.audio.playBump?.();
    const guards = L.enemies.filter((g) => g.guard && g.isAlive && !g.isSquished);
    if (this.alarmTimer > 0 && this.alarmGuardT <= 0 && guards.length < 4) {
      const side = Math.random() < 0.5 ? -1 : 1; const lim = L.arena ? L.arena.left - 80 : L.levelWidth - 200;
      let x = p.x + side * 520; if (x < 120 || x > lim) x = p.x - side * 520; x = Math.max(120, Math.min(lim, x));
      const g = new Enemy({ id: this.guardId++, x, y: GROUND_Y - 42, vx: side * -105, type: EnemyType.GROUND_WALKER, skin: 'robot' }); g.guard = true;
      L.enemies.push(g); this.alarmGuardT = 2.0;
    }
    if (this.alarmTimer <= 0) { // fin d'alarme : les robots de sécurité repartent
      this.alarmTimer = 0; this.alarmCool = 3;
      for (const g of L.enemies) if (g.guard && g.isAlive) { g.isAlive = false; for (let i = 0; i < 6; i++) this.particles.push(new Particle(g.x + 20, g.y + 20, Math.random() * 120 - 60, -Math.random() * 100, '#B0BEC5', 0.5, 5)); }
    }
  }

  // ---------------------------------------------------------------- bureau : indices du code
  updateOffice(dt) {
    const L = this.level; const p = this.player; const ms = this.def.mission;
    if (!L.clues || !ms || p.isDead) return;
    this.updateAlarm(dt);
    for (const d of L.decoys || []) { // faux indices : une blague, aucun chiffre
      if (d.got) continue;
      if (overlaps(p.bounds(), { left: d.x - 26, right: d.x + 26, top: d.y - 30, bottom: d.y + 30 })) {
        d.got = true; this.audio.playBump?.();
        this.floatingTexts.push(new FloatingText(d.x - 70, d.y - 40, `📄 Faux indice : ${d.msg}`, '#FFAB91'));
      }
    }
    if (L.boss && L.boss.state === BossPigState.DEFEATED && !L.sheetShown) {
      L.sheetShown = true; this.audio.playCoin();
      this.floatingTexts.push(new FloatingText(L.boss.x - 40, L.boss.y - 20, '📄 LE BOSS A LÂCHÉ LA FEUILLE : ' + (L.order || []).map((i) => ['🟥', '🟦', '🟩', '🟨'][i]).join(''), '#FFEB3B'));
    }
    for (const cl of L.clues) {
      if (cl.got) continue;
      if (cl.lock === 'carrier') { // le stagiaire fuit le héros ; il lâche le chiffre quand on l'écrase
        const en = L.enemies.find((e) => e.id === cl.carrierId);
        if (en && en.isAlive && !en.isSquished) {
          cl.x = en.x + 20; cl.y = en.y - 34;
          const d = en.x - p.x; if (Math.abs(d) < 420) en.vx = Math.sign(d || 1) * 120;
          continue;
        }
        if (en) { cl.lock = null; cl.y = GROUND_Y - 60; }
      }
      if (cl.lock === 'safe') { if (L.clues.filter((q) => q.got).length < 3) continue; cl.lock = null; this.floatingTexts.push(new FloatingText(cl.x - 40, cl.y - 50, '🔓 LE COFFRE S\'EST OUVERT', '#FFEB3B')); }
      if (overlaps(p.bounds(), { left: cl.x - 26, right: cl.x + 26, top: cl.y - 30, bottom: cl.y + 30 })) {
        cl.got = true; this.missionCount++; this.score += 100;
        this.audio.playCoin();
        const shown = L.clues.map((q) => (q.got ? q.digit : '_')).join(' ');
        this.floatingTexts.push(new FloatingText(cl.x - 60, cl.y - 40, `🔢 CHIFFRE ${['🟥', '🟦', '🟩', '🟨'][cl.idx ?? 0]} ${cl.digit}`, '#FFEB3B'));
        for (let i = 0; i < 10; i++) this.particles.push(new Particle(cl.x, cl.y, Math.random() * 160 - 80, -Math.random() * 140, '#FFEB3B', 0.7, 5));
      }
    }
  }

  // ---------------------------------------------------------------- hôpital : sauter sur le lit des patients
  updateHospital(dt) {
    const L = this.level; const p = this.player; const ms = this.def.mission;
    if (!L.patients || !ms || p.isDead) return;
    for (const pt of L.patients) {
      if (pt.squash > 0) pt.squash -= dt;
      const foot = p.y + p.height;
      const overX = p.x + p.width > pt.x + 6 && p.x < pt.x + pt.w - 6;
      if (overX && p.vy > 0 && foot > pt.top - 6 && foot < pt.top + 20) {
        p.y = pt.top - p.height; p.vy = pt.done ? -820 : -1000; p.isGrounded = false; pt.squash = 0.25;
        this.audio.playStomp();
        if (!pt.done) {
          pt.done = true; this.missionCount++; this.score += 100;
          this.audio.playCoin();
          this.floatingTexts.push(new FloatingText(pt.x - 10, pt.top - 40, `🩹 PATIENT SOIGNÉ ${this.missionCount}/${ms.need}`, '#80DEEA'));
          for (let i = 0; i < 10; i++) this.particles.push(new Particle(pt.x + pt.w / 2, pt.top, Math.random() * 160 - 80, -Math.random() * 140, '#FF5252', 0.7, 5));
        }
      }
    }
  }

  /** Skateboards de la rue : on les ramasse, on file 7 secondes. */
  // pointeur laser (la maison) : le point rouge file devant le héros, les chats lui courent après
  updateLasers(dt) {
    const p = this.player;
    for (const lz of this.level.lasers || []) {
      if (lz.taken || p.isDead) continue;
      if (overlaps(p.bounds(), { left: lz.x - 30, right: lz.x + 30, top: GROUND_Y - 70, bottom: GROUND_Y + 4 })) {
        lz.taken = true;
        this.laser = { x: p.x + 260, t: this.challenge ? 4.5 : 6.5 };
        this.audio.playCoin();
        this.floatingTexts.push(new FloatingText(lz.x - 30, GROUND_Y - 80, 'POINTEUR LASER ! 🔴 les chats courent', '#FF5252'));
      }
    }
    if (this.laser) {
      this.laser.x += 230 * dt;
      this.laser.t -= dt;
      if (this.laser.t <= 0) this.laser = null;
    }
  }

  updateSkates() {
    const p = this.player;
    for (const sk of this.level.skates || []) {
      if (sk.taken || p.isDead) continue;
      if (overlaps(p.bounds(), { left: sk.x - 30, right: sk.x + 30, top: GROUND_Y - 70, bottom: GROUND_Y + 4 })) {
        sk.taken = true;
        this.skateTimer = this.challenge ? 5 : 7;
        this.audio.playCoin();
        this.floatingTexts.push(new FloatingText(sk.x - 30, GROUND_Y - 80, sk.kind === 'oil' ? 'HUILE DE MASSAGE ! 🧴 tu glisses vite' : 'SKATEBOARD ! 🛹 vitesse +', '#40C4FF'));
      }
    }
  }

  // ---------------------------------------------------------------- armoire électrique (niveau de nuit)
  updateSwitchBox(dt) {
    const box = this.level.switchBox;
    if (!box) return;
    if (box.activated) { box.glowTimer += dt; return; }
    const near = !this.player.isDead && overlaps(this.player.bounds(), box.bounds());
    box.near = near;
    if (near && this.inputDown) {
      box.activated = true;
      this.level.lightsOn = true;
      this.score += 500;
      this.audio.playWarp();
      this.floatingTexts.push(new FloatingText(box.x - 40, box.y - 14, this.level.rave ? 'LA SONO EST LANCÉE ! +500' : 'ÉCLAIRAGE RÉTABLI ! +500', '#FFE14D'));
      for (let i = 0; i < 14; i++) {
        this.particles.push(new Particle(
          box.x + box.width / 2, box.y + box.height * 0.4, rnd() * 260 - 130, rnd() * -220 - 40, '#FFE14D', 0.6, 4,
        ));
      }
    }
  }

  // ---------------------------------------------------------------- drapeau / victoire
  /** Statistiques du niveau qui vient d'être terminé (étoiles, records : calculés côté interface). */
  completeLevel(levelId) {
    this.onLevelComplete?.({
      level: levelId,
      score: this.score,
      pigs: this.lvlStats.objects,
      totalPigs: this.levelTotalPigs,
      livesLost: this.lvlStats.deaths,
      time: this.levelTime,
      kid: !!this.kid,
      ...this.lvlStats,
      seed: this.seed,
    });
  }

  /** Musique : jusqu'à +25 % dans les 30 dernières secondes du chrono de 4 minutes (jamais pour le boss, ni en mode enfant). */
  updateMusicTempo() {
    const left = this.timeLeft;
    const mult = left <= 30 ? 1 + 0.25 * (1 - Math.max(0, left) / 30) : 1;
    if (Math.abs(mult - (this._tempoSent ?? 1)) > 0.01) { this._tempoSent = mult; this.audio.setTempo?.(mult); }
  }

  /** Message quand la lanterne s'allume : dit ce qu'il reste à faire avant la porte (plus de « drapeau » : c'est une porte). */
  lanternMessage() {
    if (this.kid) return '★ LANTERNE ALLUMÉE ! ★';
    const left = [];
    const hd = this.def.hidden;
    if (hd && !this.hiddenFound) left.push(`${hd.icon} ${hd.name}`);
    const L = this.level;
    if (L.arena && L.boss && L.boss.state !== BossPigState.DEFEATED) left.push('le boss');
    return left.length ? `★ LANTERNE ALLUMÉE ! IL RESTE : ${left.join(' + ')} ★` : '★ LANTERNE ALLUMÉE : FONCE À LA PORTE ! ★';
  }

  /** Raison pour laquelle la porte reste fermée (null si tout est rempli). */
  doorRejection(skipBoss = false) {
    if (this.kid) { // mode enfant : une seule contrainte, avoir vaincu le boss (ni pièces, ni mission, ni objet caché, ni interrupteur)
      const bossUp = this.level.arena && this.level.boss && this.level.boss.state !== BossPigState.DEFEATED;
      return bossUp && !skipBoss ? 'Bats d\'abord le boss !' : null;
    }
    const rule = this.def.flagRule;
    let rejection = null;
    const gate = this.def.coinGate;
    const have = this.coinCount - this.levelStartCoins;
    if (gate && have < gate) {
      rejection = `La lanterne est éteinte : il te faut ${gate} ${this.def.coinName || 'pièces'} ! (${have}/${gate})`;
    } else if (rule === 'lives' && (this.lives > 4 || this.hearts !== 1)) {
      // Prairie : avoir déjà perdu au moins une vie (4 vies ou moins) ET n'avoir plus qu'1 cœur
      rejection = 'Victoire impossible : trouve la bonne façon';
    } else if (rule === 'switch' && !(this.level.switchBox && this.level.switchBox.activated)) {
      rejection = this.level.rave ? 'Pas de musique, pas de fête : retrouve la sono cachée (↓)' : 'Trop sombre : enclenche l\'armoire électrique (↓)';
    }
    const ms = this.def.mission;
    if (!rejection && ms && this.missionCount < ms.need) rejection = ms.rejectFn ? ms.rejectFn(ms.need - this.missionCount) : `${ms.reject} (${this.missionCount}/${ms.need})`;
    if (!this.hiddenFound && this.def.hidden) {
      const hid = `${this.def.hidden.icon} ${this.def.hidden.name}`;
      rejection = rejection ? `${rejection}  +  objet caché : ${hid}` : `Il te manque l'objet caché : ${hid} (casse des briques !)`;
    }
    const bossAlive = this.level.arena && this.level.boss && this.level.boss.state !== BossPigState.DEFEATED;
    if (!rejection && bossAlive && !skipBoss) rejection = 'Bats d\'abord le boss !';
    return rejection;
  }

  /** La porte de fin : on se place devant et on appuie sur ↓. Fermée : le message dit ce qui manque, sans rebond. */
  checkFlagPoleCollision() {
    const flag = this.level.flagPole;
    const p = this.player;
    const rejection = this.doorRejection();
    this.doorReady = !rejection && !flag.isTriggered;
    const T = TILE_SIZE;
    const zone = { left: flag.x - 15, top: GROUND_Y - 104, right: flag.x + 45, bottom: GROUND_Y };
    this.doorNear = !p.isDead && !flag.isTriggered && overlaps(p.bounds(), zone);
    if (!this.doorNear || this.doorTimer > 0 || this.status !== GameStatus.PLAYING) return;
    if (!this.inputDown) return;
    if (rejection) {
      if (this.flagRejectionTimer <= 0) {
        this.audio.playBump();
        this.flagRejectionMessage = rejection;
        this.flagRejectionTimer = 3.0;
        this.levelAnnouncementMessage = null; this.levelAnnouncementTimer = 0; // ce qui manque passe avant tout autre bandeau
      }
      return;
    }
    // Escape game : le clavier à code s'ouvre avant la porte
    if (this.def.keypad && !this.keypadOk && !this.kid) { this.keypadOpen = true; this.inputDown = false; return; }
    // La porte s'ouvre, le héros entre
    flag.isTriggered = true;
    this.doorTimer = 0.7;
    p.vx = 0;
    p.x = flag.x + 15 - p.width / 2;
    this.audio.playWarp?.();
  }

  // ---------------------------------------------------------------- objectifs remplis, flèche vers le boss, vortex
  hasConditions() { if (this.kid) return false; return !!(this.def.mission || this.def.hidden || this.def.coinGate || this.def.flagRule); }

  updateObjectives(dt) {
    const L = this.level; const p = this.player; const T = TILE_SIZE;
    if (!L.arena || !L.boss || p.isDead || this.status !== GameStatus.PLAYING) return;
    const bossDown = L.boss.state === BossPigState.DEFEATED;
    const objOk = this.hasConditions() ? !this.doorRejection(true) : true;
    // Signal « objectifs remplis » : une seule fois, jingle un peu après le son du dernier objet ramassé
    if (objOk && this.hasConditions() && !this.objAnnounced) {
      this.objAnnounced = true; this.objDelay = 0.6;
    }
    if (this.objDelay > 0) {
      this.objDelay -= dt;
      if (this.objDelay <= 0) {
        this.audio.playVictory?.();
        const bd = L.boss.state === BossPigState.DEFEATED;
        this.levelAnnouncementMessage = bd ? '🚪 PORTE OUVERTE : FONCE !' : '✅ OBJECTIFS REMPLIS : DIRECTION LE BOSS !';
        this.levelAnnouncementTimer = 3.2;
      }
    }
    // Flèche clignotante au bord de l'écran, côté arène, tant que l'arène n'est pas en vue
    const arenaCx = L.arena.left;
    this.bossArrow = objOk && !bossDown && this.objAnnounced && !(this.objDelay > 0)
      ? (arenaCx > this.cameraX + this.viewW - 30 ? 1 : (arenaCx < this.cameraX ? -1 : 0)) : 0;
    // Vortex : tout est fait (boss vaincu), et on est dans les 80 % du début du niveau
    const flag = L.flagPole;
    const far = p.x < flag.x * 0.8;
    if (!(objOk && bossDown && far) || flag.isTriggered) { this.vortex = null; this.vortexNear = false; this.vortexArrow = 0; return; }
    if (this.vortex && Math.abs(this.vortex.x - p.x) > this.viewW * 1.4) this.vortex = null; // il se replace près de toi
    if (!this.vortex) this.vortex = this.placeVortex();
    const v = this.vortex;
    if (v && !this.vortexSeen) { // première apparition : on prévient, sinon il passe inaperçu
      this.vortexSeen = true;
      this.audio.playVictory?.();
      this.levelAnnouncementMessage = '🌀 VORTEX OUVERT : ↓ DESSUS POUR ALLER À LA PORTE'; this.levelAnnouncementTimer = 4;
    }
    this.vortexArrow = v ? (v.x > this.cameraX + this.viewW - 30 ? 1 : (v.x < this.cameraX + 30 ? -1 : 0)) : 0;
    this.vortexNear = !!v && p.isGrounded && Math.abs((p.x + p.width / 2) - v.x) < 34;
    if (v) v.t += dt;
    if (this.vortexNear && this.inputDown && !(this.teleportFx > 0)) {
      p.x = flag.x - 74; p.y = GROUND_Y - p.height; p.vx = 0; p.vy = 0; p.isGrounded = true;
      p.invincibilityTimer = Math.max(p.invincibilityTimer, 1.5);
      this.teleportFx = 0.6; this.vortex = null; this.vortexNear = false; this.vortexArrow = 0;
      this.cameraX = clamp(p.x - this.viewW * 0.41, 0, Math.max(0, L.levelWidth - this.viewW));
      this.audio.playWarp?.();
    }
  }

  /** Cherche un bout de sol plat et libre près du joueur (rien dessus, ni ennemi, ni piège, ni trou). */
  placeVortex() {
    const L = this.level; const p = this.player; const T = TILE_SIZE;
    const flag = L.flagPole;
    const ground = (x) => L.blocks.some((b) => b.type === BlockType.GROUND && b.y >= 300 && x >= b.x && x < b.x + b.width);
    const solidAbove = (x) => L.blocks.some((b) => b.type !== BlockType.GROUND && b.y + b.height > GROUND_Y - 110 && b.y < GROUND_Y && x + 36 > b.x && x - 36 < b.x + b.width);
    // tier 0 = tout propre ; 1 = on tolère un ennemi proche (il bouge) ; 2 = + boue et pièges à feu ; 3 = + blocs au-dessus ; 4 = juste du sol.
    // Les ressorts, tuyaux et pièges au sol ne sont tolérés qu'au dernier cran (un ressort catapulte le héros hors du vortex).
    const free = (x, tier) => {
      if (x < 80 || x > flag.x * 0.78 || (L.arena && x > L.arena.left - 100 && x < L.arena.right + 100)) return false;
      if (![-36, -18, 0, 18, 36].every((d) => ground(x + d))) return false;
      if (tier >= 4) return true;
      if (L.pipes?.some((q) => Math.abs(q.x + (q.width ?? 60) / 2 - x) < 80)) return false;
      if ((L.hazards || []).some((h) => x > h.x - 50 && x < h.x + (h.w ?? 40) + 50)) return false;
      if ((L.springs || []).some((s) => Math.abs(s.x - x) < 70)) return false;
      if (tier < 3 && solidAbove(x)) return false;
      if (tier < 2) {
        if ((L.fireTraps || []).some((f) => Math.abs(f.x - x) < 90)) return false;
        if ((L.mud || []).some((m) => x > m.x - 40 && x < m.x + (m.width ?? 80) + 40)) return false;
      }
      if (tier < 1 && L.enemies.some((n) => n.isAlive && Math.abs(n.x - x) < 110)) return false;
      return true;
    };
    const cx = p.x + p.width / 2;
    // d'abord dans l'écran visible, le plus près possible de toi (mais pas collé) ; on assouplit les règles plutôt que de le mettre hors champ
    const lo = this.cameraX + 70; const hi = this.cameraX + this.viewW - 70;
    for (let tier = 0; tier <= 4; tier++) {
      for (let d = 110; d <= this.viewW; d += 30) for (const s of [1, -1]) { const x = cx + s * d; if (x >= lo && x <= hi && free(x, tier)) return { x, t: 0 }; }
    }
    for (let tier = 0; tier <= 4; tier++) {
      for (let d = 60; d <= 900; d += 30) for (const s of [1, -1]) { const x = cx + s * d; if (free(x, tier)) return { x, t: 0 }; }
    }
    return null;
  }

  updateDoorEntry(dt) {
    if (!(this.doorTimer > 0)) return;
    const p = this.player; const flag = this.level.flagPole;
    this.doorTimer -= dt;
    p.vx = 0; p.x = flag.x + 15 - p.width / 2;
    p.doorAlpha = Math.max(0, this.doorTimer / 0.7);
    if (this.doorTimer > 0) return;
    this.doorTimer = 0; p.doorAlpha = 1;
    const next = nextLevelId(this.currentLevel);
    if (next) {
      this.lives = Math.min(5, this.lives + 1); // une seule vie offerte par niveau réussi
      this.score += 5000;
      this.floatingTexts.push(new FloatingText(flag.x + 20, p.y, `+5000 NIVEAU ${this.levelNumber} VALIDÉ !`, '#00E676'));
      this.audio.playVictory();
      this.completeLevel(this.currentLevel);
      this.loadLevel(next);
      return;
    }
    // Victoire ultime à la fin du dernier niveau : la porte se referme, pas de glissade
    this.status = GameStatus.VICTORY;
    flag.flagLowered = true;
    p.isVictorySliding = false;
    this.score += 5000;
    this.floatingTexts.push(new FloatingText(flag.x + 20, p.y, '+5000 VICTOIRE ULTIME !', '#00E676'));
    this.completeLevel(this.currentLevel);
    this.audio.stopBgm();
    if (this.def.tower) this.winScene = { t: 0, done: false, ev: {}, parts: [] }; // la tour : scène de victoire avant l'écran de fin
    else this.audio.playVictory();
  }

  /** Scène de victoire de la tour : la porte s'ouvre, le Concepteur pleure sur sa chaise, se lève et tape dans la main du héros. */
  updateWinScene(dt) {
    const w = this.winScene; w.t += dt;
    const at = (name, tt, fn) => { if (w.t >= tt && !w.ev[name]) { w.ev[name] = 1; fn(); } };
    at('door', 1.6, () => this.audio.playWarp?.());
    at('fan', 3.6, () => { this.audio.playVictory(); this.winConfetti(90, 40, 720, -10, 70); });
    at('stand', 6.4, () => this.audio.playJump?.());
    at('clap', 9.4, () => { this.audio.playCoin?.(); this.winConfetti(50, 420, 700, 250, -80); });
    if (w.t > 3.6 && w.t < 8 && Math.random() < dt * 27) this.winConfetti(1, 0, 760, -10, 40);
    for (const p of w.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.r += p.vr * dt; p.life -= dt; }
    w.parts = w.parts.filter((p) => p.life > 0 && p.y < 460);
    if (w.t >= 11.4) w.done = true;
  }
  winConfetti(n, x0, x1, y, vy0) {
    const cols = ['#FF5252', '#FFEB3B', '#69F0AE', '#40C4FF', '#E040FB', '#FFAB40', '#FFFFFF'];
    for (let i = 0; i < n; i++) this.winScene.parts.push({ x: x0 + (x1 - x0) * Math.random(), y, vx: (Math.random() - 0.5) * 160, vy: vy0 + Math.random() * 120, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, col: cols[i % cols.length], s: 5 + Math.random() * 5, life: 6 });
  }
  /** Un appui ou une touche passe la scène (après 1,5 s). */
  skipWinScene() { const w = this.winScene; if (w && !w.done && w.t > 1.5) { w.t = Math.max(w.t, 11.4); w.done = true; } }

  spawnLevel2CrossProjectiles() {
    const p = this.player;
    const camX = this.cameraX;
    const vw = this.viewW;

    // Météore qui tombe du ciel
    const meteorX = clamp(p.x + (this.grnd() * 400 - 200), camX - 50, camX + vw + 20);
    this.projectiles.push(new EnemyProjectile({
      id: this.projectileIdCounter++, x: meteorX, y: 15, vx: this.grnd() * 140 - 70, vy: 280, radius: 11,
    }));
    if (this.def.crossFire === 'rare') return; // espace : une seule météorite de temps en temps, pas de tir croisé

    // Tir croisé de droite à gauche
    const rightX = Math.min(camX + vw + 70, this.level.levelWidth);
    this.projectiles.push(new EnemyProjectile({
      id: this.projectileIdCounter++, x: rightX, y: 80 + this.grnd() * 220, vx: -310, vy: this.grnd() * 70 - 35, radius: 10,
    }));

    // Tir de gauche à droite
    if (this.grnd() < 0.6) {
      this.projectiles.push(new EnemyProjectile({
        id: this.projectileIdCounter++, x: Math.max(camX - 20, 0), y: 150 + this.grnd() * 150, vx: 290, vy: this.grnd() * 60 - 30, radius: 9,
      }));
    }
  }

  updateVictorySequence(dt) {
    if (this.winScene && !this.winScene.done) { this.updateWinScene(dt); return; }
    const flag = this.level.flagPole;
    const p = this.player;
    if (flag.flagY < flag.bottomY - 40) flag.flagY += 200 * dt;
    else flag.flagLowered = true;

    if (p.y < flag.bottomY - p.height) {
      p.y += 180 * dt;
    } else {
      p.isVictorySliding = false;
      p.facingRight = true;
      p.x += 120 * dt;
      p.walkCycle += dt * 10;
    }
  }

  updateEffects(dt) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 45 * dt;
      ft.life -= dt * 1.5;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }
}
