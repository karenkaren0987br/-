export const UPGRADE_DEFS = {
  shield: {
    name: 'Щит', icon: '🛡️', key: 'KeyQ',
    levels: [
      { cost: 0,    duration: 180, desc: 'Длительность: 3 сек' },
      { cost: 500,  duration: 240, desc: 'Длительность: 4 сек' },
      { cost: 1000, duration: 300, desc: 'Длительность: 5 сек' },
      { cost: 2000, duration: 360, desc: 'Длительность: 6 сек + Отражение' },
    ],
  },
  lightning: {
    name: 'Молния', icon: '⚡', key: 'KeyE',
    levels: [
      { cost: 0,    chains: 1, damage: 30, desc: '1 цель' },
      { cost: 500,  chains: 3, damage: 30, desc: '3 цели' },
      { cost: 1000, chains: 5, damage: 30, desc: '5 целей' },
      { cost: 2000, chains: 7, damage: 40, desc: '7 целей + усиленный урон' },
    ],
  },
  blast: {
    name: 'Взрыв', icon: '💥', key: 'KeyR',
    levels: [
      { cost: 0,    dot: false,                             desc: 'Без DOT' },
      { cost: 500,  dot: true, dotDamage: 15, dotDuration: 180, dotRadius: 80,  desc: 'Огненный след 3 сек (15 урона)' },
      { cost: 1000, dot: true, dotDamage: 25, dotDuration: 180, dotRadius: 100, desc: 'Огненный след 3 сек (25 урона)' },
      { cost: 2000, dot: true, dotDamage: 40, dotDuration: 180, dotRadius: 120, desc: 'Огненный след 3 сек (40 урона)' },
    ],
  },
};

export const CONSUMABLES = {
  rageTonic: { name: 'Тоник Ярости', icon: '🔥', cost: 200, desc: 'Мгновенно заполняет шкалу ярости' },
  medkit:    { name: 'Аптечка',      icon: '❤️',  cost: 300, desc: 'Авто-лечение при HP<20%: +30% HP' },
};

export class ShopManager {
  constructor(player) {
    this.player = player;

    if (!this.player.upgrades) {
      this.player.upgrades = { shield: 0, lightning: 0, blast: 0 };
    }
    if (!this.player.consumables) {
      this.player.consumables = { medkit: 0 };
    }
    if (!this.player.abilityCooldowns) {
      this.player.abilityCooldowns = { shield: 0, lightning: 0, blast: 0 };
    }

    this.coins = 0;
    this._boundKeyHandler = null;

    this._domCoinVal = document.getElementById('coinVal');
    this._domShopCoins = document.getElementById('shopCoins');
    this._domShopItems = document.getElementById('shopItems');
    this._domShopScreen = document.getElementById('shopScreen');
    this._domContinueBtn = document.getElementById('continueBtnShop');
    this._domCloseBtn = document.getElementById('closeShopBtn');
    this._domRageFill = document.getElementById('rage-fill');
    this._domRageContainer = document.getElementById('rage-container');
  }

  init(engine) {
    this.engine = engine;
    this._bindShopUI();
    this._bindAbilityKeys();
    this._applyConsumablesAuto();
    this.renderShop();
    this.updateUI();
  }

  addCoins(amount) {
    this.coins += amount;
    this.updateUI();
  }

  spendCoins(amount) {
    if (this.coins < amount) return false;
    this.coins -= amount;
    this.updateUI();
    return true;
  }

  getUpgradeLevel(type) {
    return this.player.upgrades[type] || 0;
  }

  getMaxLevel(type) {
    return UPGRADE_DEFS[type].levels.length - 1;
  }

  isMaxLevel(type) {
    return this.getUpgradeLevel(type) >= this.getMaxLevel(type);
  }

  getNextLevelDef(type) {
    const current = this.getUpgradeLevel(type);
    if (current >= this.getMaxLevel(type)) return null;
    return UPGRADE_DEFS[type].levels[current + 1];
  }

  buyUpgrade(type) {
    const def = this.getNextLevelDef(type);
    if (!def) return false;
    if (!this.spendCoins(def.cost)) return false;
    this.player.upgrades[type]++;
    this.renderShop();
    this.updateUI();
    this._notify(`${UPGRADE_DEFS[type].icon} ${UPGRADE_DEFS[type].name} улучшен до ур. ${this.player.upgrades[type]}`);
    return true;
  }

