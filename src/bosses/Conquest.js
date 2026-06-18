export class Conquest {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.type = 'conquest';

    this.width = 72;
    this.height = 88;

    this.x = canvas.width - this.width - 30;
    this.y = canvas.height / 2;

    this.direction = 1;
    this.baseSpeed = 2.5;
    this.speed = this.baseSpeed;

    this.maxHp = 2000;
    this.hp = 2000;

    this.phase = 1;
    this.phaseThreshold = 0.5;

    this.attackCooldown = 0;
    this.attackCooldownMax = 50;
    this.attackType = null;

    this.projectiles = [];

    this.hitFlash = 0;
    this.shakeOffset = { x: 0, y: 0 };
    this.screenShake = 0;

    this.isCharging = false;
    this.chargeTarget = null;
    this.chargeOrigin = null;
    this.chargeProgress = 0;
    this.chargeSpeed = 0.06;
    this.chargeCooldown = 0;
    this.damageZones = [];
    this.chargeZonesDropped = 0;

    this._domPhaseTxt = document.getElementById('boss-phase');
    this._domHpFill = document.getElementById('boss-hp-fill');
    this._domHpText = document.getElementById('boss-hp-text');
    this._domStunHint = document.getElementById('boss-stun-hint');

    this._updateUI();
  }

  update(player, dt = 1) {
    this._checkPhaseTransition();

    if (this.isCharging) {
      this._updateCharge(dt);
    } else {
      this._patrol(dt);
    }

    this._updateAttackTimer(player, dt);
    this._updateProjectiles();
    this._updateDamageZones(dt);
    this._updateEffects();
    this._updateUI();
  }

  _checkPhaseTransition() {
    if (this.phase === 1 && this.hp / this.maxHp <= this.phaseThreshold) {
      this.phase = 2;
      this.speed = this.baseSpeed * 2;
      this.attackCooldownMax = 30;
      this.chargeCooldown = 60;
      this.hitFlash = 30;
    }
  }

  _patrol(dt) {
    this.y += this.speed * this.direction * dt;
    const margin = this.height / 2 + 20;
    if (this.y >= this.canvas.height - margin) {
      this.y = this.canvas.height - margin;
      this.direction = -1;
    } else if (this.y <= margin) {
      this.y = margin;
      this.direction = 1;
    }
  }

  _updateAttackTimer(player, dt) {
    if (this.attackCooldown > 0) {
      this.attackCooldown -= dt;
      return;
    }
    this._performAttack(player);
    this.attackCooldown = this.attackCooldownMax;
  }

  _performAttack(player) {
    if (this.phase === 1) {
      const roll = Math.random();
      if (roll < 0.5) {
        this._meleeLunge(player);
      } else {
        this._energyBlast(player);
      }
    } else {
      if (this.chargeCooldown <= 0 && Math.random() < 0.35) {
        this._startRageCharge(player);
        this.chargeCooldown = 180;
      } else {
        const roll = Math.random();
        if (roll < 0.3) {
          this._meleeLunge(player);
        } else if (roll < 0.6) {
          this._energyBlast(player);
        } else {
          this._frenzyBarrage(player);
        }
      }
    }
  }

  _meleeLunge(player) {
    this.attackType = 'melee';
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = this.phase === 2 ? 12 : 8;
    this.projectiles.push({
      x: this.x - this.width / 2,
      y: this.y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 14,
      damage: this.phase === 2 ? 22 : 16,
      color: '#FF7043',
      type: 'melee',
      knockback: true,
    });
    this.hitFlash = 4;
  }

  _energyBlast(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const baseAngle = Math.atan2(dy, dx);
    const count = this.phase === 2 ? 7 : 3;
    const spread = Math.PI / 6;
    const speed = this.phase === 2 ? 9 : 7;
    const colors = ['#EF5350', '#FF7043', '#FFA726'];
    for (let i = 0; i < count; i++) {
      const angle = baseAngle - spread / 2 + (spread / (count - 1 || 1)) * i;
      this.projectiles.push({
        x: this.x - this.width / 2,
        y: this.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 6,
        damage: this.phase === 2 ? 14 : 10,
        color: colors[i % colors.length],
        type: 'blast',
      });
    }
  }

  _frenzyBarrage(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const baseAngle = Math.atan2(dy, dx);
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        if (this.hp <= 0) return;
        const offset = (Math.random() - 0.5) * 0.4;
        const angle = baseAngle + offset;
        this.projectiles.push({
          x: this.x - this.width / 2,
          y: this.y,
          vx: Math.cos(angle) * 10,
          vy: Math.sin(angle) * 10,
          radius: 5,
          damage: 12,
          color: '#FF1744',
          type: 'barrage',
        });
      }, i * 100);
    }
  }

  _startRageCharge(player) {
    this.isCharging = true;
    this.chargeOrigin = { x: this.x, y: this.y };
    this.chargeTarget = { x: player.x, y: player.y };
    this.chargeProgress = 0;
    this.chargeZonesDropped = 0;
    this.screenShake = 18;
  }

  _updateCharge(dt) {
    this.chargeProgress += this.chargeSpeed * dt;
    const t = Math.min(this.chargeProgress, 1);
    const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;

    const prevX = this.x;
    const prevY = this.y;

    this.x = this.chargeOrigin.x + (this.chargeTarget.x - this.chargeOrigin.x) * eased;
    this.y = this.chargeOrigin.y + (this.chargeTarget.y - this.chargeOrigin.y) * eased;

    const distTraveled = Math.hypot(this.x - prevX, this.y - prevY);
    if (distTraveled > 20 || this.chargeProgress - this.chargeZonesDropped * 0.05 > 0.05) {
      this.damageZones.push({
        x: this.x,
        y: this.y,
        radius: 36,
        timer: 120,
        maxTimer: 120,
        damage: 8,
        alpha: 1,
      });
      this.chargeZonesDropped++;
    }

    if (this.screenShake > 0) {
      this.screenShake = Math.max(0, this.screenShake - 0.4 * dt);
    }

    if (t >= 1) {
      this.isCharging = false;
      this.x = this.canvas.width - this.width - 30;
      this.y = Math.max(this.height / 2 + 20, Math.min(this.canvas.height - this.height / 2 - 20, this.y));
    }
  }

  _updateDamageZones(dt) {
    for (let i = this.damageZones.length - 1; i >= 0; i--) {
      const z = this.damageZones[i];
      z.timer -= dt;
      z.alpha = Math.max(0, z.timer / z.maxTimer);
      if (z.timer <= 0) {
        this.damageZones.splice(i, 1);
      }
    }
  }

  _updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < -50 || p.x > this.canvas.width + 50 || p.y < -50 || p.y > this.canvas.height + 50) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  _updateEffects() {
    if (this.hitFlash > 0) {
      this.hitFlash--;
      this.shakeOffset.x = (Math.random() - 0.5) * 8;
      this.shakeOffset.y = (Math.random() - 0.5) * 8;
    } else {
      this.shakeOffset.x = 0;
      this.shakeOffset.y = 0;
    }
    if (this.chargeCooldown > 0) this.chargeCooldown--;
  }

  takeDamage(amount) {
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 8;

    if (this.hp <= 0) {
      this._onDeath();
    }
  }

  _onDeath() {
    console.log('[Conquest] Побеждён!');
  }

  draw(ctx) {
    const cx = this.x + this.shakeOffset.x;
    const cy = this.y + this.shakeOffset.y;

    this._drawDamageZones(ctx);

    ctx.save();
    if (this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    const pc = this.phase === 1
      ? { body: '#B71C1C', outline: '#E53935', glow: '#FF5252' }
      : { body: '#4A0000', outline: '#FF1744', glow: '#FF0000' };

    ctx.shadowColor = pc.glow;
    ctx.shadowBlur = this.phase === 2 ? 35 + Math.sin(Date.now() / 60) * 15 : 15;

    ctx.fillStyle = pc.body;
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2, cy - this.height / 2, this.width, this.height, 10);
    ctx.fill();

    ctx.strokeStyle = pc.outline;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2 + 8, cy - this.height / 2 + 8, this.width - 16, this.height / 2, 6);
    ctx.fill();

    const eyeGlow = this.phase === 2 ? '#FF0000' : '#FF1744';
    ctx.fillStyle = eyeGlow;
    ctx.shadowColor = eyeGlow;
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.ellipse(cx - 14, cy - 16, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 14, cy - 16, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 12, cy + 4);
    ctx.lineTo(cx, cy + 22);
    ctx.lineTo(cx + 12, cy + 4);
    ctx.stroke();

    if (this.phase === 2) {
      ctx.strokeStyle = `rgba(255, 0, 0, ${0.2 + Math.sin(Date.now() / 80) * 0.1})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = '#FF0000';
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(cx, cy, this.width * 0.7, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();

    this._drawProjectiles(ctx);
    this._drawHpBar(ctx, cx, cy);
  }

  _drawDamageZones(ctx) {
    for (const z of this.damageZones) {
      ctx.save();
      const grad = ctx.createRadialGradient(z.x, z.y, 0, z.x, z.y, z.radius);
      grad.addColorStop(0, `rgba(255, 30, 0, ${0.4 * z.alpha})`);
      grad.addColorStop(0.5, `rgba(200, 0, 0, ${0.2 * z.alpha})`);
      grad.addColorStop(1, `rgba(100, 0, 0, 0)`);
      ctx.fillStyle = grad;

      ctx.shadowColor = '#FF0000';
      ctx.shadowBlur = 20 * z.alpha;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(255, 68, 0, ${0.5 * z.alpha})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawProjectiles(ctx) {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 12;
      if (p.type === 'melee') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.beginPath();
        ctx.arc(p.x - 4, p.y - 4, p.radius * 0.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  _drawHpBar(ctx, cx, cy) {
    const bw = this.width + 20;
    const bh = 6;
    const bx = cx - bw / 2;
    const by = cy - this.height / 2 - 14;
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(bx, by, bw, bh);
    const pct = this.hp / this.maxHp;
    ctx.fillStyle = pct > 0.5 ? '#EF5350' : '#FF1744';
    ctx.fillRect(bx, by, bw * pct, bh);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, bh);
  }

  _updateUI() {
    if (this._domHpFill) {
      this._domHpFill.style.width = `${(this.hp / this.maxHp) * 100}%`;
    }
    if (this._domHpText) {
      this._domHpText.textContent = `${Math.ceil(this.hp)} / ${this.maxHp}`;
    }
    if (this._domPhaseTxt) {
      this._domPhaseTxt.textContent = this.phase === 1 ? 'Конквест — Фаза I' : 'Конквест — Фаза II: БЕЗУМИЕ';
    }
    if (this._domStunHint) {
      this._domStunHint.textContent = this.phase === 2 ? '☠ ЯРОСТНЫЙ РЫВОК — УКЛОНЯЙСЯ!' : '';
      this._domStunHint.style.opacity = this.phase === 2 ? '1' : '0';
    }
  }

  get bounds() {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      w: this.width,
      h: this.height,
    };
  }
}
