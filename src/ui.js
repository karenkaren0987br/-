// ══════════════════════════════════════════════════════════════════════════
// РАННЯЯ РЕГИСТРАЦИЯ ГЛОБАЛЬНЫХ ФУНКЦИЙ
// Модули ES6 выполняются асинхронно — к моменту парсинга строки 4223 index.html
// функции из DOMContentLoaded ещё не существуют и браузер кидает ReferenceError.
// Регистрируем заглушки НЕМЕДЛЕННО при старте парсинга модуля.
// ══════════════════════════════════════════════════════════════════════════

// Регистрируем только если index.html ещё не определил свою версию
// (index.html определяет openShop на строке ~2766, мы не должны её перезаписывать)
window.openShop = window.openShop || function () {
  const modal =
    document.getElementById('shop-modal')      ||
    document.getElementById('skin-shop-modal') ||
    document.querySelector('.shop-container')  ||
    document.querySelector('.skin-shop')       ||
    document.querySelector('[data-modal="shop"]');
  if (modal) {
    modal.style.display = 'flex';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  } else {
    console.warn('[openShop] элемент магазина не найден');
  }
};

window.closeShop = window.closeShop || function () {
  const modal =
    document.getElementById('shop-modal')      ||
    document.getElementById('skin-shop-modal') ||
    document.querySelector('.shop-container')  ||
    document.querySelector('.skin-shop');
  if (modal) {
    modal.style.display = 'none';
    modal.classList.remove('is-open');
  }
};

window.updateCoinDisplay = window.updateCoinDisplay || function (amount) {
  const el =
    document.getElementById('coin-count') ||
    document.getElementById('coins')      ||
    document.getElementById('menu-coins') ||
    document.querySelector('.coin-count') ||
    document.querySelector('[data-coins]');
  if (el) el.innerText = amount;
};

window.initSocket = window.initSocket || function () {
  console.log('[initSocket] Offline mode');
};

window.startGame = window.startGame || function () {
  // Заглушка — перезаписывается настоящей функцией ниже после загрузки модуля
  console.warn('[startGame] движок ещё не готов, попробуй ещё раз через секунду');
  setTimeout(() => { if (window.__realStartGame) window.__realStartGame(); }, 500);
};

// ui.js — Инициализация интерфейса для "Invincible: Viltrum Defense"
// Подключает DOM-логику магазина скинов, кнопок способностей и меню.
// Импортируй и вызови initUI(engine) после создания GameEngine.

import { GameEngine } from './canvas.js';

/**
 * Главная функция инициализации UI.
 * @param {GameEngine} engine — запущенный экземпляр движка
 */
export function initUI(engine) {
  _initSkinShop(engine);
  _initAbilityButtons(engine);
  _initMenuButtons(engine);
  _initPauseButton(engine);
  _syncInitialUI(engine);
}

// ─── Магазин скинов ───────────────────────────────────────────────────────

function _initSkinShop(engine) {
  // Кнопка открытия магазина
  const openBtn  = document.getElementById('shop-open-btn');
  const modal    = document.getElementById('skin-shop-modal');
  const closeBtn = document.getElementById('shop-close-btn');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
    });
  }

  if (closeBtn && modal) {
    closeBtn.addEventListener('click', () => {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
    });
  }

  // Закрытие по клику вне модалки
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) {
        modal.classList.remove('is-open');
        modal.setAttribute('aria-hidden', 'true');
      }
    });
  }

  // Карточки скинов
  const skinCards = document.querySelectorAll('.skin-card');
  skinCards.forEach(card => {
    card.addEventListener('click', () => {
      const skinName = card.dataset.skin;
      if (!skinName) return;

      // Применяем скин к игроку
      engine.player.setSkin(skinName);

      // Визуально помечаем активную карточку
      skinCards.forEach(c => c.classList.remove('skin-card--active'));
      card.classList.add('skin-card--active');

      // Показываем уведомление
      _showToast(`Скин "${card.dataset.skinLabel ?? skinName}" активирован!`);

      // Закрываем магазин через небольшую задержку
      setTimeout(() => {
        modal?.classList.remove('is-open');
        modal?.setAttribute('aria-hidden', 'true');
      }, 600);
    });
  });
}

