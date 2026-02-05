/**
 * STAR DEFENDER - Core Game Logic
 * A procedural canvas shooter.
 */

/* --- CONFIGURATION --- */
const CONFIG = {
    playerSpeed: 350,
    playerFireRate: 0.15,
    playerInvulnerabilityTime: 2.0,
    bulletSpeed: 700,
    enemySpawnRate: 1.5,
    bossSpawnScoreInterval: 4000,
    colors: {
        primary: '#00f3ff',
        secondary: '#bc13fe',
        danger: '#ff2a6d',
        nonCancellable: '#9d00ff', // Purple
        success: '#00ff9d',
        white: '#ffffff',
        boss: '#ff0000'
    }
};

/* --- UTILS --- */
const MathUtils = {
    lerp: (a, b, t) => a + (b - a) * t,
    clamp: (val, min, max) => Math.max(min, Math.min(max, val)),
    rand: (min, max) => Math.random() * (max - min) + min,
    randInt: (min, max) => Math.floor(Math.random() * (max - min + 1) + min)
};

/* --- INPUT HANDLING --- */
class InputHandler {
    constructor() {
        this.keys = {};
        this.mouse = { x: 0, y: 0, down: false };
        this.justPressed = {};

        window.addEventListener('keydown', e => {
            this.keys[e.code] = true;
            this.justPressed[e.code] = true;
        });
        window.addEventListener('keyup', e => {
            this.keys[e.code] = false;
            this.justPressed[e.code] = false;
        });
        window.addEventListener('mousedown', () => this.mouse.down = true);
        window.addEventListener('mouseup', () => this.mouse.down = false);
        window.addEventListener('touchstart', () => this.mouse.down = true);
        window.addEventListener('touchend', () => this.mouse.down = false);
    }

    isDown(keyCodes) {
        if (this.mouse.down && keyCodes.includes('Space')) return true;
        return keyCodes.some(code => this.keys[code]);
    }

    isJustPressed(keyCode) {
        if (this.justPressed[keyCode]) {
            this.justPressed[keyCode] = false; // Consume event
            return true;
        }
        return false;
    }

    getAxis() {
        let x = 0, y = 0;
        if (this.isDown(['ArrowLeft', 'KeyA'])) x -= 1;
        if (this.isDown(['ArrowRight', 'KeyD'])) x += 1;
        if (this.isDown(['ArrowUp', 'KeyW'])) y -= 1;
        if (this.isDown(['ArrowDown', 'KeyS'])) y += 1;

        if (x !== 0 || y !== 0) {
            const length = Math.sqrt(x * x + y * y);
            x /= length;
            y /= length;
        }
        return { x, y };
    }
}

/* --- GAME ENTITIES --- */
class Entity {
    constructor(x, y, radius, color) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.color = color;
        this.markedForDeletion = false;
    }

    update(dt) { }

    draw(ctx) {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = this.color;
        ctx.fill();
        ctx.closePath();
    }
}

class Player extends Entity {
    constructor(game) {
        super(game.width / 2, game.height - 100, 15, CONFIG.colors.primary);
        this.game = game;
        this.fireTimer = 0;

        // Upgradable Stats
        this.stats = {
            maxHealth: 100,
            health: 100,
            bulletLevel: 1, // 1: Single, 2: Double, 3: Spread
            fireRateMultiplier: 1.0,
            repairKits: 1
        };

        this.invulnerabilityTimer = 0;
    }

    update(dt) {
        // Movement
        const axis = this.game.input.getAxis();
        this.x += axis.x * CONFIG.playerSpeed * dt;
        this.y += axis.y * CONFIG.playerSpeed * dt;
        this.x = MathUtils.clamp(this.x, this.radius, this.game.width - this.radius);
        this.y = MathUtils.clamp(this.y, this.radius, this.game.height - this.radius);

        // Shooting
        this.fireTimer -= dt;
        if ((this.game.input.isDown(['Space', 'Enter']) || this.game.input.mouse.down) && this.fireTimer <= 0) {
            this.shoot();
            this.fireTimer = CONFIG.playerFireRate / this.stats.fireRateMultiplier;
        }

        // Repair Kit
        if (this.game.input.isJustPressed('KeyC')) {
            this.useRepairKit();
        }

        // Invulnerability
        if (this.invulnerabilityTimer > 0) {
            this.invulnerabilityTimer -= dt;
        }
    }