  buyConsumable(id) {
    const def = CONSUMABLES[id];
    if (!def) return false;
    if (!this.spendCoins(def.cost)) return false;
    if (id === 'rageTonic') {
      this._useRageTonic();
    } else if (id === 'medkit') {
      this.player.consumables.medkit = (this.player.consumables.medkit || 0) + 1;
      this._notify('❤️ Аптечка куплена (сработает при HP<20%)');
    }
    this.renderShop();
    this.updateUI();
    return true;
  }

  getAbilityCooldown(type) {
    return this.player.abilityCooldowns[type] || 0;
  }

  isAbilityReady(type) {
    return this.getAbilityCooldown(type) <= 0;
  }

  triggerAbility(type) {
    switch (type) {
      case 'shield': return this._triggerShield();
      case 'lightning': return this._triggerLightning();
      case 'blast': return this._triggerBlast();
    }
    return false;
  }

  _triggerShield() {
    const p = this.player;
    if (!this.isAbilityReady('shield')) return false;
    const lvl = this.getUpgradeLevel('shield');
    const def = UPGRADE_DEFS.shield.levels[lvl];
    if (!def) return false;

    p.shield = p.maxShield;
    p.shieldRegenTimer = 0;
    p.abilityCooldowns.shield = 600;
    p._shieldReflectActive = lvl >= 3;
    p._shieldDuration = def.duration;
    p._shieldTimer = def.duration;

    this._notify('🛡️ Щит активирован' + (lvl >= 3 ? ' + Отражение!' : ''));
    return true;
  }

  _triggerLightning() {
    const p = this.player;
    if (!this.isAbilityReady('lightning')) return false;
    if (!this.engine) return false;

    const lvl = this.getUpgradeLevel('lightning');
    const def = UPGRADE_DEFS.lightning.levels[lvl];
    if (!def) return false;

    p.abilityCooldowns.lightning = 400;

    const targets = this._gatherLightningTargets();
    if (targets.length === 0) {
      this._notify('⚡ Нет целей для молнии');
      return true;
    }

    const hit = ShopManager.executeChainLightning(
      this.engine, { x: p.x, y: p.y },
      targets, def.chains, 200, def.damage,
    );
    if (hit > 0) this._notify(`⚡ Молния поразила ${hit} целей`);
    return true;
  }

  _triggerBlast() {
    const p = this.player;
    if (!this.isAbilityReady('blast')) return false;
    if (!this.engine) return false;

    const lvl = this.getUpgradeLevel('blast');
    const def = UPGRADE_DEFS.blast.levels[lvl];
    if (!def) return false;

    p.abilityCooldowns.blast = 500;

    if (def.dot && this.engine) {
      const existing = this.engine.dotCircles || [];
      existing.push({
        x: p.x, y: p.y,
        radius: def.dotRadius,
        timer: def.dotDuration,
        maxTimer: def.dotDuration,
        damage: def.dotDamage,
        tickInterval: 60,
        tickTimer: 0,
      });
      this.engine.dotCircles = existing;
    }

    this._notify('💥 Взрыв' + (def.dot ? ' + огненный след!' : ''));
    return true;
  }

  _gatherLightningTargets() {
    const eng = this.engine;
    if (!eng) return [];
    const targets = [];
    const range = 300;

    if (eng.boss && eng.boss.hp > 0) {
      targets.push({ x: eng.boss.x, y: eng.boss.y, type: 'boss', ref: eng.boss });
    }
    if (eng.boss && eng.boss.minions) {
      for (const m of eng.boss.minions) {
        if (m.alive) targets.push({ x: m.x, y: m.y, type: 'minion', ref: m });
      }
    }
    if (eng.boss && eng.boss.projectiles) {
      for (const p of eng.boss.projectiles) {
        if (!p.reflected) targets.push({ x: p.x, y: p.y, type: 'projectile', ref: p });
      }
    }
    return targets;
  }

