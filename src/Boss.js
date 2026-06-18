// boss.js — Класс босса для "Invincible: Viltrum Defense"

export class Boss {
  constructor(canvas) {
    this.canvas  = canvas;
    this.ctx     = canvas.getContext('2d');

    // Размер
    this.width  = 64;
    this.height = 80;

    // Позиция (правая сторона)
    this.x = canvas.width - this.width - 30;
    this.y = canvas.height / 2;

    // Патрулирование
    this.direction = 1;   // 1 = вниз, -1 = вверх
    this.baseSpeed  = 2.0;
    this.speed      = this.baseSpeed;

    // Характеристики
    this.maxHp = 1500;
    this.hp    = 1500;

    // Фазы
    this.phase = 1;       // 1 | 2 | 3
    this.phaseThresholds = { 2: 0.65, 3: 0.30 };
    this.phaseTransitioning = false;

    // Кулдауны атак (в кадрах)
    this.attackCooldownMax = { 1: 90, 2: 60, 3: 40 };
    this.attackCooldown    = 60;

    // Снаряды босса
    this.projectiles = [];

    // Визуальные эффекты
    this.hitFlash    = 0;
    this.shakeOffset = { x: 0, y: 0 };

    // Анимация рывка (фаза 3)
    this.isDashing    = false;
    this.dashTarget   = null;
    this.dashProgress = 0;
    this.dashOrigin   = null;

    // DOM
    this._domPhaseTxt  = document.getElementById('boss-phase');
    this._domHpFill    = document.getElementById('boss-hp-fill');
    this._domHpText    = document.getElementById('boss-hp-text');

    this._syncUI();
  }

  // ─── Обновление ───────────────────────────────────────────────────────────

  update(player) {
    this._checkPhaseTransition();

    if (this.isDashing) {
      this._updateDash();
    } else {
      this._patrol();
    }

    this._updateAttackTimer(player);
    this._updateProjectiles();
    this._updateShake();
  }

  _patrol() {
    this.y += this.speed * this.direction;

    const margin = this.height / 2 + 20;
    if (this.y >= this.canvas.height - margin) {
      this.y = this.canvas.height - margin;
      this.direction = -1;
    } else if (this.y <= margin) {
      this.y = margin;
      this.direction = 1;
    }
  }

  _updateAttackTimer(player) {
    if (this.attackCooldown > 0) {
      this.attackCooldown--;
      return;
    }
    this._performAttack(player);
    this.attackCooldown = this.attackCooldownMax[this.phase];
  }

  _updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;

      // Удаляем снаряды вышедшие за пределы canvas
      if (
        p.x < -50 || p.x > this.canvas.width  + 50 ||
        p.y < -50 || p.y > this.canvas.height + 50
      ) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateShake() {
    if (this.hitFlash > 0) {
      this.hitFlash--;
      this.shakeOffset.x = (Math.random() - 0.5) * 6;
      this.shakeOffset.y = (Math.random() - 0.5) * 6;
    } else {
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }
  }

  // ─── Фазы ─────────────────────────────────────────────────────────────────

  _checkPhaseTransition() {
    if (this.phaseTransitioning) return;

    const hpPct = this.hp / this.maxHp;

    if (this.phase === 1 && hpPct <= this.phaseThresholds[2]) {
      this._enterPhase(2);
    } else if (this.phase === 2 && hpPct <= this.phaseThresholds[3]) {
      this._enterPhase(3);
    }
  }

  _enterPhase(newPhase) {
    this.phase = newPhase;
    this.phaseTransitioning = true;

    // Увеличиваем скорость на каждой фазе
    this.speed = this.baseSpeed * (1 + (newPhase - 1) * 0.5);

    // Сбрасываем кулдаун
    this.attackCooldown = Math.floor(this.attackCooldownMax[newPhase] * 0.5);

    // Визуальный «рёв»: несколько кадров тряски
    this.hitFlash = 30;

    this._syncUI();

    // Снимаем флаг через 60 кадров (небольшая «пауза» при переходе)
    setTimeout(() => { this.phaseTransitioning = false; }, 1000);

    console.log(`[Boss] Фаза ${newPhase} активирована!`);
  }