    shoot() {
        if (this.stats.bulletLevel === 1) {
            this.game.spawnBullet(this.x, this.y - 20, -1);
        } else if (this.stats.bulletLevel === 2) {
            this.game.spawnBullet(this.x - 10, this.y - 15, -1);
            this.game.spawnBullet(this.x + 10, this.y - 15, -1);
        } else if (this.stats.bulletLevel >= 3) {
            this.game.spawnBullet(this.x, this.y - 20, -1);
            this.game.spawnBullet(this.x - 10, this.y - 15, { vx: -0.2, vy: -0.9 }, false);
            this.game.spawnBullet(this.x + 10, this.y - 15, { vx: 0.2, vy: -0.9 }, false);
        }
    }

    useRepairKit() {
        if (this.stats.repairKits > 0 && this.stats.health < this.stats.maxHealth) {
            this.stats.repairKits--;
            this.stats.health = Math.min(this.stats.health + 50, this.stats.maxHealth);
            this.game.ui.updateHealth(this.stats.health, this.stats.maxHealth);
            this.game.ui.updateRepair(this.stats.repairKits);
            this.game.spawnExplosion(this.x, this.y, CONFIG.colors.success); // Green visual heal
        }
    }

    draw(ctx) {
        if (this.invulnerabilityTimer > 0 && Math.floor(Date.now() / 100) % 2 === 0) return;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.color;

        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(15, 15);
        ctx.lineTo(0, 10);
        ctx.lineTo(-15, 15);
        ctx.closePath();
        ctx.fillStyle = this.color;
        ctx.fill();

        // Details based on upgrade
        if (this.stats.bulletLevel > 1) {
            ctx.fillStyle = CONFIG.colors.secondary;
            ctx.fillRect(-18, 5, 5, 15);
            ctx.fillRect(13, 5, 5, 15);
        }

        ctx.beginPath();
        ctx.moveTo(-5, 15);
        ctx.lineTo(0, 25 + Math.random() * 10);
        ctx.lineTo(5, 15);
        ctx.fillStyle = '#fff';
        ctx.fill();

        ctx.restore();
    }

    takeDamage(amount) {
        if (this.invulnerabilityTimer > 0) return;
        this.stats.health -= amount;
        this.game.ui.updateHealth(this.stats.health, this.stats.maxHealth);
        this.game.shake(20);
        this.invulnerabilityTimer = CONFIG.playerInvulnerabilityTime;
        if (this.stats.health <= 0) {
            this.stats.health = 0;
            this.game.gameOver();
        } else {
            this.game.spawnExplosion(this.x, this.y, this.color);
        }
    }
}

class Bullet extends Entity {
    constructor(x, y, direction, isEnemy = false, speedMultiplier = 1, cancellable = true) {
        let color = isEnemy ? (cancellable ? CONFIG.colors.danger : CONFIG.colors.nonCancellable) : CONFIG.colors.primary;
        super(x, y, 4, color);
        this.direction = direction;
        this.isEnemy = isEnemy;
        this.cancellable = cancellable;
        this.tail = [];
        this.speed = CONFIG.bulletSpeed * speedMultiplier;
        this.damage = 1;

        this.vx = 0;
        this.vy = 0;
        if (typeof direction === 'object' && direction.vx !== undefined) {
            this.vx = direction.vx * this.speed;
            this.vy = direction.vy * this.speed;
        } else {
            this.vy = this.speed * direction;
        }
        this.prevX = x;
        this.prevY = y;
    }