// ─── Кнопки способностей ──────────────────────────────────────────────────

function _initAbilityButtons(engine) {
  // Кнопка ульты (Rage Mode)
  const rageBtn = document.getElementById('ability-rage-btn');
  if (rageBtn) {
    rageBtn.addEventListener('click', () => {
      const activated = engine.player.activateRage();
      if (activated) {
        rageBtn.classList.add('ability-btn--active');
        rageBtn.disabled = true;

        // Показываем уведомление
        _showToast('⚡ Режим Ярости активирован!', 'rage');

        // Сбрасываем кнопку когда режим закончится
        const checkRage = setInterval(() => {
          if (!engine.player.rageActive) {
            rageBtn.classList.remove('ability-btn--active');
            rageBtn.disabled = false;
            clearInterval(checkRage);
          }
        }, 250);
      } else {
        // Шкала не полная — небольшая анимация «недоступно»
        rageBtn.classList.add('ability-btn--denied');
        setTimeout(() => rageBtn.classList.remove('ability-btn--denied'), 400);
        _showToast('Шкала ярости ещё не заполнена', 'warning');
      }
    });
  }

  // Кнопка щита (Defensive ability — если есть в HTML)
  const shieldBtn = document.getElementById('ability-shield-btn');
  if (shieldBtn) {
    shieldBtn.addEventListener('click', () => {
      // Восстанавливаем щит
      engine.player.shield = engine.player.maxShield;
      engine.player.shieldRegenTimer = 0;
      _showToast('🛡 Щит восстановлен!');
    });
  }
}

// ─── Меню / навигация ─────────────────────────────────────────────────────

function _initMenuButtons(engine) {
  // Старт
  const startBtn = document.getElementById('start-btn');
  if (startBtn) {
    startBtn.addEventListener('click', () => {
      document.getElementById('main-menu')?.classList.add('hidden');
      document.getElementById('game-ui')?.classList.remove('hidden');
      engine.start();
    });
  }

  // Рестарт
  const restartBtn = document.getElementById('restart-btn');
  if (restartBtn) {
    restartBtn.addEventListener('click', () => {
      engine.restart();
      document.getElementById('game-over-screen')?.classList.add('hidden');
    });
  }

  // Возврат в меню
  const menuBtn = document.getElementById('back-to-menu-btn');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      engine.stop();
      document.getElementById('game-ui')?.classList.add('hidden');
      document.getElementById('main-menu')?.classList.remove('hidden');
    });
  }
}

// ─── Кнопка паузы ────────────────────────────────────────────────────────

function _initPauseButton(engine) {
  const pauseBtn = document.getElementById('pause-btn');
  if (!pauseBtn) return;

  pauseBtn.addEventListener('click', () => {
    engine.togglePause();
    pauseBtn.textContent = engine.paused ? '▶ Продолжить' : '⏸ Пауза';
  });
}

// ─── Начальная синхронизация UI ───────────────────────────────────────────

function _syncInitialUI(engine) {
  const p = engine.player;

  // HP
  const hpText = document.getElementById('player-hp-text');
  if (hpText) hpText.textContent = `${p.hp} / ${p.maxHp}`;

  const hpFill = document.getElementById('player-hp-fill');
  if (hpFill) hpFill.style.width = '100%';

  // XP
  const xpFill = document.getElementById('xp-fill');
  if (xpFill) xpFill.style.width = '0%';

  const levelText = document.getElementById('level-text');
  if (levelText) levelText.textContent = 'Ур. 1';

  // Rage
  const rageFill = document.getElementById('rage-fill');
  if (rageFill) rageFill.style.width = '0%';

  // Boss HP
  const bossHpFill = document.getElementById('boss-hp-fill');
  if (bossHpFill) bossHpFill.style.width = '100%';

  const bossPhaseTxt = document.getElementById('boss-phase');
  if (bossPhaseTxt) bossPhaseTxt.textContent = 'Фаза I';
}

// ─── Toast-уведомления ────────────────────────────────────────────────────

/**
 * Показывает временное уведомление над игрой.
 * @param {string} message
 * @param {'default'|'rage'|'warning'} type
 */
