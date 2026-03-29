// ==================== GAME CONFIGURATION ====================
const WIDTH = 480;
const HEIGHT = 600;
const FPS = 60;
const POWERUP_TIME = 5000;
const BAR_LENGTH = 100;
const BAR_HEIGHT = 10;

// Colors
const COLORS = {
    WHITE: '#FFFFFF',
    BLACK: '#000000',
    RED: '#FF0000',
    GREEN: '#00FF00',
    BLUE: '#0000FF',
    YELLOW: '#FFFF00'
};

// Game State
let gameRunning = false;
let score = 0;
let backgroundOffset = 0;

// Canvas
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Sprite Groups
let enemies = [];
let lavas = [];
let bullets = [];
let enemyBullets = [];
let powerups = [];
let explosions = [];
let player = null;

// Keyboard state
const keys = {};

// ==================== LOADING ASSETS ====================

// Image Cache
const images = {};
let imagesLoaded = 0;
let totalImages = 0;

// Function to load images
function loadImage(name, path) {
    totalImages++;
    const img = new Image();
    img.onload = () => {
        imagesLoaded++;
        updateLoadingProgress();
        console.log(`Loaded: ${name} (${imagesLoaded}/${totalImages})`);
    };
    img.onerror = () => {
        console.error(`Failed to load: ${name} from ${path}`);
        imagesLoaded++;
        updateLoadingProgress();
    };
    img.src = path;
    images[name] = img;
    return img;
}

// Load all game images
function loadAllImages() {
    // Player
    loadImage('player', 'assets/images/player.png');
    
    // Bullets
    loadImage('bullet', 'assets/images/bullet.png');
    loadImage('missile', 'assets/images/missile.png');
    loadImage('enemies_bullet', 'assets/images/enemies_bullet.png');
    
    // Enemies
    loadImage('enemy1', 'assets/images/enemies1.png');
    loadImage('enemy2', 'assets/images/enemies2.png');
    loadImage('enemy3', 'assets/images/enemies3.png');
    
    // Lava rocks
    loadImage('lava_med', 'assets/images/lava_med.png');
    loadImage('lava_small1', 'assets/images/lava_small1.png');
    loadImage('lava_small2', 'assets/images/lava_small2.png');
    loadImage('lava_tiny', 'assets/images/lava_tiny.png');
    
    // Powerups
    loadImage('shield', 'assets/images/shield.png');
    loadImage('gun', 'assets/images/bolt.png');
    
    // Background
    loadImage('background', 'assets/images/starfield.png');
    
    // Explosions (load 9 frames for each type)
    for (let i = 0; i < 9; i++) {
        loadImage(`explosion_lg_${i}`, `assets/images/regularExplosion0${i}.png`);
        loadImage(`explosion_sm_${i}`, `assets/images/regularExplosion0${i}.png`);
        loadImage(`explosion_player_${i}`, `assets/images/sonicExplosion0${i}.png`);
    }
}

// Sound loading
class SoundLoader {
    constructor() {
        this.sounds = {};
        this.audioContext = null;
    }
    
    init() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.warn('Web Audio API not supported');
        }
    }
    
    async loadSound(name, url) {
        if (!this.audioContext) return;
        
        try {
            const response = await fetch(url);
            const arrayBuffer = await response.arrayBuffer();
            const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);
            this.sounds[name] = audioBuffer;
            console.log(`Loaded sound: ${name}`);
        } catch (error) {
            console.warn(`Failed to load sound ${name}:`, error);
        }
    }
    
    play(name, volume = 0.3) {
        if (!this.sounds[name] || !this.audioContext) return;
        
        try {
            const source = this.audioContext.createBufferSource();
            const gainNode = this.audioContext.createGain();
            
            source.buffer = this.sounds[name];
            source.connect(gainNode);
            gainNode.connect(this.audioContext.destination);
            
            gainNode.gain.value = volume;
            source.start();
        } catch (e) {
            // Silent fail
        }
    }
    
    async loadAllSounds() {
        this.init();
        
        const soundsToLoad = [
            { name: 'shoot', url: 'assets/sounds/pew.wav' },
            { name: 'missile', url: 'assets/sounds/rocket.ogg' },
            { name: 'explosion1', url: 'assets/sounds/expl3.wav' },
            { name: 'explosion2', url: 'assets/sounds/expl6.wav' },
            { name: 'death', url: 'assets/sounds/rumble1.ogg' }
        ];
        
        for (const sound of soundsToLoad) {
            await this.loadSound(sound.name, sound.url);
        }
    }
}

