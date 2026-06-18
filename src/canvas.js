// canvas.js — Главный игровой движок для "Invincible: Viltrum Defense"

import { Player     } from './player.js';
import { Boss       } from './boss.js';
import { Conquest   } from './bosses/Conquest.js';
import { Thragg     } from './bosses/Thragg.js';
import { ShopManager } from './ShopManager.js';
import { FXManager   } from './FXManager.js';

// ─── Вспомогательные функции ──────────────────────────────────────────────

/** Проверка пересечения AABB-прямоугольника и окружности */
function circleHitsRect(cx, cy, cr, rx, ry, rw, rh) {
  const nearestX = Math.max(rx, Math.min(cx, rx + rw));
  const nearestY = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  return dx * dx + dy * dy <= cr * cr;
}

/** Генерация частицы */
function makeParticle(x, y, color, options = {}) {
  const angle  = Math.random() * Math.PI * 2;
  const speed  = options.speed ?? (2 + Math.random() * 4);
  return {
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius:  options.radius  ?? (2 + Math.random() * 4),
    color:   options.color   ?? color,
    life:    options.life    ?? (20 + Math.random() * 20),
    maxLife: options.life    ?? (20 + Math.random() * 20),
    gravity: options.gravity ?? 0.1,
  };
}

// ─── Главный класс движка ─────────────────────────────────────────────────

export class GameEngine {
  constructor(canvasId = 'game-canvas') {
    // Перебираем возможные id проекта, затем любой <canvas>, затем создаём
    this.canvas =
      document.getElementById(canvasId)       ||
      document.getElementById('gameCanvas')   ||
      document.getElementById('game-canvas')  ||
      document.querySelector('canvas#gameCanvas') ||
      null;

    if (!this.canvas) {
      console.warn('[GameEngine] <canvas> не найден — создаём динамически');
      this.canvas = document.createElement('canvas');
      document.body.appendChild(this.canvas);
    }

    // Гарантируем наличие id
    if (!this.canvas.id) this.canvas.id = canvasId;

    console.log(`[GameEngine] Canvas: #${this.canvas.id}`, this.canvas);

    this.ctx = this.canvas.getContext('2d');
    this._resizeCanvas();

    // Игровые объекты
    this.player = new Player(this.canvas);
    this.boss   = new Boss(this.canvas);

    // Магазин
    this.shop = new ShopManager(this.player);
    this.shop.init(this);

    this.fx = new FXManager(this.player);
    this.fx.init(this);

    // Частицы (визуальные взрывы и эффекты)
    this.particles = [];

    // Эффекты способностей
    this.dotCircles = [];
    this.lightningBolts = [];

    // Флаги состояния
    this.running     = false;
    this.gameOver    = false;
    this.playerWon   = false;
    this.paused      = false;
    this.frameCount  = 0;
    this.screenShake = 0;
    this.bossType   = 'generic';

    // Фоновые звёзды
    this.stars = this._generateStars(120);

    // DOM
    this._domPhaseUi = document.getElementById('boss-phase-ui');

    // Привязка обработчиков
    this._bindEvents();
  }

  // ─── Инициализация ────────────────────────────────────────────────────────

  _resizeCanvas() {
    // Контейнер может быть скрыт (display:none) при инициализации —
    // в этом случае clientWidth/Height = 0, что ломает отрисовку.
    // Поднимаемся по дереву пока не найдём контейнер с реальным размером.
    let w = 0, h = 0;
    let node = this.canvas.parentElement;
    while (node && node !== document.body) {
      w = node.clientWidth;
      h = node.clientHeight;
      if (w > 0 && h > 0) break;
      node = node.parentElement;
    }
    // Последний fallback — viewport
    if (w <= 0) w = window.innerWidth  || 900;
    if (h <= 0) h = window.innerHeight || 550;

    this.canvas.width  = w;
    this.canvas.height = h;

    console.log(`[GameEngine] Canvas размер: ${w}x${h}`);
  }