  // ─── ИИ атак ──────────────────────────────────────────────────────────────

  _performAttack(player) {
    switch (this.phase) {
      case 1: this._attackSingleShot(player); break;
      case 2: this._attackSpread(player);     break;
      case 3: {
        const roll = Math.random();
        if (roll < 0.45) this._attackSpread(player);
        else if (roll < 0.75) this._attackDash(player);
        else this._attackMeteor(player);
        break;
      }
    }
  }

  /** Фаза 1: одиночный выстрел в сторону игрока */
  _attackSingleShot(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 6;
    this.projectiles.push({
      x: this.x - this.width / 2,
      y: this.y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 8,
      damage: 12,
      color: '#EF5350',
      type: 'bullet',
    });
  }

  /** Фаза 2: веерный залп из 5 снарядов */
  _attackSpread(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const baseAngle = Math.atan2(dy, dx);
    const count  = 5;
    const spread = Math.PI / 5; // 36° общий разброс
    const speed  = 7;

    for (let i = 0; i < count; i++) {
      const angle = baseAngle - spread / 2 + (spread / (count - 1)) * i;
      this.projectiles.push({
        x: this.x - this.width / 2,
        y: this.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 7,
        damage: 10,
        color: '#FF7043',
        type: 'spread',
      });
    }
  }

  /** Фаза 3: рывок в сторону игрока */
  _attackDash(player) {
    if (this.isDashing) return;
    this.isDashing    = true;
    this.dashOrigin   = { x: this.x, y: this.y };
    this.dashTarget   = { x: player.x + 20, y: player.y };
    this.dashProgress = 0;
  }

  _updateDash() {
    this.dashProgress += 0.08;
    const t = Math.min(this.dashProgress, 1);
    // Easing: быстрое ускорение, плавное торможение
    const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;

    this.x = this.dashOrigin.x + (this.dashTarget.x - this.dashOrigin.x) * eased;
    this.y = this.dashOrigin.y + (this.dashTarget.y - this.dashOrigin.y) * eased;

    if (t >= 1) {
      this.isDashing = false;
      // Возврат на базовую позицию
      this._returnToBase();
    }
  }

  _returnToBase() {
    const baseX = this.canvas.width - this.width - 30;
    // Плавный возврат через несколько снарядов
    this.projectiles.push({
      x: this.x,
      y: this.y,
      vx: (baseX - this.x) * 0.08,
      vy: 0,
      radius: 0,    // невидимый «якорный» снаряд для возврата
      damage: 0,
      color: 'transparent',
      type: 'anchor',
      isAnchor: true,
      targetX: baseX,
      boss: this,
    });
    // Просто сразу возвращаем позицию (упрощённый вариант без tween-менеджера)
    this.x = baseX;
  }

  /** Фаза 3: метеорит — снаряд сверху экрана */
  _attackMeteor(player) {
    const targetX = player.x + (Math.random() - 0.5) * 80;
    this.projectiles.push({
      x: targetX,
      y: -20,
      vx: 0,
      vy: 10,
      radius: 16,
      damage: 25,
      color: '#FFA726',
      type: 'meteor',
      trailColor: '#FF6F00',
    });
  }

  // ─── Получение урона ──────────────────────────────────────────────────────

  takeDamage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 6;
    this._syncUI();