function _showToast(message, type = 'default') {
  // Используем существующий контейнер или создаём его
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    Object.assign(container.style, {
      position:       'fixed',
      bottom:         '100px',
      left:           '50%',
      transform:      'translateX(-50%)',
      zIndex:         '9999',
      display:        'flex',
      flexDirection:  'column',
      alignItems:     'center',
      gap:            '8px',
      pointerEvents:  'none',
    });
    document.body.appendChild(container);
  }

  const colors = {
    default: { bg: 'rgba(30,40,70,0.92)', border: '#4FC3F7', text: '#E0F7FA' },
    rage:    { bg: 'rgba(60,10,10,0.92)', border: '#FF1744', text: '#FFE0E0' },
    warning: { bg: 'rgba(40,30,0,0.92)',  border: '#FFC400', text: '#FFF9C4' },
  };
  const c = colors[type] ?? colors.default;

  const toast = document.createElement('div');
  toast.textContent = message;
  Object.assign(toast.style, {
    background:   c.bg,
    border:       `1.5px solid ${c.border}`,
    color:        c.text,
    padding:      '8px 20px',
    borderRadius: '8px',
    fontSize:     '14px',
    fontWeight:   '600',
    letterSpacing:'0.03em',
    boxShadow:    `0 0 12px ${c.border}55`,
    opacity:      '0',
    transition:   'opacity 0.25s ease',
    fontFamily:   'inherit',
  });

  container.appendChild(toast);
  requestAnimationFrame(() => { toast.style.opacity = '1'; });

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.addEventListener('transitionend', () => toast.remove(), { once: true });
  }, 2200);
}

// ─── Глобальный мост (совместимость с legacy inline-скриптами HTML) ──────
// Старый HTML-код может обращаться к Player/Boss/openShop напрямую из window.

import { Player } from './player.js';
import { Boss   } from './boss.js';

// Классы в глобальной области — на случай «new Player(...)» из inline-скриптов
window.Player = Player;
window.Boss   = Boss;

/**
 * Открывает модалку магазина.
 * Ищет элемент по нескольким возможным id/классам, которые мог использовать старый HTML.
 */
window.openShop = function () {
  const modal =
    document.getElementById('shop-modal')       ||
    document.getElementById('skin-shop-modal')  ||
    document.querySelector('.shop-container')   ||
    document.querySelector('.skin-shop');

  if (modal) {
    modal.style.display = 'flex';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
  } else {
    console.warn('[openShop] Элемент магазина не найден в DOM');
  }
};

/**
 * Обновляет счётчик монет в UI.
 * @param {number} amount
 */
window.updateCoinDisplay = function (amount) {
  const el =
    document.getElementById('coin-count') ||
    document.getElementById('coins')      ||
    document.getElementById('menu-coins') ||
    document.querySelector('.coin-count') ||
    document.querySelector('[data-coins]');

  if (el) {
    el.innerText = amount;
  }
};

/**
 * Заглушка сетевой инициализации — глушит ошибки offline-режима.
 */
window.initSocket = function () {
  console.log('[initSocket] Offline mode — сетевое соединение отключено');
};

// ─── Авто-инициализация ───────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  try {
    // Передаём 'death-planet' — реальный id canvas в index.html
    const engine = new GameEngine('gameCanvas');

    // Глобальный доступ
    window.__game = engine;
    window.engine = engine;

    initUI(engine);

    console.log('[ui.js] GameEngine создан. Вызови startGame() или engine.start() для запуска.');

    // Если на странице нет никакого меню — стартуем сразу
    const anyMenu =
      document.getElementById('main-menu') ||
      document.getElementById('menu')      ||
      document.querySelector('.menu')      ||
      document.querySelector('.main-menu');

    if (!anyMenu) {
      engine.start();
    }
  } catch (err) {
    console.error('[ui.js] Ошибка инициализации движка:', err);
  }
});

// ─── window.startGame — главный мост запуска ──────────────────────────────
// Вызывается из HTML: onclick="startGame()" или кнопкой СТАРТ.
// Гарантированно скрывает меню и запускает игровой цикл.

