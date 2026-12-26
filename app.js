(() => {
  'use strict';

  const CONFIG = window.ADVENT_CONFIG;
  const STORAGE_KEY = 'makmafya_bento_opened_v3';

  let tg = null;
  function initTelegram() {
    tg = window.Telegram?.WebApp;
    if (!tg) return;
    try {
      tg.ready();
      tg.expand();
      tg.disableVerticalSwipes?.();
      tg.setHeaderColor?.('#070708');
      tg.setBackgroundColor?.('#070708');
      tg.BackButton?.onClick?.(() => closeTopLayer(dialog));
    } catch (_) {}
  }
  initTelegram();
  document.getElementById('tg-sdk')?.addEventListener('load', initTelegram, { once: true });

  function haptic(kind = 'light') {
    try {
      if (tg?.HapticFeedback) {
        if (kind === 'success' || kind === 'warning' || kind === 'error') {
          tg.HapticFeedback.notificationOccurred(kind);
        } else {
          tg.HapticFeedback.impactOccurred(kind);
        }
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(kind === 'error' ? [25, 35, 25] : 12);
      }
    } catch (_) {}
  }

  // ==========================================================================
  // Аудио-директор:
  // 1) В главном меню играет menuTrackSrc ("Музло/фоновая песня.mp3")
  // 2) При входе в карточку дня играет песня этой карточки (day.trackSrc, напр. "Музло/28 декабря.mp3")
  // 3) Во время просмотра любого видео ВСЕ песни ставятся на паузу
  // ==========================================================================
  const DailyMusic = (() => {
    const menuAudio = new Audio();
    menuAudio.loop = true;
    menuAudio.preload = 'auto';
    menuAudio.volume = 0.5;
    if (CONFIG.menuTrackSrc) {
      menuAudio.src = encodeURI(CONFIG.menuTrackSrc);
    }

    const cardAudio = new Audio();
    cardAudio.loop = true;
    cardAudio.preload = 'auto';
    cardAudio.volume = 0.55;

    let cardSrc = '';
    let userMuted = false;
    let inCardModal = false;
    let activeCardHasTrack = false;
    let videoIsPlaying = false;
    let unlockedOnce = false;

    function syncButtonUI() {
      const btn = document.getElementById('sound-toggle');
      const lbl = document.getElementById('sound-label');
      const anyPlaying = (!menuAudio.paused || !cardAudio.paused) && !userMuted;
      btn?.setAttribute('aria-pressed', String(!userMuted && (anyPlaying || videoIsPlaying)));
      if (lbl) lbl.textContent = userMuted ? '♫ музло: выкл' : '♫ музло: вкл';
    }

    function safePause(aud) {
      if (!aud.paused) aud.pause();
    }

    function reconcile() {
      // Если звук выключен кнопкой ИЛИ сейчас играет видео — паузим ВСЮ музыку
      if (userMuted || videoIsPlaying) {
        safePause(menuAudio);
        safePause(cardAudio);
        syncButtonUI();
        return;
      }

      // Если открыта карточка со своей песней — паузим фон меню и включаем песню карточки
      if (inCardModal && activeCardHasTrack && cardSrc) {
        safePause(menuAudio);
        const p = cardAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (userMuted || videoIsPlaying || !inCardModal || !activeCardHasTrack) {
              safePause(cardAudio);
              return;
            }
            unlockedOnce = true;
            syncButtonUI();
          }).catch(() => syncButtonUI());
        }
        return;
      }

      // Иначе (мы в главном меню, либо у тестовой карточки пока нет своей песни) — играет фоновая песня меню
      safePause(cardAudio);
      if (CONFIG.menuTrackSrc) {
        const p = menuAudio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (userMuted || videoIsPlaying || (inCardModal && activeCardHasTrack)) {
              safePause(menuAudio);
              return;
            }
            unlockedOnce = true;
            syncButtonUI();
          }).catch(() => syncButtonUI());
        }
      }
      syncButtonUI();
    }

    function init() {
      menuAudio.addEventListener('play', syncButtonUI);
      menuAudio.addEventListener('pause', syncButtonUI);
      cardAudio.addEventListener('play', syncButtonUI);
      cardAudio.addEventListener('pause', syncButtonUI);

      reconcile();

      const unlockOnGesture = (e) => {
        if (unlockedOnce || userMuted) return;
        if (e.target?.closest?.('#sound-toggle')) return;
        reconcile();
      };
      document.addEventListener('pointerdown', unlockOnGesture, { passive: true });
    }

    function enterCard(day) {
      inCardModal = true;
      videoIsPlaying = false;
      if (day?.trackSrc) {
        const encoded = encodeURI(day.trackSrc);
        if (cardSrc !== encoded) {
          cardSrc = encoded;
          cardAudio.src = encoded;
        } else {
          cardAudio.currentTime = 0;
        }
        activeCardHasTrack = true;
      } else {
        activeCardHasTrack = false;
      }
      reconcile();
    }

    function exitCard() {
      inCardModal = false;
      activeCardHasTrack = false;
      videoIsPlaying = false;
      safePause(cardAudio);
      try {
        cardAudio.currentTime = 0;
      } catch (_) {}
      reconcile();
    }

    function setVideoPlaying(active) {
      videoIsPlaying = active;
      reconcile();
    }

    function toggle() {
      userMuted = !userMuted;
      unlockedOnce = true;
      reconcile();
      return !userMuted;
    }

    return { init, toggle, enterCard, exitCard, setVideoPlaying };
  })();

  let openedIds = new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) JSON.parse(raw).forEach((id) => openedIds.add(Number(id)));
  } catch (_) {}

  function saveOpened() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...openedIds]));
    } catch (_) {}
  }

  const urlParams = new URLSearchParams(window.location.search);
  const showAuthorToolbar = Boolean(CONFIG.previewToolbar || urlParams.get('preview') === '1');
  let bypassDateLocks = showAuthorToolbar;
  let isMergedView = false;

  function getLocalISODate(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function isDayUnlocked(day) {
    if (bypassDateLocks) return true;
    return getLocalISODate() >= day.unlockDate;
  }

  // Минималистичные векторные иллюстрации на крупных плитках (в стиле референса, но чёрно-бордово-белые)
  const TILE_ARTS = {
    'pine-tree': `
      <svg width="100%" height="72%" viewBox="0 0 90 120" preserveAspectRatio="xMidYMax meet">
        <polygon points="45,10 18,52 32,52 12,84 28,84 8,112 82,112 62,84 78,84 58,52 72,52" fill="#121215"/>
        <rect x="40" y="110" width="10" height="10" fill="#6e121f"/>
        <circle cx="45" cy="10" r="3.5" fill="#8f1829"/>
      </svg>
    `,
    'cat-peeking': `
      <svg width="78" height="58" viewBox="0 0 90 66">
        <path d="M16 66 L22 18 L40 38 L54 38 L72 18 L78 66 Z" fill="#0d0d10"/>
        <polygon points="25,27 23,40 34,38" fill="#e5e5e9" opacity="0.85"/>
        <polygon points="69,27 71,40 60,38" fill="#e5e5e9" opacity="0.85"/>
        <ellipse cx="36" cy="52" rx="4" ry="2.2" fill="#f2f2f4"/>
        <ellipse cx="58" cy="52" rx="4" ry="2.2" fill="#f2f2f4"/>
      </svg>
    `,
    'santa-cap': `
      <svg width="74" height="54" viewBox="0 0 84 60">
        <path d="M16 46 C24 16, 54 12, 70 36 L58 44 C46 28, 32 32, 26 46 Z" fill="#8f1829"/>
        <rect x="10" y="43" width="48" height="11" rx="5.5" fill="#e5e5e9"/>
        <circle cx="71" cy="38" r="7" fill="#e5e5e9"/>
      </svg>
    `,
    'paws': `
      <svg width="70" height="96" viewBox="0 0 70 96" fill="#8f1829" opacity="0.85">
        <g transform="translate(36, 52) rotate(-15)">
          <circle cx="6" cy="6" r="2.5"/><circle cx="12" cy="3" r="2.5"/><circle cx="18" cy="6" r="2.5"/>
          <ellipse cx="12" cy="13" rx="5.5" ry="4.2"/>
        </g>
        <g transform="translate(14, 22) rotate(12)">
          <circle cx="6" cy="6" r="2.3"/><circle cx="12" cy="3" r="2.3"/><circle cx="18" cy="6" r="2.3"/>
          <ellipse cx="12" cy="13" rx="5" ry="3.8"/>
        </g>
      </svg>
    `,
    'cat-nose-card': `
      <svg width="82" height="86" viewBox="0 0 86 90">
        <circle cx="52" cy="62" r="26" fill="#e5e5e9"/>
        <circle cx="52" cy="30" r="17" fill="#e5e5e9"/>
        <polygon points="38,21 36,7 48,16" fill="#e5e5e9"/>
        <polygon points="66,21 68,7 56,16" fill="#e5e5e9"/>
        <rect x="38" y="42" width="28" height="6" rx="3" fill="#121215"/>
        <circle cx="46" cy="29" r="2" fill="#121215"/>
        <circle cx="58" cy="29" r="2" fill="#121215"/>
        <polygon points="49,33 55,33 52,37" fill="#8f1829"/>
      </svg>
    `
  };

  // Точное выравнивание фрагментов общего фото Макмафи и Ричарда по всей сетке 4x5
  let photoNaturalRatio = 3 / 4;
  const preloadImg = new Image();
  preloadImg.onload = () => {
    if (preloadImg.naturalWidth && preloadImg.naturalHeight) {
      photoNaturalRatio = preloadImg.naturalWidth / preloadImg.naturalHeight;
      syncPuzzleSlices();
    }
  };
  preloadImg.src = CONFIG.puzzlePhoto || 'media/richard-main.jpg';

  function syncPuzzleSlices() {
    const grid = document.getElementById('calendar-grid');
    if (!grid) return;
    const gRect = grid.getBoundingClientRect();
    if (!gRect.width || !gRect.height) return;

    const gridRatio = gRect.width / gRect.height;
    let bgW = gRect.width;
    let bgH = gRect.height;
    let shiftX = 0;
    let shiftY = 0;

    // Математика object-fit: cover без единого пикселя искажений
    if (gridRatio > photoNaturalRatio) {
      bgW = gRect.width;
      bgH = bgW / photoNaturalRatio;
      shiftY = (gRect.height - bgH) / 2;
    } else {
      bgH = gRect.height;
      bgW = bgH * photoNaturalRatio;
      shiftX = (gRect.width - bgW) / 2;
    }

    for (const tile of grid.querySelectorAll('.bento-tile')) {
      const tRect = tile.getBoundingClientRect();
      const x = gRect.left - tRect.left + shiftX;
      const y = gRect.top - tRect.top + shiftY;
      tile.style.setProperty('--bg-w', `${bgW}px`);
      tile.style.setProperty('--bg-h', `${bgH}px`);
      tile.style.setProperty('--bg-x', `${x}px`);
      tile.style.setProperty('--bg-y', `${y}px`);
    }
  }

  // Тонкий монохромный снег
  function initSnowCanvas() {
    const canvas = document.getElementById('snow-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    const flakes = [];
    const COUNT = reducedMotion ? 16 : 36;

    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < COUNT; i++) {
      flakes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: Math.random() * 1.4 + 0.5,
        vy: Math.random() * 0.36 + 0.16,
        vx: (Math.random() - 0.5) * 0.18,
        alpha: Math.random() * 0.28 + 0.1
      });
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        ctx.fillStyle = `rgba(242, 242, 244, ${f.alpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();

        if (!reducedMotion) {
          f.y += f.vy;
          f.x += f.vx;
          if (f.y > h + 4) {
            f.y = -4;
            f.x = Math.random() * w;
          }
          if (f.x < -4) f.x = w + 4;
          if (f.x > w + 4) f.x = -4;
        }
      }
      if (!reducedMotion) requestAnimationFrame(draw);
    }
    draw();
  }

  let toastTimer = null;
  function showToast(text) {
    const el = document.getElementById('noir-toast');
    if (!el) return;
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2500);
  }

  // Нативный <dialog>
  const dialog = document.getElementById('day-dialog');
  let activeCleanup = null;

  let supportsDisplayTransition;
  function canTransitionDisplay() {
    if (supportsDisplayTransition !== undefined) return supportsDisplayTransition;
    if (!window.CSS?.supports?.('transition-behavior', 'allow-discrete') || !document.body) {
      return false;
    }
    const probe = document.createElement('div');
    probe.style.cssText = 'transition: display 1s allow-discrete !important; display: block;';
    document.body.appendChild(probe);
    getComputedStyle(probe).display;
    probe.style.display = 'none';
    supportsDisplayTransition = getComputedStyle(probe).display === 'block';
    probe.remove();
    return supportsDisplayTransition;
  }

  function supportsTopLayerExit() {
    return window.CSS?.supports?.('overlay', 'auto') && canTransitionDisplay();
  }

  async function closeTopLayer(el) {
    if (!el.open) return;
    if (!supportsTopLayerExit()) {
      el.setAttribute('data-closing', '');
      const animations = el.getAnimations({ subtree: true });
      if (animations.length > 0) {
        await Promise.race([
          Promise.allSettled(animations.map((a) => a.finished)),
          new Promise((r) => setTimeout(r, 320))
        ]);
      }
      if (!el.hasAttribute('data-closing')) return;
      el.removeAttribute('data-closing');
    }
    el.close();
  }

  if (dialog && !('closedBy' in HTMLDialogElement.prototype)) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) closeTopLayer(dialog);
    });
  }

  dialog?.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeTopLayer(dialog);
  });

  dialog?.addEventListener('close', () => {
    dialog.returnValue = '';
    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }
    DailyMusic.exitCard();
    tg?.BackButton?.hide?.();
  });

  document.getElementById('dialog-close-btn')?.addEventListener('click', () => {
    closeTopLayer(dialog);
  });

  function hydrateHero() {
    document.getElementById('hero-edition').textContent = CONFIG.hero.edition;
    document.getElementById('hero-title').textContent = CONFIG.hero.title;
    document.getElementById('hero-subtitle').textContent = CONFIG.hero.subtitle;

    const toolbar = document.getElementById('author-toolbar');
    if (!showAuthorToolbar) {
      toolbar.hidden = true;
    } else {
      updateToolbarUI();
    }
  }

  function updateToolbarUI() {
    const label = document.getElementById('author-mode-label');
    const btn = document.getElementById('toggle-lock-mode');
    if (bypassDateLocks) {
      label.textContent = 'Тест: открыты все 14 дней';
      btn.textContent = 'Замки';
    } else {
      label.textContent = 'Режим по датам (замки вкл)';
      btn.textContent = 'Тест';
    }
  }

  function updateProgressUI() {
    const counter = document.getElementById('progress-counter');
    if (counter) {
      counter.textContent = `${openedIds.size} / ${CONFIG.days.length}`;
    }
    const mergeBtn = document.getElementById('merge-photo-btn');
    if (mergeBtn) {
      const allOpened = openedIds.size >= CONFIG.days.length;
      mergeBtn.hidden = !allOpened;
      if (!allOpened && isMergedView) {
        isMergedView = false;
        document.getElementById('calendar-grid')?.classList.remove('is-merged');
      }
      mergeBtn.textContent = isMergedView ? 'Вернуть сетку' : 'Показать фото целиком';
    }
  }

  function updateCountdown() {
    const el = document.getElementById('countdown-text');
    if (!el) return;

    const now = new Date();
    const todayISO = getLocalISODate(now);
    const firstDate = CONFIG.days[0]?.unlockDate;

    if (firstDate && todayISO < firstDate) {
      const [y, m, d] = firstDate.split('-').map(Number);
      const target = new Date(y, m - 1, d, 0, 0, 0);
      const diff = Math.max(0, target - now);
      const hrs = String(Math.floor(diff / 3600000)).padStart(2, '0');
      const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
      const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
      el.textContent = `старт 28.12 через ${hrs}:${mins}:${secs}`;
      return;
    }

    const nextDay = CONFIG.days.find((d) => d.unlockDate > todayISO);
    if (!nextDay) {
      el.textContent = 'все 14 дней доступны';
      return;
    }

    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diff = Math.max(0, midnight - now);
    const hrs = String(Math.floor(diff / 3600000)).padStart(2, '0');
    const mins = String(Math.floor((diff % 3600000) / 60000)).padStart(2, '0');
    const secs = String(Math.floor((diff % 60000) / 1000)).padStart(2, '0');
    el.textContent = `следующая дата через ${hrs}:${mins}:${secs}`;
  }

  function markDayOpened(dayId) {
    if (!openedIds.has(dayId)) {
      openedIds.add(dayId);
      saveOpened();
      const tile = document.querySelector(`.bento-tile[data-day-id="${dayId}"]`);
      tile?.classList.add('is-opened');
      updateProgressUI();
      requestAnimationFrame(syncPuzzleSlices);
    }
  }

  function renderGrid() {
    const grid = document.getElementById('calendar-grid');
    if (!grid) return;
    grid.innerHTML = '';
    const todayISO = getLocalISODate();

    for (const day of CONFIG.days) {
      const unlocked = isDayUnlocked(day);
      const opened = openedIds.has(day.id);
      const isToday = !bypassDateLocks && day.unlockDate === todayISO;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.dataset.dayId = String(day.id);
      tile.dataset.tone = day.tone || 'black';
      if (day.artLayout) {
        tile.dataset.hasArt = day.artLayout;
      }
      tile.style.gridArea = day.gridArea;
      tile.setAttribute('aria-label', `${day.dateLabel}`);

      tile.className = [
        'bento-tile',
        unlocked ? 'is-available' : 'is-locked',
        opened ? 'is-opened' : '',
        isToday ? 'is-today' : ''
      ]
        .filter(Boolean)
        .join(' ');

      const artSVG = day.art && TILE_ARTS[day.art] ? TILE_ARTS[day.art] : '';

      tile.innerHTML = `
        <div class="bento-tile__photo" style="background-image:url('${CONFIG.puzzlePhoto || 'media/richard-main.jpg'}')"></div>
        <span class="bento-tile__opened-num">${day.numLabel}</span>
        <div class="bento-tile__cover">
          <span class="bento-tile__num">${day.numLabel}</span>
          ${artSVG ? `<div class="bento-tile__art" aria-hidden="true">${artSVG}</div>` : ''}
        </div>
      `;

      tile.addEventListener('click', () => handleTileClick(day, tile));
      grid.appendChild(tile);
    }

    requestAnimationFrame(syncPuzzleSlices);
  }

  function handleTileClick(day, tileEl) {
    if (!isDayUnlocked(day)) {
      haptic('error');
      tileEl.classList.remove('is-shaking');
      void tileEl.offsetWidth;
      tileEl.classList.add('is-shaking');
      const tpl =
        CONFIG.lockedMessages[day.id % CONFIG.lockedMessages.length] ||
        'Откроется {date}.';
      showToast(tpl.replace('{date}', day.dateLabel));
      return;
    }

    haptic('light');
    openDayModal(day);
  }

  function openDayModal(day) {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }

    document.getElementById('dialog-num').textContent = day.shortDate;
    document.getElementById('dialog-date').textContent = day.dateLabel;
    document.getElementById('dialog-title').textContent = day.title;
    const taglineEl = document.getElementById('dialog-tagline');
    taglineEl.textContent = day.tagline || '';
    taglineEl.hidden = !day.tagline;

    DailyMusic.enterCard(day);

    const body = document.getElementById('dialog-body');
    body.innerHTML = '';

    dialog.showModal();
    tg?.BackButton?.show?.();

    const renderer = DAY_RENDERERS[day.type];
    if (renderer) {
      activeCleanup = renderer(day, body) || null;
    }
  }

  const PAW_SVG = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="6.5" cy="8.5" r="2"/>
      <circle cx="10.2" cy="5.8" r="2"/>
      <circle cx="14.3" cy="5.8" r="2"/>
      <circle cx="17.8" cy="8.5" r="2"/>
      <path d="M12 10.5c-3.1 0-5.5 2.4-5.5 5 0 1.8 1.4 3 3.2 3 .9 0 1.6-.3 2.3-.3s1.4.3 2.3.3c1.8 0 3.2-1.2 3.2-3 0-2.6-2.4-5-5.5-5z"/>
    </svg>
  `;

  const DAY_RENDERERS = {
    'video-story'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;

      container.innerHTML = `
        <div class="card-box" style="margin-bottom:12px">
          ${p.paragraphs.map((txt) => `<p>${txt}</p>`).join('')}
        </div>
        <div class="cinema-frame" style="margin-bottom:0">
          <video
            id="story-video"
            class="cinema-video"
            src="${encodeURI(p.videoSrc)}"
            controls
            playsinline
            preload="metadata"
          ></video>
        </div>
        <div id="after-video-box" class="after-video-msg" hidden>
          ${p.afterVideoText || ''}
        </div>
      `;

      const video = container.querySelector('#story-video');
      const afterBox = container.querySelector('#after-video-box');

      video?.addEventListener('play', () => {
        DailyMusic.setVideoPlaying(true);
      });
      video?.addEventListener('pause', () => {
        DailyMusic.setVideoPlaying(false);
      });
      video?.addEventListener('ended', () => {
        DailyMusic.setVideoPlaying(false);
        if (afterBox && p.afterVideoText) {
          afterBox.hidden = false;
          haptic('success');
          afterBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      return () => {
        if (video && !video.paused) {
          video.pause();
        }
        DailyMusic.setVideoPlaying(false);
      };
    },

    note(day, container) {
      markDayOpened(day.id);
      const p = day.payload;
      const imgHTML = p.imageSrc ? `<img src="${p.imageSrc}" alt="" class="meme-img">` : '';
      container.innerHTML = `
        ${imgHTML}
        <div class="card-box">
          ${p.paragraphs.map((txt) => `<p>${txt}</p>`).join('')}
          ${p.signature ? `<div class="signature">${p.signature}</div>` : ''}
        </div>
        <div style="margin-top:12px">
          <button type="button" class="btn-primary" id="note-ok-btn">${p.buttonLabel || 'Понятно'}</button>
        </div>
      `;
      container.querySelector('#note-ok-btn')?.addEventListener('click', () => {
        haptic('success');
        closeTopLayer(dialog);
      });
    },

    'random-quotes'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;
      let idx = 0;

      container.innerHTML = `
        <p style="margin:0 0 10px;font-size:13px;color:var(--grey)">${p.intro}</p>
        <div class="card-box" id="quote-box" style="min-height:92px;display:grid;align-items:center">
          <p>“${p.quotes[0]}”</p>
        </div>
        <div style="margin-top:12px">
          <button type="button" class="btn-primary" id="next-quote-btn">Следующий факт (1 / ${p.quotes.length})</button>
        </div>
      `;

      const box = container.querySelector('#quote-box');
      const btn = container.querySelector('#next-quote-btn');
      btn?.addEventListener('click', () => {
        haptic('light');
        idx = (idx + 1) % p.quotes.length;
        box.innerHTML = `<p>“${p.quotes[idx]}”</p>`;
        btn.textContent = `Следующий факт (${idx + 1} / ${p.quotes.length})`;
      });
    },

    'scratch-coupon'(day, container) {
      const p = day.payload;
      const alreadyOpened = openedIds.has(day.id);

      container.innerHTML = `
        <div class="scratch-wrap" id="scratch-wrap">
          <div class="coupon-card">
            <span class="coupon-card__badge">${p.badge}</span>
            <h2 class="coupon-card__title">${p.couponTitle}</h2>
            <p class="coupon-card__desc">${p.couponDesc}</p>
            <div class="coupon-card__code">${p.couponCode}</div>
          </div>
          ${alreadyOpened ? '' : '<canvas class="scratch-canvas" id="scratch-canvas"></canvas>'}
        </div>
        <p style="text-align:center;font-size:12px;margin:10px 0 0;color:var(--grey)">
          ${alreadyOpened ? 'Купон открыт · Кусочек пазла на доске тоже!' : 'Сотри верхний слой пальцем или мышкой'}
        </p>
      `;

      if (alreadyOpened) return;

      requestAnimationFrame(() => {
        const canvas = container.querySelector('#scratch-canvas');
        const wrap = container.querySelector('#scratch-wrap');
        if (!canvas || !wrap) return;

        const rect = wrap.getBoundingClientRect();
        const w = Math.max(260, Math.floor(rect.width));
        const h = Math.max(180, Math.floor(rect.height));
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext('2d');
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#18181c');
        grad.addColorStop(0.5, '#2d2d34');
        grad.addColorStop(1, '#141417');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.strokeRect(10, 10, w - 20, h - 20);

        ctx.fillStyle = '#f2f2f4';
        ctx.font = '500 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(p.foilText || 'ПОТРИ ПАЛЬЦЕМ', w / 2, h / 2 + 4);

        let drawing = false;
        let moves = 0;
        let revealed = false;

        function scratchAt(e) {
          if (!drawing || revealed) return;
          const r = canvas.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * w;
          const y = ((e.clientY - r.top) / r.height) * h;

          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          ctx.arc(x, y, 24, 0, Math.PI * 2);
          ctx.fill();

          moves += 1;
          if (moves % 10 === 0) {
            haptic('light');
            const img = ctx.getImageData(0, 0, w, h).data;
            let clear = 0;
            const total = img.length / 16;
            for (let i = 3; i < img.length; i += 16) {
              if (img[i] < 128) clear++;
            }
            if (clear / total > 0.4) {
              revealed = true;
              haptic('success');
              canvas.style.opacity = '0';
              canvas.style.pointerEvents = 'none';
              markDayOpened(day.id);
              showToast('Купон и фрагмент пазла открыты');
            }
          }
        }

        canvas.addEventListener('pointerdown', (e) => {
          drawing = true;
          canvas.setPointerCapture?.(e.pointerId);
          scratchAt(e);
        });
        canvas.addEventListener('pointermove', scratchAt);
        canvas.addEventListener('pointerup', () => {
          drawing = false;
        });
      });
    },

    'cinema-video'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;
      renderCinemaBlock(container, p);
      const captionBox = document.createElement('div');
      captionBox.className = 'card-box';
      captionBox.innerHTML = `<p>${p.caption}</p>`;
      container.appendChild(captionBox);
    },

    'midnight-fireworks'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;
      container.innerHTML = `
        <div class="fireworks-box" id="fw-box">
          <canvas class="fireworks-canvas" id="fw-canvas"></canvas>
          <div class="fireworks-hint">${p.skyHint}</div>
        </div>
        <div class="card-box">
          ${p.paragraphs.map((txt) => `<p>${txt}</p>`).join('')}
          <div class="signature">${p.signature}</div>
        </div>
      `;

      let running = true;
      requestAnimationFrame(() => {
        const box = container.querySelector('#fw-box');
        const canvas = container.querySelector('#fw-canvas');
        if (!box || !canvas) return;
        const rect = box.getBoundingClientRect();
        const w = (canvas.width = Math.max(280, Math.floor(rect.width)));
        const h = (canvas.height = Math.max(180, Math.floor(rect.height)));
        const ctx = canvas.getContext('2d');
        const particles = [];
        const palette = ['#f2f2f4', '#8f1829', '#c42338', '#a1a1aa'];

        function burst(x, y) {
          haptic('light');
          const color = palette[Math.floor(Math.random() * palette.length)];
          for (let i = 0; i < 32; i++) {
            const angle = (Math.PI * 2 * i) / 32 + Math.random() * 0.2;
            const speed = Math.random() * 2.7 + 0.8;
            particles.push({
              x,
              y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              life: 1,
              color
            });
          }
        }

        burst(w * 0.32, h * 0.42);
        setTimeout(() => running && burst(w * 0.68, h * 0.36), 300);

        canvas.addEventListener('pointerdown', (e) => {
          const r = canvas.getBoundingClientRect();
          burst(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h);
        });

        function loop() {
          if (!running) return;
          ctx.fillStyle = 'rgba(7, 7, 8, 0.25)';
          ctx.fillRect(0, 0, w, h);

          for (let i = particles.length - 1; i >= 0; i--) {
            const pt = particles[i];
            pt.x += pt.vx;
            pt.y += pt.vy;
            pt.vy += 0.035;
            pt.life -= 0.018;
            if (pt.life <= 0) {
              particles.splice(i, 1);
              continue;
            }
            ctx.globalAlpha = pt.life;
            ctx.fillStyle = pt.color;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          requestAnimationFrame(loop);
        }
        loop();
      });

      return () => {
        running = false;
      };
    },

    'tarot-spread'(day, container) {
      const p = day.payload;
      const flipped = new Set();

      container.innerHTML = `
        <p style="margin:0 0 10px;font-size:13px;color:var(--grey)">${p.intro}</p>
        <div class="tarot-grid">
          ${p.cards
            .map(
              (c, idx) => `
            <button type="button" class="tarot-card" data-idx="${idx}">
              <div class="tarot-card__inner">
                <div class="tarot-card__face tarot-card__back">
                  <span class="tarot-card__num">2027</span>
                  <span style="color:var(--burgundy-bright)">${PAW_SVG}</span>
                  <span style="font-size:11px;color:var(--grey)">${c.category}</span>
                </div>
                <div class="tarot-card__face tarot-card__front">
                  <span class="tarot-card__num">#${c.numeral}</span>
                  <span class="tarot-card__name">${c.name}</span>
                  <span style="font-family:var(--font-mono);font-size:9.5px;color:var(--grey)">открыто</span>
                </div>
              </div>
            </button>
          `
            )
            .join('')}
        </div>
        <div class="card-box" id="tarot-reading">
          <p style="color:var(--grey);font-size:13px">Нажми на любую карточку выше...</p>
        </div>
      `;

      const reading = container.querySelector('#tarot-reading');
      container.querySelectorAll('.tarot-card').forEach((cardBtn) => {
        cardBtn.addEventListener('click', () => {
          const i = Number(cardBtn.dataset.idx);
          const cardData = p.cards[i];
          haptic('medium');
          cardBtn.classList.add('is-flipped');
          flipped.add(i);
          reading.innerHTML = `
            <p style="color:var(--white);font-weight:600;font-size:14px;margin-bottom:6px">
              ${cardData.category} · ${cardData.name}
            </p>
            <p style="color:#c8c8d0">${cardData.prediction}</p>
          `;
          if (flipped.size === p.cards.length) {
            markDayOpened(day.id);
          }
        });
      });
    },

    'moon-game'(day, container) {
      const p = day.payload;
      let running = false;

      function showReward() {
        markDayOpened(day.id);
        haptic('success');
        container.innerHTML = `
          <div class="coupon-card">
            <span class="coupon-card__badge">${p.badge}</span>
            <h2 class="coupon-card__title">${p.couponTitle}</h2>
            <p class="coupon-card__desc">${p.couponDesc}</p>
            <div class="coupon-card__code">${p.couponCode}</div>
          </div>
        `;
      }

      if (openedIds.has(day.id)) {
        showReward();
        return;
      }

      function startGame() {
        running = true;
        let score = 0;
        let timeLeft = p.durationSec || 22;

        container.innerHTML = `
          <div class="minigame-hud">
            <span id="mg-score">ПОЙМАНО: 0 / ${p.targetScore}</span>
            <span id="mg-timer">00:${String(timeLeft).padStart(2, '0')}</span>
          </div>
          <canvas class="minigame-canvas" id="mg-canvas"></canvas>
          <p style="text-align:center;font-size:11.5px;margin:8px 0 0;color:var(--grey)">
            Тапай по падающим точкам, пока Ричард не уронил ёлку
          </p>
        `;

        requestAnimationFrame(() => {
          const canvas = container.querySelector('#mg-canvas');
          if (!canvas) return;
          const r = canvas.getBoundingClientRect();
          const w = (canvas.width = Math.max(270, Math.floor(r.width)));
          const h = (canvas.height = 215);
          const ctx = canvas.getContext('2d');
          const scoreEl = container.querySelector('#mg-score');
          const timerEl = container.querySelector('#mg-timer');

          const targets = [];
          function spawnTarget() {
            targets.push({
              x: 24 + Math.random() * (w - 48),
              y: -14,
              vy: 1.2 + Math.random() * 1.15,
              burgundy: Math.random() < 0.45
            });
          }
          for (let i = 0; i < 4; i++) spawnTarget();

          const countdown = setInterval(() => {
            if (!running) {
              clearInterval(countdown);
              return;
            }
            timeLeft -= 1;
            if (timerEl) timerEl.textContent = `00:${String(Math.max(0, timeLeft)).padStart(2, '0')}`;
            if (timeLeft <= 0 && score < p.targetScore) {
              running = false;
              clearInterval(countdown);
              container.innerHTML = `
                <div class="card-box" style="text-align:center">
                  <p>Поймано ${score} из ${p.targetScore}. Ричард требует реванш.</p>
                  <button type="button" class="btn-primary" id="retry-mg">Ещё раз</button>
                </div>
              `;
              container.querySelector('#retry-mg')?.addEventListener('click', startGame);
            }
          }, 1000);

          canvas.addEventListener('pointerdown', (e) => {
            const box = canvas.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * w;
            const py = ((e.clientY - box.top) / box.height) * h;

            for (let i = targets.length - 1; i >= 0; i--) {
              const t = targets[i];
              if (Math.hypot(px - t.x, py - t.y) < 32) {
                targets.splice(i, 1);
                score += 1;
                haptic('light');
                if (scoreEl) scoreEl.textContent = `ПОЙМАНО: ${score} / ${p.targetScore}`;
                spawnTarget();
                if (score >= p.targetScore) {
                  running = false;
                  clearInterval(countdown);
                  showReward();
                  return;
                }
                break;
              }
            }
          });

          function loop() {
            if (!running) return;
            ctx.clearRect(0, 0, w, h);
            if (targets.length < 5 && Math.random() < 0.06) spawnTarget();

            for (let i = targets.length - 1; i >= 0; i--) {
              const t = targets[i];
              t.y += t.vy;
              ctx.fillStyle = t.burgundy ? '#8f1829' : '#f2f2f4';
              ctx.beginPath();
              ctx.arc(t.x, t.y, 7.5, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = t.burgundy ? 'rgba(143,24,41,0.35)' : 'rgba(242,242,244,0.25)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(t.x, t.y, 12.5, 0, Math.PI * 2);
              ctx.stroke();

              if (t.y > h + 18) {
                targets.splice(i, 1);
                spawnTarget();
              }
            }
            requestAnimationFrame(loop);
          }
          loop();
        });
      }

      startGame();
      return () => {
        running = false;
      };
    },

    'noir-quiz'(day, container) {
      const p = day.payload;
      let step = 0;

      function renderStep() {
        if (step >= p.questions.length) {
          markDayOpened(day.id);
          haptic('success');
          container.innerHTML = `
            <div class="card-box">
              <span class="verdict-tag">${p.verdictStamp}</span>
              <h2 style="font-size:18px;font-weight:600;margin:0 0 6px;color:var(--white)">
                ${p.verdictTitle}
              </h2>
              <p style="margin:0 0 14px;color:#c8c8d0">${p.verdictText}</p>
              <button type="button" class="btn-primary btn-secondary" id="replay-quiz">Пройти заново</button>
            </div>
          `;
          container.querySelector('#replay-quiz')?.addEventListener('click', () => {
            step = 0;
            renderStep();
          });
          return;
        }

        const item = p.questions[step];
        container.innerHTML = `
          <div class="card-box">
            <div class="quiz-step">ВОПРОС ${step + 1} / ${p.questions.length}</div>
            <h2 class="quiz-question">${item.q}</h2>
            <div class="quiz-options">
              ${item.options
                .map(
                  (opt, i) =>
                    `<button type="button" class="quiz-opt" data-idx="${i}">${opt.text}</button>`
                )
                .join('')}
            </div>
            <div id="quiz-reply" style="margin-top:12px;font-size:13px;color:var(--white)" hidden></div>
          </div>
        `;

        container.querySelectorAll('.quiz-opt').forEach((btn) => {
          btn.addEventListener('click', () => {
            haptic('light');
            const chosen = item.options[Number(btn.dataset.idx)];
            const replyEl = container.querySelector('#quiz-reply');
            replyEl.hidden = false;
            replyEl.innerHTML = `
              <p style="margin:0 0 10px;color:#d4d4d8">${chosen.reply}</p>
              <button type="button" class="btn-primary" id="next-q-btn">
                ${step + 1 < p.questions.length ? 'Дальше →' : 'Смотреть итог'}
              </button>
            `;
            container.querySelectorAll('.quiz-opt').forEach((b) => (b.disabled = true));
            btn.style.borderColor = 'var(--burgundy-bright)';
            container.querySelector('#next-q-btn')?.addEventListener('click', () => {
              step += 1;
              renderStep();
            });
          });
        });
      }

      renderStep();
    },

    'midnight-vinyl'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;

      container.innerHTML = `
        <p style="margin:0 0 12px;font-size:13px;color:var(--grey)">${p.intro}</p>
        <div class="vinyl-player">
          <div class="vinyl-disc is-spinning" id="vinyl-disc"></div>
          <div class="track-list">
            ${p.tracks
              .map(
                (t, i) => `
              <button type="button" class="track-item ${i === 0 ? 'is-active' : ''}" data-idx="${i}">
                <div class="track-item__title">${String(i + 1).padStart(2, '0')} — ${t.title}</div>
                <div class="track-item__artist">${t.artist}</div>
                <div class="track-item__note">${t.note}</div>
                ${
                  t.url
                    ? `<div style="margin-top:6px;font-family:var(--font-mono);font-size:10.5px;color:var(--white)">открыть трек ↗</div>`
                    : ''
                }
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `;

      container.querySelectorAll('.track-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.idx);
          haptic('light');
          container.querySelectorAll('.track-item').forEach((b) => b.classList.remove('is-active'));
          btn.classList.add('is-active');
          const track = p.tracks[i];
          if (track.url) {
            window.open(track.url, '_blank', 'noopener');
          }
        });
      });
    },

    'grand-finale'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;

      container.innerHTML = `
        <img src="${CONFIG.puzzlePhoto || 'media/richard-main.jpg'}" alt="Макмафя и Ричард" class="meme-img">
        <div class="card-box" style="margin-bottom:12px">
          ${p.paragraphs.map((txt) => `<p>${txt}</p>`).join('')}
        </div>
        <div class="coupon-card">
          <span class="coupon-card__badge">${p.ticketBadge}</span>
          <h2 class="coupon-card__title">${p.ticketTitle}</h2>
          <p class="coupon-card__desc" style="margin-bottom:0">${p.ticketDesc}</p>
        </div>
      `;
    }
  };

  function renderCinemaBlock(container, payload) {
    const frame = document.createElement('div');
    frame.className = 'cinema-frame';
    frame.innerHTML = `
      <div class="cinema-strip">
        <span>${payload.reelLabel || 'VIDEO.MP4'}</span>
        <span class="cinema-strip__rec">● REC</span>
      </div>
      <div id="video-slot"></div>
    `;
    container.appendChild(frame);

    const slot = frame.querySelector('#video-slot');
    const showPlaceholder = () => {
      slot.innerHTML = `
        <div class="cinema-placeholder">
          <div style="font-size:14px;font-weight:600;color:var(--white);margin-bottom:4px">
            Место под видео
          </div>
          <div style="font-size:12px;color:var(--grey)">
            ${payload.placeholderHint || 'Добавь MP4-файл в папку media/'}
          </div>
        </div>
      `;
    };

    if (!payload.videoSrc) {
      showPlaceholder();
      return;
    }

    const video = document.createElement('video');
    video.className = 'cinema-video';
    video.controls = true;
    video.playsInline = true;
    video.preload = 'metadata';
    video.src = encodeURI(payload.videoSrc);
    video.addEventListener('play', () => DailyMusic.setVideoPlaying(true));
    video.addEventListener('pause', () => DailyMusic.setVideoPlaying(false));
    video.addEventListener('ended', () => DailyMusic.setVideoPlaying(false));
    video.addEventListener('error', showPlaceholder, { once: true });
    slot.appendChild(video);
  }

  // Кнопки управления
  document.getElementById('sound-toggle')?.addEventListener('click', () => {
    DailyMusic.toggle();
    haptic('light');
  });

  document.getElementById('toggle-lock-mode')?.addEventListener('click', () => {
    bypassDateLocks = !bypassDateLocks;
    haptic('light');
    updateToolbarUI();
    renderGrid();
  });

  // Кнопка теста для автора: сразу посмотреть весь собранный фото-пазл
  document.getElementById('preview-puzzle-btn')?.addEventListener('click', () => {
    if (openedIds.size < CONFIG.days.length) {
      CONFIG.days.forEach((d) => openedIds.add(d.id));
    } else {
      openedIds.clear();
      isMergedView = false;
      document.getElementById('calendar-grid')?.classList.remove('is-merged');
    }
    saveOpened();
    haptic('medium');
    renderGrid();
    updateProgressUI();
  });

  document.getElementById('reset-progress-btn')?.addEventListener('click', () => {
    openedIds.clear();
    isMergedView = false;
    document.getElementById('calendar-grid')?.classList.remove('is-merged');
    saveOpened();
    haptic('medium');
    renderGrid();
    updateProgressUI();
    showToast('Все дверцы снова закрыты');
  });

  document.getElementById('merge-photo-btn')?.addEventListener('click', () => {
    isMergedView = !isMergedView;
    haptic('light');
    const grid = document.getElementById('calendar-grid');
    grid?.classList.toggle('is-merged', isMergedView);
    updateProgressUI();
    // Пересчитываем позицию после анимации схлопывания gap
    setTimeout(syncPuzzleSlices, 370);
  });

  const gridEl = document.getElementById('calendar-grid');
  if (gridEl && window.ResizeObserver) {
    new ResizeObserver(() => syncPuzzleSlices()).observe(gridEl);
  }
  window.addEventListener('resize', syncPuzzleSlices);

  hydrateHero();
  renderGrid();
  updateProgressUI();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  initSnowCanvas();
  DailyMusic.init();
})();