    if (this.hp <= 0) {
      this._onDeath();
    }
  }

  // ─── Отрисовка ────────────────────────────────────────────────────────────

  draw(ctx) {
    const cx = this.x + this.shakeOffset.x;
    const cy = this.y + this.shakeOffset.y;

    ctx.save();

    // Flash при получении урона
    if (this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const phaseColors = {
      1: { body: '#B71C1C', outline: '#E53935', glow: '#FF5252' },
      2: { body: '#880E4F', outline: '#AD1457', glow: '#FF4081' },
      3: { body: '#4A148C', outline: '#6A1B9A', glow: '#EA80FC' },
    };
    const pc = phaseColors[this.phase];

    // Свечение (особенно в 3 фазе)
    ctx.shadowColor = pc.glow;
    ctx.shadowBlur  = this.phase === 3
      ? 30 + Math.sin(Date.now() / 80) * 10
      : 15;

    // Тело
    ctx.fillStyle = pc.body;
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2, cy - this.height / 2, this.width, this.height, 10);
    ctx.fill();

    // Обводка
    ctx.strokeStyle = pc.outline;
    ctx.lineWidth   = 3;
    ctx.stroke();

    // Броня / нагрудник
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2 + 8, cy - this.height / 2 + 8, this.width - 16, this.height / 2, 6);
    ctx.fill();

    // Глаза
    const eyeGlow = this.phase === 3 ? '#EA80FC' : '#FF1744';
    ctx.fillStyle  = eyeGlow;
    ctx.shadowColor = eyeGlow;
    ctx.shadowBlur  = 12;
    ctx.beginPath();
    ctx.ellipse(cx - 12, cy - 14, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 12, cy - 14, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // «V» — символ Вильтрума
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth   = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 5);
    ctx.lineTo(cx,      cy + 22);
    ctx.lineTo(cx + 12, cy + 5);
    ctx.stroke();

    // Полоска HP над боссом
    this._drawHpBar(ctx, cx, cy);

    ctx.restore();

    // Снаряды
    this._drawProjectiles(ctx);
  }

  _drawHpBar(ctx, cx, cy) {
    const bw = this.width + 20;
    const bh = 6;
    const bx = cx - bw / 2;
    const by = cy - this.height / 2 - 14;

    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(bx, by, bw, bh);

    const pct = this.hp / this.maxHp;
    const barColor = pct > 0.65 ? '#EF5350'
                   : pct > 0.30 ? '#FF7043'
                   : '#CE93D8';
    ctx.fillStyle = barColor;
    ctx.fillRect(bx, by, bw * pct, bh);

    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
  }

  _drawProjectiles(ctx) {
    for (const p of this.projectiles) {
      if (p.isAnchor) continue;

      ctx.save();

      if (p.type === 'meteor') {
        // Метеорит со шлейфом
        ctx.shadowColor = p.trailColor;
        ctx.shadowBlur  = 20;
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
        grad.addColorStop(0, '#FFEE58');
        grad.addColorStop(0.5, p.color);
        grad.addColorStop(1, 'rgba(255,111,0,0)');
        ctx.fillStyle = grad;
      } else {
        ctx.shadowColor = p.color;
        ctx.shadowBlur  = 12;
        ctx.fillStyle   = p.color;
      }

      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  // ─── Синхронизация DOM ────────────────────────────────────────────────────

  _syncUI() {
    const pct = (this.hp / this.maxHp) * 100;

    if (this._domHpFill) {
      this._domHpFill.style.width = `${pct}%`;
    }
    if (this._domHpText) {
      this._domHpText.textContent = `${Math.ceil(this.hp)} / ${this.maxHp}`;
    }
    if (this._domPhaseTxt) {
      const phaseNames = { 1: 'Фаза I', 2: 'Фаза II — Ярость', 3: 'Фаза III — Вильтрум' };
      this._domPhaseTxt.textContent = phaseNames[this.phase];
    }
  }

  _onDeath() {
    console.log('[Boss] Побеждён!');
    // canvas.js реагирует на boss.hp <= 0
  }

  // ─── Хитбоксы ─────────────────────────────────────────────────────────────

  get bounds() {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      w: this.width,
      h: this.height,
    };
  }
}