  static executeChainLightning(engine, origin, targets, maxChains, chainRadius, damage) {
    if (targets.length === 0) return 0;

    const sorted = [...targets].sort((a, b) => {
      const da = Math.hypot(a.x - origin.x, a.y - origin.y);
      const db = Math.hypot(b.x - origin.x, b.y - origin.y);
      return da - db;
    });

    const bolts = [];
    let hit = 0;
    let prev = origin;

    for (let i = 0; i < Math.min(maxChains, sorted.length); i++) {
      const t = sorted[i];
      const dist = Math.hypot(t.x - prev.x, t.y - prev.y);
      if (i > 0 && dist > chainRadius) break;

      bolts.push({ x1: prev.x, y1: prev.y, x2: t.x, y2: t.y });

      ShopManager._applyLightningDamage(t, damage);

      prev = { x: t.x, y: t.y };
      hit++;
    }

    if (!engine.lightningBolts) engine.lightningBolts = [];
    for (const bolt of bolts) {
      engine.lightningBolts.push({ ...bolt, life: 12, maxLife: 12 });
    }

    return hit;
  }

  static _applyLightningDamage(target, damage) {
    if (target.type === 'boss' && target.ref && target.ref.takeDamage) {
      target.ref.takeDamage(damage);
    } else if (target.type === 'minion' && target.ref && target.ref.takeDamage) {
      target.ref.takeDamage(damage);
    } else if (target.type === 'projectile' && target.ref) {
      target.ref.reflected = true;
      target.ref.vx = -(target.ref.vx || 0);
      target.ref.vy = -(target.ref.vy || 0);
    }
  }

  _applyConsumablesAuto() {
    const p = this.player;
    const origUpdate = p.update.bind(p);
    p.update = (...args) => {
      origUpdate(...args);
      this._checkMedkitAuto();
      this._updateShieldAbility();
    };
  }

  _checkMedkitAuto() {
    const p = this.player;
    if (!p.consumables || !p.consumables.medkit) return;
    if (p.hp <= 0) return;
    const threshold = p.maxHp * 0.2;
    if (p.hp < threshold) {
      const heal = Math.ceil(p.maxHp * 0.3);
      p.hp = Math.min(p.maxHp, p.hp + heal);
      p.consumables.medkit--;
      this._notify(`❤️ Аптечка сработала! +${heal} HP`);
      if (p._syncHpUI) p._syncHpUI();
    }
  }

  _updateShieldAbility() {
    const p = this.player;
    if (p._shieldTimer > 0) {
      p._shieldTimer--;
      if (p._shieldTimer <= 0) {
        p._shieldReflectActive = false;
      }
    }
    const keys = ['shield', 'lightning', 'blast'];
    for (const k of keys) {
      if (p.abilityCooldowns[k] > 0) p.abilityCooldowns[k]--;
    }
  }

  _useRageTonic() {
    const p = this.player;
    p.rage = p.maxRage;
    if (this._domRageFill) this._domRageFill.style.width = '100%';
    if (this._domRageContainer) {
      this._domRageContainer.style.boxShadow = '0 0 10px rgba(255,68,0,0.5)';
    }
    this._notify('🔥 Ярость полностью заполнена!');
  }