window.__realStartGame = window.startGame = function () {
  console.log('[startGame] вызван');

  // ── 1. Скрываем все возможные варианты меню ───────────────────────────────
  const menuSelectors = [
    '#main-menu', '#menu', '#start-screen', '#intro-screen',
    '.menu', '.main-menu', '.start-screen', '.intro',
  ];
  menuSelectors.forEach(sel => {
    document.querySelectorAll(sel).forEach(el => {
      el.style.display = 'none';
      el.classList.add('hidden');
    });
  });

  // ── 2. Показываем игровой UI если он скрыт ────────────────────────────────
  const gameUi = document.getElementById('game-ui') || document.querySelector('.game-ui');
  if (gameUi) {
    gameUi.style.display = '';
    gameUi.classList.remove('hidden');
  }

  // ── 3. Вырываем canvas из потока и фиксируем поверх body ─────────────────
  // Диагностика показала: canvas погребён под <body> из-за старой вёрстки.
  // Решение: fixed-позиционирование на весь экран с максимальным z-index.
  const cvs = document.getElementById('gameCanvas') || document.querySelector('canvas');
  if (cvs) {
    // Фиксируем canvas на весь вьюпорт поверх всего
    cvs.style.position   = 'fixed';
    cvs.style.top        = '0';
    cvs.style.left       = '0';
    cvs.style.width      = '100vw';
    cvs.style.height     = '100vh';
    cvs.style.zIndex     = '999999';
    cvs.style.display    = 'block';
    cvs.style.visibility = 'visible';
    cvs.style.opacity    = '1';
    cvs.style.pointerEvents = 'auto';
    // Убираем отступы которые мог добавить браузер или старый CSS
    cvs.style.margin  = '0';
    cvs.style.padding = '0';

    // Убираем фон body чтобы он не перебивал canvas
    document.body.style.background   = 'none';
    document.body.style.backgroundColor = 'transparent';
    document.body.style.overflow     = 'hidden';

    // Пересчитываем реальный размер canvas под новые CSS-размеры
    // (style.width/height — CSS, canvas.width/height — пиксели буфера)
    cvs.width  = window.innerWidth;
    cvs.height = window.innerHeight;

    // Пересоздаём игровые объекты под новый размер холста
    const eng2 = window.engine || window.__game;
    if (eng2) {
      eng2.canvas.width  = cvs.width;
      eng2.canvas.height = cvs.height;
      // Переставляем игрока и босса под новые координаты
      eng2.player.x = 80;
      eng2.player.y = cvs.height / 2;
      eng2.player.targetY = cvs.height / 2;
      eng2.boss.x = cvs.width - eng2.boss.width - 30;
      eng2.boss.y = cvs.height / 2;
      eng2.stars  = eng2._generateStars(120);
    }

    console.log('[startGame] Canvas поднят: fixed 100vw×100vh, zIndex=999999,',
                cvs.width + 'x' + cvs.height + 'px буфер');
  }

  // ── 4. Запускаем движок ───────────────────────────────────────────────────
  const eng = window.engine || window.__game;
  if (!eng) {
    console.error('[startGame] window.engine не найден! Движок ещё не инициализирован.');
    return;
  }

  eng.running  = false;
  eng.paused   = false;
  eng.gameOver = false;

  eng.start();
  console.log('[startGame] engine.start() вызван — цикл должен начаться');
};

// ── openShop — дополнительный алиас ──────────────────────────────────────
// Если в HTML вызов openShop() идёт ДО того как наш модуль загрузился,
// браузер кидает ReferenceError. Регистрируем функцию немедленно при парсинге.
// (Это второе определение — первое уже есть выше, оставляем оба для надёжности)
if (typeof window.openShop !== 'function') {
  window.openShop = function () {
    const modal =
      document.getElementById('shop-modal')      ||
      document.getElementById('skin-shop-modal') ||
      document.querySelector('.shop-container')  ||
      document.querySelector('.skin-shop')       ||
      document.querySelector('[data-modal="shop"]');
    if (modal) {
      modal.style.display = 'flex';
      modal.classList.add('is-open');
    } else {
      console.warn('[openShop] Элемент магазина не найден');
    }
  };
}