const soundLoader = new SoundLoader();

// ==================== UTILITY FUNCTIONS ====================

function drawText(text, x, y, size = 18, color = COLORS.WHITE) {
    ctx.font = `${size}px "Courier New", monospace`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y);
}

function drawShieldBar(x, y, pct) {
    pct = Math.max(pct, 0);
    const fill = (pct / 100) * BAR_LENGTH;
    
    ctx.strokeStyle = COLORS.WHITE;
    ctx.strokeRect(x, y, BAR_LENGTH, BAR_HEIGHT);
    
    ctx.fillStyle = COLORS.GREEN;
    ctx.fillRect(x, y, fill, BAR_HEIGHT);
}

function circleCollide(obj1, obj2) {
    const obj1X = obj1.x + (obj1.width || obj1.size || 0) / 2;
    const obj1Y = obj1.y + (obj1.height || obj1.size || 0) / 2;
    const obj2X = obj2.x + (obj2.width || obj2.size || 0) / 2;
    const obj2Y = obj2.y + (obj2.height || obj2.size || 0) / 2;
    const dx = obj1X - obj2X;
    const dy = obj1Y - obj2Y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    return distance < (obj1.radius + obj2.radius);
}

function playExplosionSound() {
    const random = Math.random() > 0.5 ? 'explosion1' : 'explosion2';
    soundLoader.play(random, 0.25);
}

// ==================== GAME CLASSES ====================

class Player {
    constructor() {
        this.width = 50;
        this.height = 38;
        this.x = WIDTH / 2 - this.width / 2;
        this.y = HEIGHT - 50;
        this.speedX = 0;
        this.speedY = 0;
        this.shield = 100;
        this.lives = 3;
        this.hidden = false;
        this.hideTimer = 0;
        this.power = 1;
        this.powerTimer = 0;
        this.lastShot = 0;
        this.shootDelay = 250;
        this.radius = 20;
        
        this.image = images['player'];
    }
    
    update(now) {
        if (this.hidden) {
            if (now - this.hideTimer > 1000) {
                this.hidden = false;
                this.x = WIDTH / 2 - this.width / 2;
                this.y = HEIGHT - 50;
            }
            return;
        }
        
        if (this.power >= 2 && now - this.powerTimer > POWERUP_TIME) {
            this.power = Math.max(1, this.power - 1);
            this.powerTimer = now;
        }
        
        // Movement
        if (keys['KeyA'] || keys['ArrowLeft']) this.speedX = -5;
        else if (keys['KeyD'] || keys['ArrowRight']) this.speedX = 5;
        else this.speedX = 0;
        
        if (keys['KeyW'] || keys['ArrowUp']) this.speedY = -5;
        else if (keys['KeyS'] || keys['ArrowDown']) this.speedY = 5;
        else this.speedY = 0;
        
        this.x += this.speedX;
        this.y += this.speedY;
        
        // Boundaries
        this.x = Math.max(0, Math.min(this.x, WIDTH - this.width));
        this.y = Math.max(10, Math.min(this.y, HEIGHT - 50));
        
        // Shooting
        if (keys['Space']) {
            this.shoot(now);
        }
    }
    
