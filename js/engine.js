// Moteur de jeu (port fidèle de GameEngine.kt).
import {
  BlockType, BossPigState, Car, CoinItem, EnemyProjectile, BossProjectile, EnemyType, FallingDebris,
  FireTrapPhase, FloatingText, Particle, Player, overlaps, containsPoint,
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
    this.levelTime = 0;
    this.levelStartLives = 5;
    this.levelStartCoins = 0;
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

  loadLevel(levelId) {
    this.currentLevel = levelId;
    this.def = LEVEL_DEFS[levelId];
    this.level = this.def.generate();
    this.player.reset(80, GROUND_Y - 60);
    this.cameraX = 0;
    this.floatingTexts.length = 0;
    this.particles.length = 0;
    this.projectiles.length = 0;
    this.bossProjectiles.length = 0;
    this.fallingDebris.length = 0;
    this.flagRejectionMessage = null;
    this.flagRejectionTimer = 0;

    // Les vies et les cœurs sont conservés d'un niveau à l'autre (voir completeLevel / passage de drapeau)
    this.levelStartLives = this.lives;
    this.audio.setScene?.(this.currentLevel);
    if (this.def.announce) {
      this.levelAnnouncementMessage = this.def.announce;
      this.levelAnnouncementTimer = 3.2;
    }
    this.levelTime = 0;
    this.levelStartCoins = this.coinCount;
    this.levelTotalPigs = this.level.coins.length
      + this.level.blocks.filter((b) => b.type === BlockType.MYSTERY_ACTIVE).length;
    this.audio.startBgm();
  }

  resetGame(seed = this.seed) {
    this.seed = seed >>> 0;
    this.rng = mulberry32(this.seed);
    this.currentLevel = this.startLevel;
    this.flagRejectionMessage = null;
    this.flagRejectionTimer = 0;
    this.levelAnnouncementMessage = null;
    this.levelAnnouncementTimer = 0;
    this.loadLevel(this.startLevel);
    this.lives = 5;
    this.hearts = 5;
    this.score = 0;
    this.coinCount = 0;
    this.levelStartCoins = 0;
    this.levelStartLives = 5;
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

    if (this.heroId === 'SEB') {
      // Propulsion au gaz : +40 % d'impulsion + prout + fumée + onde de choc
      p.vy = -820 * 1.4 * (this.def.jumpScale ?? 1);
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
          enemy.stunTimer = 1.0;
          this.particles.push(new Particle(
            enemy.x + enemy.width / 2, enemy.y - 6, rnd() * 40 - 20, -30, '#FFEB3B', 0.6, 5,
          ));
        }
      }
    } else {
      p.vy = -820 * (this.def.jumpScale ?? 1);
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

    // Niveau 2 : projectiles croisés
    if (this.def.crossFire && this.status === GameStatus.PLAYING && !p.isDead
      && !(this.level.arena && p.x > this.level.arena.left - 250)) {
      this.level2HazardTimer += safeDt;
      if (this.level2HazardTimer >= (this.def.crossFire === 'light' ? 1.7 : 0.85)) {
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
          p.isSleeping = true;
          this.floatingTexts.push(new FloatingText(p.x + 8, p.y - 18, 'Zzz...', '#00E5FF'));
        }
      } else if (this.inputLeft || this.inputRight || this.inputJump || this.inputDown || Math.abs(p.vx) >= 5) {
        p.idleTimer = 0;
      }

      if (p.isSleeping) {
        this.mattZzzParticleTimer += safeDt;
        if (this.mattZzzParticleTimer >= 0.85) {
          this.mattZzzParticleTimer = 0;
          this.floatingTexts.push(new FloatingText(p.x + 12, p.y - 14, 'Zzz', '#00E5FF'));
        }
      }
    }

    // Vitesse : Max +60 %, Matt -20 %
    const heroMoveSpeed = hero === 'MAX' ? 260 * 1.6 : hero === 'MATT' ? 260 * 0.8 : 260;

    let targetVx = 0;
    if (p.isSleeping) {
      targetVx = 0;
    } else if (this.inputLeft && !this.inputRight) {
      p.facingRight = false;
      targetVx = -heroMoveSpeed;
    } else if (this.inputRight && !this.inputLeft) {
      p.facingRight = true;
      targetVx = heroMoveSpeed;
    }

    if (targetVx !== 0) {
      p.vx = targetVx;
      p.walkCycle += safeDt * 12;
    } else {
      // Max : inertie de patinoire. Friction par frame à 60 Hz, ramenée au temps réel
      // pour que le ressenti soit identique sur écrans 60/90/120/144 Hz.
      const friction = hero === 'MAX' ? 0.965 : 0.65;
      p.vx *= Math.pow(friction, safeDt * 60);
      if (Math.abs(p.vx) < 4) p.vx = 0;
    }

    // Assistance de vol tant que le saut est maintenu
    if (this.inputJump && p.isJumping && p.vy < 0 && p.jumpHeldTime < 0.25) {
      p.vy -= 420 * safeDt;
      p.jumpHeldTime += safeDt;
    }

    // Gravité
    p.vy += 1800 * (this.def.gravityScale ?? 1) * safeDt;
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

    // Plafond : le héros ne sort jamais de l'écran par le haut (sauts en rafale compris)
    if (p.y < 0) {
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
    this.checkProjectileCollisions();
    this.updateBoss(safeDt);
    if (this.level.arena && this.audio.setScene) {
      const bb = this.level.boss;
      const fighting = bb.state !== BossPigState.DEFEATED && this.player.x > this.level.arena.left - 300;
      this.audio.setScene(fighting ? 'boss' : this.currentLevel);
    }
    this.updateSwitchBox(safeDt);
    this.checkFlagPoleCollision();

    // Caméra
    const targetCamX = clamp(p.x - this.viewW * 0.41, 0, Math.max(0, this.level.levelWidth - this.viewW));
    this.cameraX += (targetCamX - this.cameraX) * (1 - Math.pow(0.001, safeDt));
  }

  // ---------------------------------------------------------------- pièges
  updateFireTraps(dt) {
    const p = this.player;
    const pBounds = p.bounds();
    for (const trap of this.level.fireTraps) {
      const prevPhase = trap.currentPhase();
      trap.cycleTime += dt;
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
          const isImmune = (this.heroId === 'MATT' && p.isSleeping) || (this.heroId === 'SANDY' && p.rageTimer > 0);
          if (!isImmune && overlaps(pBounds, trap.lethalBounds()) && p.invincibilityTimer <= 0 && !p.isDead) {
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
    if (alive) {
      for (const z of lvl.trafficZones) {
        if (pcx < z.from * TILE_SIZE || pcx > z.to * TILE_SIZE) continue;
        z.timer -= dt;
        if (z.timer > 0) continue;
        z.timer = z.interval * (0.8 + this.grnd() * 0.5);
        const speed = z.speed + this.grnd() * 70;
        const color = CAR_COLORS[Math.floor(this.grnd() * CAR_COLORS.length)];
        lvl.cars.push(new Car({
          id: this.carIdCounter++, x: this.cameraX + this.viewW + 70, y: GROUND_Y - 46, vx: -speed, color,
        }));
        if (this.grnd() < 0.5) this.audio.playHonk();
      }
    }

    // Déplacement + contact
    const pb = p.bounds();
    for (const car of lvl.cars) {
      if (!car.active) continue;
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
        this.audio.playHonk();
        this.takeHeartDamage();
        if (p.invincibilityTimer > 0) { p.vy = -380; p.vx = -240; p.isGrounded = false; }
      }
    }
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
                this.audio.playStomp();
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

    for (const block of this.level.blocks) {
      if (!block.overlapsRect(pBounds)) continue;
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
          this.audio.playBump();
          this.spawnBrickDebris(block.x + block.width / 2, block.y + block.height / 2);
        } else if (block.type === BlockType.MYSTERY_ACTIVE) {
          block.bumpOffset = 12;
          block.bumpVelocity = -120;
          block.type = BlockType.MYSTERY_EMPTY;
          this.score += 100;
          this.coinCount++;
          this.audio.playCoin();
          this.floatingTexts.push(new FloatingText(block.x + 8, block.y - 20, `+100 ${this.def.icon || '🪙'}`, '#FFD54F'));
          this.particles.push(new Particle(block.x + block.width / 2, block.y - 10, 0, -400, '#FFD54F', 0.5, 14));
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
          this.audio.playStomp();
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
      this.coinCount++;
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

      // Onde de choc de Seb : l'ennemi reste figé
      if (enemy.stunTimer > 0) {
        enemy.stunTimer -= dt;
        continue;
      }

      enemy.animTimer += dt * 8;

      switch (enemy.type) {
        case EnemyType.GROUND_WALKER: {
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
          if (!groundAhead) enemy.vx = -enemy.vx;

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
          enemy.x += enemy.vx * dt;
          enemy.y = enemy.baseY + Math.sin(enemy.animTimer * 0.45) * 45;
          if (enemy.x < 100 || enemy.x > this.level.levelWidth - 200) enemy.vx = -enemy.vx;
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
      if (overlaps(pBounds, enemy.bounds())) {
        // Sandy en rage : pulvérise tout
        if (this.heroId === 'SANDY' && p.rageTimer > 0) {
          enemy.isSquished = true;
          enemy.squishTimer = 0.4;
          this.score += 200;
          this.audio.playStomp();
          this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, 'PULVÉRISÉ ! 💢', '#FF1744'));
          for (let i = 0; i < 8; i++) {
            this.particles.push(new Particle(
              enemy.x + enemy.width / 2, enemy.y + enemy.height / 2, rnd() * 200 - 100, rnd() * 200 - 100, '#FF1744', 0.5, 7,
            ));
          }
          continue;
        }

        // Matt en sieste : immunisé
        if (this.heroId === 'MATT' && p.isSleeping) continue;

        const playerFoot = p.y + p.height;
        const isDownwardStomp = p.vy > 0 && (playerFoot - enemy.y) < 24 && enemy.type !== EnemyType.SHOOTER;
        if (isDownwardStomp) {
          enemy.isSquished = true;
          enemy.squishTimer = 0.5;
          p.vy = -750;
          this.score += 200;
          this.audio.playStomp();
          this.floatingTexts.push(new FloatingText(enemy.x, enemy.y - 18, '+200', '#FF9800'));
        } else if (p.invincibilityTimer <= 0 && !p.isDead) {
          this.takeHeartDamage();
        }
      }
    }
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      if (!proj.active) {
        this.projectiles.splice(i, 1);
        continue;
      }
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

  // ---------------------------------------------------------------- boss
  updateBoss(dt) {
    const boss = this.level.boss;
    if (boss.state === BossPigState.DEFEATED && boss.shrinkScale <= 0) return;
    if (boss.kind !== 'pig') { this.updateKindBoss(boss, dt); return; }

    const p = this.player;
    const pBounds = p.bounds();
    const arenaLeft = 85 * TILE_SIZE + 40;
    const arenaRight = 97 * TILE_SIZE - 20;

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
          boss.state = BossPigState.STUNNED;
          boss.stateTimer = 0;
          this.audio.playBump();
          this.spawnStunnedStars(boss.x + boss.width / 2, boss.y - 12);
        } else if (boss.vx > 0 && boss.x + boss.width >= arenaRight) {
          boss.x = arenaRight - boss.width;
          boss.vx = 0;
          boss.state = BossPigState.STUNNED;
          boss.stateTimer = 0;
          this.audio.playBump();
          this.spawnStunnedStars(boss.x + boss.width / 2, boss.y - 12);
        }
        break;

      case BossPigState.STUNNED:
        if (boss.stateTimer > 2.5) {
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
      boss.beam = null;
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
      case 'shark': set('SINK'); break;
      case 'alien': set('VANISH'); break;
      default: break;
    }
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

    switch (boss.kind) {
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
              this.audio.playBump(); this.spawnStunnedStars(cx(), boss.y - 12);
              go('LANDED');
            } else { boss.x += (dx / dist) * step; boss.y += (dy / dist) * step; }
            break;
          }
          case 'LANDED':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.6) go('ASCEND');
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
            if (t > 2.4) go('BULBS');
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
            if (t > 1.7) go('BOW');
            break;
          }
          case 'BOW':
            boss.height = 90; boss.y = GROUND_Y - 90; boss.vulnerable = true; face();
            if (Math.random() < 0.25) this.particles.push(new Particle(cx() + (Math.random() * 50 - 25), boss.y + 6, Math.random() * 140 - 70, -120, '#FFE14D', 0.35, 3));
            if (t > 2.6) { boss.height = boss.fullH; boss.y = GROUND_Y - boss.fullH; go('WALK'); }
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
              if (boss.afterLand === 'STUN') this.spawnStunnedStars(cx(), boss.y - 12);
              go(boss.afterLand || 'STUN');
            }
            break;
          case 'STUN':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.4) go('HAIR');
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
        switch (boss.state) {
          case 'INTRO': setH(0); boss.fx = mid; if (t >= 1.0) go('SWIM'); break;
          case 'SWIM': {
            setH(0);
            boss.fx = clamp(boss.fx + (Math.sign(pcx - boss.fx) || 1) * 280 * dt, AL + 30, AR - 30);
            if (Math.random() < 0.6) this.particles.push(new Particle(boss.fx + (Math.random() * 30 - 15), GROUND_Y - 2, Math.random() * 60 - 30, -70 - Math.random() * 40, '#E8CF8A', 0.35, 4));
            if (Math.abs(pcx - boss.fx) < 55 || t > 2.2) {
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
            setH(full); boss.x = boss.fx - w / 2; boss.vulnerable = true; face();
            if (t > 2.4) go('SINK');
            break;
          case 'SINK':
            setH(Math.max(0, full * (1 - t / 0.35)));
            if (t >= 0.35) { setH(0); go('COOL'); }
            break;
          case 'COOL': setH(0); if (t > 0.9) go('SWIM'); break;
          default: break;
        }
        break;
      }
      // ---- Cyclope galactique : se téléporte, charge son œil, balaie le sol d'un rayon, s'étourdit
      case 'alien': {
        switch (boss.state) {
          case 'INTRO': face(); if (t >= 1.2) go('VANISH'); break;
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
          case 'APPEAR': boss.alpha = Math.min(1, t / 0.4); face(); if (t >= 0.4) go('AIM'); break;
          case 'AIM': boss.alpha = 1; face(); if (t > 0.9) { this.audio.playFlameWhoosh(); go('BEAM'); } break;
          case 'BEAM': {
            boss.alpha = 1;
            const eyeX = boss.isFacingLeft ? boss.x + 10 : boss.x + w - 10;
            const x1 = boss.isFacingLeft ? AL - 60 : eyeX;
            const x2 = boss.isFacingLeft ? eyeX : AR + 60;
            boss.beam = { left: x1, right: x2, top: GROUND_Y - 56, bottom: GROUND_Y - 34 };
            if (!p.isDead && p.invincibilityTimer <= 0 && overlaps(p.bounds(), boss.beam)) this.takeHeartDamage();
            if (t > 1.0) { boss.beam = null; go('DIZZY'); }
            break;
          }
          case 'DIZZY':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.4) go('VANISH');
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
            if (t > 0.8) { boss.targetX = clamp(pcx - w / 2, AL, AR - w); go('SWOOP'); this.audio.playRageSound(); }
            break;
          case 'SWOOP': {
            const dx = boss.targetX - boss.x; const dy = (GROUND_Y - boss.height) - boss.y;
            const dist = Math.hypot(dx, dy); const step = 600 * dt;
            if (dist <= step) {
              boss.x = boss.targetX; boss.y = GROUND_Y - boss.height;
              this.audio.playBump(); this.audio.playFlameWhoosh();
              this.bossShot(boss.x, GROUND_Y - 14, -260, 0, 'flame', { ground: true, radius: 13 });
              this.bossShot(boss.x + w, GROUND_Y - 14, 260, 0, 'flame', { ground: true, radius: 13 });
              this.spawnStunnedStars(cx(), boss.y - 12);
              go('LAND');
            } else { boss.x += (dx / dist) * step; boss.y += (dy / dist) * step; }
            break;
          }
          case 'LAND':
            boss.vulnerable = true; this.bossStars(boss);
            if (t > 2.6) go('ASCEND');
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
      && !(boss.kind === 'alien' && boss.alpha < 0.6)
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
  takeHeartDamage() {
    const p = this.player;
    const hero = this.heroId;

    if (hero === 'MATT' && p.isSleeping) return;
    if (hero === 'SANDY' && p.rageTimer > 0) return;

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

  triggerLifeLoss(fellInPit) {
    const p = this.player;
    this.lives--;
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
      p.reset(p.lastSafeX, p.lastSafeY);
      p.invincibilityTimer = 2.0;
      p.lifeLostPopupTimer = 1.8;
    } else {
      this.status = GameStatus.GAME_OVER;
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
      this.floatingTexts.push(new FloatingText(box.x - 40, box.y - 14, 'ÉCLAIRAGE RÉTABLI ! +500', '#FFE14D'));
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
      pigs: this.coinCount - this.levelStartCoins,
      totalPigs: this.levelTotalPigs,
      livesLost: Math.max(0, this.levelStartLives - this.lives),
      time: this.levelTime,
      seed: this.seed,
    });
  }

  checkFlagPoleCollision() {
    const flag = this.level.flagPole;
    const p = this.player;
    if (flag.isTriggered || !overlaps(p.bounds(), flag.bounds())) return;

    const rule = this.def.flagRule;
    let rejection = null;
    if (rule === 'lives' && (this.lives > 4 || this.hearts !== 1)) {
      // Prairie : avoir déjà perdu au moins une vie (4 vies ou moins) ET n'avoir plus qu'1 cœur
      rejection = 'Victoire impossible : trouve la bonne façon';
    } else if (rule === 'switch' && !(this.level.switchBox && this.level.switchBox.activated)) {
      rejection = 'Trop sombre : enclenche l\'armoire électrique (↓)';
    }
    const bossAlive = this.level.arena && this.level.boss && this.level.boss.state !== BossPigState.DEFEATED;
    if (!rejection && bossAlive) rejection = 'Bats d\'abord le boss !';
    if (rejection) {
      p.vx = -340;
      p.vy = -380;
      p.isGrounded = false;
      this.audio.playBump();
      this.flagRejectionMessage = rejection;
      this.flagRejectionTimer = 3.0;
      return;
    }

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

    // Victoire ultime à la fin du dernier niveau
    flag.isTriggered = true;
    this.status = GameStatus.VICTORY;
    p.isVictorySliding = true;
    p.vx = 0;
    p.vy = 160;
    p.x = flag.x - 14;

    const heightRatio = (flag.bottomY - p.y) / (flag.bottomY - flag.topY);
    const bonus = clamp(Math.trunc(heightRatio * 5000), 1000, 10000);
    this.score += bonus;
    this.floatingTexts.push(new FloatingText(flag.x + 20, p.y, `+${bonus} VICTOIRE ULTIME !`, '#00E676'));
    this.completeLevel(this.currentLevel);

    this.audio.stopBgm();
    this.audio.playVictory();
  }

  spawnLevel2CrossProjectiles() {
    const p = this.player;
    const camX = this.cameraX;
    const vw = this.viewW;

    // Météore qui tombe du ciel
    const meteorX = clamp(p.x + (this.grnd() * 400 - 200), camX - 50, camX + vw + 20);
    this.projectiles.push(new EnemyProjectile({
      id: this.projectileIdCounter++, x: meteorX, y: 15, vx: this.grnd() * 140 - 70, vy: 280, radius: 11,
    }));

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
