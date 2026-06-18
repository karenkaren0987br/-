import { QTE } from './QTE.js';

class Viltrumite {
  constructor(x, y, canvas) {
    this.canvas = canvas;
    this.x = x;
    this.y = y;
    this.width = 34;
    this.height = 44;

    this.maxHp = 40;
    this.hp = 40;
    this.speed = 1.8;
    this.damage = 10;

    this.attackCooldown = 0;
    this.attackCooldownMax = 90;

    this.hitFlash = 0;
    this.alive = true;
    this.facingRight = false;
  }

  update(player, dt = 1) {
    if (!this.alive) return;

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);

    this.facingRight = dx > 0;

    if (dist > 50) {
      const normX = dx / dist;
      const normY = dy / dist;
      this.x += normX * this.speed * dt;
      this.y += normY * this.speed * dt;
    }

    const margin = 20;
    this.x = Math.max(this.width / 2 + margin, Math.min(this.canvas.width - this.width / 2 - margin, this.x));
    this.y = Math.max(this.height / 2 + margin, Math.min(this.canvas.height - this.height / 2 - margin, this.y));

    if (this.attackCooldown > 0) {
      this.attackCooldown -= dt;
    }

    if (this.hitFlash > 0) this.hitFlash--;
  }

  tryAttack(player) {
    if (!this.alive) return null;
    if (this.attackCooldown > 0) return null;

    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 60) {
      this.attackCooldown = this.attackCooldownMax;
      return this.damage;
    }
    return null;
  }

  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this.hitFlash = 6;
    if (this.hp <= 0) {
      this.alive = false;
    }
  }

  draw(ctx) {
    if (!this.alive) return;

    const cx = this.x;
    const cy = this.y - this.height / 2;

    ctx.save();
    if (this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    ctx.shadowColor = '#9C27B0';
    ctx.shadowBlur = 10;

    ctx.fillStyle = '#7B1FA2';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2, cy, this.width, this.height, 6);
    ctx.fill();

    ctx.strokeStyle = '#CE93D8';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2 + 4, cy + 6, this.width - 8, this.height / 3, 4);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#F3E5F5';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', cx, cy + this.height * 0.55);

    const hpPct = this.hp / this.maxHp;
    if (hpPct < 1) {
      const bw = this.width;
      const bh = 3;
      const bx = cx - bw / 2;
      const by = cy - 4;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#CE93D8';
      ctx.fillRect(bx, by, bw * hpPct, bh);
    }

    ctx.restore();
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

export class Thragg {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.type = 'thragg';

    this.width = 80;
    this.height = 96;

    this.x = canvas.width - this.width - 30;
    this.y = canvas.height / 2;

    this.direction = 1;
    this.speed = 2.2;
    this.baseSpeed = 2.2;

    this.maxHp = 2500;
    this.hp = 2500;

    this.phase = 1;

    this.attackCooldown = 0;
    this.attackCooldownMax = 70;
    this.projectiles = [];

    this.minions = [];
    this.maxMinions = 4;
    this.minionSpawnCooldown = 0;
    this.minionSpawnInterval = 300;
    this.shielded = true;

    this.qte = new QTE({
      duration: 240,
      pressesRequired: 12,
      keyPool: ['KeyE', 'Space', 'KeyF', 'KeyR', 'KeyQ'],
      onSuccess: () => {
        this.hp = 0;
        this.qteResult = 'success';
      },
      onFailure: () => {
        this.hp = Math.ceil(this.maxHp * 0.15);
        this.phase = 1;
        this.shielded = true;
        this.qteResult = 'failure';
        this._spawnMinions(2);
      },
    });

    this.qteResult = null;
    this.isDying = false;

    this.hitFlash = 0;
    this.shakeOffset = { x: 0, y: 0 };
    this.shieldHitFlash = 0;

    this._domPhaseTxt = document.getElementById('boss-phase');
    this._domHpFill = document.getElementById('boss-hp-fill');
    this._domHpText = document.getElementById('boss-hp-text');
    this._domStunHint = document.getElementById('boss-stun-hint');
    this._domPhaseName = document.getElementById('boss-phase-name');
    this._domPhaseBar = document.getElementById('boss-phase-bar');
    this._domPhaseLabel = document.getElementById('boss-phase-label');