  _notify(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.textContent = msg;
    Object.assign(el.style, {
      background: 'rgba(30,40,70,0.92)',
      border: '1.5px solid #FFD700',
      color: '#E0F7FA',
      padding: '8px 20px',
      borderRadius: '8px',
      fontSize: '13px',
      fontWeight: '600',
      boxShadow: '0 0 12px rgba(255,215,0,0.3)',
      opacity: '0',
      transition: 'opacity 0.25s ease',
      marginBottom: '4px',
    });
    container.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = '1'; });
    setTimeout(() => {
      el.style.opacity = '0';
      el.addEventListener('transitionend', () => el.remove(), { once: true });
    }, 2000);
  }

  // ─── DOM / UI ──────────────────────────────────────────────────────────────

  updateUI() {
    if (this._domCoinVal) this._domCoinVal.textContent = this.coins;
    if (this._domShopCoins) this._domShopCoins.textContent = this.coins;
  }

  renderShop() {
    if (!this._domShopItems) return;
    this._domShopItems.innerHTML = '';

    const fragment = document.createDocumentFragment();

    const header = document.createElement('div');
    header.style.cssText = 'grid-column:1/-1;font-size:14px;color:#FFD700;letter-spacing:2px;margin:4px 0;border-bottom:1px solid rgba(255,215,0,0.2);padding-bottom:4px;';
    header.textContent = '⚡ УЛУЧШЕНИЯ СПОСОБНОСТЕЙ';
    fragment.appendChild(header);

    for (const [type, def] of Object.entries(UPGRADE_DEFS)) {
      const item = this._createUpgradeCard(type, def);
      fragment.appendChild(item);
    }

    const conHeader = document.createElement('div');
    conHeader.style.cssText = 'grid-column:1/-1;font-size:14px;color:#FFD700;letter-spacing:2px;margin:12px 0 4px;border-bottom:1px solid rgba(255,215,0,0.2);padding-bottom:4px;';
    conHeader.textContent = '🧪 РАСХОДНИКИ';
    fragment.appendChild(conHeader);

    for (const [id, def] of Object.entries(CONSUMABLES)) {
      const item = this._createConsumableCard(id, def);
      fragment.appendChild(item);
    }

    this._domShopItems.appendChild(fragment);
  }

  _createUpgradeCard(type, def) {
    const div = document.createElement('div');
    div.className = 'shop-item';

    const lvl = this.getUpgradeLevel(type);
    const maxLvl = this.getMaxLevel(type);
    const nextDef = this.getNextLevelDef(type);
    const isMax = this.isMaxLevel(type);

    div.innerHTML = `
      <div style="font-size:28px;margin-bottom:4px;">${def.icon}</div>
      <div style="font-weight:bold;color:#fff;font-size:14px;">${def.name} [${def.key.replace('Key','')}]</div>
      <div style="font-size:11px;color:#aaa;margin:4px 0;min-height:32px;">${def.levels[lvl]?.desc || ''}</div>
      <div style="font-size:12px;color:#FFD700;margin-bottom:6px;">Ур. ${lvl} / ${maxLvl}</div>
      ${!isMax
        ? `<button class="buy-btn" data-upgrade="${type}" style="padding:6px 12px;font-size:13px;">💰 ${nextDef.cost}</button>`
        : `<div style="font-size:12px;color:#44ff88;font-weight:bold;">✔ МАКСИМУМ</div>`
      }
    `;

    const btn = div.querySelector('.buy-btn');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.buyUpgrade(type);
      });
    }

    return div;
  }

  _createConsumableCard(id, def) {
    const div = document.createElement('div');
    div.className = 'shop-item';

    const count = id === 'medkit' ? (this.player.consumables?.medkit || 0) : 0;

    div.innerHTML = `
      <div style="font-size:28px;margin-bottom:4px;">${def.icon}</div>
      <div style="font-weight:bold;color:#fff;font-size:14px;">${def.name}</div>
      <div style="font-size:11px;color:#aaa;margin:4px 0;min-height:32px;">${def.desc}</div>
      <div style="font-size:12px;color:#667;margin-bottom:4px;">В наличии: ${count}</div>
      <button class="buy-btn" data-consumable="${id}" style="padding:6px 12px;font-size:13px;">💰 ${def.cost}</button>
    `;

    const btn = div.querySelector('.buy-btn');
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.buyConsumable(id);
      });
    }

    return div;
  }

  _bindShopUI() {
    if (this._domCloseBtn) {
      this._domCloseBtn.addEventListener('click', () => this._closeShop());
    }
    if (this._domContinueBtn) {
      this._domContinueBtn.addEventListener('click', () => this._closeShop());
    }
    if (this._domShopScreen) {
      this._domShopScreen.addEventListener('click', (e) => {
        if (e.target === this._domShopScreen) this._closeShop();
      });
    }
  }

  openShop() {
    this.renderShop();
    this.updateUI();
    if (this._domShopScreen) {
      this._domShopScreen.classList.remove('hidden');
      this._domShopScreen.style.display = 'flex';
    }
  }

  _closeShop() {
    if (this._domShopScreen) {
      this._domShopScreen.classList.add('hidden');
      this._domShopScreen.style.display = 'none';
    }
  }

  _bindAbilityKeys() {
    this._boundKeyHandler = (e) => {
      if (!this.engine || !this.engine.running || this.engine.paused) return;

      const map = {
        'KeyQ': 'shield',
        'KeyE': 'lightning',
        'KeyR': 'blast',
      };
      const type = map[e.code];
      if (type) {
        e.preventDefault();
        this.triggerAbility(type);
      }
    };
    window.addEventListener('keydown', this._boundKeyHandler);
  }

  destroy() {
    if (this._boundKeyHandler) {
      window.removeEventListener('keydown', this._boundKeyHandler);
    }
  }
}
