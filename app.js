(function () {
  'use strict';

  // Conditionally load popover polyfill only where native Popover API is absent
  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js').catch(() => {});
  }

  const SEASONS = ['spring', 'summer', 'rainy', 'autumn', 'winter'];
  const SEASON_META = {
    spring: { day: 'SPRING · DAY · 19°C', night: 'SPRING · NIGHT · 13°C' },
    summer: { day: 'SUMMER · DAY · 28°C', night: 'SUMMER · NIGHT · 22°C' },
    rainy: { day: 'RAINY · DAY · 20°C', night: 'RAINY · NIGHT · 17°C' },
    autumn: { day: 'AUTUMN · DAY · 14°C', night: 'AUTUMN · NIGHT · 8°C' },
    winter: { day: 'WINTER · DAY · -1°C', night: 'WINTER · NIGHT · -5°C' }
  };

  const WHISPERS = {
    tea: [
      'The shop owner pours a warm cup of roasted tea for you.',
      '"Take a slow breath—nothing is rushing you here."',
      'Steam rises gently from the counter kettle.'
    ],
    cat: [
      'The calico cat purrs softly and flicks its tail.',
      'The stall cat leans into your hand with sleepy eyes.'
    ],
    chime: [
      'The glass wind chime rings cleanly in the breeze.',
      'A gentle chime drifts across the meadow.'
    ],
    bell: [
      'Ding-ding! The old bicycle bell echoes softly.'
    ],
    sit: 'You take a quiet seat on the wooden bench beside the stall.',
    stand: 'You stand up beside the meadow path.',
    thought: 'Your thought lifts into the sky and drifts away gently.'
  };

  const canvas = document.getElementById('pixel-scene');
  const heroStage = document.getElementById('hero-stage');
  const badgeText = document.getElementById('season-badge-text');
  const presenceText = document.getElementById('presence-text');
  const whisperToast = document.getElementById('whisper-toast');

  const seasonButtons = Array.from(document.querySelectorAll('[data-season-btn]'));
  const timeButtons = Array.from(document.querySelectorAll('[data-time-btn]'));
  const emoteButtons = Array.from(document.querySelectorAll('[data-emote-btn]'));

  const autoCycleBtn = document.getElementById('auto-cycle-toggle');
  const motionToggleBtn = document.getElementById('motion-toggle');
  const motionLabel = document.getElementById('motion-label');
  const lanternBtn = document.getElementById('lantern-toggle');
  const sitBtn = document.getElementById('sit-toggle');

  const soundBtn = document.getElementById('sound-toggle');
  const soundLabel = document.getElementById('sound-label');
  const volMaster = document.getElementById('vol-master');
  const volWeather = document.getElementById('vol-weather');
  const volPad = document.getElementById('vol-pad');

  const zenBtn = document.getElementById('zen-toggle');
  const zenRestoreBtn = document.getElementById('zen-restore');

  const timerDisplay = document.getElementById('timer-display');
  const timerPillLabel = document.getElementById('timer-pill-label');
  const timerStartBtn = document.getElementById('timer-start-btn');
  const timerResetBtn = document.getElementById('timer-reset-btn');
  const timerPresetBtns = Array.from(document.querySelectorAll('[data-timer-mins]'));

  const thoughtForm = document.getElementById('thought-form');
  const thoughtInput = document.getElementById('thought-input');
  const thoughtPopover = document.getElementById('thought-popover');

  const renderer = new window.PixelSceneRenderer(canvas);
  const audio = new window.CozyAudioEngine();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let activeSeason = 'summer';
  let activeTimeOfDay = 'day';
  let userPaused = reducedMotionQuery.matches;
  let offscreenSkipped = false;
  let tabHidden = document.hidden;
  let autoCycle = false;
  let autoCycleElapsed = 0;
  const AUTO_CYCLE_SECONDS = 12;

  let rafId = null;
  let lastFrameTime = 0;

  function showWhisper(text) {
    whisperToast.textContent = text;
  }

  function pickWhisper(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function syncLanternUI() {
    const on = renderer.isLanternOn();
    lanternBtn.setAttribute('aria-pressed', String(on));
  }

  function syncMotionButtonUI() {
    motionLabel.textContent = userPaused ? 'Play' : 'Pause';
  }

  function updateReadout() {
    badgeText.textContent = SEASON_META[activeSeason][activeTimeOfDay];
  }

  function selectSeason(seasonKey, immediate = false) {
    if (!SEASON_META[seasonKey]) return;
    activeSeason = seasonKey;
    document.body.setAttribute('data-season', seasonKey);
    updateReadout();

    for (const btn of seasonButtons) {
      const match = btn.getAttribute('data-season-btn') === seasonKey;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    }

    renderer.setSeason(seasonKey, immediate || userPaused);
    audio.setContextState(activeSeason, activeTimeOfDay);
    syncLanternUI();

    if (userPaused || offscreenSkipped || tabHidden) {
      renderer.update(0);
      renderer.render();
    }
  }

  function selectTimeOfDay(mode, immediate = false) {
    if (mode !== 'day' && mode !== 'night') return;
    activeTimeOfDay = mode;
    document.body.setAttribute('data-time', mode);
    updateReadout();

    for (const btn of timeButtons) {
      const match = btn.getAttribute('data-time-btn') === mode;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    }

    renderer.setTimeOfDay(mode, immediate || userPaused);
    audio.setContextState(activeSeason, activeTimeOfDay);
    syncLanternUI();

    if (userPaused || offscreenSkipped || tabHidden) {
      renderer.update(0);
      renderer.render();
    }
  }

  // Anonymous zero-data presence (WebSocket when available, BroadcastChannel across tabs otherwise)
  const presence = new window.SanctuaryPresence((snapshot) => {
    renderer.setPlayerOutfit(snapshot.selfOutfit);
    renderer.setRemotePeers(snapshot.peers);

    if (snapshot.count <= 1) {
      presenceText.textContent = '1 quiet visitor (you)';
    } else if (snapshot.mode === 'live-ws') {
      presenceText.textContent = `${snapshot.count} quiet visitors here`;
    } else {
      presenceText.textContent = `${snapshot.count} open sanctuary tabs`;
    }
  });

  function shouldRunLoop() {
    return !userPaused && !offscreenSkipped && !tabHidden;
  }

  function tick(now) {
    if (!shouldRunLoop()) {
      rafId = null;
      return;
    }

    const dt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = now;

    if (autoCycle) {
      autoCycleElapsed += dt;
      if (autoCycleElapsed >= AUTO_CYCLE_SECONDS) {
        autoCycleElapsed = 0;
        if (activeTimeOfDay === 'day') {
          selectTimeOfDay('night', false);
        } else {
          const nextIdx = (SEASONS.indexOf(activeSeason) + 1) % SEASONS.length;
          selectTimeOfDay('day', false);
          selectSeason(SEASONS[nextIdx], false);
        }
      }
    }

    renderer.update(dt);
    renderer.render();
    rafId = window.requestAnimationFrame(tick);
  }

  function syncLoopState() {
    if (shouldRunLoop()) {
      if (rafId === null) {
        lastFrameTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    } else if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Season & Time buttons
  for (const btn of seasonButtons) {
    btn.addEventListener('click', () => {
      autoCycleElapsed = 0;
      selectSeason(btn.getAttribute('data-season-btn'), reducedMotionQuery.matches);
    });
  }

  for (const btn of timeButtons) {
    btn.addEventListener('click', () => {
      autoCycleElapsed = 0;
      selectTimeOfDay(btn.getAttribute('data-time-btn'), reducedMotionQuery.matches);
    });
  }

  // Emotes
  for (const btn of emoteButtons) {
    btn.addEventListener('click', () => {
      const emote = btn.getAttribute('data-emote-btn');
      renderer.triggerPlayerEmote(emote);
      presence.sendEmote(emote);
      if (emote === 'tea') {
        audio.playPour();
        showWhisper(pickWhisper(WHISPERS.tea));
      } else if (emote === 'cat') {
        renderer.triggerInteraction('cat');
        audio.playPurr();
        showWhisper(pickWhisper(WHISPERS.cat));
      } else if (emote === 'calm') {
        audio.playChime();
        showWhisper('You share a quiet moment of calm.');
      } else if (emote === 'wave') {
        showWhisper('You offer a gentle wave to anyone passing by.');
      }
      if (!shouldRunLoop()) renderer.render();
    });
  }

  // Sit / Stand bench toggle
  sitBtn.addEventListener('click', () => {
    const nextSit = !renderer.isPlayerSitting();
    renderer.setPlayerSitting(nextSit);
    sitBtn.setAttribute('aria-pressed', String(nextSit));
    sitBtn.textContent = nextSit ? 'Sitting' : 'Standing';
    showWhisper(nextSit ? WHISPERS.sit : WHISPERS.stand);
    if (!shouldRunLoop()) renderer.render();
  });

  // Lantern toggle
  function toggleLantern() {
    const next = !renderer.isLanternOn();
    renderer.setLantern(next);
    syncLanternUI();
    showWhisper(next ? 'Warm paper lantern glow fills the stall.' : 'The paper lantern rests softly.');
    if (!shouldRunLoop()) renderer.render();
  }
  lanternBtn.addEventListener('click', toggleLantern);

  // Canvas hit-testing interactions
  canvas.addEventListener('click', (event) => {
    const rect = canvas.getBoundingClientRect();
    const normX = (event.clientX - rect.left) / rect.width;
    const normY = (event.clientY - rect.top) / rect.height;
    const target = renderer.hitTest(normX, normY);

    if (target === 'lantern') {
      toggleLantern();
    } else if (target === 'bell') {
      renderer.triggerInteraction('bell');
      audio.playBell();
      showWhisper(pickWhisper(WHISPERS.bell));
    } else if (target === 'chime') {
      renderer.triggerInteraction('chime');
      audio.playChime();
      showWhisper(pickWhisper(WHISPERS.chime));
    } else if (target === 'cat') {
      renderer.triggerInteraction('cat');
      audio.playPurr();
      showWhisper(pickWhisper(WHISPERS.cat));
    } else if (target === 'bench') {
      sitBtn.click();
    } else if (target === 'tea') {
      renderer.triggerInteraction('tea');
      audio.playPour();
      showWhisper(pickWhisper(WHISPERS.tea));
    } else {
      toggleLantern();
    }
    if (!shouldRunLoop()) renderer.render();
  });

  // Auto cycle & Pause
  autoCycleBtn.addEventListener('click', () => {
    autoCycle = !autoCycle;
    autoCycleElapsed = 0;
    autoCycleBtn.setAttribute('aria-pressed', String(autoCycle));
    if (autoCycle && userPaused) {
      userPaused = false;
      syncMotionButtonUI();
      syncLoopState();
    }
  });

  motionToggleBtn.addEventListener('click', () => {
    userPaused = !userPaused;
    syncMotionButtonUI();
    syncLoopState();
  });

  // Audio controls & fallback progress var for older browsers
  soundBtn.addEventListener('click', async () => {
    const next = !audio.enabled;
    const ok = await audio.setEnabled(next);
    soundBtn.setAttribute('aria-pressed', String(ok));
    soundLabel.textContent = ok ? 'Sound: On' : 'Sound: Off';
    if (ok) {
      showWhisper('Ambient soundscape started softly.');
    }
  });

  function bindSlider(input, key) {
    const updateFallbackVar = () => {
      if (!CSS.supports('accent-color', 'auto')) {
        input.style.setProperty('--progress', `${input.value}%`);
      }
    };
    updateFallbackVar();
    input.addEventListener('input', () => {
      audio.setLevel(key, Number(input.value) / 100);
      updateFallbackVar();
    });
  }
  bindSlider(volMaster, 'master');
  bindSlider(volWeather, 'weather');
  bindSlider(volPad, 'pad');

  // Zen Mode
  function setZen(on) {
    document.body.classList.toggle('is-zen', on);
    zenBtn.setAttribute('aria-pressed', String(on));
    zenRestoreBtn.hidden = !on;
  }
  zenBtn.addEventListener('click', () => setZen(true));
  zenRestoreBtn.addEventListener('click', () => setZen(false));

  // Calm Focus Timer
  let timerSeconds = 25 * 60;
  let timerDuration = 25 * 60;
  let timerInterval = null;

  function renderTimer() {
    const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const s = String(timerSeconds % 60).padStart(2, '0');
    const formatted = `${m}:${s}`;
    timerDisplay.textContent = formatted;
    timerPillLabel.textContent = timerInterval ? formatted : 'Focus';
  }

  function stopTimer() {
    if (timerInterval) {
      window.clearInterval(timerInterval);
      timerInterval = null;
    }
    timerStartBtn.textContent = 'Start';
    renderTimer();
  }

  timerStartBtn.addEventListener('click', () => {
    if (timerInterval) {
      stopTimer();
      return;
    }
    timerStartBtn.textContent = 'Pause';
    timerInterval = window.setInterval(() => {
      if (timerSeconds > 0) {
        timerSeconds--;
        renderTimer();
      } else {
        stopTimer();
        audio.playTimerDone();
        showWhisper('Focus session complete. Stretch and enjoy some tea.');
      }
    }, 1000);
    renderTimer();
  });

  timerResetBtn.addEventListener('click', () => {
    stopTimer();
    timerSeconds = timerDuration;
    renderTimer();
  });

  for (const btn of timerPresetBtns) {
    btn.addEventListener('click', () => {
      stopTimer();
      timerDuration = Number(btn.getAttribute('data-timer-mins')) * 60;
      timerSeconds = timerDuration;
      renderTimer();
    });
  }

  // Release a Thought (ephemeral sky lantern, never saved)
  thoughtForm.addEventListener('submit', (event) => {
    event.preventDefault();
    thoughtInput.value = '';
    renderer.releaseThought();
    audio.playChime();
    showWhisper(WHISPERS.thought);
    if (typeof thoughtPopover.hidePopover === 'function') {
      thoughtPopover.hidePopover();
    } else {
      thoughtPopover.classList.remove(':popover-open');
    }
    if (!shouldRunLoop()) renderer.render();
  });

  // Gentle mouse parallax
  heroStage.addEventListener('pointermove', (event) => {
    if (userPaused || reducedMotionQuery.matches) return;
    const rect = heroStage.getBoundingClientRect();
    const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    renderer.setPointerParallax(normX);
  });
  heroStage.addEventListener('pointerleave', () => renderer.setPointerParallax(0));

  // Efficient off-screen & tab pause
  if ('contentVisibility' in document.documentElement.style) {
    heroStage.addEventListener('contentvisibilityautostatechange', (event) => {
      offscreenSkipped = Boolean(event.skipped);
      syncLoopState();
    });
  } else if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          offscreenSkipped = !entry.isIntersecting;
          syncLoopState();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(heroStage);
  }

  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    syncLoopState();
  });

  reducedMotionQuery.addEventListener('change', (event) => {
    userPaused = event.matches;
    if (userPaused) {
      autoCycle = false;
      autoCycleBtn.setAttribute('aria-pressed', 'false');
    }
    syncMotionButtonUI();
    syncLoopState();
  });

  syncMotionButtonUI();
  renderTimer();
  selectTimeOfDay('day', true);
  selectSeason('summer', true);
  renderer.render();
  syncLoopState();
})();