  _generateStars(count) {
    return Array.from({ length: count }, () => ({
      x:         Math.random() * this.canvas.width,
      y:         Math.random() * this.canvas.height,
      radius:    Math.random() * 1.5 + 0.3,
      alpha:     Math.random() * 0.7 + 0.3,
      twinkle:   Math.random() * 0.03,
      twinkleDir: Math.random() > 0.5 ? 1 : -1,
    }));
  }

  setBoss(type) {
    this.bossType = type || 'generic';
    switch (this.bossType) {
      case 'conquest':
        this.boss = new Conquest(this.canvas);
        break;
      case 'thragg':
        this.boss = new Thragg(this.canvas);
        break;
      default:
        this.boss = new Boss(this.canvas);
    }
    if (this._domPhaseUi) {
      this._domPhaseUi.style.display = 'block';
    }
  }

  _bindEvents() {
    // Позиция мыши
    this.canvas.addEventListener('mousemove', e => {
      const rect = this.canvas.getBoundingClientRect();
      this.player.setTargetY(e.clientY - rect.top);
    });

    // Стрельба по клику
    this.canvas.addEventListener('mousedown', e => {
      if (e.button === 0 && this.running && !this.paused) {
        this.player.shoot();
      }
    });

    // Тач-поддержка
    this.canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      const rect  = this.canvas.getBoundingClientRect();
      const touch = e.touches[0];
      this.player.setTargetY(touch.clientY - rect.top);
    }, { passive: false });

    this.canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      if (this.running && !this.paused) this.player.shoot();
    }, { passive: false });

    // Изменение размера окна
    // Если canvas уже переведён в fixed-режим (игра запущена) — не трогаем буфер,
    // только обновляем звёзды. Сброс canvas.width/height убивает контекст и всю отрисовку.
    window.addEventListener('resize', () => {
      if (this.canvas.style.position === 'fixed') {
        // В fixed-режиме canvas занимает 100vw/100vh — синхронизируем пиксельный буфер
        const newW = window.innerWidth;
        const newH = window.innerHeight;
        if (newW !== this.canvas.width || newH !== this.canvas.height) {
          this.canvas.width  = newW;
          this.canvas.height = newH;
          // Сдвигаем босса чтобы не вышел за правый край
          if (this.boss) {
            this.boss.x = newW - this.boss.width - 30;
          }
          this.stars = this._generateStars(120);
        }
      } else {
        // Ещё не запущено — обычный ресайз
        this._resizeCanvas();
        this.stars = this._generateStars(120);
      }
    });

    // Клавиатура — пауза / QTE
    window.addEventListener('keydown', e => {
      const isThraggQTE = this.boss && this.boss.type === 'thragg' && this.boss.qteActive;
      if (isThraggQTE) {
        e.preventDefault();
        this.boss.handleQTEInput(e.code);
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.togglePause();
      }
    });
  }

  // ─── Запуск / остановка ───────────────────────────────────────────────────

  start() {
    // Сбрасываем флаги — позволяет перезапустить даже если уже running=true
    this.running    = false;
    this.gameOver   = false;
    this.paused     = false;
    this.frameCount = 0;

    // setTimeout(0): даём старому rAF-колбэку выйти до запуска нового цикла
    setTimeout(() => {
      // Пересчитываем размер canvas — к этому моменту меню уже скрыто
      // и контейнер игры может быть видимым, т.е. иметь реальные размеры
      this._resizeCanvas();

      this.running = true;
      this.screenShake = 0;
      if (this._domPhaseUi) {
        this._domPhaseUi.style.display = 'block';
      }
      console.log('[GameEngine] start() — цикл запущен, canvas:', this.canvas.id,
                  'size:', this.canvas.width + 'x' + this.canvas.height);
      requestAnimationFrame(ts => this._loop(ts));
    }, 50);  // 50ms вместо 0 — даём браузеру перерисовать layout после скрытия меню
  }

  stop() {
    this.running = false;
    if (this._domPhaseUi) {
      this._domPhaseUi.style.display = 'none';
    }
  }

  togglePause() {
    this.paused = !this.paused;
    if (!this.paused && this.running) {
      requestAnimationFrame(ts => this._loop(ts));
    }
  }

  restart() {
    this.player = new Player(this.canvas);
    this.setBoss(this.bossType);
    this.particles = [];
    this.gameOver  = false;
    this.playerWon = false;
    this.paused    = false;
    this.screenShake = 0;
    this.start();
  }

  // ─── Игровой цикл ─────────────────────────────────────────────────────────

  _loop(timestamp) {
    // Выходим только по паузе; gameOver рисует финальный экран но НЕ останавливает rAF
    if (!this.running) return;

    this.frameCount++;

    if (!this.paused) {
      this._update();
    }
    this._draw(); // рисуем всегда (даже на паузе)

    if (this.gameOver) {
      this._drawGameOverScreen();
      if (this._domPhaseUi) {
        this._domPhaseUi.style.display = 'none';
      }
      // Останавливаем цикл после финального экрана
      this.running = false;
      return;
    }

    requestAnimationFrame(ts => this._loop(ts));
  }

  // ─── Обновление ───────────────────────────────────────────────────────────

  _update() {
    this.player.update();
    this.boss.update(this.player);

    this._checkPlayerProjectilesVsBoss();
    this._checkBossProjectilesVsPlayer();
    this._checkDashVsPlayer();

    this._checkConquestDamageZones();
    this._checkThraggMinionDamage();
    this._checkBossCollisionVsPlayer();

    this._updateDotCircles();
    this._updateLightningBolts();
    this.fx.update();
    this._updateScreenShake();
    this._updateParticles();
    this._checkEndConditions();
  }

  _checkPlayerProjectilesVsBoss() {
    if (this.boss.shielded) {
      this._checkShieldDeflection();
      return;
    }
    const bb = this.boss.bounds;
    const projs = this.player.projectiles;

    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      if (circleHitsRect(p.x, p.y, p.radius, bb.x, bb.y, bb.w, bb.h)) {
        this.boss.takeDamage(p.damage);
        projs.splice(i, 1);

        this._spawnHitParticles(p.x, p.y, p.color, 6);
        this.fx.spawnBlood(p.x, p.y, 6, Math.atan2(this.boss.y - this.player.y, this.boss.x - this.player.x));
        this.fx.spawnDamageText(p.x, p.y - 20, p.damage, Math.random() < 0.15);

        this.player.gainXp(Math.floor(p.damage * 0.3));
      }
    }
  }

  _checkShieldDeflection() {
    const bb = this.boss.bounds;
    const projs = this.player.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      if (circleHitsRect(p.x, p.y, p.radius, bb.x, bb.y, bb.w, bb.h)) {
        this._spawnHitParticles(p.x, p.y, '#CE93D8', 4);
        projs.splice(i, 1);
      }
    }
  }

  _checkBossProjectilesVsPlayer() {
    const pb = this.player.bounds;
    const projs = this.boss.projectiles;

    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      if (p.isAnchor || p.damage <= 0) continue;

      if (circleHitsRect(p.x, p.y, p.radius, pb.x, pb.y, pb.w, pb.h)) {
        if (this.player._shieldReflectActive && !p.reflected) {
          p.vx = -(p.vx || 0);
          p.vy = -(p.vy || 0);
          p.reflected = true;
          p.owner = 'player';
          p.color = '#4FC3F7';
          projs.splice(i, 1);
          this.player.projectiles.push(p);
          this._spawnHitParticles(p.x, p.y, '#4FC3F7', 8);
          continue;
        }
        if (p.reflected) continue;
        this.player.takeDamage(p.damage);
        projs.splice(i, 1);
        this._spawnHitParticles(p.x, p.y, '#FF5252', 8);
        this.fx.spawnBlood(p.x, p.y, 10, Math.atan2(this.player.y - this.boss.y, this.player.x - this.boss.x));
        this.fx.spawnDamageText(p.x, p.y - 10, p.damage);
      }
    }
  }

  /** Рывок (dash) босса наносит урон при физическом контакте */
  _checkDashVsPlayer() {
    if (!this.boss.isDashing) return;

    const bb = this.boss.bounds;
    const pb = this.player.bounds;

    const overlap =
      bb.x < pb.x + pb.w &&
      bb.x + bb.w > pb.x &&
      bb.y < pb.y + pb.h &&
      bb.y + bb.h > pb.y;

    if (overlap) {
      this.player.takeDamage(30);
      this._spawnHitParticles(this.player.x, this.player.y, '#FFCC02', 12);
      this.fx.spawnBlood(this.player.x, this.player.y, 15, this.boss.vx > 0 ? 0 : Math.PI);
      this.fx.spawnDamageText(this.player.x, this.player.y - 20, 30);
      // Небольшой откат игрока
      this.player.y = Math.max(
        this.player.height / 2,
        Math.min(this.canvas.height - this.player.height / 2, this.player.y + (Math.random() > 0.5 ? 60 : -60))
      );
    }
  }

  _checkConquestDamageZones() {
    if (!this.boss.damageZones) return;
    const pb = this.player.bounds;
    const zones = this.boss.damageZones;
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      if (circleHitsRect(z.x, z.y, z.radius, pb.x, pb.y, pb.w, pb.h)) {
        this.player.takeDamage(z.damage);
        zones.splice(i, 1);
        this._spawnHitParticles(this.player.x, this.player.y, '#FF0000', 4);
        this.fx.spawnBlood(this.player.x, this.player.y, 8);
        this.fx.spawnDamageText(this.player.x, this.player.y - 10, z.damage);
      }
    }
  }

  _checkThraggMinionDamage() {
    if (!this.boss.minions) return;
    const pb = this.player.bounds;
    for (const m of this.boss.minions) {
      if (!m.alive) continue;
      const mb = m.bounds;
      const overlap =
        mb.x < pb.x + pb.w &&
        mb.x + mb.w > pb.x &&
        mb.y < pb.y + pb.h &&
        mb.y + mb.h > pb.y;
      if (overlap) {
        this.player.takeDamage(8);
        this.fx.spawnBlood(this.player.x, this.player.y, 6, Math.atan2(this.player.y - m.y, this.player.x - m.x));
        this.fx.spawnDamageText(this.player.x, this.player.y - 10, 8);
        const pushDir = this.player.x > m.x ? 1 : -1;
        this.player.x = Math.max(
          this.player.width / 2,
          Math.min(this.canvas.width - this.player.width / 2, this.player.x + pushDir * 40),
        );
        break;
      }
    }
    this._checkPlayerProjectilesVsMinions();
  }

  _checkPlayerProjectilesVsMinions() {
    if (!this.boss.minions) return;
    const projs = this.player.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      for (const m of this.boss.minions) {
        if (!m.alive) continue;
        const mb = m.bounds;
        if (circleHitsRect(p.x, p.y, p.radius, mb.x, mb.y, mb.w, mb.h)) {
          m.takeDamage(p.damage);
          projs.splice(i, 1);
          this._spawnHitParticles(p.x, p.y, '#CE93D8', 4);
          this.fx.spawnBlood(p.x, p.y, 5, Math.atan2(m.y - this.player.y, m.x - this.player.x));
          this.fx.spawnDamageText(p.x, p.y - 15, p.damage, Math.random() < 0.1);
          this.player.gainXp(Math.floor(p.damage * 0.2));
          break;
        }
      }
    }
  }

  _checkBossCollisionVsPlayer() {
    if (!this.boss.isCharging) return;
    const bb = this.boss.bounds;
    const pb = this.player.bounds;
    const overlap =
      bb.x < pb.x + pb.w &&
      bb.x + bb.w > pb.x &&
      bb.y < pb.y + pb.h &&
      bb.y + bb.h > pb.y;
    if (overlap) {
      this.player.takeDamage(25);
      this._spawnHitParticles(this.player.x, this.player.y, '#FF6600', 10);
      this.fx.spawnBlood(this.player.x, this.player.y, 12, Math.atan2(this.player.y - this.boss.y, this.player.x - this.boss.x));
      this.fx.spawnDamageText(this.player.x, this.player.y - 15, 25);
      this.player.y = Math.max(
        this.player.height / 2,
        Math.min(this.canvas.height - this.player.height / 2, this.player.y + (this.player.y > this.boss.y ? 80 : -80)),
      );
    }
  }

  _updateScreenShake() {
    if (this.boss.screenShake) {
      this.screenShake = Math.max(this.screenShake, this.boss.screenShake);
    }
    if (this.screenShake > 0) {
      this.screenShake *= 0.88;
      if (this.screenShake < 0.5) this.screenShake = 0;
    }
  }

  _updateDotCircles() {
    for (let i = this.dotCircles.length - 1; i >= 0; i--) {
      const c = this.dotCircles[i];
      c.timer--;
      c.tickTimer++;

      if (c.tickTimer >= c.tickInterval) {
        c.tickTimer = 0;
        this._applyDotDamage(c);
      }

      if (c.timer <= 0) {
        this.dotCircles.splice(i, 1);
      }
    }
  }

  _applyDotDamage(circle) {
    if (this.boss && this.boss.hp > 0) {
      const dx = this.boss.x - circle.x;
      const dy = this.boss.y - circle.y;
      if (Math.hypot(dx, dy) < circle.radius && !this.boss.shielded) {
        this.boss.takeDamage(circle.damage);
        this._spawnHitParticles(this.boss.x, this.boss.y, '#FF6600', 4);
      }
    }
    if (this.boss.minions) {
      for (const m of this.boss.minions) {
        if (!m.alive) continue;
        const dx = m.x - circle.x;
        const dy = m.y - circle.y;
        if (Math.hypot(dx, dy) < circle.radius) {
          m.takeDamage(circle.damage);
          this._spawnHitParticles(m.x, m.y, '#FF6600', 3);
        }
      }
    }
    if (this.boss.projectiles) {
      for (let i = this.boss.projectiles.length - 1; i >= 0; i--) {
        const p = this.boss.projectiles[i];
        const dx = p.x - circle.x;
        const dy = p.y - circle.y;
        if (Math.hypot(dx, dy) < circle.radius) {
          this.boss.projectiles.splice(i, 1);
          this._spawnHitParticles(p.x, p.y, '#FF6600', 3);
        }
      }
    }
  }

  _updateLightningBolts() {
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      b.life--;
      if (b.life <= 0) {
        this.lightningBolts.splice(i, 1);
      }
    }
  }

  _checkEndConditions() {
    const isThraggQTE = this.boss.type === 'thragg' && (this.boss.qteActive || this.boss.qteResult === 'success');
    if (isThraggQTE) {
      if (this.boss.qteResult === 'success' && !this.playerWon) {
        this.playerWon = true;
        this.gameOver = true;
        this._spawnDeathExplosion(this.boss.x, this.boss.y);
        this.player.gainXp(1000);
      }
      return;
    }
    if (this.boss.hp <= 0 && !this.playerWon) {
      this.playerWon = true;
      this.gameOver  = true;
      this._spawnDeathExplosion(this.boss.x, this.boss.y);
      this.player.gainXp(500);
    }
    if (this.player.hp <= 0 && !this.gameOver) {
      this.gameOver = true;
    }
  }

  // ─── Частицы ──────────────────────────────────────────────────────────────

  _spawnHitParticles(x, y, color, count = 6) {
    for (let i = 0; i < count; i++) {
      this.particles.push(makeParticle(x, y, color, { speed: 3 + Math.random() * 5, life: 15 + Math.random() * 15 }));
    }
  }

  _spawnDeathExplosion(x, y) {
    const colors = ['#FF1744', '#FF6D00', '#FFD600', '#FFFFFF'];
    for (let i = 0; i < 60; i++) {
      const color = colors[Math.floor(Math.random() * colors.length)];
      this.particles.push(makeParticle(x, y, color, {
        speed:  4 + Math.random() * 10,
        radius: 3 + Math.random() * 6,
        life:   40 + Math.random() * 40,
        gravity: 0.15,
      }));
    }
  }

  _updateParticles() {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += p.gravity;
      p.life--;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  // ─── Отрисовка ────────────────────────────────────────────────────────────

  _draw() {
    const ctx = this.ctx;

    // ── Жёсткий сброс состояния контекста ──────────────────────────────────
    // canvas.width = X (в _resizeCanvas) сбрасывает ВСЁ состояние ctx включая
    // transform, clip, alpha. Восстанавливаем явно перед каждым кадром.
    ctx.setTransform(1, 0, 0, 1, 0, 0); // сброс трансформаций
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur  = 0;
    ctx.shadowColor = 'transparent';
    ctx.filter      = 'none';

    // ── Защита от нулевого размера ──────────────────────────────────────────
    if (this.canvas.width < 10 || this.canvas.height < 10) {
      this.canvas.width  = window.innerWidth  || 900;
      this.canvas.height = window.innerHeight || 550;
    }

    const W = this.canvas.width;
    const H = this.canvas.height;

    // ── Диагностика первых 3 кадров ─────────────────────────────────────────
    if (this.frameCount <= 3) {
      console.log(`[GameEngine] _draw() кадр #${this.frameCount}, canvas ${W}x${H}, ` +
                  `player(${Math.round(this.player.x)},${Math.round(this.player.y)}), ` +
                  `boss(${Math.round(this.boss.x)},${Math.round(this.boss.y)})`);
    }

    // ── Очистка / фон ───────────────────────────────────────────────────────
    ctx.fillStyle = '#050A1A';
    ctx.fillRect(0, 0, W, H);

    // ── Screen shake ─────────────────────────────────────────────────────────
    ctx.save();
    if (this.screenShake > 1) {
      ctx.translate(
        (Math.random() - 0.5) * this.screenShake * 2,
        (Math.random() - 0.5) * this.screenShake * 2,
      );
    }

    this._drawStars(ctx);
    this._drawNebula(ctx, W, H);
    this._drawArena(ctx, W, H);

    // ── Игровые объекты ─────────────────────────────────────────────────────
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
    this.player.draw(ctx);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 1;
    ctx.shadowBlur  = 0;
    this.boss.draw(ctx);
    ctx.restore();

    // ── DOT Circles ──────────────────────────────────────────────────────────
    ctx.save();
    this._drawDotCircles(ctx);
    ctx.restore();

    // ── Lightning Bolts ──────────────────────────────────────────────────────
    ctx.save();
    this._drawLightningBolts(ctx);
    ctx.restore();

    // ── Частицы ─────────────────────────────────────────────────────────────
    ctx.save();
    ctx.globalAlpha = 1;
    this._drawParticles(ctx);
    ctx.restore();

    // ── FX (кровь, цифры, ярость) ──────────────────────────────────────────
    ctx.save();
    this.fx.draw(ctx);
    ctx.restore();

    ctx.restore(); // screen shake restore

    // ── HUD ─────────────────────────────────────────────────────────────────
    this._drawFrameCounter(ctx, W);

    // ── QTE Overlay ─────────────────────────────────────────────────────────
    if (this.boss.type === 'thragg' && this.boss.qteActive) {
      this.boss.qte.draw(ctx, W, H);
    }

    // ── Пауза ───────────────────────────────────────────────────────────────
    if (this.paused) {
      this._drawPauseOverlay(ctx, W, H);
    }
  }

  _drawStars(ctx) {
    for (const s of this.stars) {
      s.alpha += s.twinkle * s.twinkleDir;
      if (s.alpha > 1 || s.alpha < 0.1) s.twinkleDir *= -1;

      ctx.globalAlpha = s.alpha;
      ctx.fillStyle   = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawNebula(ctx, W, H) {
    const t = Date.now() / 6000;
    const grad = ctx.createRadialGradient(
      W * 0.7 + Math.sin(t) * 30, H * 0.3 + Math.cos(t) * 20, 0,
      W * 0.7, H * 0.3, H * 0.6
    );
    grad.addColorStop(0,   'rgba(30, 0, 80, 0.18)');
    grad.addColorStop(0.5, 'rgba(80, 0, 40, 0.08)');
    grad.addColorStop(1,   'rgba(0,  0,  0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
  }

  _drawArena(ctx, W, H) {
    // Разделительная линия (центр арены)
    ctx.strokeStyle = 'rgba(100, 149, 237, 0.08)';
    ctx.lineWidth   = 1;
    ctx.setLineDash([8, 16]);
    ctx.beginPath();
    ctx.moveTo(W / 2, 0);
    ctx.lineTo(W / 2, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Граница canvas
    ctx.strokeStyle = 'rgba(100, 149, 237, 0.2)';
    ctx.lineWidth   = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
  }

  _drawDotCircles(ctx) {
    for (const c of this.dotCircles) {
      const alpha = Math.min(1, c.timer / c.maxTimer * 2);
      const pulse = 1 + Math.sin(Date.now() / 100) * 0.05;

      ctx.save();
      ctx.globalAlpha = alpha * 0.5;

      const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.radius * pulse);
      grad.addColorStop(0, 'rgba(255, 120, 0, 0.6)');
      grad.addColorStop(0.4, 'rgba(255, 60, 0, 0.25)');
      grad.addColorStop(0.7, 'rgba(200, 30, 0, 0.1)');
      grad.addColorStop(1, 'rgba(100, 0, 0, 0)');
      ctx.fillStyle = grad;

      ctx.shadowColor = '#FF4400';
      ctx.shadowBlur = 30;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(255, 100, 0, ${alpha * 0.4})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -Date.now() / 80;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    }
  }

  _drawLightningBolts(ctx) {
    for (const b of this.lightningBolts) {
      const alpha = b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = '#00E5FF';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#00E5FF';
      ctx.shadowBlur = 20;

      const midX = (b.x1 + b.x2) / 2 + (Math.random() - 0.5) * 20;
      const midY = (b.y1 + b.y2) / 2 + (Math.random() - 0.5) * 20;

      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(midX, midY);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();

      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.shadowColor = p.color;
      ctx.shadowBlur  = 6;
      ctx.fillStyle   = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawFrameCounter(ctx, W) {
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.font      = '11px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Frame: ${this.frameCount}`, W - 10, 18);
  }

  _drawPauseOverlay(ctx, W, H) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#FFFFFF';
    ctx.font      = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ПАУЗА', W / 2, H / 2 - 10);
    ctx.font      = '18px sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText('Нажмите Пробел для продолжения', W / 2, H / 2 + 30);
  }

  _drawGameOverScreen() {
    const ctx = this.ctx;
    const W   = this.canvas.width;
    const H   = this.canvas.height;

    // Дорисовываем последний кадр ещё раз для красоты
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(0, 0, W, H);

    if (this.playerWon) {
      ctx.fillStyle = '#FFD700';
      ctx.font      = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ПОБЕДА!', W / 2, H / 2 - 30);
      ctx.fillStyle = '#FFFFFF';
      ctx.font      = '22px sans-serif';
      ctx.fillText(`Уровень: ${this.player.level}  |  XP: ${this.player.xp}`, W / 2, H / 2 + 20);
    } else {
      ctx.fillStyle = '#FF1744';
      ctx.font      = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ПОРАЖЕНИЕ', W / 2, H / 2 - 30);
      ctx.fillStyle = '#AAAAAA';
      ctx.font      = '22px sans-serif';
      ctx.fillText('Вильтрум непобедим...', W / 2, H / 2 + 20);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font      = '16px sans-serif';
    ctx.fillText('Нажмите R для рестарта', W / 2, H / 2 + 70);

    // Кнопка перезапуска по R
    const onRestart = e => {
      if (e.code === 'KeyR') {
        window.removeEventListener('keydown', onRestart);
        this.restart();
      }
    };
    window.addEventListener('keydown', onRestart);
  }
}