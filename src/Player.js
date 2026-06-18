// player.js — Класс игрока для "Invincible: Viltrum Defense"

export class Player {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');

    // Позиция и размер
    this.x = 80;
    this.y = canvas.height / 2;
    this.targetY = canvas.height / 2;
    this.width = 48;
    this.height = 64;

    // Движение
    this.moveSpeed = 8; // пикселей за кадр при fixed-speed движении

    // Характеристики
    this.maxHp = 100;
    this.hp = 100;
    this.maxShield = 50;
    this.shield = 50;
    this.shieldRegenRate = 0.05; // ед./кадр
    this.shieldRegenDelay = 180; // кадров до начала регена (3 сек при 60fps)
    this.shieldRegenTimer = 0;

    // Атака
    this.baseDamage = 18;
    this.damageMultiplier = 1;
    this.attackCooldown = 0;
    this.attackRate = 18; // кадров между выстрелами

    // Опыт и уровень
    this.level = 1;
    this.xp = 0;
    this.xpThreshold = 100;

    // Ярость
    this.rage = 0;
    this.maxRage = 100;
    this.rageActive = false;
    this.rageDuration = 300; // кадров (5 сек)
    this.rageTimer = 0;
    this.rageDamageMultiplier = 2.5;

    // Скин
    this.skin = 'default';
    this.skinConfig = {
      default:  { color: '#4FC3F7', outlineColor: '#0288D1', powerMod: 1.0,  name: 'Марк Грейсон' },
      'omni-man': { color: '#EF5350', outlineColor: '#B71C1C', powerMod: 1.2,  name: 'Омни-Мэн' },
      thragg:   { color: '#7E57C2', outlineColor: '#4527A0', powerMod: 1.5,  name: 'Трэгг' },
    };

    // Визуальные эффекты
    this.hitFlash = 0;       // кадры мигания при получении урона
    this.invincibleFrames = 0; // кадры неуязвимости после удара

    // Снаряды игрока (управляются canvas.js, но создаются здесь)
    this.projectiles = [];

    // Улучшения и способности
    this.upgrades = { shield: 0, lightning: 0, blast: 0 };
    this.consumables = { medkit: 0 };
    this.abilityCooldowns = { shield: 0, lightning: 0, blast: 0 };
    this._shieldTimer = 0;
    this._shieldReflectActive = false;
    this._shieldDuration = 180;