    shoot(now) {
        if (now - this.lastShot > this.shootDelay) {
            this.lastShot = now;
            
            if (this.power === 1) {
                bullets.push(new Bullet(this.x + this.width / 2, this.y));
            } else if (this.power === 2) {
                bullets.push(new Bullet(this.x + 5, this.y + this.height / 2));
                bullets.push(new Bullet(this.x + this.width - 5, this.y + this.height / 2));
            } else if (this.power >= 3) {
                bullets.push(new Bullet(this.x + 5, this.y + this.height / 2));
                bullets.push(new Bullet(this.x + this.width - 5, this.y + this.height / 2));
                bullets.push(new Missile(this.x + this.width / 2, this.y));
            }
            
            soundLoader.play('shoot', 0.2);
        }
    }
    
    powerup() {
        this.power = Math.min(3, this.power + 1);
        this.powerTimer = Date.now();
    }
    
    hide() {
        this.hidden = true;
        this.hideTimer = Date.now();
    }
    
    draw() {
        if (this.hidden) return;
        
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            // Fallback to shape
            ctx.fillStyle = COLORS.BLUE;
            ctx.beginPath();
            ctx.moveTo(this.x + this.width / 2, this.y);
            ctx.lineTo(this.x + this.width, this.y + this.height);
            ctx.lineTo(this.x, this.y + this.height);
            ctx.fill();
        }
    }
}

class Enemy {
    constructor() {
        this.width = 80;
        this.height = 60;
        this.x = Math.random() * (WIDTH - this.width);
        this.y = Math.random() * -150 - 100;
        this.speedY = Math.random() * 5 + 5;
        this.speedX = Math.random() * 6 - 3;
        this.radius = 35;
        this.lastShot = 0;
        this.shootDelay = 1000;
        
        const enemyImages = ['enemy1', 'enemy2', 'enemy3'];
        const randomEnemy = enemyImages[Math.floor(Math.random() * enemyImages.length)];
        this.image = images[randomEnemy];
    }
    