    update(dt) {
        this.prevX = this.x;
        this.prevY = this.y;

        if (this.vx !== 0 || (this.vy !== 0 && typeof this.direction === 'object')) {
            this.x += this.vx * dt;
            this.y += this.vy * dt;
        } else {
            this.y += this.vy * dt;
        }

        this.tail.push({ x: this.x, y: this.y, alpha: 1 });
        if (this.tail.length > 5) this.tail.shift();
        this.tail.forEach(t => t.alpha -= dt * 5);

        if (this.y < -50 || this.y > window.innerHeight + 50 || this.x < -50 || this.x > window.innerWidth + 50) {
            this.markedForDeletion = true;
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();

        this.tail.forEach(t => {
            if (t.alpha > 0) {
                ctx.globalAlpha = t.alpha;
                ctx.beginPath();
                ctx.arc(t.x, t.y, this.radius * 0.8, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        ctx.restore();
    }
}

class Enemy extends Entity {
    constructor(game, type = 'RAMMER') {
        super(MathUtils.rand(20, game.width - 20), -30, 20, CONFIG.colors.danger);
        this.game = game;
        this.type = type;
        this.speed = MathUtils.rand(100, 200);
        this.health = 3; // Constant HP
        this.wobble = Math.random() * Math.PI * 2;
        this.fireTimer = MathUtils.rand(0.5, 2.0);

        if (type === 'SHOOTER') {
            this.color = CONFIG.colors.secondary;
            this.speed *= 0.7; // Slower
        }
    }

    update(dt) {
        this.y += this.speed * dt;
        this.x += Math.cos(this.wobble) * 2;
        this.wobble += 3 * dt;

        if (this.type === 'SHOOTER') {
            this.fireTimer -= dt;
            if (this.fireTimer <= 0) {
                this.game.spawnBullet(this.x, this.y + 20, 1, true, 0.6, true);
                this.fireTimer = MathUtils.rand(1.5, 3.0) / Math.sqrt(this.game.wave); // Faster fire rate per wave
            }
        }

        if (this.y > this.game.height + 50) {
            this.markedForDeletion = true;
        }
    }

    takeDamage(amount) {
        this.health -= amount;
        if (this.health <= 0) {
            this.markedForDeletion = true;
            this.game.addScore(100 * (this.type === 'SHOOTER' ? 2 : 1));
            this.game.spawnExplosion(this.x, this.y, this.color);
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.shadowBlur = 15;
        ctx.shadowColor = this.color;
        ctx.fillStyle = this.color;

        if (this.type === 'RAMMER') {
            ctx.beginPath();
            ctx.moveTo(0, 15);
            ctx.lineTo(15, -15);
            ctx.lineTo(0, -5);
            ctx.lineTo(-15, -15);
            ctx.closePath();
            ctx.fill();
        } else {
            // Shooter shape
            ctx.beginPath();
            ctx.moveTo(0, 20);
            ctx.lineTo(15, -10);
            ctx.lineTo(0, 0);
            ctx.lineTo(-15, -10);
            ctx.closePath();
            ctx.fill();
        }
        ctx.restore();
    }
}

class Boss extends Entity {
    constructor(game) {
        super(game.width / 2, -100, 50, CONFIG.colors.boss);
        this.game = game;
        // Boss Scaling: HP doubled every 2 waves roughly, or simple linear
        this.health = 250 * (1 + (game.wave * 0.5));
        this.maxHealth = this.health;
        this.state = 'ENTERING';
        this.targetY = 150;
        this.attackTimer = 1.0;
        this.vx = 100 * (1 + (game.wave * 0.1)); // Faster movement
    }

    update(dt) {
        if (this.state === 'ENTERING') {
            this.y = MathUtils.lerp(this.y, this.targetY, dt * 2);
            if (Math.abs(this.y - this.targetY) < 5) this.state = 'FIGHTING';
        } else if (this.state === 'FIGHTING') {
            this.x += this.vx * dt;
            if (this.x > this.game.width - this.radius || this.x < this.radius) this.vx *= -1;

            this.attackTimer -= dt;
            if (this.attackTimer <= 0) {
                this.attack();
                // Attack frequency scales with wave
                const minTimer = Math.max(0.5, 1.5 - (this.game.wave * 0.1));
                const maxTimer = Math.max(1.0, 3.0 - (this.game.wave * 0.2));
                this.attackTimer = MathUtils.rand(minTimer, maxTimer);
            }
        }
    }

    attack() {
        const pattern = MathUtils.randInt(0, 1);
        if (pattern === 0) {
            // Ring - Non-cancellable
            const bullets = 16 + this.game.wave * 2; // More bullets
            for (let i = 0; i < bullets; i++) {
                const angle = (Math.PI * 2 / bullets) * i;
                // Purple (non-cancellable) bullets
                this.game.spawnBullet(this.x, this.y, { vx: Math.cos(angle), vy: Math.sin(angle) }, true, 0.4, false);
            }
        } else {
            // Player aimed spread - Cancellable (Red)
            const dx = this.game.entities.player.x - this.x;
            const dy = this.game.entities.player.y - this.y;
            const angle = Math.atan2(dy, dx);

            for (let i = -1; i <= 1; i++) {
                const a = angle + i * 0.2;
                this.game.spawnBullet(this.x, this.y, { vx: Math.cos(a), vy: Math.sin(a) }, true, 0.8, true);
            }
        }
    }

    takeDamage(amount) {
        if (this.health <= 0) return;
        this.health -= amount;
        this.game.ui.updateBossHealth(this.health, this.maxHealth);
        if (this.health <= 0) {
            this.markedForDeletion = true;
            this.game.addScore(5000 * this.game.wave);
            this.game.spawnExplosion(this.x, this.y, this.color, 100);
            this.game.bossDefeated();
        }
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.shadowBlur = 30;
        ctx.shadowColor = this.color;
        const time = Date.now() / 1000;
        ctx.rotate(time);

        ctx.fillStyle = this.color;
        ctx.fillRect(-30, -30, 60, 60);

        ctx.rotate(-time * 2);
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(0, 0, 50 + Math.sin(time * 10) * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }
}

class Particle extends Entity {
    constructor(x, y, color) {
        super(x, y, MathUtils.rand(1, 4), color);
        const angle = MathUtils.rand(0, Math.PI * 2);
        const speed = MathUtils.rand(50, 250);
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1.0;
        this.decay = MathUtils.rand(1, 3);
    }
    update(dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.life -= this.decay * dt;
        if (this.life <= 0) this.markedForDeletion = true;
    }
    draw(ctx) {
        ctx.globalAlpha = this.life;
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }
}

class StarBg {
    constructor(count, width, height) {
        this.stars = [];
        this.width = width;
        this.height = height;
        for (let i = 0; i < count; i++) {
            this.stars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                z: Math.random() * 2 + 0.5
            });
        }
    }
    update(dt, speed) {
        this.stars.forEach(star => {
            star.y += speed * star.z * dt;
            if (star.y > this.height) { star.y = 0; star.x = Math.random() * this.width; }
        });
    }
    draw(ctx) {
        ctx.fillStyle = '#fff';
        this.stars.forEach(star => {
            ctx.globalAlpha = Math.min(star.z * 0.3, 1);
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.z * 0.8, 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
    }
}

/* --- GAME ENGINE --- */
class Game {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.resize();

        this.input = new InputHandler();
        this.ui = {
            score: document.getElementById('score-display'),
            wave: document.getElementById('wave-display'),
            repair: document.getElementById('repair-display'),
            healthBar: document.getElementById('health-bar'),
            startScreen: document.getElementById('start-screen'),
            gameOverScreen: document.getElementById('game-over-screen'),
            finalScore: document.getElementById('final-score-display'),
            bossHud: document.getElementById('boss-hud'),
            bossHealthBar: document.getElementById('boss-health-bar'),
            upgradeScreen: document.getElementById('upgrade-screen'),
            upgradeOptions: document.getElementById('upgrade-options'),

            updateScore: (val) => this.ui.score.textContent = val.toString().padStart(6, '0'),
            updateWave: (val) => this.ui.wave.textContent = val,
            updateRepair: (val) => this.ui.repair.textContent = val,
            updateHealth: (current, max) => this.ui.healthBar.style.width = `${Math.max(0, (current / max) * 100)}%`,
            updateBossHealth: (current, max) => this.ui.bossHealthBar.style.width = `${Math.max(0, (current / max) * 100)}%`,
            showBossHud: (show) => this.ui.bossHud.classList.toggle('hidden', !show),
            toggleUpgrade: (show) => this.ui.upgradeScreen.classList.toggle('hidden', !show)
        };

        this.entities = { player: null, bullets: [], enemies: [], particles: [], boss: null };
        this.state = 'MENU';
        this.score = 0;
        this.wave = 1;
        this.spawnTimer = 0;
        this.nextBossScore = CONFIG.bossSpawnScoreInterval;
        this.bg = new StarBg(100, this.width, this.height);

        window.addEventListener('resize', () => this.resize());
        document.getElementById('start-btn').addEventListener('click', () => this.start());
        document.getElementById('restart-btn').addEventListener('click', () => this.start());

        // Debug Shortcuts
        window.addEventListener('keydown', e => {
            // Alt + Enter + B to spawn Boss
            if (e.altKey && e.code === 'KeyB' && (this.input.keys['Enter'] || this.input.keys['NumpadEnter'])) {
                if (this.state === 'PLAYING') {
                    this.score = this.nextBossScore;
                    this.ui.updateScore(this.score);
                    this.spawnBoss();
                }
            }
        });

        requestAnimationFrame(t => this.loop(t));
    }

    resize() {
        this.width = this.canvas.width = window.innerWidth;
        this.height = this.canvas.height = window.innerHeight;
        if (this.bg) { this.bg.width = this.width; this.bg.height = this.height; }
    }

    start() {
        this.entities.player = new Player(this);
        this.entities.bullets = [];
        this.entities.enemies = [];
        this.entities.particles = [];
        this.entities.boss = null;

        this.score = 0;
        this.wave = 1;
        this.nextBossScore = CONFIG.bossSpawnScoreInterval;
        this.ui.updateScore(0);
        this.ui.updateWave(1);
        this.ui.updateRepair(this.entities.player.stats.repairKits);
        this.ui.updateHealth(100, 100);
        this.ui.showBossHud(false);
        this.ui.toggleUpgrade(false);

        this.state = 'PLAYING';
        this.ui.startScreen.classList.remove('active');
        this.ui.startScreen.classList.add('hidden');
        this.ui.gameOverScreen.classList.remove('active');
        this.ui.gameOverScreen.classList.add('hidden');
        document.getElementById('hud').classList.remove('hidden');
    }

    gameOver() {
        this.state = 'GAMEOVER';
        this.ui.finalScore.textContent = this.score;
        this.ui.gameOverScreen.classList.remove('hidden');
        this.ui.gameOverScreen.classList.add('active');
        document.getElementById('hud').classList.add('hidden');
    }

    spawnBoss() {
        this.state = 'BOSS_FIGHT';
        this.entities.enemies.forEach(e => e.markedForDeletion = true); // Clear minons
        this.entities.boss = new Boss(this);
        this.ui.showBossHud(true);
        this.ui.updateBossHealth(1, 1);
        this.shake(30);
    }

    bossDefeated() {
        this.entities.boss = null;
        this.state = 'UPGRADE'; // Pause for upgrade
        this.ui.showBossHud(false);
        this.nextBossScore = this.score + CONFIG.bossSpawnScoreInterval;
        this.showUpgradeScreen();
    }

    showUpgradeScreen() {
        this.ui.upgradeOptions.innerHTML = '';
        const options = [
            { id: 'bullet', title: '武器強化', desc: '弾が拡散弾になり、連射速度が向上します。' },
            { id: 'health', title: '機体修復・強化', desc: '最大HPを50増加し、全回復します。' },
            { id: 'repair', title: '物資補給', desc: 'リペアキットを2つ補充します。' }
        ];

        options.forEach(opt => {
            const card = document.createElement('div');
            card.className = 'upgrade-card';
            card.innerHTML = `<h3>${opt.title}</h3><p>${opt.desc}</p>`;
            card.onclick = () => this.applyUpgrade(opt.id);
            this.ui.upgradeOptions.appendChild(card);
        });

        this.ui.toggleUpgrade(true);
    }

    applyUpgrade(type) {
        if (type === 'bullet') {
            this.entities.player.stats.bulletLevel++;
            this.entities.player.stats.fireRateMultiplier += 0.2;
        } else if (type === 'health') {
            this.entities.player.stats.maxHealth += 50;
            this.entities.player.stats.health = this.entities.player.stats.maxHealth;
            this.ui.updateHealth(this.entities.player.stats.health, this.entities.player.stats.maxHealth);
        } else if (type === 'repair') {
            this.entities.player.stats.repairKits += 2;
            this.ui.updateRepair(this.entities.player.stats.repairKits);
        }

        // Reset Wave State
        this.entities.bullets = [];
        this.entities.enemies = [];
        this.entities.particles = [];
        this.entities.boss = null;
        this.spawnTimer = 2.0;

        this.ui.toggleUpgrade(false);
        this.state = 'PLAYING';
        this.wave++;
        this.ui.updateWave(this.wave);
    }

    spawnBullet(x, y, dir, isEnemy = false, speedMultiplier = 1, cancellable = true) {
        this.entities.bullets.push(new Bullet(x, y, dir, isEnemy, speedMultiplier, cancellable));
    }

    spawnExplosion(x, y, color, count = 15) {
        for (let i = 0; i < count; i++) this.entities.particles.push(new Particle(x, y, color));
    }

    addScore(val) {
        this.score += val;
        this.ui.updateScore(this.score);
        if (this.state === 'PLAYING' && this.score >= this.nextBossScore) this.spawnBoss();
    }

    shake(duration) { this.shakeTime = duration; }

    update(dt) {
        if (this.state === 'MENU' || this.state === 'GAMEOVER' || this.state === 'UPGRADE') {
            this.bg.update(dt, 50);
            return;
        }

        this.bg.update(dt, this.state === 'BOSS_FIGHT' ? 400 : 200);
        if (this.shakeTime > 0) this.shakeTime--;

        if (this.entities.player) this.entities.player.update(dt);
        if (this.entities.boss) this.entities.boss.update(dt);

        this.entities.bullets.forEach(b => b.update(dt));
        this.entities.bullets = this.entities.bullets.filter(b => !b.markedForDeletion);

        if (this.state === 'PLAYING') {
            this.spawnTimer -= dt;
            if (this.spawnTimer <= 0) {
                // Determine spawn type based on wave
                const spawnShooter = Math.random() < Math.min(0.2 + (this.wave * 0.05), 0.7);
                this.entities.enemies.push(new Enemy(this, spawnShooter ? 'SHOOTER' : 'RAMMER'));
                // Increase density more aggressively since HP is constant
                this.spawnTimer = Math.max(0.15, CONFIG.enemySpawnRate - (this.wave * 0.15));
            }
        }
        this.entities.enemies.forEach(e => e.update(dt));
        this.entities.enemies = this.entities.enemies.filter(e => !e.markedForDeletion);
        this.entities.particles.forEach(p => p.update(dt));
        this.entities.particles = this.entities.particles.filter(p => !p.markedForDeletion);
        this.checkCollisions();
    }

    checkCollisions() {
        // Helper: Segment to Circle collision
        const checkSegmentCircle = (x1, y1, x2, y2, cx, cy, r) => {
            const lineLenSq = (x1 - x2) ** 2 + (y1 - y2) ** 2;
            if (lineLenSq === 0) return Math.hypot(cx - x1, cy - y1) < r;

            let t = ((cx - x1) * (x2 - x1) + (cy - y1) * (y2 - y1)) / lineLenSq;
            t = MathUtils.clamp(t, 0, 1);

            const closestX = x1 + t * (x2 - x1);
            const closestY = y1 + t * (y2 - y1);
            return (cx - closestX) ** 2 + (cy - closestY) ** 2 < r * r;
        };

        // Bullet Cancellation
        for (let i = 0; i < this.entities.bullets.length; i++) {
            const b1 = this.entities.bullets[i];
            if (b1.markedForDeletion) continue;

            for (let j = i + 1; j < this.entities.bullets.length; j++) {
                const b2 = this.entities.bullets[j];
                if (b2.markedForDeletion) continue;

                // If opposing teams
                if (b1.isEnemy !== b2.isEnemy) {
                    if (checkSegmentCircle(b1.prevX, b1.prevY, b1.x, b1.y, b2.x, b2.y, b1.radius + b2.radius)) {
                        if (b1.cancellable && b2.cancellable) {
                            b1.markedForDeletion = true;
                            b2.markedForDeletion = true;
                            this.spawnExplosion((b1.x + b2.x) / 2, (b1.y + b2.y) / 2, '#fff', 5);
                        } else if (!b1.cancellable && b2.cancellable) {
                            // b1 is boss special, b2 is player
                            b2.markedForDeletion = true;
                            this.spawnExplosion(b2.x, b2.y, '#bc13fe', 3);
                        } else if (b1.cancellable && !b2.cancellable) {
                            // b1 is player, b2 is boss special
                            b1.markedForDeletion = true;
                            this.spawnExplosion(b1.x, b1.y, '#bc13fe', 3);
                        }
                    }
                }
            }
        }

        // Entity Collisions
        this.entities.bullets.forEach(b => {
            if (b.markedForDeletion) return;
            if (!b.isEnemy) {
                // Hit Enemies
                this.entities.enemies.forEach(e => {
                    if (checkSegmentCircle(b.prevX, b.prevY, b.x, b.y, e.x, e.y, b.radius + e.radius)) {
                        b.markedForDeletion = true;
                        e.takeDamage(1);
                    }
                });
                // Hit Boss
                if (this.entities.boss) {
                    const boss = this.entities.boss;
                    if (checkSegmentCircle(b.prevX, b.prevY, b.x, b.y, boss.x, boss.y, b.radius + boss.radius)) {
                        b.markedForDeletion = true;
                        boss.takeDamage(1);
                        this.spawnExplosion(b.x, b.y, boss.color, 2);
                    }
                }
            } else {
                // Hit Player (Enemy Bullet vs Player)
                // Use smaller hitbox for player to be forgiving? Standard is full radius.
                // Player moves too, technically we should do swept vs swept but player is slow.
                if (checkSegmentCircle(b.prevX, b.prevY, b.x, b.y, this.entities.player.x, this.entities.player.y, b.radius + this.entities.player.radius)) {
                    b.markedForDeletion = true;
                    this.entities.player.takeDamage(10);
                }
            }
        });

        // Ramming
        this.entities.enemies.forEach(e => {
            if (Math.hypot(e.x - this.entities.player.x, e.y - this.entities.player.y) < e.radius + this.entities.player.radius) {
                e.markedForDeletion = true;
                this.entities.player.takeDamage(20);
                this.spawnExplosion(e.x, e.y, e.color);
            }
        });
    }

    draw() {
        this.ctx.fillStyle = CONFIG.colors.bg || '#050510';
        this.ctx.fillRect(0, 0, this.width, this.height);
        this.ctx.save();
        if (this.shakeTime > 0) {
            this.ctx.translate((Math.random() - 0.5) * this.shakeTime, (Math.random() - 0.5) * this.shakeTime);
        }

        this.bg.draw(this.ctx);
        this.entities.particles.forEach(p => p.draw(this.ctx));
        this.entities.bullets.forEach(b => b.draw(this.ctx));
        this.entities.enemies.forEach(e => e.draw(this.ctx));
        if (this.entities.boss) this.entities.boss.draw(this.ctx);
        if (this.entities.player && this.state !== 'GAMEOVER') this.entities.player.draw(this.ctx);

        this.ctx.restore();
    }

    loop(timestamp) {
        const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
        this.lastTime = timestamp;
        this.update(dt);
        this.draw();
        requestAnimationFrame(t => this.loop(t));
    }
}

window.onload = () => new Game();