    this._updateUI();
    this._spawnInitialMinions();
  }

  _spawnInitialMinions() {
    const count = 3 + Math.floor(Math.random() * 2);
    this._spawnMinions(count);
  }

  _spawnMinions(count) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 120 + Math.random() * 80;
      const mx = Math.cos(angle) * dist + this.x;
      const my = Math.sin(angle) * dist + this.y;
      const minion = new Viltrumite(
        Math.max(40, Math.min(this.canvas.width - 40, mx)),
        Math.max(40, Math.min(this.canvas.height - 40, my)),
        this.canvas,
      );
      this.minions.push(minion);
    }
    this._updateShieldState();
  }

  _updateShieldState() {
    const aliveMinions = this.minions.filter(m => m.alive);
    this.shielded = aliveMinions.length > 0;
  }

  update(player, dt = 1) {
    if (this.qte.active) {
      this.qte.update(dt);
      this._updateUI();
      return;
    }

    if (this.qteResult === 'failure') {
      this.qteResult = null;
    }

    this._patrol(dt);
    this._updateAttackTimer(player, dt);
    this._updateProjectiles();
    this._updateMinions(player, dt);
    this._updateMinionSpawning(dt);
    this._updateEffects();
    this._updateUI();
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
    const roll = Math.random();
    if (roll < 0.4) {
      this._energyLance(player);
    } else if (roll < 0.7) {
      this._groundSlam(player);
    } else {
      this._viltrumSwipe(player);
    }
  }

  _energyLance(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy) || 1;
    const speed = 8;
    this.projectiles.push({
      x: this.x - this.width / 2,
      y: this.y,
      vx: (dx / dist) * speed,
      vy: (dy / dist) * speed,
      radius: 10,
      damage: 18,
      color: '#E040FB',
      type: 'lance',
      knockback: true,
    });
  }

  _groundSlam(player) {
    for (let i = -2; i <= 2; i++) {
      const baseY = this.y + i * 30;
      this.projectiles.push({
        x: this.x - this.width / 2,
        y: baseY,
        vx: -6,
        vy: 0,
        radius: 8,
        damage: 14,
        color: '#AB47BC',
        type: 'slam',
      });
    }
  }

  _viltrumSwipe(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const baseAngle = Math.atan2(dy, dx);
    const count = 3;
    const spread = Math.PI / 4;
    const speed = 10;
    for (let i = 0; i < count; i++) {
      const angle = baseAngle - spread / 2 + (spread / (count - 1 || 1)) * i;
      this.projectiles.push({
        x: this.x - this.width / 2,
        y: this.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 5,
        damage: 12,
        color: '#EA80FC',
        type: 'swipe',
      });
    }
  }

  _updateMinions(player, dt) {
    for (const m of this.minions) {
      m.update(player, dt);
      if (m.alive) {
        const dmg = m.tryAttack(player);
      }
    }
    this._updateShieldState();
  }

  _updateMinionSpawning(dt) {
    if (this.minionSpawnCooldown > 0) {
      this.minionSpawnCooldown -= dt;
      return;
    }
    const aliveCount = this.minions.filter(m => m.alive).length;
    if (aliveCount < this.maxMinions) {
      const toSpawn = Math.min(this.maxMinions - aliveCount, 1 + Math.floor(Math.random() * 2));
      this._spawnMinions(toSpawn);
      this.minionSpawnCooldown = this.minionSpawnInterval;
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
    if (this.hitFlash > 0) this.hitFlash--;
    if (this.shieldHitFlash > 0) this.shieldHitFlash--;
  }

  takeDamage(amount) {
    if (this.shielded) {
      this.shieldHitFlash = 8;
      return;
    }
    this.hp = Math.max(0, this.hp - amount);
    this.hitFlash = 8;

    if (this.hp <= 0 && !this.isDying && !this.qte.active) {
      this._triggerQTE();
    }
  }

  _triggerQTE() {
    this.isDying = true;
    this.qte.start();
    this.shielded = false;
  }

  handleQTEInput(code) {
    return this.qte.handleKeyPress(code);
  }

  get qteActive() {
    return this.qte.active;
  }

  draw(ctx) {
    const cx = this.x + this.shakeOffset.x;
    const cy = this.y + this.shakeOffset.y;

    this._drawMinions(ctx);

    ctx.save();
    if (this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0) {
      ctx.globalAlpha = 0.5;
    }

    ctx.shadowColor = '#7E57C2';
    ctx.shadowBlur = 20;

    ctx.fillStyle = '#4A148C';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2, cy - this.height / 2, this.width, this.height, 12);
    ctx.fill();

    ctx.strokeStyle = '#7E57C2';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2 + 8, cy - this.height / 2 + 8, this.width - 16, this.height / 3, 6);
    ctx.fill();

    ctx.fillStyle = '#E040FB';
    ctx.shadowColor = '#E040FB';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.ellipse(cx - 16, cy - 18, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 16, cy - 18, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx - 14, cy + 4);
    ctx.lineTo(cx, cy + 24);
    ctx.lineTo(cx + 14, cy + 4);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy - this.height / 2 - 6, 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 215, 0, 0.4)';
    ctx.fill();

    if (this.shielded) {
      this._drawShield(ctx, cx, cy);
    }

    ctx.restore();

    this._drawProjectiles(ctx);
    this._drawHpBar(ctx, cx, cy);
  }

  _drawShield(ctx, cx, cy) {
    const time = Date.now() / 500;
    const pulse = 0.85 + Math.sin(time) * 0.15;
    const radius = Math.max(this.width, this.height) * 0.7 * pulse;

    ctx.save();
    ctx.globalAlpha = 0.6;
    ctx.shadowColor = '#7E57C2';
    ctx.shadowBlur = this.shieldHitFlash > 0 ? 40 : 25;
    ctx.strokeStyle = this.shieldHitFlash > 0 ? '#FFFFFF' : '#CE93D8';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 8]);
    ctx.lineDashOffset = -time * 20;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const grad = ctx.createRadialGradient(cx, cy, radius * 0.5, cx, cy, radius);
    grad.addColorStop(0, 'rgba(206, 147, 216, 0)');
    grad.addColorStop(0.7, 'rgba(206, 147, 216, 0.05)');
    grad.addColorStop(1, 'rgba(206, 147, 216, 0.15)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawMinions(ctx) {
    for (const m of this.minions) {
      m.draw(ctx);
    }
  }

  _drawProjectiles(ctx) {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      if (p.type === 'lance') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(p.x + p.vx * 0.3, p.y + p.vy * 0.3, p.radius * 0.4, 0, Math.PI * 2);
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
    ctx.fillStyle = this.shielded ? '#7E57C2' : pct > 0.5 ? '#E040FB' : '#FF1744';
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

    if (this._domPhaseName) {
      this._domPhaseName.textContent = this.qte.active ? '⚠ ФИНИШЕР ⚠' : 'Гранд-регент Трагг';
    }
    if (this._domPhaseTxt) {
      this._domPhaseTxt.textContent = this.qte.active
        ? 'ФИНИШЕР!'
        : this.shielded
          ? 'Трагг — Щит активен'
          : 'Трагг — Фаза I';
    }
    if (this._domPhaseBar) {
      if (this.shielded) {
        const aliveCount = this.minions.filter(m => m.alive).length;
        const pct = aliveCount / this.maxMinions;
        this._domPhaseBar.style.width = `${(1 - pct) * 100}%`;
        this._domPhaseBar.style.background = 'linear-gradient(90deg, #7E57C2, #E040FB)';
      } else if (this.qte.active) {
        this._domPhaseBar.style.width = `${this.qte.progress * 100}%`;
        this._domPhaseBar.style.background = 'linear-gradient(90deg, #FFD700, #FF0000)';
      } else {
        this._domPhaseBar.style.width = '100%';
        this._domPhaseBar.style.background = 'linear-gradient(90deg, #7E57C2, #E040FB)';
      }
    }
    if (this._domPhaseLabel) {
      this._domPhaseLabel.textContent = this.shielded
        ? 'МИНЬОНЫ ДО СНЯТИЯ ЩИТА'
        : this.qte.active
          ? 'НАЖМИ КЛАВИШУ!'
          : 'АТАКИ ДО ОГЛУШЕНИЯ';
    }
    if (this._domStunHint) {
      if (this.qte.active) {
        this._domStunHint.textContent = '⚡ НАЖМИ ' + this.qte._labelForKey(this.qte.key) + '!';
        this._domStunHint.style.opacity = '1';
      } else if (this.shielded) {
        this._domStunHint.textContent = '🛡 УНИЧТОЖЬ МИНЬОНОВ!';
        this._domStunHint.style.opacity = '1';
      } else {
        this._domStunHint.style.opacity = '0';
      }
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