    update(now) {
        this.x += this.speedX;
        this.y += this.speedY;
        
        if (Math.random() < 0.02 && now - this.lastShot > this.shootDelay) {
            this.lastShot = now;
            enemyBullets.push(new EnemyBullet(this.x + this.width / 2, this.y + this.height));
            soundLoader.play('shoot', 0.15);
        }
        
        if (this.y > HEIGHT + 100 || this.x < -100 || this.x > WIDTH + 100) {
            this.x = Math.random() * (WIDTH - this.width);
            this.y = Math.random() * -150 - 100;
            this.speedY = Math.random() * 5 + 3;
        }
        
        return true;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = COLORS.RED;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class Lava {
    constructor() {
        this.size = Math.random() * 30 + 20;
        this.x = Math.random() * (WIDTH - this.size);
        this.y = Math.random() * -150 - 100;
        this.speedY = Math.random() * 5 + 3;
        this.speedX = Math.random() * 4 - 2;
        this.radius = this.size / 2;
        this.rotation = 0;
        this.rotationSpeed = (Math.random() - 0.5) * 10;
        
        const lavaImages = ['lava_med', 'lava_small1', 'lava_small2', 'lava_tiny'];
        const randomLava = lavaImages[Math.floor(Math.random() * lavaImages.length)];
        this.image = images[randomLava];
    }
    
    update() {
        this.x += this.speedX;
        this.y += this.speedY;
        this.rotation += this.rotationSpeed;
        
        if (this.y > HEIGHT + 100 || this.x < -100 || this.x > WIDTH + 100) {
            this.size = Math.random() * 30 + 20;
            this.x = Math.random() * (WIDTH - this.size);
            this.y = Math.random() * -150 - 100;
            this.speedY = Math.random() * 5 + 3;
            this.radius = this.size / 2;
        }
        
        return true;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.save();
            ctx.translate(this.x + this.size / 2, this.y + this.size / 2);
            ctx.rotate(this.rotation * Math.PI / 180);
            ctx.drawImage(this.image, -this.size/2, -this.size/2, this.size, this.size);
            ctx.restore();
        } else {
            ctx.fillStyle = '#FF4500';
            ctx.beginPath();
            ctx.arc(this.x + this.size/2, this.y + this.size/2, this.size/2, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

class Bullet {
    constructor(x, y) {
        this.x = x - 2;
        this.y = y;
        this.width = 4;
        this.height = 10;
        this.speedY = -10;
        this.radius = 5;
        this.image = images['bullet'];
    }
    
    update() {
        this.y += this.speedY;
        return this.y + this.height > 0;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = COLORS.YELLOW;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class Missile {
    constructor(x, y) {
        this.x = x - 3;
        this.y = y;
        this.width = 6;
        this.height = 12;
        this.speedY = -12;
        this.radius = 6;
        this.image = images['missile'];
        soundLoader.play('missile', 0.3);
    }
    
    update() {
        this.y += this.speedY;
        return this.y + this.height > 0;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = COLORS.RED;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class EnemyBullet {
    constructor(x, y) {
        this.x = x - 2;
        this.y = y;
        this.width = 4;
        this.height = 8;
        this.speedY = 8;
        this.radius = 4;
        this.image = images['enemies_bullet'];
    }
    
    update() {
        this.y += this.speedY;
        return this.y < HEIGHT;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = COLORS.RED;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class Powerup {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.width = 30;
        this.height = 30;
        this.type = type;
        this.speedY = 4;
        this.image = images[type === 'shield' ? 'shield' : 'gun'];
    }
    
    update() {
        this.y += this.speedY;
        return this.y < HEIGHT;
    }
    
    draw() {
        if (this.image && this.image.complete && this.image.naturalWidth > 0) {
            ctx.drawImage(this.image, this.x, this.y, this.width, this.height);
        } else {
            ctx.fillStyle = this.type === 'shield' ? COLORS.BLUE : COLORS.YELLOW;
            ctx.fillRect(this.x, this.y, this.width, this.height);
        }
    }
}

class Explosion {
    constructor(x, y, size = 'sm') {
        this.x = x;
        this.y = y;
        this.size = size;
        this.frame = 0;
        this.maxFrames = 9;
        this.lastUpdate = Date.now();
        this.frameDelay = 75;
        
        this.frames = [];
        const prefix = size === 'lg' ? 'explosion_lg_' : 
                      size === 'player' ? 'explosion_player_' : 'explosion_sm_';
        
        for (let i = 0; i < this.maxFrames; i++) {
            const img = images[`${prefix}${i}`];
            if (img) this.frames.push(img);
        }
    }
    
    update() {
        const now = Date.now();
        if (now - this.lastUpdate > this.frameDelay) {
            this.lastUpdate = now;
            this.frame++;
            return this.frame < this.maxFrames;
        }
        return true;
    }
    
    draw() {
        if (this.frames[this.frame] && this.frames[this.frame].complete && this.frames[this.frame].naturalWidth > 0) {
            const size = this.size === 'lg' ? 75 : (this.size === 'player' ? 100 : 32);
            ctx.drawImage(this.frames[this.frame], 
                         this.x - size/2, this.y - size/2, 
                         size, size);
        } else {
            const radius = this.size === 'lg' ? 35 : 20;
            const alpha = 1 - (this.frame / this.maxFrames);
            ctx.fillStyle = `rgba(255, 100, 0, ${alpha * 0.8})`;
            ctx.beginPath();
            ctx.arc(this.x, this.y, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }
}

// ==================== BACKGROUND ====================

function drawBackground() {
    const bgImage = images['background'];
    
    if (bgImage && bgImage.complete && bgImage.naturalWidth > 0) {
        ctx.drawImage(bgImage, 0, backgroundOffset - HEIGHT, WIDTH, HEIGHT);
        ctx.drawImage(bgImage, 0, backgroundOffset, WIDTH, HEIGHT);
        backgroundOffset += 2;
        
        if (backgroundOffset >= HEIGHT) {
            backgroundOffset = 0;
        }
    } else {
        ctx.fillStyle = COLORS.BLACK;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        
        for (let i = 0; i < 100; i++) {
            ctx.fillStyle = `rgba(255, 255, 255, ${0.3 + Math.sin(Date.now() * 0.001 + i) * 0.2})`;
            ctx.fillRect((i * 131) % WIDTH, (backgroundOffset + i * 53) % HEIGHT, 2, 2);
        }
        backgroundOffset = (backgroundOffset + 2) % HEIGHT;
    }
}

function drawLives(x, y, lives) {
    const miniImg = images['player'];
    
    if (miniImg && miniImg.complete && miniImg.naturalWidth > 0) {
        for (let i = 0; i < lives; i++) {
            ctx.drawImage(miniImg, x + i * 30, y, 25, 19);
        }
    } else {
        for (let i = 0; i < lives; i++) {
            ctx.fillStyle = COLORS.GREEN;
            ctx.fillRect(x + i * 30, y, 20, 15);
        }
    }
}

// ==================== GAME LOGIC ====================

function initGame() {
    enemies = [];
    lavas = [];
    bullets = [];
    enemyBullets = [];
    powerups = [];
    explosions = [];
    
    player = new Player();
    score = 0;
    backgroundOffset = 0;
    
    for (let i = 0; i < 4; i++) {
        enemies.push(new Enemy());
    }
    
    for (let i = 0; i < 4; i++) {
        lavas.push(new Lava());
    }
}

function updateGame() {
    const now = Date.now();
    
    player.update(now);
    
    bullets = bullets.filter(bullet => bullet.update());
    enemyBullets = enemyBullets.filter(bullet => bullet.update());
    enemies = enemies.filter(enemy => enemy.update(now));
    lavas = lavas.filter(lava => lava.update());
    powerups = powerups.filter(powerup => powerup.update());
    explosions = explosions.filter(explosion => explosion.update());
    
    // Bullet vs Enemy collision
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        let hit = false;
        
        for (let j = enemies.length - 1; j >= 0; j--) {
            const enemy = enemies[j];
            if (circleCollide(bullet, enemy)) {
                hit = true;
                score += 50;
                playExplosionSound();
                explosions.push(new Explosion(enemy.x + enemy.width/2, enemy.y + enemy.height/2, 'lg'));
                
                if (Math.random() > 0.9) {
                    const type = Math.random() > 0.5 ? 'shield' : 'gun';
                    powerups.push(new Powerup(enemy.x + enemy.width/2 - 15, enemy.y + enemy.height/2 - 15, type));
                }
                
                enemies[j] = new Enemy();
                break;
            }
        }
        
        if (hit) {
            bullets.splice(i, 1);
        }
    }
    
    // Bullet vs Lava collision
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        let hit = false;
        
        for (let j = lavas.length - 1; j >= 0; j--) {
            const lava = lavas[j];
            if (circleCollide(bullet, lava)) {
                hit = true;
                score += 30;
                playExplosionSound();
                explosions.push(new Explosion(lava.x + lava.size/2, lava.y + lava.size/2, 'sm'));
                lavas[j] = new Lava();
                break;
            }
        }
        
        if (hit) {
            bullets.splice(i, 1);
        }
    }
    
    // Player collision with enemies
    if (!player.hidden) {
        for (let i = enemies.length - 1; i >= 0; i--) {
            const enemy = enemies[i];
            if (circleCollide(player, enemy)) {
                player.shield -= enemy.radius * 2;
                playExplosionSound();
                explosions.push(new Explosion(enemy.x + enemy.width/2, enemy.y + enemy.height/2, 'sm'));
                enemies[i] = new Enemy();
                
                if (player.shield <= 0 && player.lives > 0) {
                    soundLoader.play('death', 0.5);
                    explosions.push(new Explosion(player.x + player.width/2, player.y + player.height/2, 'player'));
                    player.hide();
                    player.lives--;
                    player.shield = 100;
                }
            }
        }
        
        // Player collision with lavas
        for (let i = lavas.length - 1; i >= 0; i--) {
            const lava = lavas[i];
            if (circleCollide(player, lava)) {
                player.shield -= lava.radius * 2;
                playExplosionSound();
                explosions.push(new Explosion(lava.x + lava.size/2, lava.y + lava.size/2, 'sm'));
                lavas[i] = new Lava();
                
                if (player.shield <= 0 && player.lives > 0) {
                    soundLoader.play('death', 0.5);
                    explosions.push(new Explosion(player.x + player.width/2, player.y + player.height/2, 'player'));
                    player.hide();
                    player.lives--;
                    player.shield = 100;
                }
            }
        }
        
        // Player collision with enemy bullets
        for (let i = enemyBullets.length - 1; i >= 0; i--) {
            const bullet = enemyBullets[i];
            if (circleCollide(player, bullet)) {
                player.shield -= 10;
                explosions.push(new Explosion(bullet.x + bullet.width/2, bullet.y + bullet.height/2, 'sm'));
                enemyBullets.splice(i, 1);
                
                if (player.shield <= 0 && player.lives > 0) {
                    soundLoader.play('death', 0.5);
                    explosions.push(new Explosion(player.x + player.width/2, player.y + player.height/2, 'player'));
                    player.hide();
                    player.lives--;
                    player.shield = 100;
                }
            }
        }
        
        // Player collision with powerups
        for (let i = powerups.length - 1; i >= 0; i--) {
            const powerup = powerups[i];
            if (circleCollide(player, powerup)) {
                if (powerup.type === 'shield') {
                    player.shield = Math.min(100, player.shield + Math.random() * 20 + 10);
                } else {
                    player.powerup();
                }
                soundLoader.play('shoot', 0.2);
                powerups.splice(i, 1);
            }
        }
    }
    
    // Keep spawn rates
    while (enemies.length < 4) {
        enemies.push(new Enemy());
    }
    while (lavas.length < 4) {
        lavas.push(new Lava());
    }
}

function drawGame() {
    drawBackground();
    
    enemies.forEach(enemy => enemy.draw());
    lavas.forEach(lava => lava.draw());
    bullets.forEach(bullet => bullet.draw());
    enemyBullets.forEach(bullet => bullet.draw());
    powerups.forEach(powerup => powerup.draw());
    explosions.forEach(explosion => explosion.draw());
    player.draw();
    
    drawText(`Score: ${score}`, WIDTH / 2, 20, 18, COLORS.WHITE);
    drawShieldBar(5, 5, player.shield);
    drawLives(WIDTH - 80, 5, player.lives);
    
    if (player.power > 1) {
        drawText(`Power: ${player.power}`, WIDTH - 60, 30, 12, COLORS.YELLOW);
    }
}

// ==================== GAME LOOP ====================

function gameLoop() {
    if (!gameRunning) return;
    
    updateGame();
    drawGame();
    
    if (player.lives <= 0 && explosions.filter(e => e.size === 'player').length === 0) {
        gameOver();
    }
    
    requestAnimationFrame(gameLoop);
}

// ==================== UI CONTROLS ====================

function startGame() {
    initGame();
    gameRunning = true;
    gameLoop();
}

function gameOver() {
    gameRunning = false;
    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOverScreen').classList.add('active');
}

function showCountdown() {
    const countdownScreen = document.getElementById('countdownScreen');
    const countdownText = document.getElementById('countdownText');
    countdownScreen.classList.add('active');
    
    let count = 3;
    countdownText.textContent = 'GET READY!';
    
    const interval = setInterval(() => {
        if (count > 0) {
            countdownText.textContent = count;
            count--;
        } else {
            countdownText.textContent = 'GO!';
            setTimeout(() => {
                countdownScreen.classList.remove('active');
                startGame();
            }, 500);
            clearInterval(interval);
        }
    }, 1000);
}

// ==================== LOADING SCREEN ====================

let assetsLoaded = false;
let loadingScreen = null;

function showLoadingScreen() {
    const loadingDiv = document.createElement('div');
    loadingDiv.id = 'loadingScreen';
    loadingDiv.style.cssText = `
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: rgba(0, 0, 0, 0.95);
        display: flex;
        justify-content: center;
        align-items: center;
        z-index: 100;
        color: white;
        font-family: monospace;
        flex-direction: column;
    `;
    loadingDiv.innerHTML = `
        <h2>Loading Assets...</h2>
        <div class="loading-bar" style="width: 300px; height: 20px; background: #333; margin: 20px; border-radius: 10px; overflow: hidden;">
            <div class="loading-progress" style="width: 0%; height: 100%; background: #00ff88; transition: width 0.3s;"></div>
        </div>
        <p id="loadingText">0%</p>
        <p style="margin-top: 20px; font-size: 12px; color: #888;">If images don't load, the game will use fallback graphics</p>
    `;
    document.querySelector('.game-container').appendChild(loadingDiv);
    loadingScreen = loadingDiv;
}

function updateLoadingProgress() {
    if (!loadingScreen) return;
    
    const percent = (imagesLoaded / totalImages) * 100;
    const progressBar = loadingScreen.querySelector('.loading-progress');
    const loadingText = loadingScreen.querySelector('#loadingText');
    
    if (progressBar) progressBar.style.width = `${percent}%`;
    if (loadingText) loadingText.textContent = `${Math.round(percent)}%`;
    
    if (imagesLoaded === totalImages && !assetsLoaded) {
        assetsLoaded = true;
        setTimeout(() => {
            if (loadingScreen) loadingScreen.remove();
            document.getElementById('menuScreen').classList.add('active');
        }, 500);
    }
}

// ==================== EVENT LISTENERS ====================

document.addEventListener('keydown', (e) => {
    const code = e.code;
    keys[code] = true;
    
    if (code === 'Space') {
        e.preventDefault();
    }
    
    if (code === 'Enter') {
        e.preventDefault();
        if (!gameRunning) {
            document.getElementById('menuScreen').classList.remove('active');
            document.getElementById('gameOverScreen').classList.remove('active');
            showCountdown();
        }
    }
    
    if (code === 'Escape') {
        if (gameRunning) {
            gameRunning = false;
            document.getElementById('menuScreen').classList.add('active');
        }
    }
});

document.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

// Touch controls
let touchActive = false;

canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    touchActive = true;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if (player && !player.hidden) {
        player.x = Math.max(0, Math.min((e.touches[0].clientX - rect.left) * scaleX - player.width/2, WIDTH - player.width));
        player.y = Math.max(10, Math.min((e.touches[0].clientY - rect.top) * scaleY - player.height/2, HEIGHT - 50));
    }
});

canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (touchActive && player && !player.hidden) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        player.x = Math.max(0, Math.min((e.touches[0].clientX - rect.left) * scaleX - player.width/2, WIDTH - player.width));
        player.y = Math.max(10, Math.min((e.touches[0].clientY - rect.top) * scaleY - player.height/2, HEIGHT - 50));
    }
});

canvas.addEventListener('touchend', (e) => {
    e.preventDefault();
    touchActive = false;
});

// Mouse controls
canvas.addEventListener('mousemove', (e) => {
    if (gameRunning && player && !player.hidden) {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const mouseX = (e.clientX - rect.left) * scaleX;
        const mouseY = (e.clientY - rect.top) * scaleY;
        player.x = Math.max(0, Math.min(mouseX - player.width/2, WIDTH - player.width));
        player.y = Math.max(10, Math.min(mouseY - player.height/2, HEIGHT - 50));
    }
});

// ==================== INITIALIZATION ====================

async function initAndStart() {
    showLoadingScreen();
    
    loadAllImages();
    await soundLoader.loadAllSounds();
    
    const checkInterval = setInterval(() => {
        if (assetsLoaded) {
            clearInterval(checkInterval);
            console.log('All assets loaded, game ready!');
        }
    }, 100);
}

window.addEventListener('load', () => {
    initAndStart();
});