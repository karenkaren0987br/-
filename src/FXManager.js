// FXManager.js — Визуальные эффекты: кровь, цифры урона, режим ярости

export class FXManager {
  constructor(player) {
    this.player = player;
    this.engine = null;

    this.bloodParticles = [];
    this.damageTexts = [];
    this.ghostSnapshots = [];
    this._ghostTimer = 0;
  }

  init(engine) {
    this.engine = engine;
  }

  spawnBlood(x, y, count = 8, direction = null) {
    for (let i = 0; i < count; i++) {
      const angle = direction != null
        ? (direction + (Math.random() - 0.5) * Math.PI * 1.2)
        : Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 5;

      this.bloodParticles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 2 + Math.random() * 3,
        life: 60 + Math.random() * 30,
        maxLife: 90,
        gravity: 0.18,
        friction: 0.96 + Math.random() * 0.03,
        baseColor: Math.random() > 0.25 ? '#CC0000' : '#8B0000',
      });
    }
  }

  spawnDamageText(x, y, amount, isCrit = false) {
    this.damageTexts.push({
      x, y,
      amount: Math.round(amount),
      isCrit,
      life: 60,
      maxLife: 60,
      vy: isCrit ? -3.5 : -2,
      vx: (Math.random() - 0.5) * 0.6,
      gravity: 0.06,
    });
  }

  update() {
    this._updateBlood();
    this._updateDamageTexts();
    this._updateGhosts();
  }

  _updateBlood() {
    for (let i = this.bloodParticles.length - 1; i >= 0; i--) {
      const p = this.bloodParticles[i];
      p.vx *= p.friction;
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      p.life--;
      if (p.life <= 0) {
        this.bloodParticles.splice(i, 1);
      }
    }
  }

  _updateDamageTexts() {
    for (let i = this.damageTexts.length - 1; i >= 0; i--) {
      const d = this.damageTexts[i];
      d.vy += d.gravity;
      d.x += d.vx;
      d.y += d.vy;
      d.life--;
      if (d.life <= 0) {
        this.damageTexts.splice(i, 1);
      }
    }
  }

  _updateGhosts() {
    if (this.player && this.player.rageActive) {
      this._ghostTimer++;
      if (this._ghostTimer >= 3) {
        this._ghostTimer = 0;
        this.ghostSnapshots.push({
          x: this.player.x,
          y: this.player.y - this.player.height / 2,
          w: this.player.width,
          h: this.player.height,
          color: this.player.skinConfig[this.player.skin]?.color || '#4FC3F7',
          life: 12,
          maxLife: 12,
        });
        if (this.ghostSnapshots.length > 6) {
          this.ghostSnapshots.shift();
        }
      }
    }
    for (let i = this.ghostSnapshots.length - 1; i >= 0; i--) {
      this.ghostSnapshots[i].life--;
      if (this.ghostSnapshots[i].life <= 0) {
        this.ghostSnapshots.splice(i, 1);
      }
    }
  }

  draw(ctx) {
    this._drawBlood(ctx);
    this._drawDamageTexts(ctx);
    if (this.player && this.player.rageActive) {
      this._drawGhostTrails(ctx);
      this._drawRageVignette(ctx);
    }
  }

  _drawBlood(ctx) {
    for (const p of this.bloodParticles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;

      ctx.fillStyle = p.baseColor;
      ctx.shadowColor = '#FF0000';
      ctx.shadowBlur = 6;

      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);

      ctx.restore();
    }
  }

  _drawDamageTexts(ctx) {
    for (const d of this.damageTexts) {
      const alpha = Math.max(0, d.life / d.maxLife);
      const bounce = Math.sin((1 - d.life / d.maxLife) * Math.PI) * (d.isCrit ? 10 : 5);
      const fontSize = d.isCrit ? 28 : 18;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `bold ${fontSize}px "Segoe UI", Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (d.isCrit) {
        ctx.shadowColor = '#FF6D00';
        ctx.shadowBlur = 20;
        ctx.fillStyle = '#FFD600';
        ctx.strokeStyle = '#B71C1C';
        ctx.lineWidth = 4;
        ctx.strokeText(d.amount, d.x, d.y + bounce);
        ctx.fillText(d.amount, d.x, d.y + bounce);

        ctx.shadowBlur = 0;
        ctx.font = `bold ${fontSize - 6}px "Segoe UI", Arial, sans-serif`;
        ctx.fillStyle = '#FFF176';
        ctx.strokeStyle = '#880E4F';
        ctx.lineWidth = 1.5;
        ctx.strokeText('CRIT', d.x, d.y + bounce - fontSize * 0.7);
        ctx.fillText('CRIT', d.x, d.y + bounce - fontSize * 0.7);
      } else {
        ctx.shadowColor = 'rgba(255,255,255,0.6)';
        ctx.shadowBlur = 10;
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#222222';
        ctx.lineWidth = 3;
        ctx.strokeText(d.amount, d.x, d.y + bounce);
        ctx.fillText(d.amount, d.x, d.y + bounce);
      }

      ctx.restore();
    }
  }

  _drawGhostTrails(ctx) {
    for (const g of this.ghostSnapshots) {
      const alpha = (g.life / g.maxLife) * 0.2;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.roundRect(g.x - g.w / 2, g.y, g.w, g.h, 8);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawRageVignette(ctx) {
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    const pulse = 0.85 + Math.sin(Date.now() / 200) * 0.15;

    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.85 * pulse);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.4, 'rgba(80,0,0,0.08)');
    grad.addColorStop(0.65, 'rgba(160,0,0,0.25)');
    grad.addColorStop(0.85, 'rgba(200,10,10,0.35)');
    grad.addColorStop(1, 'rgba(120,0,0,0.45)');

    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
}
