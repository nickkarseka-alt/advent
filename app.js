(() => {
  'use strict';

  const CONFIG = window.ADVENT_CONFIG;
  const TOTAL_DAYS = Math.max(1, CONFIG.days.length);
  const STORAGE_KEY = 'makmafya_bento_opened_v3';
  const VOLUME_KEY = 'makmafya_volume_v1';

  const dialog = document.getElementById('day-dialog');
  const loreDialog = document.getElementById('lore-dialog');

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
      tg.BackButton?.onClick?.(() => {
        if (loreDialog?.open) closeTopLayer(loreDialog);
        else if (dialog?.open) closeTopLayer(dialog);
      });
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
        navigator.vibrate(kind === 'error' ? [25, 35, 25] : kind === 'heavy' ? [35, 25, 20] : 12);
      }
    } catch (_) {}
  }

  function getLocalISODate(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // Детерминированный генератор случайных чисел (чтобы у каждого блока и каждого дня был свой уникальный снег)
  function createRng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ==========================================================================
  // Процедурные SVG-генераторы снега (каждый блок, кнопка, сугроб и день — разные!)
  // ==========================================================================
  function buildTopSnowSVG(seed) {
    const rnd = createRng(seed);
    const segments = 4 + Math.floor(rnd() * 4); // 4..7 неровных волн
    const skew = (rnd() - 0.5) * 9; // ветер наметает больше либо слева, либо справа
    const baseThick = 8 + rnd() * 6;
    const step = 120 / segments;

    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const x = i * step;
      const bias = ((i / segments) - 0.5) * skew;
      // Случайный свисающий язычок снега
      const drip = rnd() < 0.28 ? 5 + rnd() * 7 : 0;
      const y = Math.min(27, Math.max(4, baseThick + bias + (rnd() - 0.45) * 8 + drip));
      pts.push({ x, y });
    }

    let d = `M0,4 Q4,0 14,0.8 L106,0.8 Q116,0 120,4 L120,${pts[pts.length - 1].y.toFixed(1)}`;
    for (let i = pts.length - 1; i > 0; i--) {
      const curr = pts[i];
      const prev = pts[i - 1];
      const midX = ((curr.x + prev.x) / 2).toFixed(1);
      const midY = ((curr.y + prev.y) / 2).toFixed(1);
      d += ` Q${curr.x.toFixed(1)},${curr.y.toFixed(1)} ${midX},${midY}`;
    }
    d += ` L0,${pts[0].y.toFixed(1)} Z`;

    const shade = ['#eceef4', '#e5e7ef', '#f1f2f7'][Math.floor(rnd() * 3)];
    return `<svg viewBox="0 0 120 28" preserveAspectRatio="none"><path d="${d}" fill="${shade}"/></svg>`;
  }

  function buildCornerDriftSVG(seed) {
    const rnd = createRng(seed);
    const mode = rnd();
    let d = '';
    if (mode < 0.38) {
      // Намело в левый нижний угол
      const hL = (12 + rnd() * 11).toFixed(1);
      const wL = (52 + rnd() * 44).toFixed(1);
      const hR = (2 + rnd() * 5).toFixed(1);
      d = `M0,24 L0,${(24 - hL).toFixed(1)} Q${(wL * 0.45).toFixed(1)},21 ${wL},23 Q98,23.5 120,${(24 - hR).toFixed(1)} L120,24 Z`;
    } else if (mode < 0.76) {
      // Намело в правый нижний угол
      const hR = (12 + rnd() * 11).toFixed(1);
      const startX = (22 + rnd() * 42).toFixed(1);
      const hL = (2 + rnd() * 5).toFixed(1);
      d = `M0,24 L0,${(24 - hL).toFixed(1)} Q24,23.5 ${startX},23 Q${(Number(startX) + 34).toFixed(1)},20 120,${(24 - hR).toFixed(1)} L120,24 Z`;
    } else {
      // Двойной сугробик по обоим нижним углам
      const hL = (9 + rnd() * 10).toFixed(1);
      const hR = (9 + rnd() * 10).toFixed(1);
      const midY = (19 + rnd() * 4).toFixed(1);
      d = `M0,24 L0,${(24 - hL).toFixed(1)} Q30,22 60,${midY} Q90,22 120,${(24 - hR).toFixed(1)} L120,24 Z`;
    }
    return `<svg viewBox="0 0 120 24" preserveAspectRatio="none"><path d="${d}" fill="rgba(235, 237, 245, 0.88)"/></svg>`;
  }

  function buildSurfaceFlecksSVG(seed, tone) {
    const rnd = createRng(seed);
    const count = 4 + Math.floor(rnd() * 6); // 4..9 налипших снежных хлопьев в разных местах плитки
    const fill = tone === 'white' ? 'rgba(180, 185, 200, 0.55)' : 'rgba(242, 244, 250, 0.78)';
    let circles = '';
    for (let i = 0; i < count; i++) {
      const cx = (10 + rnd() * 80).toFixed(1);
      const cy = (16 + rnd() * 68).toFixed(1);
      const rx = (1.1 + rnd() * 2.2).toFixed(1);
      const ry = (0.9 + rnd() * 1.6).toFixed(1);
      const rot = Math.floor(rnd() * 90);
      circles += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${cx} ${cy})" fill="${fill}"/>`;
    }
    return `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${circles}</svg>`;
  }

  function buildBottomDriftsSVG(seed) {
    const rnd = createRng(seed);
    const p1 = (30 + rnd() * 22).toFixed(0);
    const p2 = (22 + rnd() * 24).toFixed(0);
    const p3 = (34 + rnd() * 20).toFixed(0);
    const m1 = (42 + rnd() * 18).toFixed(0);
    const m2 = (34 + rnd() * 20).toFixed(0);
    const f1 = (54 + rnd() * 14).toFixed(0);
    const f2 = (48 + rnd() * 16).toFixed(0);

    return `
      <svg viewBox="0 0 440 90" preserveAspectRatio="none">
        <path fill="rgba(188, 192, 204, 0.34)" d="M0,90 L0,${p1} Q85,${p2} 175,44 T335,${p3} T440,46 L440,90 Z"/>
        <path fill="rgba(218, 221, 230, 0.68)" d="M0,90 L0,${m1} Q110,${m2} 215,53 T390,42 L440,54 L440,90 Z"/>
        <path fill="#e8e9ef" d="M0,90 L0,64 Q75,${f1} 165,62 T325,${f2} T440,60 L440,90 Z"/>
      </svg>
    `;
  }

  // ==========================================================================
  // Аудио-директор (3 части фона + плавные кроссфейды + пауза под видео)
  // ==========================================================================
  const DailyMusic = (() => {
    let savedVol = 0.25;
    try {
      const rawV = localStorage.getItem(VOLUME_KEY);
      if (rawV !== null && !Number.isNaN(Number(rawV))) {
        savedVol = Math.min(1, Math.max(0, Number(rawV)));
      }
    } catch (_) {}

    const isIOS =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const menuCh = {
      audio: new Audio(),
      gain: null,
      src: '',
      currentFade: 0,
      targetFade: 0,
      step: 0.05,
      resetOnZero: false
    };
    menuCh.audio.loop = true;
    menuCh.audio.preload = 'auto';

    const cardCh = {
      audio: new Audio(),
      gain: null,
      src: '',
      currentFade: 0,
      targetFade: 0,
      step: 0.05,
      resetOnZero: false
    };
    cardCh.audio.loop = true;
    cardCh.audio.preload = 'auto';

    let audioCtx = null;
    let nodesWired = false;

    function wireWebAudioGain() {
      if (!isIOS) return;
      if (nodesWired) {
        if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
        return;
      }
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
        menuCh.gain = audioCtx.createGain();
        cardCh.gain = audioCtx.createGain();
        menuCh.gain.connect(audioCtx.destination);
        cardCh.gain.connect(audioCtx.destination);

        audioCtx.createMediaElementSource(menuCh.audio).connect(menuCh.gain);
        audioCtx.createMediaElementSource(cardCh.audio).connect(cardCh.gain);
        nodesWired = true;
        applyAllVolumes();
        if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      } catch (_) {}
    }

    const failedMenuUrls = new Set();
    let activeStage = 1;
    let userMuted = savedVol === 0;
    let inCardModal = false;
    let activeCardHasTrack = false;
    let videoIsPlaying = false;
    let unlockedOnce = false;
    let fadeTimer = null;

    function easeVolume(x) {
      const clamped = Math.min(1, Math.max(0, x));
      return clamped * clamped * (3 - 2 * clamped);
    }

    function applyChannelVolume(ch) {
      const base = userMuted ? 0 : savedVol;
      const eff = Math.min(1, Math.max(0, base * easeVolume(ch.currentFade)));
      ch.audio.volume = eff;
      if (ch.gain && audioCtx) {
        ch.gain.gain.setValueAtTime(eff, audioCtx.currentTime);
      }
    }

    function applyAllVolumes() {
      applyChannelVolume(menuCh);
      applyChannelVolume(cardCh);
    }

    function safePause(aud) {
      if (!aud.paused) aud.pause();
    }

    function ensureFadeLoop() {
      if (fadeTimer) return;
      fadeTimer = setInterval(() => {
        let moving = false;
        for (const ch of [menuCh, cardCh]) {
          if (Math.abs(ch.currentFade - ch.targetFade) > 0.004) {
            moving = true;
            if (ch.currentFade < ch.targetFade) {
              ch.currentFade = Math.min(ch.targetFade, ch.currentFade + ch.step);
            } else {
              ch.currentFade = Math.max(ch.targetFade, ch.currentFade - ch.step);
            }
            applyChannelVolume(ch);

            if (ch.currentFade <= 0.004 && ch.targetFade === 0) {
              ch.currentFade = 0;
              applyChannelVolume(ch);
              safePause(ch.audio);
              if (ch.resetOnZero) {
                ch.resetOnZero = false;
                try {
                  ch.audio.currentTime = 0;
                } catch (_) {}
              }
            }
          } else if (ch.currentFade !== ch.targetFade) {
            ch.currentFade = ch.targetFade;
            applyChannelVolume(ch);
            if (ch.targetFade === 0) {
              safePause(ch.audio);
              if (ch.resetOnZero) {
                ch.resetOnZero = false;
                try {
                  ch.audio.currentTime = 0;
                } catch (_) {}
              }
            }
          }
        }
        if (!moving) {
          clearInterval(fadeTimer);
          fadeTimer = null;
        }
      }, 25);
    }

    function fadeTo(ch, target, durationMs, { resetOnZero = false } = {}) {
      ch.targetFade = target;
      ch.resetOnZero = resetOnZero;
      const ticks = Math.max(1, Math.round(durationMs / 25));
      const dist = Math.abs(target - ch.currentFade);
      ch.step = Math.max(0.008, (dist || 1) / ticks);

      if (target > 0 && ch.src && !userMuted && savedVol > 0) {
        applyChannelVolume(ch);
        if (ch.audio.paused) {
          const p = ch.audio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (ch.targetFade === 0 || userMuted) {
                safePause(ch.audio);
                return;
              }
              unlockedOnce = true;
              syncButtonUI();
            }).catch(() => syncButtonUI());
          }
        }
      }

      ensureFadeLoop();
    }

    function resolveMenuTrackForStage(stage) {
      const tracks = CONFIG.menuTracks || {};
      const p1 = tracks.part1 || CONFIG.menuTrackSrc || '';
      const p2 = tracks.part2 || '';
      const p3 = tracks.part3 || '';

      const part2Start = Math.ceil(TOTAL_DAYS / 3) + 1;
      const part3Start = Math.ceil((TOTAL_DAYS * 2) / 3) + 1;
      const candidates =
        stage >= part3Start ? [p3, p2, p1] : stage >= part2Start ? [p2, p1] : [p1];

      for (const raw of candidates) {
        if (!raw) continue;
        const enc = encodeURI(raw);
        if (!failedMenuUrls.has(enc)) return enc;
      }
      return p1 ? encodeURI(p1) : '';
    }

    function ensureMenuTrackLoaded() {
      const wanted = resolveMenuTrackForStage(activeStage);
      if (!wanted || menuCh.src === wanted) return;
      const shouldPlay = unlockedOnce && !inCardModal && !userMuted && savedVol > 0;
      menuCh.src = wanted;
      menuCh.currentFade = 0;
      applyChannelVolume(menuCh);
      menuCh.audio.src = wanted;
      if (shouldPlay) {
        fadeTo(menuCh, videoIsPlaying ? 0.35 : 1, 1100);
      }
    }

    menuCh.audio.addEventListener('error', () => {
      if (menuCh.src) {
        failedMenuUrls.add(menuCh.src);
        menuCh.src = '';
        ensureMenuTrackLoaded();
        reconcile({ menuFadeInMs: 900 });
      }
    });

    function syncButtonUI() {
      const btn = document.getElementById('sound-toggle');
      const slider = document.getElementById('volume-slider');
      const active = !userMuted && savedVol > 0;
      btn?.setAttribute('aria-pressed', String(active));
      if (slider && document.activeElement !== slider) {
        slider.value = String(Math.round((userMuted ? 0 : savedVol) * 100));
      }
    }

    function reconcile({
      menuFadeInMs = 1400,
      menuFadeOutMs = 600,
      cardFadeInMs = 850,
      cardFadeOutMs = 500
    } = {}) {
      ensureMenuTrackLoaded();
      applyAllVolumes();

      if (userMuted || savedVol === 0) {
        fadeTo(menuCh, 0, 220);
        fadeTo(cardCh, 0, 220);
        syncButtonUI();
        return;
      }

      const targetLevel = videoIsPlaying ? 0.35 : 1;

      if (inCardModal && activeCardHasTrack && cardCh.src) {
        fadeTo(menuCh, 0, videoIsPlaying ? 320 : menuFadeOutMs);
        fadeTo(cardCh, targetLevel, videoIsPlaying ? 350 : cardFadeInMs);
        syncButtonUI();
        return;
      }

      fadeTo(cardCh, 0, cardFadeOutMs, { resetOnZero: true });
      if (menuCh.src) {
        fadeTo(menuCh, targetLevel, videoIsPlaying ? 350 : menuFadeInMs);
      }
      syncButtonUI();
    }

    function setStage(stage) {
      activeStage = stage;
      const wanted = resolveMenuTrackForStage(activeStage);
      if (wanted && wanted !== menuCh.src) {
        ensureMenuTrackLoaded();
      }
    }

    function init(initialStage = 1) {
      activeStage = initialStage;
      ensureMenuTrackLoaded();

      const slider = document.getElementById('volume-slider');
      if (slider) {
        slider.value = String(Math.round((userMuted ? 0 : savedVol) * 100));
        slider.addEventListener('input', () => {
          wireWebAudioGain();
          const v = Number(slider.value) / 100;
          savedVol = v;
          const wasMuted = userMuted;
          userMuted = v === 0;
          unlockedOnce = true;
          try {
            localStorage.setItem(VOLUME_KEY, String(savedVol));
          } catch (_) {}
          if (userMuted) {
            applyAllVolumes();
            safePause(menuCh.audio);
            safePause(cardCh.audio);
            syncButtonUI();
          } else if (wasMuted) {
            reconcile({ menuFadeInMs: 500, cardFadeInMs: 500 });
          } else {
            applyAllVolumes();
            if (menuCh.audio.paused && cardCh.audio.paused && !videoIsPlaying) {
              reconcile({ menuFadeInMs: 400, cardFadeInMs: 400 });
            }
            syncButtonUI();
          }
        });
      }

      menuCh.audio.addEventListener('play', syncButtonUI);
      menuCh.audio.addEventListener('pause', syncButtonUI);
      cardCh.audio.addEventListener('play', syncButtonUI);
      cardCh.audio.addEventListener('pause', syncButtonUI);

      reconcile({ menuFadeInMs: 1200 });

      const unlockOnGesture = (e) => {
        wireWebAudioGain();
        if (unlockedOnce || userMuted) return;
        if (e.target?.closest?.('#sound-toggle, #volume-slider')) return;
        reconcile({ menuFadeInMs: 1200, cardFadeInMs: 800 });
      };
      document.addEventListener('click', unlockOnGesture, { passive: true });
      document.addEventListener('touchend', unlockOnGesture, { passive: true });
    }

    function enterCard(day) {
      wireWebAudioGain();
      inCardModal = true;
      videoIsPlaying = false;
      if (day?.trackSrc) {
        const encoded = encodeURI(day.trackSrc);
        if (cardCh.src !== encoded) {
          cardCh.src = encoded;
          cardCh.audio.src = encoded;
        } else {
          try {
            cardCh.audio.currentTime = 0;
          } catch (_) {}
        }
        cardCh.currentFade = 0;
        applyChannelVolume(cardCh);
        activeCardHasTrack = true;
      } else {
        activeCardHasTrack = false;
      }
      reconcile({ menuFadeOutMs: 650, cardFadeInMs: 900 });
    }

    function exitCard() {
      inCardModal = false;
      activeCardHasTrack = false;
      videoIsPlaying = false;
      reconcile({ cardFadeOutMs: 500, menuFadeInMs: 1600 });
    }

    function setVideoPlaying(active) {
      videoIsPlaying = active;
      reconcile({ menuFadeInMs: 1300, cardFadeInMs: 1100 });
    }

    function toggle() {
      wireWebAudioGain();
      if (userMuted || savedVol === 0) {
        userMuted = false;
        if (savedVol === 0) savedVol = 0.25;
        unlockedOnce = true;
        reconcile({ menuFadeInMs: 800, cardFadeInMs: 700 });
      } else {
        userMuted = true;
        unlockedOnce = true;
        reconcile();
      }
      return !userMuted;
    }

    return { init, toggle, enterCard, exitCard, setVideoPlaying, setStage };
  })();

  // ==========================================================================
  // Система погоды, накопления снега (+2 сек на каждый день!) и стряхивания
  // ==========================================================================
  const WEATHER_TITLES = [
    'День 1 · Беззаботный снежок',
    'День 2 · Лёгкий минус',
    'День 3 · Новогодний снегопад',
    'День 4 · Ветер крепчает',
    'День 5 · Заметает дорожки',
    'День 6 · Организм входит в тонус',
    'День 7 · Позёмка и сугробы',
    'День 8 · Режим носильщика кирпичей',
    'День 9 · Суровая вьюга',
    'День 10 · Лютый буран (машинист поезда)'
  ];

  function computeAutoWeatherStage() {
    const todayISO = getLocalISODate();
    let stage = 1;
    CONFIG.days.forEach((d, idx) => {
      if (todayISO >= d.unlockDate) stage = idx + 1;
    });
    return Math.min(TOTAL_DAYS, Math.max(1, stage));
  }

  let weatherStage = computeAutoWeatherStage();
  let shakeGeneration = 1;
  let accumProgress = 0;
  let whisperShownThisSession = false;
  const shakeBursts = [];
  const mergedFwSparks = [];
  let spawnMergedFirework = null;

  // Длительность наметания: +2 секунды с каждым днём (День 1 = 2с, День 2 = 4с ... День 10 = 20с)
  function getFillDurationSec(stage) {
    return stage * 2;
  }

  function getDayMaxSnow(stage) {
    return 0.24 + ((stage - 1) / Math.max(1, TOTAL_DAYS - 1)) * 1.18;
  }

  function setShakeWhisperVisible(visible) {
    const el = document.getElementById('shake-whisper');
    if (!el) return;
    el.classList.toggle('is-visible', visible);
  }

  // Индивидуальные параметры накопления для каждого блока (чтобы набирался везде по-разному)
  let tileSnowProfiles = [];

  function rebuildProceduralSnowDOM() {
    // 1. Обновляем снег на элементах шапки и кнопке стряхивания
    const hosts = document.querySelectorAll('[data-snow-host]');
    hosts.forEach((host, idx) => {
      let cap = host.querySelector('.ui-snowcap');
      if (!cap) {
        cap = document.createElement('div');
        cap.className = 'ui-snowcap';
        cap.setAttribute('aria-hidden', 'true');
        host.appendChild(cap);
      }
      const seed = (idx + 1) * 4099 + weatherStage * 131 + shakeGeneration * 937;
      const rnd = createRng(seed);
      host.style.setProperty('--local-snow-mul', (0.65 + rnd() * 0.45).toFixed(2));
      cap.innerHTML = buildTopSnowSVG(seed);
    });

    // 2. Обновляем сугробы внизу экрана
    const driftsEl = document.getElementById('snowdrifts');
    if (driftsEl) {
      driftsEl.innerHTML = buildBottomDriftsSVG(weatherStage * 577 + shakeGeneration * 2027);
    }

    // 3. Обновляем индивидуальный снег на всех 14 плитках календаря
    tileSnowProfiles = [];
    const tiles = document.querySelectorAll('.bento-tile');
    tiles.forEach((tile) => {
      const id = Number(tile.dataset.dayId) || 1;
      const tone = tile.dataset.tone || 'black';
      const baseSeed = id * 1777 + weatherStage * 251 + shakeGeneration * 6151;
      const rnd = createRng(baseSeed);

      const capEl = tile.querySelector('.bento-tile__snowcap');
      const cornerEl = tile.querySelector('.bento-tile__snowcorner');
      const flecksEl = tile.querySelector('.bento-tile__flecks');

      if (capEl) capEl.innerHTML = buildTopSnowSVG(baseSeed + 11);
      if (cornerEl) cornerEl.innerHTML = buildCornerDriftSVG(baseSeed + 29);
      if (flecksEl) flecksEl.innerHTML = buildSurfaceFlecksSVG(baseSeed + 47, tone);

      const capMul = 0.72 + rnd() * 0.56;
      const cornerMul = 0.55 + rnd() * 0.75;
      const delay = rnd() * 0.24; // одни блоки заметает чуть раньше, другие чуть позже!
      const speedCurve = 0.75 + rnd() * 0.55;

      tile.style.setProperty('--cap-mul', capMul.toFixed(2));
      tile.style.setProperty('--corner-mul', cornerMul.toFixed(2));

      tileSnowProfiles.push({ tile, delay, speedCurve });
    });

    syncSnowAccumulationCSS();
  }

  function syncSnowAccumulationCSS() {
    const maxSnow = getDayMaxSnow(weatherStage);
    const globalLevel = accumProgress * maxSnow;
    const root = document.documentElement;

    root.style.setProperty('--snow-acc', globalLevel.toFixed(3));

    // Сугробы внизу растут вместе с накоплением снега
    const maxDriftPx = Math.round(14 + ((weatherStage - 1) / Math.max(1, TOTAL_DAYS - 1)) * 64);
    const currentDriftPx = Math.round(maxDriftPx * Math.pow(accumProgress, 0.88));
    root.style.setProperty('--drift-height', `${currentDriftPx}px`);

    // Каждый блок набирает снег со своей задержкой и скоростью
    for (const prof of tileSnowProfiles) {
      const localP = Math.max(0, Math.min(1, (accumProgress - prof.delay) / (1 - prof.delay)));
      const curved = Math.pow(localP, prof.speedCurve) * maxSnow;
      prof.tile.style.setProperty('--tile-snow', curved.toFixed(3));
    }

    // Когда снег полностью насыпался — аккуратно показываем подсказку потрясти телефон (только 1 раз за сессию)
    if (accumProgress >= 1 && !whisperShownThisSession) {
      whisperShownThisSession = true;
      setShakeWhisperVisible(true);
      haptic('light');
    }

    const testLbl = document.getElementById('weather-test-label');
    if (testLbl) {
      const dur = getFillDurationSec(weatherStage);
      const pct = Math.round(accumProgress * 100);
      testLbl.textContent = `Д${weatherStage}/${TOTAL_DAYS} · ${dur}с (${pct}%)`;
    }
  }

  // Стряхивание всего снега с разлётом снежных комьев!
  function shakeOffSnow() {
    haptic('heavy');

    const shell = document.getElementById('app-shell');
    if (shell) {
      shell.classList.remove('is-shaking-snow');
      void shell.offsetWidth;
      shell.classList.add('is-shaking-snow');
    }

    // Спавним разлетающиеся хлопья снега прямо с координат всех блоков и кнопок
    const currentVisualSnow = accumProgress * getDayMaxSnow(weatherStage);
    if (currentVisualSnow > 0.03) {
      const targets = document.querySelectorAll('.bento-tile, [data-snow-host]');
      targets.forEach((el) => {
        const r = el.getBoundingClientRect();
        const drops = Math.min(10, Math.max(2, Math.round(currentVisualSnow * 6)));
        for (let i = 0; i < drops; i++) {
          shakeBursts.push({
            x: r.left + Math.random() * r.width,
            y: r.top + Math.random() * Math.min(18, r.height * 0.35),
            vx: (Math.random() - 0.5) * 4.4,
            vy: -1.4 + Math.random() * 2.6,
            r: 1.5 + Math.random() * 2.8,
            life: 1
          });
        }
      });
    }

    // Сбрасываем накопленный снег в 0, прячем подсказку и генерируем НОВУЮ форму для следующего наметания
    accumProgress = 0;
    setShakeWhisperVisible(false);
    shakeGeneration += 1;
    rebuildProceduralSnowDOM();
  }

  function applyWeatherStage(stage, { resetAccum = false } = {}) {
    weatherStage = Math.min(TOTAL_DAYS, Math.max(1, Number(stage) || 1));
    const frost =
      weatherStage <= 2 ? 0 : Math.min(1, (weatherStage - 2) / Math.max(1, TOTAL_DAYS - 2));
    document.documentElement.style.setProperty('--frost-opacity', frost.toFixed(3));

    const slider = document.getElementById('weather-slider');
    if (slider) {
      slider.max = String(TOTAL_DAYS);
      if (document.activeElement !== slider) {
        slider.value = String(weatherStage);
      }
    }

    if (resetAccum) {
      accumProgress = 0;
      setShakeWhisperVisible(false);
    }

    rebuildProceduralSnowDOM();
    updateLoreDialogWeatherUI();
    DailyMusic.setStage(weatherStage);
  }

  function updateLoreDialogWeatherUI() {
    const badge = document.getElementById('lore-stage-badge');
    const nameEl = document.getElementById('lore-stage-name');
    const meter = document.getElementById('lore-weather-meter');
    const fullDesc = WEATHER_TITLES[weatherStage - 1] || `День ${weatherStage}`;
    const parts = fullDesc.split(' · ');

    if (badge) badge.textContent = `ДЕНЬ ${weatherStage} / ${TOTAL_DAYS}`;
    if (nameEl) nameEl.textContent = `${parts[1] || fullDesc} (${getFillDurationSec(weatherStage)}с)`;

    if (meter) {
      meter.innerHTML = Array.from({ length: TOTAL_DAYS }, (_, i) => {
        const cls =
          i + 1 === weatherStage
            ? 'weather-meter__bar is-current'
            : i + 1 < weatherStage
              ? 'weather-meter__bar is-filled'
              : 'weather-meter__bar';
        return `<span class="${cls}"></span>`;
      }).join('');
    }
  }

  // Холст снега + живое накопление (+2 сек на каждый день) + физика разлёта при стряхивании
  function initSnowCanvas() {
    const canvas = document.getElementById('snow-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let w = 0;
    let h = 0;
    function resize() {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    const MAX_FLAKES = reducedMotion ? 90 : 920;
    // Каждая снежинка летит строго в ОДНОМ постоянном направлении (без метаний вправо/вниз),
    // а к 14-му дню количество и скорость вырастают в плотную настоящую метель!
    const flakes = Array.from({ length: MAX_FLAKES }, (_, i) => {
      const depth = 0.25 + Math.random() * 0.75;
      const angleOffset = (Math.random() - 0.5) * 0.08;
      const rawDx = 0.26 + angleOffset; // единый естественный наклон снегопада
      const rawDy = 1.0;
      const len = Math.hypot(rawDx, rawDy);
      return {
        x: Math.random() * (w || 400),
        y: Math.random() * (h || 700),
        depth,
        dirX: rawDx / len,
        dirY: rawDy / len,
        speedMul: 0.45 + depth * 0.85,
        r: (0.75 + Math.random() * 1.85) * (0.48 + depth * 0.68),
        alpha: (0.2 + Math.random() * 0.48) * (0.45 + depth * 0.55),
        vis: i < 45 ? 1 : 0
      };
    });

    const FW_COLORS = ['#ffffff', '#f2f2f4', '#d4263e', '#9e192b', '#f4a4b2', '#cfd2dc'];
    let fwCooldown = 0;

    spawnMergedFirework = (cx, cy) => {
      const originX = typeof cx === 'number' ? cx : w * (0.12 + Math.random() * 0.76);
      const originY = typeof cy === 'number' ? cy : h * (0.10 + Math.random() * 0.58);
      const color = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)];
      const count = 30 + Math.floor(Math.random() * 15);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = 1.6 + Math.random() * 3.8;
        mergedFwSparks.push({
          x: originX,
          y: originY,
          px: originX,
          py: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          r: 1.2 + Math.random() * 1.4,
          life: 1,
          decay: 0.75 + Math.random() * 0.45,
          color
        });
      }
    };

    let smoothT = (weatherStage - 1) / Math.max(1, TOTAL_DAYS - 1);
    let lastTime = performance.now();
    let cssSyncAcc = 0;

    function draw(now = performance.now()) {
      const dt = Math.min(0.05, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const step60 = dt * 60;

      ctx.clearRect(0, 0, w, h);

      if (accumProgress < 1) {
        const fillDuration = getFillDurationSec(weatherStage);
        accumProgress = Math.min(1, accumProgress + dt / fillDuration);
        cssSyncAcc += dt;
        if (cssSyncAcc >= 0.04 || accumProgress >= 1) {
          cssSyncAcc = 0;
          syncSnowAccumulationCSS();
        }
      }

      const targetT = (weatherStage - 1) / Math.max(1, TOTAL_DAYS - 1);
      smoothT += (targetT - smoothT) * (1 - Math.exp(-dt * 1.25));

      // С каждым днём снега заметно больше: от ~45 снежинок в День 1 до 920 в плотную метель Дня 14!
      const activeCount = Math.round(45 + Math.pow(smoothT, 1.15) * (MAX_FLAKES - 45));
      const baseSpeed = 0.75 + Math.pow(smoothT, 1.1) * 3.15;
      const fadeStep = dt * 0.95;

      for (let i = 0; i < MAX_FLAKES; i++) {
        const f = flakes[i];

        if (i < activeCount) {
          if (f.vis < 1) f.vis = Math.min(1, f.vis + fadeStep);
        } else if (f.vis > 0) {
          f.vis = Math.max(0, f.vis - fadeStep);
        }
        if (f.vis <= 0.005) continue;

        if (!reducedMotion) {
          const spd = baseSpeed * f.speedMul * step60;
          f.x += f.dirX * spd;
          f.y += f.dirY * spd;

          if (f.y > h + 12) {
            f.y = -10;
            f.x = Math.random() * (w + 100) - 80;
          }
          if (f.x > w + 14) {
            f.x = -10;
          }
        }

        const finalAlpha = Math.min(0.9, (f.alpha + smoothT * 0.16) * f.vis);
        ctx.fillStyle = `rgba(242, 243, 248, ${finalAlpha})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Отрисовка осыпающихся хлопьев снега после нажатия «Стряхнуть снег»
      for (let i = shakeBursts.length - 1; i >= 0; i--) {
        const b = shakeBursts[i];
        b.vy += 0.18 * step60;
        b.x += b.vx * step60;
        b.y += b.vy * step60;
        b.life -= dt * 1.35;
        if (b.life <= 0 || b.y > h + 20) {
          shakeBursts.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(244, 245, 250, ${Math.min(0.92, b.life)})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Праздничные салюты поверх экрана, когда открыто фото целиком
      if (isMergedView && !reducedMotion) {
        fwCooldown -= dt;
        if (fwCooldown <= 0) {
          spawnMergedFirework();
          if (Math.random() < 0.35) {
            spawnMergedFirework();
          }
          fwCooldown = 0.75 + Math.random() * 0.65;
        }
      } else {
        fwCooldown = 0;
      }

      if (mergedFwSparks.length > 0) {
        const drag = Math.pow(0.975, step60);
        for (let i = mergedFwSparks.length - 1; i >= 0; i--) {
          const s = mergedFwSparks[i];
          s.px = s.x;
          s.py = s.y;
          s.vx *= drag;
          s.vy = s.vy * drag + 0.045 * step60;
          s.x += s.vx * step60;
          s.y += s.vy * step60;
          s.life -= dt * s.decay;
          if (s.life <= 0) {
            mergedFwSparks.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = Math.max(0, Math.min(1, s.life));
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.r * 1.2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.px, s.py);
          ctx.lineTo(s.x, s.y);
          ctx.stroke();

          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (!reducedMotion) requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  // ==========================================================================
  // Состояние открытых дней и пазла
  // ==========================================================================
  const validDayIds = new Set(CONFIG.days.map((d) => d.id));
  let openedIds = new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      JSON.parse(raw).forEach((id) => {
        const num = Number(id);
        if (validDayIds.has(num)) openedIds.add(num);
      });
    }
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

  function isDayUnlocked(day) {
    if (bypassDateLocks) return true;
    return getLocalISODate() >= day.unlockDate;
  }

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

  // ==========================================================================
  // Модальные окна <dialog>
  // ==========================================================================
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
    if (!el?.open) return;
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

  function setupDialogDismiss(dlg, onAfterClose) {
    if (!dlg) return;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      dlg.addEventListener('click', (event) => {
        if (event.target !== dlg) return;
        const rect = dlg.getBoundingClientRect();
        const inside =
          rect.top <= event.clientY &&
          event.clientY <= rect.top + rect.height &&
          rect.left <= event.clientX &&
          event.clientX <= rect.left + rect.width;
        if (!inside) closeTopLayer(dlg);
      });
    }

    dlg.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeTopLayer(dlg);
    });

    dlg.addEventListener('close', () => {
      dlg.returnValue = '';
      onAfterClose?.();
      if (!dialog?.open && !loreDialog?.open) {
        tg?.BackButton?.hide?.();
      }
    });
  }

  setupDialogDismiss(dialog, () => {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }
    DailyMusic.exitCard();
  });

  setupDialogDismiss(loreDialog);

  document.getElementById('dialog-close-btn')?.addEventListener('click', () => closeTopLayer(dialog));
  document.getElementById('lore-close-btn')?.addEventListener('click', () => closeTopLayer(loreDialog));
  document.getElementById('lore-ok-btn')?.addEventListener('click', () => {
    haptic('light');
    closeTopLayer(loreDialog);
  });

  document.getElementById('hero-title-btn')?.addEventListener('click', () => {
    haptic('medium');
    updateLoreDialogWeatherUI();
    loreDialog?.showModal();
    tg?.BackButton?.show?.();
  });

  function hydrateHero() {
    document.getElementById('hero-edition').textContent = CONFIG.hero.edition;
    document.getElementById('hero-title').textContent = CONFIG.hero.title;
    document.getElementById('hero-subtitle').textContent = CONFIG.hero.subtitle;
    document.getElementById('lore-dialog-title').textContent = CONFIG.hero.title;
    document.getElementById('lore-dialog-text').textContent =
      CONFIG.hero.lorePopupText || '';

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
      label.textContent = `Тест: все ${TOTAL_DAYS} дней`;
      btn.textContent = 'Замки';
    } else {
      label.textContent = 'По датам (замки вкл)';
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
      el.textContent = `старт ${CONFIG.days[0]?.shortDate || '29.12'} через ${hrs}:${mins}:${secs}`;
      return;
    }

    const nextDay = CONFIG.days.find((d) => d.unlockDate > todayISO);
    if (!nextDay) {
      el.textContent = `все ${TOTAL_DAYS} дней доступны`;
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
        <div class="bento-tile__snowcap" aria-hidden="true"></div>
        <div class="bento-tile__inner">
          <div class="bento-tile__photo" style="background-image:url('${CONFIG.puzzlePhoto || 'media/richard-main.jpg'}')"></div>
          <span class="bento-tile__opened-num">${day.numLabel}</span>
          <div class="bento-tile__cover">
            <span class="bento-tile__num">${day.numLabel}</span>
            ${artSVG ? `<div class="bento-tile__art" aria-hidden="true">${artSVG}</div>` : ''}
          </div>
          <div class="bento-tile__flecks" aria-hidden="true"></div>
          <div class="bento-tile__snowcorner" aria-hidden="true"></div>
        </div>
      `;

      tile.addEventListener('click', () => handleTileClick(day, tile));
      grid.appendChild(tile);
    }

    rebuildProceduralSnowDOM();
    requestAnimationFrame(syncPuzzleSlices);
  }

  function handleTileClick(day, tileEl) {
    if (!isDayUnlocked(day)) {
      haptic('error');
      tileEl.classList.remove('is-shaking');
      void tileEl.offsetWidth;
      tileEl.classList.add('is-shaking');
      const msg =
        typeof day.lockedMessage === 'string'
          ? day.lockedMessage
          : (CONFIG.lockedMessages[day.id % CONFIG.lockedMessages.length] || 'Откроется {date}.').replace('{date}', day.dateLabel);
      if (msg) showToast(msg);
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
    'quiz-video'(day, container) {
      const p = day.payload;
      const keepCardMusic = Boolean(p.muteVideoKeepMusic);
      let revealTimer = null;

      container.innerHTML = `
        <div class="card-box">
          <h2 class="quiz-question">${p.question}</h2>
          <div class="quiz-options">
            ${p.options
              .map(
                (opt, i) =>
                  `<button type="button" class="quiz-opt" data-idx="${i}">${i + 1}) ${opt.text}</button>`
              )
              .join('')}
          </div>
        </div>
        <div id="qv-reply" class="after-video-msg" hidden></div>
        <div id="qv-video-wrap" class="cinema-frame" style="margin-top:12px;margin-bottom:0" hidden>
          <video
            id="qv-video"
            class="cinema-video"
            src="${encodeURI(p.videoSrc)}"
            ${keepCardMusic ? 'muted loop playsinline controls preload="auto"' : 'controls playsinline preload="metadata"'}
          ></video>
        </div>
      `;

      const replyBox = container.querySelector('#qv-reply');
      const videoWrap = container.querySelector('#qv-video-wrap');
      const video = container.querySelector('#qv-video');

      if (video && keepCardMusic) {
        video.muted = true;
        video.defaultMuted = true;
        video.addEventListener('volumechange', () => {
          if (!video.muted) video.muted = true;
        });
      } else {
        video?.addEventListener('play', () => DailyMusic.setVideoPlaying(true));
        video?.addEventListener('pause', () => DailyMusic.setVideoPlaying(false));
        video?.addEventListener('ended', () => DailyMusic.setVideoPlaying(false));
      }

      container.querySelectorAll('.quiz-opt').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosen = p.options[Number(btn.dataset.idx)];
          markDayOpened(day.id);
          haptic(chosen.isCorrect ? 'success' : 'warning');

          container.querySelectorAll('.quiz-opt').forEach((b) => {
            b.disabled = true;
            b.style.opacity = b === btn ? '1' : '0.45';
          });
          btn.style.borderColor = chosen.isCorrect ? '#f2f2f4' : '#8f1829';

          if (replyBox) {
            replyBox.textContent = chosen.reply;
            replyBox.hidden = false;
            replyBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }

          clearTimeout(revealTimer);
          revealTimer = setTimeout(() => {
            if (videoWrap) {
              videoWrap.hidden = false;
              videoWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              if (p.autoPlayVideo && video) {
                video.play().catch(() => {});
              }
            }
          }, 650);
        });
      });

      return () => {
        clearTimeout(revealTimer);
        if (video && !video.paused) {
          video.pause();
        }
        if (!keepCardMusic) {
          DailyMusic.setVideoPlaying(false);
        }
      };
    },

    'video-sequence'(day, container) {
      markDayOpened(day.id);
      const p = day.payload;
      let timer1 = null;
      let timer2 = null;

      container.innerHTML = `
        <div id="seq-intro" class="card-box seq-reveal">
          <p>${p.introText}</p>
        </div>
        <div id="seq-v1-wrap" class="cinema-frame seq-reveal" style="margin-top:12px;margin-bottom:0" hidden>
          <video
            id="seq-v1"
            class="cinema-video"
            src="${encodeURI(p.introVideoSrc)}"
            controls
            playsinline
            preload="auto"
          ></video>
        </div>
        <div id="seq-mid" class="card-box seq-reveal" style="margin-top:12px" hidden>
          <p>${p.middleText}</p>
        </div>
        <div id="seq-circle-stage" class="video-circle-stage seq-reveal" hidden>
          <div id="seq-circle-wrap" class="video-circle-wrap" role="button" tabindex="0" aria-label="Воспроизвести кружочек">
            <video
              id="seq-v2"
              class="video-circle"
              src="${encodeURI(p.circleVideoSrc)}"
              playsinline
              preload="auto"
            ></video>
            <div class="video-circle__overlay" aria-hidden="true">
              <div class="video-circle__play-badge">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                  <polygon points="8,5 19,12 8,19"/>
                </svg>
              </div>
            </div>
          </div>
        </div>
        <div id="seq-outro" class="after-video-msg" hidden>${p.outroText}</div>
      `;

      const v1Wrap = container.querySelector('#seq-v1-wrap');
      const v1 = container.querySelector('#seq-v1');
      const midBox = container.querySelector('#seq-mid');
      const circleStage = container.querySelector('#seq-circle-stage');
      const circleWrap = container.querySelector('#seq-circle-wrap');
      const v2 = container.querySelector('#seq-v2');
      const outroBox = container.querySelector('#seq-outro');

      timer1 = setTimeout(() => {
        if (v1Wrap) {
          v1Wrap.hidden = false;
          v1Wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          v1?.play().catch(() => {});
        }
      }, 650);

      v1?.addEventListener('play', () => DailyMusic.setVideoPlaying(true));
      v1?.addEventListener('pause', () => DailyMusic.setVideoPlaying(false));
      v1?.addEventListener('ended', () => {
        DailyMusic.setVideoPlaying(false);
        if (v1Wrap) v1Wrap.hidden = true;
        haptic('light');
        if (midBox) {
          midBox.hidden = false;
          midBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        clearTimeout(timer2);
        timer2 = setTimeout(() => {
          if (circleStage) {
            circleStage.hidden = false;
            circleStage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            v2?.play().catch(() => {});
          }
        }, 850);
      });

      const toggleCircle = () => {
        if (!v2) return;
        if (v2.paused) v2.play().catch(() => {});
        else v2.pause();
      };
      circleWrap?.addEventListener('click', toggleCircle);
      circleWrap?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleCircle();
        }
      });

      v2?.addEventListener('play', () => {
        circleWrap?.classList.add('is-playing');
        DailyMusic.setVideoPlaying(true);
      });
      v2?.addEventListener('pause', () => {
        circleWrap?.classList.remove('is-playing');
        DailyMusic.setVideoPlaying(false);
      });
      v2?.addEventListener('ended', () => {
        circleWrap?.classList.remove('is-playing');
        DailyMusic.setVideoPlaying(false);
        haptic('success');
        if (outroBox) {
          outroBox.hidden = false;
          outroBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        if (v1 && !v1.paused) v1.pause();
        if (v2 && !v2.paused) v2.pause();
        DailyMusic.setVideoPlaying(false);
      };
    },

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

    'cheap-slideshow'(day, container) {
      const p = day.payload;
      const slides = p.slides || [];
      let idx = 0;
      let running = true;
      let scratchRevealed = false;
      let autoTimer = null;
      let step1Timer = null;

      container.innerHTML = `
        <div class="card-box seq-reveal">
          <p>${p.caption}</p>
        </div>
        <div id="cheap-step1-wrap" style="margin-top:12px" hidden>
          <button type="button" id="cheap-step1-btn" class="btn-primary seq-reveal">${p.firstBtn || 'давай уже новый год'}</button>
        </div>
        <div id="cheap-step2-wrap" style="margin-top:12px" hidden>
          <button type="button" id="cheap-step2-btn" class="btn-primary seq-reveal">${p.secondBtn || 'точно??'}</button>
        </div>
        <div id="cheap-slideshow-wrap" hidden>
          <div class="cheap-stage seq-reveal" id="cheap-stage">
            <img id="cheap-img" class="cheap-slide-img" alt="">
            <div id="cheap-flash" class="cheap-flash"></div>
            <canvas id="cheap-canvas" class="cheap-fx-canvas"></canvas>
            <canvas id="cheap-scratch-canvas" class="scratch-canvas cheap-scratch-canvas" tabindex="0" aria-label="Потри квадратик, чтобы открыть фото"></canvas>
          </div>
          ${p.afterScratchText ? `<div id="cheap-after-scratch" class="after-video-msg" style="margin-top:10px" hidden>${p.afterScratchText}</div>` : ''}
          <div id="cheap-controls" class="cheap-controls" hidden>
            <button type="button" id="cheap-next" class="btn-primary">Дальше</button>
          </div>
        </div>
      `;

      const step1Wrap = container.querySelector('#cheap-step1-wrap');
      const step1Btn = container.querySelector('#cheap-step1-btn');
      const step2Wrap = container.querySelector('#cheap-step2-wrap');
      const step2Btn = container.querySelector('#cheap-step2-btn');
      const slideshowWrap = container.querySelector('#cheap-slideshow-wrap');
      const stage = container.querySelector('#cheap-stage');
      const img = container.querySelector('#cheap-img');
      const flash = container.querySelector('#cheap-flash');
      const canvas = container.querySelector('#cheap-canvas');
      const scratchCanvas = container.querySelector('#cheap-scratch-canvas');
      const afterScratchEl = container.querySelector('#cheap-after-scratch');
      const controls = container.querySelector('#cheap-controls');
      const nextBtn = container.querySelector('#cheap-next');

      let cw = 296;
      let ch = 296;
      let ctx = null;
      const particles = [];
      const rings = [];
      const emojis = [];

      const FIRE_PALETTE = ['#fff7a1', '#ffae00', '#ff4500', '#d4263e', '#ffffff'];
      const RAINBOW_PALETTE = ['#ff2e63', '#08d9d6', '#fff200', '#7bff00', '#ff6b00', '#ffffff'];
      const MEME_EMOJIS = ['💥', '🔥', '⚡', '✨', '🎆', '🧨'];
      const FX_CLASSES = ['fx-spin-zoom', 'fx-slam-bounce', 'fx-barrel-3d', 'fx-quake-zoom'];

      function measureCanvas() {
        if (!stage || !canvas) return;
        const r = stage.getBoundingClientRect();
        cw = canvas.width = Math.max(240, Math.floor(r.width));
        ch = canvas.height = Math.max(240, Math.floor(r.height));
        ctx = canvas.getContext('2d');
      }

      function triggerExplosion(slideIdx) {
        if (!running) return;
        haptic('medium');

        if (stage) {
          stage.classList.remove('is-boom');
          void stage.offsetWidth;
          stage.classList.add('is-boom');
        }
        if (flash) {
          flash.classList.remove('is-flashing');
          void flash.offsetWidth;
          flash.classList.add('is-flashing');
        }

        const ox = cw * (0.3 + Math.random() * 0.4);
        const oy = ch * (0.3 + Math.random() * 0.4);

        rings.push({ x: ox, y: oy, r: 8, maxR: Math.max(cw, ch) * 0.65, life: 1, color: '#ffae00' });
        if (slideIdx % 2 === 1) {
          rings.push({ x: cw - ox, y: ch - oy, r: 5, maxR: Math.max(cw, ch) * 0.48, life: 0.9, color: '#fff7a1' });
        }

        const palette = slideIdx % 4 === 2 ? RAINBOW_PALETTE : FIRE_PALETTE;
        const pCount = 40 + Math.floor(Math.random() * 16);
        for (let i = 0; i < pCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 0.65 + Math.random() * 2.05;
          particles.push({
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.3,
            r: 2.2 + Math.random() * 4.2,
            life: 1,
            decay: 0.006 + Math.random() * 0.0065,
            color: palette[Math.floor(Math.random() * palette.length)]
          });
        }

        const eCount = 6 + Math.floor(Math.random() * 5);
        for (let i = 0; i < eCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 0.55 + Math.random() * 1.4;
          emojis.push({
            char: MEME_EMOJIS[Math.floor(Math.random() * MEME_EMOJIS.length)],
            x: ox,
            y: oy,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.4,
            rot: (Math.random() - 0.5) * 0.6,
            vrot: (Math.random() - 0.5) * 0.045,
            size: 18 + Math.floor(Math.random() * 16),
            life: 1
          });
        }
      }

      function showSlide(targetIdx, withBoom = true) {
        if (!slides.length) return;
        idx = ((targetIdx % slides.length) + slides.length) % slides.length;
        const slide = slides[idx];

        if (img) {
          FX_CLASSES.forEach((cls) => img.classList.remove(cls));
          img.src = encodeURI(slide.src);
          if (withBoom) {
            void img.offsetWidth;
            img.classList.add(slide.fx || FX_CLASSES[idx % FX_CLASSES.length]);
          }
        }
        if (withBoom) triggerExplosion(idx);
      }

      function resetAutoTimer() {
        clearInterval(autoTimer);
        autoTimer = setInterval(() => {
          if (running && scratchRevealed) showSlide(idx + 1, true);
        }, 5000);
      }

      function loop() {
        if (!running || !ctx) return;
        ctx.clearRect(0, 0, cw, ch);

        for (let i = rings.length - 1; i >= 0; i--) {
          const rg = rings[i];
          rg.r += (rg.maxR - rg.r) * 0.042 + 1.0;
          rg.life -= 0.013;
          if (rg.life <= 0) {
            rings.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = rg.life * 0.8;
          ctx.strokeStyle = rg.color;
          ctx.lineWidth = Math.max(1, 6 * rg.life);
          ctx.beginPath();
          ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
          ctx.stroke();
        }

        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.x += pt.vx;
          pt.y += pt.vy;
          pt.vy += 0.03;
          pt.vx *= 0.992;
          pt.life -= pt.decay;
          if (pt.life <= 0) {
            particles.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = Math.max(0, pt.life);
          ctx.fillStyle = pt.color;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, pt.r * (0.4 + pt.life * 0.6), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = emojis.length - 1; i >= 0; i--) {
          const em = emojis[i];
          em.x += em.vx;
          em.y += em.vy;
          em.vy += 0.022;
          em.rot += em.vrot;
          em.life -= 0.008;
          if (em.life <= 0) {
            emojis.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.globalAlpha = Math.max(0, em.life);
          ctx.translate(em.x, em.y);
          ctx.rotate(em.rot);
          ctx.font = `${em.size}px serif`;
          ctx.fillText(em.char, 0, 0);
          ctx.restore();
        }

        ctx.globalAlpha = 1;
        requestAnimationFrame(loop);
      }

      function completeScratch() {
        if (scratchRevealed) return;
        scratchRevealed = true;
        markDayOpened(day.id);
        haptic('success');
        scratchCanvas?.classList.add('is-cleared');
        if (afterScratchEl) {
          afterScratchEl.hidden = false;
        }
        if (controls) {
          controls.hidden = false;
          controls.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } else if (afterScratchEl) {
          afterScratchEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        triggerExplosion(0);
        resetAutoTimer();
      }

      function initScratchSquare() {
        if (!stage || !scratchCanvas) return;
        const rect = stage.getBoundingClientRect();
        const w = Math.max(240, Math.floor(rect.width));
        const h = Math.max(240, Math.floor(rect.height));
        scratchCanvas.width = w;
        scratchCanvas.height = h;

        const sctx = scratchCanvas.getContext('2d');
        const grad = sctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#17171b');
        grad.addColorStop(0.5, '#2b2b33');
        grad.addColorStop(1, '#131317');
        sctx.fillStyle = grad;
        sctx.fillRect(0, 0, w, h);

        sctx.strokeStyle = 'rgba(143, 24, 41, 0.72)';
        sctx.lineWidth = 2;
        sctx.strokeRect(12, 12, w - 24, h - 24);

        sctx.fillStyle = '#f2f2f4';
        sctx.font = '500 13px "JetBrains Mono", monospace';
        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.fillText('ПОТРИ КВАДРАТИК', w / 2, h / 2);

        let drawing = false;
        let moves = 0;
        let lastX = null;
        let lastY = null;

        function checkClearedRatio() {
          if (scratchRevealed) return;
          const data = sctx.getImageData(0, 0, w, h).data;
          let clear = 0;
          const total = data.length / 16;
          for (let i = 3; i < data.length; i += 16) {
            if (data[i] < 128) clear++;
          }
          if (clear / total >= 0.35) {
            completeScratch();
          }
        }

        function scratchAt(e) {
          if (!drawing || scratchRevealed) return;
          const r = scratchCanvas.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * w;
          const y = ((e.clientY - r.top) / r.height) * h;

          sctx.globalCompositeOperation = 'destination-out';
          sctx.lineCap = 'round';
          sctx.lineJoin = 'round';
          sctx.lineWidth = 46;

          if (lastX === null || lastY === null) {
            sctx.beginPath();
            sctx.arc(x, y, 23, 0, Math.PI * 2);
            sctx.fill();
          } else {
            sctx.beginPath();
            sctx.moveTo(lastX, lastY);
            sctx.lineTo(x, y);
            sctx.stroke();
          }

          lastX = x;
          lastY = y;
          moves += 1;

          if (moves % 8 === 0) {
            haptic('light');
            checkClearedRatio();
          }
        }

        scratchCanvas.addEventListener('pointerdown', (e) => {
          if (scratchRevealed) return;
          drawing = true;
          lastX = null;
          lastY = null;
          scratchCanvas.setPointerCapture?.(e.pointerId);
          scratchAt(e);
        });
        scratchCanvas.addEventListener('pointermove', scratchAt);
        scratchCanvas.addEventListener('pointerup', () => {
          if (!drawing) return;
          drawing = false;
          lastX = null;
          lastY = null;
          checkClearedRatio();
        });
        scratchCanvas.addEventListener('pointercancel', () => {
          drawing = false;
          lastX = null;
          lastY = null;
        });
        scratchCanvas.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            completeScratch();
          }
        });
      }

      step1Timer = setTimeout(() => {
        if (running && step1Wrap) {
          step1Wrap.hidden = false;
          step1Wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }, 420);

      step1Btn?.addEventListener('click', () => {
        haptic('light');
        if (step1Wrap) step1Wrap.hidden = true;
        if (step2Wrap) {
          step2Wrap.hidden = false;
          step2Wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      step2Btn?.addEventListener('click', () => {
        haptic('medium');
        if (step2Wrap) step2Wrap.hidden = true;
        if (slideshowWrap) {
          slideshowWrap.hidden = false;
          slideshowWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        requestAnimationFrame(() => {
          if (!running) return;
          measureCanvas();
          showSlide(0, false);
          initScratchSquare();
          loop();
        });
      });

      nextBtn?.addEventListener('click', () => {
        if (!scratchRevealed) return;
        showSlide(idx + 1, true);
        resetAutoTimer();
      });

      stage?.addEventListener('click', () => {
        if (!scratchRevealed) return;
        showSlide(idx + 1, true);
        resetAutoTimer();
      });

      return () => {
        running = false;
        clearTimeout(step1Timer);
        clearInterval(autoTimer);
      };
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
          ${p.signature ? `<div class="signature">${p.signature}</div>` : ''}
        </div>
      `;

      let running = true;
      let autoTimer = null;
      let extraTimer = null;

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

        function burst(x, y, withHaptic = false) {
          if (withHaptic) haptic('light');
          const color = palette[Math.floor(Math.random() * palette.length)];
          const count = 28 + Math.floor(Math.random() * 15);
          for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + Math.random() * 0.2;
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

        function fireRandomBurst() {
          if (!running) return;
          burst(w * (0.16 + Math.random() * 0.68), h * (0.18 + Math.random() * 0.44), false);
          if (Math.random() < 0.35) {
            extraTimer = setTimeout(() => {
              if (running) {
                burst(w * (0.16 + Math.random() * 0.68), h * (0.18 + Math.random() * 0.44), false);
              }
            }, 220);
          }
        }

        burst(w * 0.32, h * 0.42, false);
        extraTimer = setTimeout(() => {
          if (running) burst(w * 0.68, h * 0.36, false);
        }, 280);

        autoTimer = setInterval(fireRandomBurst, 820);

        canvas.addEventListener('pointerdown', (e) => {
          const r = canvas.getBoundingClientRect();
          burst(((e.clientX - r.left) / r.width) * w, ((e.clientY - r.top) / r.height) * h, true);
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
        clearInterval(autoTimer);
        clearTimeout(extraTimer);
      };
    },

    'ny-tarot-concert'(day, container) {
      const p = day.payload;
      const flipped = new Set();

      container.innerHTML = `
        <p style="margin:0 0 10px;font-size:13px;color:var(--grey)">${p.intro}</p>
        <div class="tarot-grid tarot-grid--stacked">
          ${p.cards
            .map(
              (c, idx) => `
            <button type="button" class="tarot-card" data-idx="${idx}">
              <div class="tarot-card__inner">
                <div class="tarot-card__face tarot-card__back">
                  <span class="tarot-card__num">#${c.numeral}</span>
                  <span style="color:var(--burgundy-bright)">${PAW_SVG}</span>
                  <span style="font-size:12px;color:var(--grey)">нажми, чтобы перевернуть</span>
                </div>
                <div class="tarot-card__face tarot-card__front">
                  <span class="tarot-card__num">#${c.numeral}</span>
                  <span class="tarot-card__name">${c.cardText}</span>
                </div>
              </div>
            </button>
          `
            )
            .join('')}
        </div>
        <div class="card-box" id="ny-reading" style="margin-top:12px">
          <p style="color:var(--grey);font-size:13px">Нажми на любую карточку выше...</p>
        </div>
        <div id="ny-read-btn-wrap" style="margin-top:12px" hidden>
          <button type="button" id="ny-read-btn" class="btn-primary seq-reveal">${p.readPromptBtn}</button>
        </div>
        <div id="ny-concert-wrap" style="margin-top:12px" hidden>
          <div class="card-box seq-reveal">
            <p>${p.concertIntroText}</p>
          </div>
          <div id="ny-video-wrap" class="cinema-frame seq-reveal" style="margin-top:12px;margin-bottom:0">
            <video
              id="ny-video"
              class="cinema-video"
              src="${encodeURI(p.concertVideoSrc)}"
              controls
              playsinline
              preload="auto"
            ></video>
          </div>
        </div>
        <div id="ny-congrats-wrap" style="margin-top:12px" hidden>
          <div class="after-video-msg">${p.congratsText}</div>
          <div id="ny-thanks-wrap" style="margin-top:12px">
            <button type="button" id="ny-thanks-btn" class="btn-primary">${p.thanksBtn}</button>
          </div>
        </div>
        <div id="ny-final-wrap" style="margin-top:12px" hidden>
          <div class="card-box seq-reveal">
            <p>${p.finalText}</p>
          </div>
          <a id="ny-tg-link" href="${p.tgUrl}" target="_blank" rel="noopener" class="btn-primary tg-link-btn">${p.tgBtnLabel}</a>
        </div>
      `;

      const reading = container.querySelector('#ny-reading');
      const readBtnWrap = container.querySelector('#ny-read-btn-wrap');
      const readBtn = container.querySelector('#ny-read-btn');
      const concertWrap = container.querySelector('#ny-concert-wrap');
      const videoWrap = container.querySelector('#ny-video-wrap');
      const video = container.querySelector('#ny-video');
      const congratsWrap = container.querySelector('#ny-congrats-wrap');
      const thanksWrap = container.querySelector('#ny-thanks-wrap');
      const thanksBtn = container.querySelector('#ny-thanks-btn');
      const finalWrap = container.querySelector('#ny-final-wrap');
      const tgLink = container.querySelector('#ny-tg-link');

      const cards = container.querySelectorAll('.tarot-card');
      cards.forEach((cardBtn) => {
        cardBtn.addEventListener('click', () => {
          const i = Number(cardBtn.dataset.idx);
          const c = p.cards[i];
          haptic('medium');
          cards.forEach((b) => b.classList.remove('is-selected'));
          cardBtn.classList.add('is-flipped', 'is-selected');
          flipped.add(i);

          if (reading) {
            reading.innerHTML = `
              <p style="color:var(--white);font-weight:600;font-size:15px;margin-bottom:6px">${c.heading}</p>
              <p style="color:#d4d4d8">${c.body}</p>
            `;
          }

          if (flipped.size === p.cards.length) {
            markDayOpened(day.id);
            if (readBtnWrap && readBtnWrap.hidden && concertWrap?.hidden) {
              readBtnWrap.hidden = false;
              readBtnWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        });
      });

      readBtn?.addEventListener('click', () => {
        haptic('light');
        if (readBtnWrap) readBtnWrap.hidden = true;
        if (concertWrap) {
          concertWrap.hidden = false;
          concertWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        video?.play().catch(() => {});
      });

      video?.addEventListener('play', () => DailyMusic.setVideoPlaying(true));
      video?.addEventListener('pause', () => DailyMusic.setVideoPlaying(false));
      video?.addEventListener('ended', () => {
        DailyMusic.setVideoPlaying(false);
        if (videoWrap) videoWrap.hidden = true;
        haptic('success');
        if (congratsWrap) {
          congratsWrap.hidden = false;
          congratsWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      thanksBtn?.addEventListener('click', () => {
        haptic('success');
        if (thanksWrap) thanksWrap.hidden = true;
        if (finalWrap) {
          finalWrap.hidden = false;
          finalWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      tgLink?.addEventListener('click', (e) => {
        if (window.Telegram?.WebApp?.openTelegramLink) {
          e.preventDefault();
          window.Telegram.WebApp.openTelegramLink(p.tgUrl);
        }
      });

      return () => {
        if (video && !video.paused) video.pause();
        DailyMusic.setVideoPlaying(false);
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

    'body-scanner'(day, container) {
      const p = day.payload;
      const steps = p.steps || [];
      let rafId = null;
      let active = true;
      let lastDiagIdx = -1;

      function renderStart() {
        container.innerHTML = `
          <div class="card-box seq-reveal">
            <p>${p.intro}</p>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="scan-start-btn" class="btn-primary">${p.startBtn || 'проверить состояние'}</button>
          </div>
        `;
        container.querySelector('#scan-start-btn')?.addEventListener('click', () => {
          haptic('medium');
          startScan();
        });
      }

      function renderResult() {
        markDayOpened(day.id);
        haptic('success');
        const list = Array.isArray(p.diagnoses) && p.diagnoses.length ? p.diagnoses : null;
        let diag = p;
        if (list) {
          let diagIdx = Math.floor(Math.random() * list.length);
          if (list.length > 1 && diagIdx === lastDiagIdx) {
            diagIdx = (diagIdx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
          }
          lastDiagIdx = diagIdx;
          diag = list[diagIdx];
        }
        const metricsHtml = (diag.metrics || [])
          .map(
            (m) => `
              <div class="scan-metric">
                <div class="scan-metric__val">${m.value}</div>
                <div class="scan-metric__lbl">${m.label}</div>
              </div>
            `
          )
          .join('');
        container.innerHTML = `
          <div class="coupon-card seq-reveal">
            <span class="coupon-card__badge">${diag.stamp}</span>
            <div class="scan-metrics">${metricsHtml}</div>
            <p class="coupon-card__desc" style="margin-bottom:0">${diag.verdict}</p>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="scan-replay-btn" class="btn-primary btn-secondary">просканировать ещё раз</button>
          </div>
        `;
        container.querySelector('#scan-replay-btn')?.addEventListener('click', () => {
          haptic('light');
          startScan();
        });
      }

      function startScan() {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
        container.innerHTML = `
          <div class="scan-panel seq-reveal">
            <div class="scan-head">
              <span>СКАНИРОВАНИЕ...</span>
              <span id="scan-pct">0%</span>
            </div>
            <progress id="scan-progress" class="noir-progress" max="100" value="0" aria-label="Прогресс диагностики организма"></progress>
            <div id="scan-status-lbl" class="scan-status" role="status" aria-live="polite">${steps[0]?.text || ''}</div>
            <div id="scan-log" class="scan-log"></div>
          </div>
        `;

        const progressEl = container.querySelector('#scan-progress');
        const pctEl = container.querySelector('#scan-pct');
        const statusEl = container.querySelector('#scan-status-lbl');
        const logEl = container.querySelector('#scan-log');

        const DURATION_MS = 4500;
        const startAt = performance.now();
        let nextStepIdx = 0;

        function tick(now) {
          if (!active) return;
          const elapsed = now - startAt;
          const pct = Math.min(100, (elapsed / DURATION_MS) * 100);
          const rounded = Math.round(pct);

          if (progressEl) progressEl.value = pct;
          if (pctEl) pctEl.textContent = `${rounded}%`;

          while (nextStepIdx < steps.length && pct >= steps[nextStepIdx].pct) {
            const st = steps[nextStepIdx];
            if (statusEl) statusEl.textContent = st.text;
            if (logEl) {
              const row = document.createElement('div');
              row.className = 'scan-log__item';
              row.innerHTML = `<span class="scan-log__ok">[OK]</span><span>${st.text}</span>`;
              logEl.appendChild(row);
            }
            if (nextStepIdx > 0 && nextStepIdx < steps.length - 1) {
              haptic('light');
            }
            nextStepIdx += 1;
          }

          if (pct < 100) {
            rafId = requestAnimationFrame(tick);
          } else {
            rafId = null;
            setTimeout(() => {
              if (active) renderResult();
            }, 380);
          }
        }

        rafId = requestAnimationFrame(tick);
      }

      renderStart();

      return () => {
        active = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      };
    },

    'combo-catcher'(day, container) {
      const p = day.payload;
      let running = false;
      let countdown = null;
      let rafId = null;
      const target = p.targetScore || 10;
      const durationSec = p.durationSec || 22;

      function clearLoop() {
        running = false;
        if (countdown) {
          clearInterval(countdown);
          countdown = null;
        }
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      }

      function renderIntro() {
        clearLoop();
        container.innerHTML = `
          <div class="card-box seq-reveal">
            <p>${p.intro}</p>
            <div class="combo-legend">
              <span class="combo-legend__chip">🥤 +1</span>
              <span class="combo-legend__chip">🥨 +1</span>
              <span class="combo-legend__chip combo-legend__chip--bad">⏰ -1</span>
              <span class="combo-legend__chip combo-legend__chip--bad">🧱 -1</span>
            </div>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="combo-start-btn" class="btn-primary">погнали</button>
          </div>
        `;
        container.querySelector('#combo-start-btn')?.addEventListener('click', () => {
          haptic('medium');
          startGame();
        });
      }

      function renderWin() {
        clearLoop();
        markDayOpened(day.id);
        haptic('success');
        container.innerHTML = `
          <div class="coupon-card seq-reveal">
            <span class="coupon-card__badge">${p.winBadge}</span>
            <h2 class="coupon-card__title">${p.winTitle}</h2>
            <p class="coupon-card__desc" style="margin-bottom:0">${p.winDesc}</p>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="combo-replay-btn" class="btn-primary btn-secondary">сыграть ещё раз</button>
          </div>
        `;
        container.querySelector('#combo-replay-btn')?.addEventListener('click', startGame);
      }

      function renderLose(score) {
        clearLoop();
        haptic('warning');
        const msg = (p.loseText || 'Собрано {score} из {target}.')
          .replace('{score}', String(score))
          .replace('{target}', String(target));
        container.innerHTML = `
          <div class="card-box seq-reveal" style="text-align:center">
            <p style="margin-bottom:14px">${msg}</p>
            <button type="button" id="combo-retry-btn" class="btn-primary">реванш</button>
          </div>
        `;
        container.querySelector('#combo-retry-btn')?.addEventListener('click', startGame);
      }

      function startGame() {
        clearLoop();
        running = true;
        let score = 0;
        let timeLeft = durationSec;

        container.innerHTML = `
          <div class="minigame-hud">
            <span id="combo-score">КОМБО: 0 / ${target}</span>
            <span id="combo-timer">00:${String(timeLeft).padStart(2, '0')}</span>
          </div>
          <canvas class="minigame-canvas minigame-canvas--combo" id="combo-canvas"></canvas>
          <p style="text-align:center;font-size:11.5px;margin:8px 0 0;color:var(--grey)">
            Тапай по 🥤 и 🥨 · избегай ⏰ и 🧱
          </p>
        `;

        requestAnimationFrame(() => {
          if (!running) return;
          const canvas = container.querySelector('#combo-canvas');
          if (!canvas) return;
          const r = canvas.getBoundingClientRect();
          const w = (canvas.width = Math.max(270, Math.floor(r.width)));
          const h = (canvas.height = 256);
          const ctx = canvas.getContext('2d');
          const scoreEl = container.querySelector('#combo-score');
          const timerEl = container.querySelector('#combo-timer');

          const GOOD_ICONS = ['🥤', '🥨'];
          const BAD_ICONS = ['⏰', '🧱'];
          const tokens = [];
          const pops = [];

          function spawnToken() {
            const isBad = Math.random() < 0.34;
            const pool = isBad ? BAD_ICONS : GOOD_ICONS;
            tokens.push({
              x: 28 + Math.random() * (w - 56),
              y: -26 - Math.random() * 40,
              vy: 1.45 + Math.random() * 1.15,
              r: 22,
              isBad,
              icon: pool[Math.floor(Math.random() * pool.length)]
            });
          }

          for (let i = 0; i < 4; i++) {
            spawnToken();
            tokens[i].y -= i * 52;
          }

          countdown = setInterval(() => {
            if (!running) {
              clearInterval(countdown);
              countdown = null;
              return;
            }
            timeLeft -= 1;
            if (timerEl) timerEl.textContent = `00:${String(Math.max(0, timeLeft)).padStart(2, '0')}`;
            if (timeLeft <= 0 && score < target) {
              renderLose(score);
            }
          }, 1000);

          canvas.addEventListener('pointerdown', (e) => {
            if (!running) return;
            const box = canvas.getBoundingClientRect();
            const px = ((e.clientX - box.left) / box.width) * w;
            const py = ((e.clientY - box.top) / box.height) * h;

            for (let i = tokens.length - 1; i >= 0; i--) {
              const t = tokens[i];
              if (Math.hypot(px - t.x, py - t.y) <= 36) {
                tokens.splice(i, 1);
                if (t.isBad) {
                  score = Math.max(0, score - 1);
                  haptic('error');
                  pops.push({ x: t.x, y: t.y, text: '-1', color: '#f4a4b2', life: 1, r: 10 });
                } else {
                  score += 1;
                  haptic('light');
                  pops.push({ x: t.x, y: t.y, text: '+1', color: '#f2f2f4', life: 1, r: 10 });
                }
                if (scoreEl) scoreEl.textContent = `КОМБО: ${score} / ${target}`;
                spawnToken();
                if (score >= target) {
                  renderWin();
                  return;
                }
                break;
              }
            }
          });

          function loop() {
            if (!running) return;
            ctx.clearRect(0, 0, w, h);

            if (tokens.length < 5 && Math.random() < 0.055) spawnToken();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (let i = tokens.length - 1; i >= 0; i--) {
              const t = tokens[i];
              t.y += t.vy;

              ctx.fillStyle = t.isBad ? 'rgba(110, 18, 31, 0.42)' : 'rgba(255, 255, 255, 0.08)';
              ctx.strokeStyle = t.isBad ? '#8f1829' : '#3a3a42';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();

              ctx.font = '21px serif';
              ctx.fillText(t.icon, t.x, t.y + 1);

              if (t.y > h + 28) {
                tokens.splice(i, 1);
                spawnToken();
              }
            }

            for (let i = pops.length - 1; i >= 0; i--) {
              const pop = pops[i];
              pop.y -= 1.25;
              pop.r += 1.6;
              pop.life -= 0.045;
              if (pop.life <= 0) {
                pops.splice(i, 1);
                continue;
              }
              ctx.globalAlpha = pop.life;
              ctx.strokeStyle = pop.color;
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(pop.x, pop.y, pop.r, 0, Math.PI * 2);
              ctx.stroke();
              ctx.fillStyle = pop.color;
              ctx.font = '600 13px "JetBrains Mono", monospace';
              ctx.fillText(pop.text, pop.x, pop.y - 16);
              ctx.globalAlpha = 1;
            }

            rafId = requestAnimationFrame(loop);
          }

          loop();
        });
      }

      renderIntro();
      return clearLoop;
    },

    'runaway-button'(day, container) {
      const p = day.payload;
      const dodges = p.dodges || [];
      let dodgeIdx = 0;

      function renderArena() {
        dodgeIdx = 0;
        container.innerHTML = `
          <div class="card-box seq-reveal">
            <p>${p.intro}</p>
          </div>
          <div class="runaway-arena" id="runaway-arena">
            <button type="button" id="runaway-btn" class="runaway-btn">${p.initialBtn}</button>
          </div>
          <div id="runaway-quip" class="runaway-quip" role="status" aria-live="polite"></div>
        `;

        const arena = container.querySelector('#runaway-arena');
        const btn = container.querySelector('#runaway-btn');
        const quipEl = container.querySelector('#runaway-quip');
        let curX = 0;
        let curY = 0;

        function placeCentered() {
          if (!arena || !btn) return;
          const ar = arena.getBoundingClientRect();
          const br = btn.getBoundingClientRect();
          curX = Math.max(12, Math.round((ar.width - br.width) / 2));
          curY = Math.max(12, Math.round((ar.height - br.height) / 2));
          btn.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        }

        function placeRandomAway() {
          if (!arena || !btn) return;
          const ar = arena.getBoundingClientRect();
          const br = btn.getBoundingClientRect();
          const pad = 12;
          const maxX = Math.max(pad, ar.width - br.width - pad);
          const maxY = Math.max(pad, ar.height - br.height - pad);

          let nx = curX;
          let ny = curY;
          for (let i = 0; i < 16; i++) {
            const cx = pad + Math.random() * (maxX - pad);
            const cy = pad + Math.random() * (maxY - pad);
            if (Math.hypot(cx - curX, cy - curY) >= 70) {
              nx = cx;
              ny = cy;
              break;
            }
            nx = cx;
            ny = cy;
          }
          curX = Math.round(nx);
          curY = Math.round(ny);
          btn.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
        }

        requestAnimationFrame(placeCentered);

        btn?.addEventListener('click', () => {
          if (dodgeIdx < dodges.length) {
            const step = dodges[dodgeIdx];
            dodgeIdx += 1;
            haptic('light');
            btn.textContent = step.btn;
            if (quipEl) quipEl.textContent = step.quip;
            if (dodgeIdx === dodges.length) {
              requestAnimationFrame(placeCentered);
            } else {
              requestAnimationFrame(placeRandomAway);
            }
            return;
          }
          renderSickNote();
        });
      }

      function renderSickNote() {
        markDayOpened(day.id);
        haptic('success');
        container.innerHTML = `
          <div class="coupon-card seq-reveal">
            <span class="coupon-card__badge">${p.noteBadge}</span>
            <h2 class="coupon-card__title">${p.noteTitle}</h2>
            <p class="coupon-card__desc">${p.noteBody}</p>
            <div class="coupon-card__code">${p.noteSign}</div>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="runaway-replay-btn" class="btn-primary btn-secondary">погонять кнопку ещё раз</button>
          </div>
        `;
        container.querySelector('#runaway-replay-btn')?.addEventListener('click', () => {
          haptic('light');
          renderArena();
        });
      }

      renderArena();
    },

    'january-wheel'(day, container) {
      const p = day.payload;
      const sectors = p.sectors || [];
      const count = sectors.length || 6;
      const arc = (Math.PI * 2) / count;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      container.innerHTML = `
        <div class="card-box seq-reveal">
          <p>${p.intro}</p>
        </div>
        <div class="wheel-stage">
          <div class="wheel-pointer" aria-hidden="true"></div>
          <canvas id="wheel-canvas" class="wheel-canvas"></canvas>
        </div>
        <button type="button" id="wheel-spin-btn" class="btn-primary">${p.spinBtn || 'крутить колесо'}</button>
        <div id="wheel-result" class="after-video-msg" hidden></div>
      `;

      const canvas = container.querySelector('#wheel-canvas');
      const spinBtn = container.querySelector('#wheel-spin-btn');
      const resultEl = container.querySelector('#wheel-result');
      const FILLS = ['#141418', '#6e121f', '#232329'];

      const size = 280;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (canvas) {
        canvas.width = size * dpr;
        canvas.height = size * dpr;
      }
      const ctx = canvas?.getContext('2d');
      let angle = 0;
      let spinning = false;
      let alive = true;
      let rafId = null;
      let lastLandedIdx = -1;

      function wrapWheelLabel(label, maxCharsPerLine = 11) {
        const text = String(label || '').trim();
        if (!text) return [''];
        const words = text.split(/\s+/);
        if (words.length <= 1 || text.length <= maxCharsPerLine) return [text];

        let bestSplit = 1;
        let bestDiff = Infinity;
        for (let i = 1; i < words.length; i++) {
          const left = words.slice(0, i).join(' ');
          const right = words.slice(i).join(' ');
          const diff = Math.abs(left.length - right.length);
          if (diff < bestDiff) {
            bestDiff = diff;
            bestSplit = i;
          }
        }
        return [words.slice(0, bestSplit).join(' '), words.slice(bestSplit).join(' ')];
      }

      function drawWheel(rot) {
        if (!ctx) return;
        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, size, size);
        const cx = size / 2;
        const cy = size / 2;
        const rad = size / 2 - 4;
        const textR = rad * 0.62;
        const maxWidth = rad * 0.58;
        const lineH = 13.5;

        ctx.translate(cx, cy);
        ctx.rotate(rot);

        for (let i = 0; i < count; i++) {
          const a0 = i * arc;
          const a1 = a0 + arc;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, rad, a0, a1);
          ctx.closePath();
          ctx.fillStyle = FILLS[i % FILLS.length];
          ctx.fill();
          ctx.strokeStyle = '#31313a';
          ctx.lineWidth = 1.5;
          ctx.stroke();

          ctx.save();
          ctx.rotate(a0 + arc / 2);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#f2f2f4';
          ctx.font = '600 11px Inter, sans-serif';
          const lines = wrapWheelLabel(sectors[i]?.label || '', 11);
          const startY = -((lines.length - 1) * lineH) / 2;
          for (let li = 0; li < lines.length; li++) {
            ctx.fillText(lines[li], textR, startY + li * lineH, maxWidth);
          }
          ctx.restore();
        }

        ctx.beginPath();
        ctx.arc(0, 0, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#f2f2f4';
        ctx.fill();
        ctx.strokeStyle = '#070708';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      drawWheel(angle);

      spinBtn?.addEventListener('click', () => {
        if (spinning || !sectors.length) return;
        spinning = true;
        spinBtn.disabled = true;
        if (resultEl) resultEl.hidden = true;
        haptic('medium');

        let targetIdx = Math.floor(Math.random() * count);
        if (count > 1 && targetIdx === lastLandedIdx) {
          targetIdx = (targetIdx + 1 + Math.floor(Math.random() * (count - 1))) % count;
        }

        // Указатель сверху находится на угле -PI/2; вычисляем нужный сдвиг вращения
        const targetMod = ((-Math.PI / 2 - (targetIdx + 0.5) * arc) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        const curMod = ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const deltaToTarget = (targetMod - curMod + Math.PI * 2) % (Math.PI * 2);
        const extraTurns = reducedMotion ? 1 : 5 + Math.floor(Math.random() * 2);
        const startAngle = angle;
        const endAngle = startAngle + extraTurns * Math.PI * 2 + deltaToTarget;
        const duration = reducedMotion ? 450 : 3600;
        const startAt = performance.now();
        let lastTickSector = -1;

        function animateSpin(now) {
          if (!alive) return;
          const t = Math.min(1, (now - startAt) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          angle = startAngle + (endAngle - startAngle) * eased;
          drawWheel(angle);

          if (!reducedMotion && t < 0.96) {
            const norm = ((-Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const sec = Math.floor(norm / arc);
            if (sec !== lastTickSector) {
              lastTickSector = sec;
              haptic('light');
            }
          }

          if (t < 1) {
            rafId = requestAnimationFrame(animateSpin);
            return;
          }

          rafId = null;
          spinning = false;
          spinBtn.disabled = false;
          spinBtn.textContent = p.respinBtn || 'крутануть ещё раз';

          const finalNorm = ((-Math.PI / 2 - angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const landedIdx = Math.floor(finalNorm / arc) % count;
          lastLandedIdx = landedIdx;
          const landed = sectors[landedIdx];

          markDayOpened(day.id);
          haptic('success');
          if (resultEl && landed) {
            resultEl.innerHTML = `<div style="font-family:var(--font-mono);font-size:10.5px;color:#f4a4b2;margin-bottom:4px">ВЫПАЛО: ${landed.label.toUpperCase()}</div><div>${landed.result}</div>`;
            resultEl.hidden = false;
            resultEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        }

        rafId = requestAnimationFrame(animateSpin);
      });

      return () => {
        alive = false;
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = null;
        }
      };
    },

    'paint-studio'(day, container) {
      const p = day.payload;
      const COLORS = [
        { hex: '#111113', name: 'Чёрный' },
        { hex: '#f2f2f4', name: 'Белый' },
        { hex: '#8f1829', name: 'Бордовый' },
        { hex: '#ef4444', name: 'Красный' },
        { hex: '#f59e0b', name: 'Оранжевый' },
        { hex: '#fde047', name: 'Жёлтый' },
        { hex: '#22c55e', name: 'Зелёный' },
        { hex: '#38bdf8', name: 'Голубой' },
        { hex: '#c084fc', name: 'Фиолетовый' },
        { hex: '#f472b6', name: 'Розовый' }
      ];
      const SIZES = [
        { id: 's', label: 'S', px: 6, dot: 5 },
        { id: 'm', label: 'M', px: 14, dot: 9 },
        { id: 'l', label: 'L', px: 30, dot: 13 }
      ];

      let bgColor = '#f6f6f8';
      let brushColor = '#111113';
      let brushSize = 14;
      let isEraser = false;
      let drawing = false;
      let lastPt = null;
      let midPt = null;
      let statusTimer = null;
      let lastMessage = '';
      const undoStack = [];
      const MAX_UNDO = 20;

      container.innerHTML = `
        <div class="card-box seq-reveal">
          <p>${p.intro}</p>
        </div>
        <div class="paint-toolbar">
          <div class="paint-colors" role="group" aria-label="Цвета кисти">
            ${COLORS.map(
              (c) =>
                `<button type="button" class="paint-swatch${c.hex === brushColor ? ' is-active' : ''}" data-color="${c.hex}" style="background:${c.hex}" aria-label="${c.name}" aria-pressed="${c.hex === brushColor}"></button>`
            ).join('')}
          </div>
          <div class="paint-tools">
            <div class="paint-tool-group" role="group" aria-label="Инструмент">
              <button type="button" id="paint-brush-btn" class="paint-tool-btn is-active" aria-pressed="true">Кисть</button>
              <button type="button" id="paint-eraser-btn" class="paint-tool-btn" aria-pressed="false">Ластик</button>
            </div>
            <div class="paint-tool-group" role="group" aria-label="Размер кисти">
              ${SIZES.map(
                (s) =>
                  `<button type="button" class="paint-tool-btn paint-size-btn${s.px === brushSize ? ' is-active' : ''}" data-size="${s.px}" aria-label="Размер ${s.label}" aria-pressed="${s.px === brushSize}"><span class="paint-size-dot" style="width:${s.dot}px;height:${s.dot}px" aria-hidden="true"></span></button>`
              ).join('')}
            </div>
            <div class="paint-tool-group">
              <button type="button" id="paint-bg-btn" class="paint-tool-btn" aria-label="Сменить фон холста">Тёмный</button>
              <button type="button" id="paint-undo-btn" class="paint-tool-btn" aria-label="Отменить последний штрих">↩</button>
              <button type="button" id="paint-clear-btn" class="paint-tool-btn" aria-label="Очистить холст">✕</button>
            </div>
          </div>
        </div>
        <div class="paint-canvas-wrap" id="paint-canvas-wrap">
          <canvas id="paint-canvas" class="paint-canvas" width="720" height="720" aria-label="Холст для рисования"></canvas>
        </div>
        <div class="paint-actions">
          <button type="button" id="paint-copy-btn" class="btn-primary">${p.copyBtn || 'Скопировать картинку'}</button>
          <button type="button" id="paint-share-btn" class="btn-primary btn-secondary">${p.shareBtn || 'Отправить / сохранить'}</button>
        </div>
        <div id="paint-status" class="paint-status" role="status" aria-live="polite"></div>
        <div id="paint-preview" class="paint-preview" hidden>
          <span class="paint-preview__badge">ГОТОВАЯ КАРТИНКА · МОЖНО ОТПРАВИТЬ</span>
          <img id="paint-export-img" class="paint-export-img" alt="Готовый рисунок">
          <p class="paint-preview__hint">${p.previewHint || 'Зажми картинку пальцем (или ПКМ на компе) → «Скопировать / Сохранить картинку» и кидай в любой чат!'}</p>
        </div>
      `;

      const canvas = container.querySelector('#paint-canvas');
      const wrap = container.querySelector('#paint-canvas-wrap');
      const brushBtn = container.querySelector('#paint-brush-btn');
      const eraserBtn = container.querySelector('#paint-eraser-btn');
      const bgBtn = container.querySelector('#paint-bg-btn');
      const undoBtn = container.querySelector('#paint-undo-btn');
      const clearBtn = container.querySelector('#paint-clear-btn');
      const copyBtn = container.querySelector('#paint-copy-btn');
      const shareBtn = container.querySelector('#paint-share-btn');
      const statusEl = container.querySelector('#paint-status');
      const previewEl = container.querySelector('#paint-preview');
      const previewImg = container.querySelector('#paint-export-img');
      const ctx = canvas?.getContext('2d');

      function fillBackground(color) {
        if (!ctx || !canvas) return;
        ctx.fillStyle = color;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (wrap) wrap.style.background = color;
      }

      function pushUndo() {
        if (!ctx || !canvas) return;
        try {
          undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
          if (undoStack.length > MAX_UNDO) undoStack.shift();
        } catch (_) {}
      }

      function showStatus(rawMsg) {
        if (!statusEl) return;
        clearTimeout(statusTimer);
        let msg = rawMsg;
        if (msg === lastMessage) msg += '\u00A0';
        lastMessage = msg;
        statusEl.textContent = '';
        statusEl.classList.add('is-shown');
        requestAnimationFrame(() => {
          statusEl.textContent = msg;
        });
        statusTimer = setTimeout(() => {
          statusEl.classList.remove('is-shown');
          statusEl.textContent = '';
        }, 3200);
      }

      function syncToolUI() {
        brushBtn?.classList.toggle('is-active', !isEraser);
        brushBtn?.setAttribute('aria-pressed', String(!isEraser));
        eraserBtn?.classList.toggle('is-active', isEraser);
        eraserBtn?.setAttribute('aria-pressed', String(isEraser));
        container.querySelectorAll('.paint-swatch').forEach((sw) => {
          const active = sw.dataset.color === brushColor && !isEraser;
          sw.classList.toggle('is-active', active);
          sw.setAttribute('aria-pressed', String(active));
        });
        container.querySelectorAll('.paint-size-btn').forEach((sb) => {
          const active = Number(sb.dataset.size) === brushSize;
          sb.classList.toggle('is-active', active);
          sb.setAttribute('aria-pressed', String(active));
        });
        if (bgBtn) {
          bgBtn.textContent = bgColor === '#f6f6f8' ? 'Тёмный' : 'Светлый';
        }
      }

      function getCanvasPoint(e) {
        const r = canvas.getBoundingClientRect();
        return {
          x: ((e.clientX - r.left) / r.width) * canvas.width,
          y: ((e.clientY - r.top) / r.height) * canvas.height
        };
      }

      function updatePreviewImage() {
        if (!canvas || !previewImg || !previewEl) return;
        previewImg.src = canvas.toDataURL('image/png');
        previewEl.hidden = false;
      }

      function canvasToBlob() {
        return new Promise((resolve, reject) => {
          if (!canvas) return reject(new Error('No canvas'));
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(new Error('Export failed'));
          }, 'image/png');
        });
      }

      fillBackground(bgColor);
      syncToolUI();

      container.querySelectorAll('.paint-swatch').forEach((sw) => {
        sw.addEventListener('click', () => {
          brushColor = sw.dataset.color || '#111113';
          isEraser = false;
          haptic('light');
          syncToolUI();
        });
      });

      container.querySelectorAll('.paint-size-btn').forEach((sb) => {
        sb.addEventListener('click', () => {
          brushSize = Number(sb.dataset.size) || 14;
          haptic('light');
          syncToolUI();
        });
      });

      brushBtn?.addEventListener('click', () => {
        isEraser = false;
        haptic('light');
        syncToolUI();
      });

      eraserBtn?.addEventListener('click', () => {
        isEraser = true;
        haptic('light');
        syncToolUI();
      });

      bgBtn?.addEventListener('click', () => {
        pushUndo();
        bgColor = bgColor === '#f6f6f8' ? '#111113' : '#f6f6f8';
        fillBackground(bgColor);
        if (bgColor === '#111113' && brushColor === '#111113') {
          brushColor = '#f2f2f4';
        } else if (bgColor === '#f6f6f8' && brushColor === '#f2f2f4') {
          brushColor = '#111113';
        }
        haptic('light');
        syncToolUI();
      });

      undoBtn?.addEventListener('click', () => {
        if (!ctx || undoStack.length === 0) return;
        const prev = undoStack.pop();
        ctx.putImageData(prev, 0, 0);
        haptic('light');
      });

      clearBtn?.addEventListener('click', () => {
        pushUndo();
        fillBackground(bgColor);
        haptic('medium');
        showStatus('Холст очищен');
      });

      canvas?.addEventListener('pointerdown', (e) => {
        if (!ctx) return;
        e.preventDefault();
        pushUndo();
        canvas.setPointerCapture?.(e.pointerId);
        const pt = getCanvasPoint(e);
        drawing = true;
        lastPt = pt;
        midPt = pt;

        const color = isEraser ? bgColor : brushColor;
        const width = isEraser ? brushSize * 1.4 : brushSize;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, width / 2, 0, Math.PI * 2);
        ctx.fill();
      });

      canvas?.addEventListener('pointermove', (e) => {
        if (!drawing || !ctx) return;
        e.preventDefault();
        const pt = getCanvasPoint(e);
        const nextMid = {
          x: (lastPt.x + pt.x) / 2,
          y: (lastPt.y + pt.y) / 2
        };

        ctx.strokeStyle = isEraser ? bgColor : brushColor;
        ctx.lineWidth = isEraser ? brushSize * 1.4 : brushSize;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(midPt.x, midPt.y);
        ctx.quadraticCurveTo(lastPt.x, lastPt.y, nextMid.x, nextMid.y);
        ctx.stroke();

        lastPt = pt;
        midPt = nextMid;
      });

      function endStroke() {
        if (!drawing) return;
        drawing = false;
        lastPt = null;
        midPt = null;
        markDayOpened(day.id);
      }

      canvas?.addEventListener('pointerup', endStroke);
      canvas?.addEventListener('pointercancel', endStroke);

      copyBtn?.addEventListener('click', async () => {
        markDayOpened(day.id);
        updatePreviewImage();

        let copied = false;
        if (navigator.clipboard?.write && typeof window.ClipboardItem === 'function') {
          try {
            const blobPromise = canvasToBlob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
            copied = true;
          } catch (_) {
            try {
              const blob = await canvasToBlob();
              await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
              copied = true;
            } catch (_) {}
          }
        }

        if (copied) {
          haptic('success');
          showStatus('Скопировано! Вставь картинку в любой чат');
        } else {
          haptic('light');
          showStatus('Зажми картинку ниже → «Скопировать» или жми «Отправить»');
          previewEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      shareBtn?.addEventListener('click', async () => {
        markDayOpened(day.id);
        updatePreviewImage();

        try {
          const blob = await canvasToBlob();
          const file = new File([blob], 'makmafya-art.png', { type: 'image/png' });
          if (navigator.share && navigator.canShare?.({ files: [file] })) {
            try {
              await navigator.share({ files: [file], title: 'Мой рисунок' });
              haptic('success');
              showStatus('Отправлено!');
              return;
            } catch (err) {
              if (err?.name === 'AbortError') return;
            }
          }

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'makmafya-art.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 4000);
          haptic('success');
          showStatus('Картинка сохранена! Можно также скопировать рисунок ниже');
          previewEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        } catch (_) {
          haptic('light');
          showStatus('Зажми картинку ниже → «Сохранить» или «Скопировать»');
          previewEl?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      });

      return () => {
        clearTimeout(statusTimer);
        drawing = false;
      };
    },

    'brick-shift'(day, container) {
      const p = day.payload;
      const target = p.target || 15;
      const quips = p.quips || [];
      let count = 0;

      function getQuip(n) {
        let txt = '';
        for (const q of quips) {
          if (n >= q.at) txt = q.text;
        }
        return txt;
      }

      function renderShift() {
        count = 0;
        const slots = Array.from({ length: target }, (_, i) => `<div class="brick-slot" data-slot="${i}"></div>`).join('');
        container.innerHTML = `
          <div class="card-box seq-reveal">
            <p>${p.intro}</p>
          </div>
          <div class="brick-arena">
            <div class="brick-hud">
              <span>СМЕНА: ТОНОС</span>
              <span id="brick-counter">0 / ${target} кирпичей</span>
            </div>
            <progress id="brick-progress" class="noir-progress" max="${target}" value="0" aria-label="Перенесённые кирпичи"></progress>
            <div class="brick-wall" id="brick-wall">${slots}</div>
            <div id="brick-quip" class="brick-quip" role="status" aria-live="polite">${getQuip(0)}</div>
          </div>
          <div style="margin-top:12px" id="brick-btn-wrap">
            <button type="button" id="brick-tap-btn" class="btn-primary">${p.tapBtn || 'поднять кирпич 🧱'}</button>
          </div>
          <div id="brick-award-wrap" style="margin-top:12px" hidden></div>
        `;

        const counterEl = container.querySelector('#brick-counter');
        const progressEl = container.querySelector('#brick-progress');
        const quipEl = container.querySelector('#brick-quip');
        const btnWrap = container.querySelector('#brick-btn-wrap');
        const tapBtn = container.querySelector('#brick-tap-btn');
        const awardWrap = container.querySelector('#brick-award-wrap');

        tapBtn?.addEventListener('click', () => {
          if (count >= target) return;
          const slot = container.querySelector(`.brick-slot[data-slot="${count}"]`);
          count += 1;
          slot?.classList.add('is-laid');
          if (counterEl) counterEl.textContent = `${count} / ${target} кирпичей`;
          if (progressEl) progressEl.value = count;
          if (quipEl) quipEl.textContent = getQuip(count);

          const isMilestone = quips.some((q) => q.at === count && q.at > 0 && q.at < target);
          haptic(isMilestone ? 'medium' : 'light');

          if (count >= target) {
            markDayOpened(day.id);
            haptic('success');
            if (btnWrap) btnWrap.hidden = true;
            if (awardWrap) {
              awardWrap.hidden = false;
              awardWrap.innerHTML = `
                <div class="coupon-card seq-reveal">
                  <span class="coupon-card__badge">${p.awardBadge}</span>
                  <h2 class="coupon-card__title">${p.awardTitle}</h2>
                  <p class="coupon-card__desc">${p.awardDesc}</p>
                  <div class="coupon-card__code">${p.awardCode}</div>
                </div>
                <div style="margin-top:12px">
                  <button type="button" id="brick-replay-btn" class="btn-primary btn-secondary">перетаскать ещё смену</button>
                </div>
              `;
              awardWrap.querySelector('#brick-replay-btn')?.addEventListener('click', () => {
                haptic('light');
                renderShift();
              });
              awardWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        });
      }

      renderShift();
    },

    'train-exam'(day, container) {
      const p = day.payload;
      const questions = p.questions || [];
      let step = 0;

      function renderLicense() {
        markDayOpened(day.id);
        haptic('success');
        const lic = p.license;
        container.innerHTML = `
          <div class="license-card seq-reveal">
            <div class="license-card__head">
              <span>${lic.header}</span>
              <span class="license-card__num">${lic.number}</span>
            </div>
            <div class="license-card__grid">
              <div>
                <div class="license-field__lbl">Владелец</div>
                <div class="license-field__val">${lic.owner}</div>
              </div>
              <div>
                <div class="license-field__lbl">Категория</div>
                <div class="license-field__val">${lic.category}</div>
              </div>
              <div>
                <div class="license-field__lbl">Напарник</div>
                <div class="license-field__val">${lic.copilot}</div>
              </div>
              <div>
                <div class="license-field__lbl">Допуск</div>
                <div class="license-field__val">2027</div>
              </div>
            </div>
            <div class="license-stamp">${lic.stamp}</div>
            <p style="margin:0;font-size:13px;color:#d4d4d8;line-height:1.5">${lic.note}</p>
          </div>
          <div style="margin-top:12px">
            <button type="button" id="exam-replay-btn" class="btn-primary btn-secondary">пересдать экзамен</button>
          </div>
        `;
        container.querySelector('#exam-replay-btn')?.addEventListener('click', () => {
          haptic('light');
          step = 0;
          renderStep();
        });
      }

      function renderStep() {
        if (step >= questions.length) {
          renderLicense();
          return;
        }
        const item = questions[step];
        container.innerHTML = `
          <div class="card-box seq-reveal">
            <div class="quiz-step">ВОПРОС ${step + 1} / ${questions.length}</div>
            <h2 class="quiz-question">${item.q}</h2>
            <div class="quiz-options">
              ${item.options
                .map(
                  (opt, i) => `<button type="button" class="quiz-opt" data-idx="${i}">${opt.text}</button>`
                )
                .join('')}
            </div>
            <div id="exam-reply" style="margin-top:12px;font-size:13px;color:var(--white)" hidden></div>
          </div>
        `;

        container.querySelectorAll('.quiz-opt').forEach((btn) => {
          btn.addEventListener('click', () => {
            haptic('light');
            const chosen = item.options[Number(btn.dataset.idx)];
            const replyEl = container.querySelector('#exam-reply');
            container.querySelectorAll('.quiz-opt').forEach((b) => {
              b.disabled = true;
              b.style.opacity = b === btn ? '1' : '0.48';
            });
            btn.style.borderColor = 'var(--burgundy-bright)';
            if (replyEl) {
              replyEl.hidden = false;
              replyEl.innerHTML = `
                <p style="margin:0 0 10px;color:#d4d4d8">${chosen.reply}</p>
                <button type="button" class="btn-primary" id="exam-next-btn">
                  ${step + 1 < questions.length ? 'Дальше →' : 'Получить права'}
                </button>
              `;
              replyEl.querySelector('#exam-next-btn')?.addEventListener('click', () => {
                step += 1;
                renderStep();
              });
            }
          });
        });
      }

      renderStep();
    },

    'legend-cards'(day, container) {
      const p = day.payload;
      const cards = p.cards || [];
      const openedSet = new Set();

      container.innerHTML = `
        <div class="card-box seq-reveal">
          <p>${p.intro}</p>
        </div>
        <div class="legend-list">
          ${cards
            .map(
              (c, i) => `
              <button type="button" class="legend-card" data-idx="${i}" aria-expanded="false">
                <div class="legend-card__head">
                  <span class="legend-card__title"><span class="legend-card__num">#${c.num}</span>${c.title}</span>
                  <span class="legend-card__hint" data-hint="${i}">нажми</span>
                </div>
                <div class="legend-card__body" data-body="${i}" hidden>${c.body}</div>
              </button>
            `
            )
            .join('')}
        </div>
        <div id="legend-teaser" class="after-video-msg" hidden>${p.teaser}</div>
      `;

      const teaserEl = container.querySelector('#legend-teaser');
      container.querySelectorAll('.legend-card').forEach((cardBtn) => {
        cardBtn.addEventListener('click', () => {
          const i = Number(cardBtn.dataset.idx);
          const bodyEl = cardBtn.querySelector(`[data-body="${i}"]`);
          const hintEl = cardBtn.querySelector(`[data-hint="${i}"]`);
          const wasOpen = openedSet.has(i);
          openedSet.add(i);
          cardBtn.classList.add('is-open');
          cardBtn.setAttribute('aria-expanded', 'true');
          if (bodyEl) bodyEl.hidden = false;
          if (hintEl) hintEl.textContent = 'открыто';
          if (!wasOpen) haptic('light');

          if (openedSet.size === cards.length) {
            markDayOpened(day.id);
            if (teaserEl && teaserEl.hidden) {
              haptic('success');
              teaserEl.hidden = false;
              teaserEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        });
      });
    },

    'grand-finale'(day, container) {
      markDayOpened(day.id);
      haptic('success');
      const p = day.payload;
      let alive = true;
      let proofDataUrl = '';
      let proofBlob = null;
      let proofFile = null;
      let proofBuildPromise = null;
      let statusTimer = null;
      let lastMessage = '';

      const tgDirectUrl = p.tgUrl
        ? p.tgShareText
          ? `${p.tgUrl}?text=${encodeURIComponent(p.tgShareText)}`
          : p.tgUrl
        : '';

      function traceRoundedRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.lineTo(x + w - r, y);
        ctx.quadraticCurveTo(x + w, y, x + w, y + r);
        ctx.lineTo(x + w, y + h - r);
        ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        ctx.lineTo(x + r, y + h);
        ctx.quadraticCurveTo(x, y + h, x, y + h - r);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.closePath();
      }

      function buildMergedProofCanvas(photoImg, dayPayload) {
        const W = 720;
        const H = 1080;
        const cvs = document.createElement('canvas');
        cvs.width = W;
        cvs.height = H;
        const ctx = cvs.getContext('2d');

        // Фон + мягкое бордовое свечение сверху
        ctx.fillStyle = '#070708';
        ctx.fillRect(0, 0, W, H);
        const glow = ctx.createRadialGradient(W / 2, 110, 20, W / 2, 140, 440);
        glow.addColorStop(0, 'rgba(110, 18, 31, 0.34)');
        glow.addColorStop(1, 'rgba(7, 7, 8, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, W, H);

        // Верхняя строка шапки
        ctx.font = '500 20px "JetBrains Mono", monospace';
        ctx.fillStyle = '#a1a1aa';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(CONFIG.hero.edition || '29.12 — 07.01', 60, 56);

        const badgeText = `${TOTAL_DAYS} / ${TOTAL_DAYS}`;
        const badgeW = 108;
        const badgeH = 38;
        const badgeX = W - 60 - badgeW;
        const badgeY = 37;
        traceRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, 8);
        ctx.fillStyle = '#6e121f';
        ctx.fill();
        ctx.strokeStyle = '#8f1829';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#f2f2f4';
        ctx.font = '600 18px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 1);

        // Плашка заголовка
        const pillX = 60;
        const pillY = 86;
        const pillW = W - 120;
        const pillH = 62;
        traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 12);
        const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY + pillH);
        pillGrad.addColorStop(0, 'rgba(110, 18, 31, 0.28)');
        pillGrad.addColorStop(1, 'rgba(17, 17, 19, 0.94)');
        ctx.fillStyle = pillGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(143, 24, 41, 0.72)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#f2f2f4';
        ctx.font = '700 28px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(CONFIG.hero.title || 'Макмафин епте погружаемся', W / 2, pillY + pillH / 2 + 1, pillW - 36);

        ctx.fillStyle = '#a1a1aa';
        ctx.font = '400 18px Inter, sans-serif';
        ctx.fillText(CONFIG.hero.subtitle || '', W / 2, 176, W - 120);

        // Склеенное главное фото в скруглённой рамке (object-fit: cover)
        const fx = 60;
        const fy = 205;
        const fw = 600;
        const fh = 760;
        const fr = 18;

        ctx.save();
        traceRoundedRect(ctx, fx, fy, fw, fh, fr);
        ctx.clip();
        ctx.fillStyle = '#111113';
        ctx.fillRect(fx, fy, fw, fh);

        if (photoImg && photoImg.naturalWidth && photoImg.naturalHeight) {
          const imgRatio = photoImg.naturalWidth / photoImg.naturalHeight;
          const boxRatio = fw / fh;
          let dw = fw;
          let dh = fh;
          let dx = fx;
          let dy = fy;
          if (imgRatio > boxRatio) {
            dh = fh;
            dw = fh * imgRatio;
            dx = fx - (dw - fw) / 2;
          } else {
            dw = fw;
            dh = fw / imgRatio;
            dy = fy - (dh - fh) / 2;
          }
          ctx.drawImage(photoImg, dx, dy, dw, dh);
        }
        ctx.restore();

        traceRoundedRect(ctx, fx, fy, fw, fh, fr);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Праздничные салюты и снежинки поверх экрана и углов фото
        const bursts = [
          { x: 112, y: 268, c: '#f2f2f4', r: 42 },
          { x: 604, y: 286, c: '#d4263e', r: 48 },
          { x: 138, y: 892, c: '#f4a4b2', r: 44 },
          { x: 586, y: 874, c: '#f2f2f4', r: 50 },
          { x: 540, y: 238, c: '#f4a4b2', r: 30 }
        ];
        bursts.forEach((b) => {
          const rays = 16;
          for (let i = 0; i < rays; i++) {
            const ang = (Math.PI * 2 * i) / rays;
            const len = b.r * (0.65 + (i % 2) * 0.35);
            const sx = b.x + Math.cos(ang) * 8;
            const sy = b.y + Math.sin(ang) * 8;
            const ex = b.x + Math.cos(ang) * len;
            const ey = b.y + Math.sin(ang) * len;
            ctx.strokeStyle = b.c;
            ctx.globalAlpha = 0.72;
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(ex, ey);
            ctx.stroke();
            ctx.fillStyle = b.c;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(ex, ey, 2.6, 0, Math.PI * 2);
            ctx.fill();
          }
        });
        ctx.globalAlpha = 1;

        const rnd = createRng(20270107);
        for (let i = 0; i < 65; i++) {
          const sx = rnd() * W;
          const sy = rnd() * H;
          const sr = 1.2 + rnd() * 2.4;
          ctx.fillStyle = `rgba(242, 243, 248, ${(0.22 + rnd() * 0.45).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }

        // Нижняя строка пруфа
        const barX = 60;
        const barY = 992;
        const barW = W - 120;
        const barH = 58;
        traceRoundedRect(ctx, barX, barY, barW, barH, 10);
        ctx.fillStyle = '#111113';
        ctx.fill();
        ctx.strokeStyle = '#8f1829';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.font = '600 18px "JetBrains Mono", monospace';
        ctx.fillStyle = '#f2f2f4';
        ctx.textAlign = 'left';
        ctx.fillText(`ПРУФ · ${TOTAL_DAYS} / ${TOTAL_DAYS} ПРОЙДЕНО`, barX + 20, barY + barH / 2 + 1);

        ctx.fillStyle = '#f4a4b2';
        ctx.textAlign = 'right';
        ctx.fillText(dayPayload.ticketCode || 'КОД: MAKMAFYA-2027', barX + barW - 20, barY + barH / 2 + 1);

        return cvs;
      }

      function loadPhotoForProof() {
        return new Promise((resolve) => {
          if (preloadImg.complete && preloadImg.naturalWidth > 0) {
            resolve(preloadImg);
            return;
          }
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = CONFIG.puzzlePhoto || 'media/richard-main.jpg';
        });
      }

      function ensureProofReady() {
        if (proofDataUrl && proofBlob && proofFile) {
          return Promise.resolve(true);
        }
        if (proofBuildPromise) return proofBuildPromise;
        proofBuildPromise = (async () => {
          const photoImg = await loadPhotoForProof();
          const cvs = buildMergedProofCanvas(photoImg, p);
          proofDataUrl = cvs.toDataURL('image/png');
          const blob = await new Promise((resolve) => cvs.toBlob(resolve, 'image/png'));
          if (blob) {
            proofBlob = blob;
            proofFile = new File([blob], 'makmafya-proof-2027.png', { type: 'image/png' });
          }
          return true;
        })();
        return proofBuildPromise;
      }

      function showProofStatus(rawMsg) {
        if (!statusEl) return;
        clearTimeout(statusTimer);
        let msg = rawMsg;
        if (msg === lastMessage) msg += '\u00A0';
        lastMessage = msg;
        statusEl.textContent = msg;
        statusTimer = setTimeout(() => {
          if (alive && statusEl) statusEl.textContent = msg.trim();
        }, 120);
      }

      function triggerDownload() {
        if (!proofBlob) return;
        const url = URL.createObjectURL(proofBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'makmafya-proof-2027.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      }

      async function copyProofToClipboard() {
        if (!proofBlob) return false;
        if (!navigator.clipboard?.write || typeof window.ClipboardItem !== 'function') {
          return false;
        }
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': Promise.resolve(proofBlob) })]);
          return true;
        } catch (_) {
          try {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': proofBlob })]);
            return true;
          } catch (_) {
            return false;
          }
        }
      }

      container.innerHTML = `
        <div class="card-box seq-reveal" style="margin-bottom:12px">
          ${p.paragraphs.map((txt) => `<p>${txt}</p>`).join('')}
        </div>
        <div class="coupon-card seq-reveal">
          <span class="coupon-card__badge">${p.ticketBadge}</span>
          <h2 class="coupon-card__title">${p.ticketTitle}</h2>
          <p class="coupon-card__desc">${p.ticketDesc}</p>
          ${p.ticketCode ? `<div class="coupon-card__code">${p.ticketCode}</div>` : ''}
        </div>
        <div style="margin-top:12px">
          <button type="button" id="finale-proof-btn" class="btn-primary">${p.proofBtnLabel || 'Сделать скрин и отправить пруф'}</button>
        </div>
        <div id="finale-proof-box" class="proof-box" hidden>
          <div class="proof-box__head">
            <span class="paint-preview__badge">СКРИН-ПРУФ ГОТОВ</span>
          </div>
          <div class="proof-shot-wrap">
            <img id="finale-proof-img" class="proof-shot-img" alt="Скрин собранного фото с салютами">
            <div id="finale-proof-shutter" class="proof-shutter" aria-hidden="true"></div>
          </div>
          <div id="finale-proof-status" class="proof-status" role="status" aria-live="polite"></div>
          <div class="proof-actions">
            ${
              tgDirectUrl
                ? `<a id="finale-tg-link" href="${tgDirectUrl}" target="_blank" rel="noopener" class="btn-primary tg-link-btn">${p.tgBtnLabel || 'Открыть чат @KERRRIGAN ↗'}</a>`
                : ''
            }
            <button type="button" id="finale-copy-again-btn" class="btn-primary btn-secondary">Скопировать / скачать скрин</button>
          </div>
          <p class="proof-hint">Если файл не прикрепился сам — зажми скрин выше пальцем (или ПКМ на компе) → «Скопировать / Сохранить» и отправь в чат.</p>
        </div>
        <div style="margin-top:10px">
          <button type="button" id="finale-close-btn" class="btn-primary btn-secondary">Вернуться к доске</button>
        </div>
      `;

      const proofBtn = container.querySelector('#finale-proof-btn');
      const proofBox = container.querySelector('#finale-proof-box');
      const proofImgEl = container.querySelector('#finale-proof-img');
      const shutterEl = container.querySelector('#finale-proof-shutter');
      const statusEl = container.querySelector('#finale-proof-status');
      const copyAgainBtn = container.querySelector('#finale-copy-again-btn');
      const tgLinkEl = container.querySelector('#finale-tg-link');

      // Заранее готовим PNG, чтобы при нажатии сохранить user gesture для Share/Clipboard
      ensureProofReady().catch(() => {});

      function revealMergedBoardBehind() {
        if (openedIds.size >= CONFIG.days.length && !isMergedView) {
          isMergedView = true;
          document.getElementById('calendar-grid')?.classList.add('is-merged');
          updateProgressUI();
          syncPuzzleSlices();
          spawnMergedFirework?.();
          setTimeout(() => isMergedView && spawnMergedFirework?.(), 220);
        }
      }

      proofBtn?.addEventListener('click', async () => {
        revealMergedBoardBehind();
        await ensureProofReady();
        if (!alive) return;

        if (proofImgEl && proofDataUrl) proofImgEl.src = proofDataUrl;
        if (proofBox) {
          proofBox.hidden = false;
          proofBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
        if (shutterEl) {
          shutterEl.classList.remove('is-flashing');
          void shutterEl.offsetWidth;
          shutterEl.classList.add('is-flashing');
        }
        haptic('success');

        if (navigator.share && proofFile && navigator.canShare?.({ files: [proofFile] })) {
          try {
            await navigator.share({
              files: [proofFile],
              title: 'Пруф · Адвент Макмафи',
              text: p.tgShareText || ''
            });
            showProofStatus('Отлично! Если выбрала Telegram — пруф уже улетел.');
            return;
          } catch (err) {
            if (err?.name === 'AbortError') {
              showProofStatus('Скрин готов! Жми «Открыть чат @KERRRIGAN» или «Скопировать / скачать».');
              return;
            }
          }
        }

        const copied = await copyProofToClipboard();
        if (copied) {
          showProofStatus('Скрин готов и скопирован! Жми «Открыть чат @KERRRIGAN» и вставь (Ctrl+V)');
        } else {
          triggerDownload();
          showProofStatus('Скрин сохранён! Отправь его @KERRRIGAN в Telegram (или зажми картинку выше)');
        }
      });

      copyAgainBtn?.addEventListener('click', async () => {
        await ensureProofReady();
        if (!alive) return;
        const copied = await copyProofToClipboard();
        if (copied) {
          haptic('success');
          showProofStatus('Скрин скопирован! Вставь его в чат @KERRRIGAN');
        } else {
          triggerDownload();
          haptic('success');
          showProofStatus('Скрин скачан! Можно отправить файл в Telegram');
        }
      });

      tgLinkEl?.addEventListener('click', (e) => {
        if (tgDirectUrl && window.Telegram?.WebApp?.openTelegramLink) {
          e.preventDefault();
          window.Telegram.WebApp.openTelegramLink(tgDirectUrl);
        }
      });

      container.querySelector('#finale-close-btn')?.addEventListener('click', () => {
        haptic('light');
        closeTopLayer(dialog);
      });

      return () => {
        alive = false;
        clearTimeout(statusTimer);
      };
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

  // Клик по самой всплывающей подсказке (удобно для теста с ПК или если лень трясти)
  document.getElementById('shake-whisper')?.addEventListener('click', () => {
    shakeOffSnow();
  });

  // ==========================================================================
  // Детектор встряхивания телефона (единый источник + фильтр гравитации, без ложных срабатываний)
  // ==========================================================================
  (() => {
    let tgAccelStarted = false;
    let tgAccelActive = false;

    let gx = 0;
    let gy = 0;
    let gz = 0;
    let warmupCount = 0;

    let peakCount = 0;
    let firstPeakAt = 0;
    let lastPeakAt = 0;
    let lastShakeTriggeredAt = 0;

    const ALPHA = 0.85;

    function processAccelSample(x, y, z) {
      if (x == null || y == null || z == null) return;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;

      if (warmupCount < 3) {
        if (warmupCount === 0) {
          gx = x;
          gy = y;
          gz = z;
        } else {
          gx = ALPHA * gx + (1 - ALPHA) * x;
          gy = ALPHA * gy + (1 - ALPHA) * y;
          gz = ALPHA * gz + (1 - ALPHA) * z;
        }
        warmupCount += 1;
        return;
      }

      gx = ALPHA * gx + (1 - ALPHA) * x;
      gy = ALPHA * gy + (1 - ALPHA) * y;
      gz = ALPHA * gz + (1 - ALPHA) * z;

      const gravMag = Math.hypot(gx, gy, gz);
      const unitScale = gravMag >= 0.5 && gravMag <= 2.0 ? 9.81 : 1;
      const linearMag = Math.hypot(x - gx, y - gy, z - gz) * unitScale;

      if (dialog?.open || loreDialog?.open) return;
      if (accumProgress <= 0.15) return;

      const now = Date.now();
      if (now - lastShakeTriggeredAt < 1800) return;

      if (linearMag > 11.5 && now - lastPeakAt >= 85) {
        if (peakCount === 0 || now - firstPeakAt > 750) {
          peakCount = 1;
          firstPeakAt = now;
        } else {
          peakCount += 1;
        }
        lastPeakAt = now;

        if (peakCount >= 3) {
          peakCount = 0;
          warmupCount = 0;
          lastShakeTriggeredAt = now;
          shakeOffSnow();
        }
      }
    }

    // 1. Нативный акселерометр Telegram Mini App (приоритетный источник)
    function startTgAccelerometer() {
      if (tgAccelStarted) return;
      const accel = window.Telegram?.WebApp?.Accelerometer;
      if (!accel) return;
      try {
        tgAccelStarted = true;
        accel.start?.({ refresh_rate: 60 });
        window.Telegram?.WebApp?.onEvent?.('accelerometerChanged', () => {
          tgAccelActive = true;
          processAccelSample(accel.x, accel.y, accel.z);
        });
      } catch (_) {
        tgAccelStarted = false;
      }
    }
    startTgAccelerometer();
    document.getElementById('tg-sdk')?.addEventListener('load', startTgAccelerometer, { once: true });

    // 2. Фоллбэк Web DeviceMotion (не смешивается с Telegram Accelerometer!)
    window.addEventListener('devicemotion', (e) => {
      if (tgAccelActive) return;
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc) return;
      processAccelSample(acc.x, acc.y, acc.z);
    });

    let iosPermRequested = false;
    document.addEventListener(
      'click',
      () => {
        if (iosPermRequested) return;
        iosPermRequested = true;
        if (typeof window.DeviceMotionEvent?.requestPermission === 'function') {
          window.DeviceMotionEvent.requestPermission().catch(() => {});
        }
      },
      { once: true }
    );
  })();

  document.getElementById('weather-slider')?.addEventListener('input', (e) => {
    applyWeatherStage(Number(e.target.value), { resetAccum: true });
  });

  document.getElementById('toggle-lock-mode')?.addEventListener('click', () => {
    bypassDateLocks = !bypassDateLocks;
    haptic('light');
    if (!bypassDateLocks) {
      applyWeatherStage(computeAutoWeatherStage(), { resetAccum: true });
    }
    updateToolbarUI();
    renderGrid();
  });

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
    const grid = document.getElementById('calendar-grid');
    grid?.classList.toggle('is-merged', isMergedView);
    updateProgressUI();
    setTimeout(syncPuzzleSlices, 370);
    if (isMergedView) {
      haptic('success');
      spawnMergedFirework?.();
      setTimeout(() => isMergedView && spawnMergedFirework?.(), 180);
      setTimeout(() => isMergedView && spawnMergedFirework?.(), 380);
    } else {
      haptic('light');
    }
  });

  const gridEl = document.getElementById('calendar-grid');
  if (gridEl && window.ResizeObserver) {
    new ResizeObserver(() => syncPuzzleSlices()).observe(gridEl);
  }
  window.addEventListener('resize', syncPuzzleSlices);

  hydrateHero();
  renderGrid();
  applyWeatherStage(weatherStage, { resetAccum: true });
  updateProgressUI();
  updateCountdown();
  setInterval(updateCountdown, 1000);
  initSnowCanvas();
  DailyMusic.init(weatherStage);
})();