    // Кэш DOM-элементов
    this._domHpText    = document.getElementById('player-hp-text');
    this._domXpFill    = document.getElementById('xp-fill');
    this._domLevelText = document.getElementById('level-text');
    this._domRageFill  = document.getElementById('rage-fill');
    this._domShieldText = document.getElementById('player-shield-text');
  }

  // ─── Входные данные ───────────────────────────────────────────────────────

  setTargetY(mouseY) {
    this.targetY = Math.max(this.height / 2, Math.min(this.canvas.height - this.height / 2, mouseY));
  }

  // ─── Обновление ───────────────────────────────────────────────────────────

  update() {
    this._moveTowardTarget();
    this._updateShieldRegen();
    this._updateRage();
    this._updateCooldowns();
    this._updateProjectiles();
  }

  _moveTowardTarget() {
    const dy = this.targetY - this.y;
    const dist = Math.abs(dy);
    if (dist < 1) {
      this.y = this.targetY;
      return;
    }
    const step = Math.min(this.moveSpeed, dist);
    this.y += (dy / dist) * step;
  }

  _updateShieldRegen() {
    if (this.shield >= this.maxShield) return;
    if (this.shieldRegenTimer > 0) {
      this.shieldRegenTimer--;
      return;
    }
    this.shield = Math.min(this.maxShield, this.shield + this.shieldRegenRate);
    this._syncShieldUI();
  }

  _updateRage() {
    if (this.rageActive) {
      this.rageTimer--;
      if (this.rageTimer <= 0) {
        this._deactivateRage();
      }
    }
  }

  _updateCooldowns() {
    if (this.attackCooldown > 0) this.attackCooldown--;
    if (this.hitFlash > 0) this.hitFlash--;
    if (this.invincibleFrames > 0) this.invincibleFrames--;

    if (this._shieldTimer > 0) {
      this._shieldTimer--;
      if (this._shieldTimer <= 0) {
        this._shieldReflectActive = false;
      }
    }

    const keys = ['shield', 'lightning', 'blast'];
    for (const k of keys) {
      if (this.abilityCooldowns[k] > 0) this.abilityCooldowns[k]--;
    }
  }

  _updateProjectiles() {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx;
      p.y += p.vy;
      if (p.x > this.canvas.width + 20) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  // ─── Стрельба ─────────────────────────────────────────────────────────────

  shoot() {
    if (this.attackCooldown > 0) return;
    this.attackCooldown = this.attackRate;

    const damage = this.baseDamage * this.damageMultiplier * this._skinPowerMod();
    const speed  = this.rageActive ? 16 : 12;

    if (this.rageActive) {
      // Веерный залп из 3 снарядов в режиме ярости
      [-10, 0, 10].forEach(angleDeg => {
        const rad = (angleDeg * Math.PI) / 180;
        this.projectiles.push({
          x: this.x + this.width / 2,
          y: this.y,
          vx: Math.cos(rad) * speed,
          vy: Math.sin(rad) * speed,
          radius: 7,
          damage,
          color: '#FFD700',
          owner: 'player',
        });
      });
    } else {
      this.projectiles.push({
        x: this.x + this.width / 2,
        y: this.y,
        vx: speed,
        vy: 0,
        radius: 5,
        damage,
        color: this.skinConfig[this.skin].color,
        owner: 'player',
      });
    }
  }

  // ─── Получение урона ──────────────────────────────────────────────────────

  takeDamage(amount) {
    if (this.invincibleFrames > 0) return;

    let remaining = amount;

    if (this.shield > 0) {
      const shieldAbsorb = Math.min(this.shield, remaining);
      this.shield -= shieldAbsorb;
      remaining  -= shieldAbsorb;
      this.shieldRegenTimer = this.shieldRegenDelay;
      this._syncShieldUI();
    }

    if (remaining > 0) {
      this.hp = Math.max(0, this.hp - remaining);
      this._syncHpUI();
    }

    // Накопление ярости
    const rageGain = amount * 0.8;
    this._addRage(rageGain);

    // Визуальный отклик
    this.hitFlash = 8;
    this.invincibleFrames = 30;

    if (this.hp <= 0) {
      this._onDeath();
    }
  }

  // ─── Опыт и уровень ──────────────────────────────────────────────────────

  gainXp(amount) {
    this.xp += amount;
    while (this.xp >= this.xpThreshold) {
      this.xp -= this.xpThreshold;
      this.level++;
      this.xpThreshold = Math.floor(this.xpThreshold * 1.4);
      this.maxHp += 10;
      this.hp = Math.min(this.hp + 20, this.maxHp);
      this.baseDamage += 3;
      this._syncHpUI();
      this._spawnLevelUpParticles?.();
    }
    this._syncXpUI();
  }

  // ─── Режим Ярости ─────────────────────────────────────────────────────────

  _addRage(amount) {
    if (this.rageActive) return;
    this.rage = Math.min(this.maxRage, this.rage + amount);
    this._syncRageUI();
  }

  activateRage() {
    if (this.rage < this.maxRage || this.rageActive) return false;
    this.rageActive = true;
    this.rageTimer = this.rageDuration;
    this.damageMultiplier = this.rageDamageMultiplier;
    this.attackRate = 10; // стрельба быстрее

    const rageFill = this._domRageFill;
    if (rageFill) {
      rageFill.style.background = 'linear-gradient(90deg, #FF1744, #FF6D00)';
      rageFill.style.boxShadow  = '0 0 12px #FF1744';
    }
    return true;
  }

  _deactivateRage() {
    this.rageActive = false;
    this.rage = 0;
    this.damageMultiplier = 1;
    this.attackRate = 18;

    const rageFill = this._domRageFill;
    if (rageFill) {
      rageFill.style.background = '';
      rageFill.style.boxShadow  = '';
    }
    this._syncRageUI();
  }

  // ─── Скины ────────────────────────────────────────────────────────────────

  setSkin(skinName) {
    if (!this.skinConfig[skinName]) return;
    this.skin = skinName;
    // Пересчитываем базовый урон с учётом нового скина (без накопленных бонусов уровня)
    const levelBonus = (this.level - 1) * 3;
    this.baseDamage = (18 + levelBonus) * this._skinPowerMod();
  }

  _skinPowerMod() {
    return this.skinConfig[this.skin]?.powerMod ?? 1;
  }

  // ─── Отрисовка ────────────────────────────────────────────────────────────

  draw(ctx) {
    const cfg = this.skinConfig[this.skin];
    const cx  = this.x;
    const cy  = this.y - this.height / 2;

    ctx.save();

    // Мигание при ударе
    if (this.hitFlash > 0 && Math.floor(this.hitFlash / 2) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }

    // Золотая обводка в Rage Mode
    if (this.rageActive) {
      ctx.shadowColor = '#FFD700';
      ctx.shadowBlur  = 20 + Math.sin(Date.now() / 100) * 8;
    }

    // Тело игрока
    ctx.fillStyle = cfg.color;
    ctx.beginPath();
    ctx.roundRect(cx - this.width / 2, cy, this.width, this.height, 8);
    ctx.fill();

    // Обводка
    ctx.strokeStyle = this.rageActive ? '#FFD700' : cfg.outlineColor;
    ctx.lineWidth   = this.rageActive ? 3 : 1.5;
    ctx.stroke();

    // Накидка / плащ (декоративный треугольник)
    ctx.fillStyle = this.rageActive ? '#FFD700' : cfg.outlineColor;
    ctx.beginPath();
    ctx.moveTo(cx - this.width / 2, cy + 10);
    ctx.lineTo(cx - this.width / 2 - 14, cy + this.height / 2);
    ctx.lineTo(cx - this.width / 2, cy + this.height - 10);
    ctx.fill();

    // Глаза
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - 10, cy + 14, 8, 5);
    ctx.fillRect(cx + 2,  cy + 14, 8, 5);
    ctx.fillStyle = '#1A1A2E';
    ctx.fillRect(cx - 8,  cy + 15, 4, 3);
    ctx.fillRect(cx + 4,  cy + 15, 4, 3);

    // Буква S (символ супергероя)
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `bold ${this.width * 0.4}px 'Arial'`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('I', cx, cy + this.height * 0.6);

    // Rage-таймер
    if (this.rageActive) {
      const pct = this.rageTimer / this.rageDuration;
      ctx.strokeStyle = '#FFD700';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 14, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();
    }

    // Полоска щита над персонажем
    if (this.shield > 0) {
      const shieldPct = this.shield / this.maxShield;
      const barW = this.width + 8;
      const barX = cx - barW / 2;
      const barY = cy - 10;
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(barX, barY, barW, 4);
      ctx.fillStyle = '#29B6F6';
      ctx.fillRect(barX, barY, barW * shieldPct, 4);
    }

    ctx.restore();

    // Снаряды
    this._drawProjectiles(ctx);
  }

  _drawProjectiles(ctx) {
    for (const p of this.projectiles) {
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur  = 10;
      ctx.fillStyle   = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ─── Синхронизация DOM ────────────────────────────────────────────────────

  _syncHpUI() {
    if (this._domHpText) {
      this._domHpText.textContent = `${Math.ceil(this.hp)} / ${this.maxHp}`;
    }
    const fill = document.getElementById('player-hp-fill');
    if (fill) {
      fill.style.width = `${(this.hp / this.maxHp) * 100}%`;
    }
  }

  _syncShieldUI() {
    if (this._domShieldText) {
      this._domShieldText.textContent = `${Math.ceil(this.shield)} / ${this.maxShield}`;
    }
  }

  _syncXpUI() {
    if (this._domXpFill) {
      this._domXpFill.style.width = `${(this.xp / this.xpThreshold) * 100}%`;
    }
    if (this._domLevelText) {
      this._domLevelText.textContent = `Ур. ${this.level}`;
    }
  }

  _syncRageUI() {
    if (this._domRageFill) {
      this._domRageFill.style.width = `${(this.rage / this.maxRage) * 100}%`;
    }
  }

  _onDeath() {
    // Событие «смерть» — canvas.js поймает через player.hp <= 0
    console.log('[Player] Game Over');
  }

  // ─── Публичный геттер хитбокса ───────────────────────────────────────────

  get bounds() {
    return {
      x: this.x - this.width / 2,
      y: this.y - this.height / 2,
      w: this.width,
      h: this.height,
    };
  }
}
