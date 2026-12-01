(function () {
  'use strict';

  const SEASONS = ['spring', 'summer', 'rainy', 'autumn', 'winter'];
  const SEASON_META = {
    spring: { day: 'Spring · Day · 19°C', night: 'Spring · Night · 13°C' },
    summer: { day: 'Summer · Day · 28°C', night: 'Summer · Night · 22°C' },
    rainy: { day: 'Rainy · Day · 20°C', night: 'Rainy · Night · 17°C' },
    autumn: { day: 'Autumn · Day · 14°C', night: 'Autumn · Night · 8°C' },
    winter: { day: 'Winter · Day · -1°C', night: 'Winter · Night · -5°C' }
  };

  const MENU_CATALOG = {
    drinks: [
      { id: 'hojicha', name: 'Roasted Hojicha Tea', desc: 'Toasted green tea, nutty and soothing.' },
      { id: 'matcha', name: 'Warm Matcha Latte', desc: 'Whisked ceremonial matcha with steamed milk.' },
      { id: 'yuzu', name: 'Ginger Yuzu Tea', desc: 'Bright citrus peel and gentle ginger warmth.' },
      { id: 'ramune', name: 'Iced Ramune Soda', desc: 'Crisp chilled marble soda.' }
    ],
    foods: [
      { id: 'ramen', name: 'Shoyu Ramen Bowl', desc: 'Rich soy broth, handmade noodles & soft egg.' },
      { id: 'takoyaki', name: 'Takoyaki (6pc)', desc: 'Crisp golden bites with savory glaze.' },
      { id: 'taiyaki', name: 'Taiyaki Red Bean', desc: 'Warm fish-shaped pastry filled with sweet bean.' },
      { id: 'nikuman', name: 'Steamed Pork Bun', desc: 'Fluffy bun fresh out of the bamboo steamer.' },
      { id: 'mochi', name: 'Matcha Mochi', desc: 'Soft sweet rice cake dusted in green tea.' }
    ]
  };

  const WHISPERS = {
    cat: [
      'The calico cat purrs softly and flicks its tail.',
      'The stall cat leans into your hand with sleepy eyes.'
    ],
    chime: ['The glass wind chime rings cleanly in the breeze.'],
    bell: ['Ding-ding! The old bicycle bell echoes softly.'],
    sit: 'You take a quiet seat on the wooden bench beside the stall.',
    stand: 'You stand up on the meadow path.',
    thought: 'Your thought lifts into the sky and drifts away gently.'
  };

  const PROFILE_STORAGE_KEY = 'yatai-sanctuary-profile-v1';

  const canvas = document.getElementById('pixel-scene');
  const heroStage = document.getElementById('hero-stage');
  const overlaysEl = document.getElementById('world-overlays');
  const badgeText = document.getElementById('season-badge-text');
  const presenceText = document.getElementById('presence-text');
  const trainPill = document.getElementById('train-pill');
  const trainPillText = document.getElementById('train-pill-text');
  const whisperToast = document.getElementById('whisper-toast');
  const chatFeed = document.getElementById('chat-feed');

  const viewButtons = Array.from(document.querySelectorAll('[data-view-btn]'));
  const seasonButtons = Array.from(document.querySelectorAll('[data-season-btn]'));
  const timeButtons = Array.from(document.querySelectorAll('[data-time-btn]'));
  const emoteButtons = Array.from(document.querySelectorAll('[data-emote-btn]'));
  const dpadButtons = Array.from(document.querySelectorAll('[data-dpad]'));

  const autoCycleBtn = document.getElementById('auto-cycle-toggle');
  const motionToggleBtn = document.getElementById('motion-toggle');
  const iconPause = document.getElementById('icon-pause');
  const iconPlay = document.getElementById('icon-play');
  const lanternBtn = document.getElementById('lantern-toggle');
  const sitBtn = document.getElementById('sit-toggle');

  const soundBtn = document.getElementById('sound-toggle');
  const soundLabel = document.getElementById('sound-label');
  const volMaster = document.getElementById('vol-master');
  const volWeather = document.getElementById('vol-weather');
  const volPad = document.getElementById('vol-pad');

  const zenBtn = document.getElementById('zen-toggle');
  const zenRestoreBtn = document.getElementById('zen-restore');

  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');

  // Menu Cart & Cooking Timer elements
  const menuDialog = document.getElementById('menu-dialog');
  const menuOpenBtn = document.getElementById('menu-open-btn');
  const menuDrinksGrid = document.getElementById('menu-drinks-grid');
  const menuFoodsGrid = document.getElementById('menu-foods-grid');
  const menuStatusBanner = document.getElementById('menu-status-banner');
  const menuStatusText = document.getElementById('menu-status-text');
  const cookingPill = document.getElementById('cooking-pill');
  const cookingPillText = document.getElementById('cooking-pill-text');

  // Options modal
  const optionsDialog = document.getElementById('options-dialog');
  const optionsOpenBtn = document.getElementById('options-open-btn');
  const tabButtons = Array.from(document.querySelectorAll('[data-tab-btn]'));
  const tabPanels = Array.from(document.querySelectorAll('[data-tab-panel]'));

  const avatarForm = document.getElementById('avatar-form');
  const optName = document.getElementById('opt-name');
  const genderButtons = Array.from(document.querySelectorAll('[data-gender-btn]'));
  const outfitSwatches = Array.from(document.querySelectorAll('[data-outfit]'));
  const optOutfitColor = document.getElementById('opt-outfit-color');
  const hairSwatches = Array.from(document.querySelectorAll('[data-hair]'));
  const optHairColor = document.getElementById('opt-hair-color');
  const optHat = document.getElementById('opt-hat');

  const timerDisplay = document.getElementById('timer-display');
  const timerStartBtn = document.getElementById('timer-start-btn');
  const timerResetBtn = document.getElementById('timer-reset-btn');
  const timerPresetBtns = Array.from(document.querySelectorAll('[data-timer-mins]'));

  const thoughtForm = document.getElementById('thought-form');
  const thoughtInput = document.getElementById('thought-input');

  function setupDialogOutsideClose(dialog) {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
    dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) dialog.close(); });
  }
  setupDialogOutsideClose(optionsDialog);
  setupDialogOutsideClose(menuDialog);

  function loadStoredProfile() {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore
    }
    return null;
  }

  function saveStoredProfile(profile) {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore
    }
  }

  const storedProfile = loadStoredProfile();
  let currentProfile = storedProfile || {
    name: 'Traveler',
    gender: 'neutral',
    outfitColor: '#4a8a98',
    hairColor: '#241c1a',
    hat: 'auto'
  };

  const renderer = new window.PixelSceneRenderer(canvas);
  renderer.setPlayerProfile(currentProfile);
  const fpRenderer = new window.FirstPersonRenderer(canvas, renderer);
  fpRenderer.onZoneChange = (dest) => {
    renderer.setZone(dest);
    updateReadout();
    syncSitUI();
    showWhisper(
      dest === 'pier'
        ? 'Arrived at Seaside Pier! Explore the boardwalk & lighthouse, or ride the train back.'
        : 'Returned to Yatai Meadow! Walk the coastal road or visit the Yatai stall.'
    );
  };
  const audio = new window.CozyAudioEngine();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  // View mode starts in '2d' ("2d view is for focusing first entering")
  let viewMode = '2d'; // '2d' | '3d-third' | '3d-fpv'
  let activeSeason = 'summer';
  let activeTimeOfDay = 'day';
  let userPaused = false;
  let tabHidden = document.hidden;
  let autoCycle = false;
  let autoCycleElapsed = 0;
  const AUTO_CYCLE_SECONDS = 12;

  let rafId = null;
  let lastFrameTime = 0;
  const keysDown = new Set();
  const touchDir = new Set();
  const overlayNodes = new Map();
  const signNodes = new Map();

  // 30-second Single-Order Cooking State
  let activeOrder = null; // { itemName, endsAt, localTimer }
  let cookingUiTimer = null;
  const orderButtons = [];

  function showWhisper(text) {
    whisperToast.textContent = text;
  }

  function pickWhisper(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function pushChatFeed(name, text) {
    const li = document.createElement('li');
    const strong = document.createElement('strong');
    strong.textContent = name;
    li.appendChild(strong);
    li.appendChild(document.createTextNode(text));
    chatFeed.appendChild(li);
    while (chatFeed.children.length > 4) {
      chatFeed.removeChild(chatFeed.firstChild);
    }
  }

  function syncCookingUI() {
    if (!activeOrder) {
      cookingPill.hidden = true;
      menuStatusBanner.hidden = true;
      renderer.setCooking(false);
      fpRenderer.setCooking(false);
      for (const btn of orderButtons) {
        btn.disabled = false;
        btn.textContent = 'Order';
      }
      return;
    }

    const remMs = Math.max(0, activeOrder.endsAt - Date.now());
    const remSec = Math.ceil(remMs / 1000);
    renderer.setCooking(true);
    fpRenderer.setCooking(true);

    cookingPill.hidden = false;
    cookingPillText.textContent = `Cooking ${activeOrder.itemName} · ${remSec}s`;

    menuStatusBanner.hidden = false;
    menuStatusText.textContent = `Chef is cooking ${activeOrder.itemName} (${remSec}s left). Only one order per person at a time.`;

    for (const btn of orderButtons) {
      btn.disabled = true;
      btn.textContent = `Wait ${remSec}s`;
    }
  }

  function finishCookingLocally(itemName) {
    if (cookingUiTimer) {
      window.clearInterval(cookingUiTimer);
      cookingUiTimer = null;
    }
    if (activeOrder && activeOrder.localTimer) {
      window.clearTimeout(activeOrder.localTimer);
    }
    activeOrder = null;
    syncCookingUI();
    renderer.triggerInteraction('tea');
    renderer.triggerPlayerEmote('tea');
    audio.playTimerDone();
    showWhisper(`Your ${itemName} is ready! Enjoy it warm by the stall.`);
  }

  function startCookingCountdown(itemName, durationMs, useLocalFallback) {
    if (cookingUiTimer) window.clearInterval(cookingUiTimer);
    if (activeOrder && activeOrder.localTimer) window.clearTimeout(activeOrder.localTimer);

    activeOrder = {
      itemName,
      endsAt: Date.now() + durationMs,
      localTimer: useLocalFallback
        ? window.setTimeout(() => finishCookingLocally(itemName), durationMs)
        : null
    };

    syncCookingUI();
    cookingUiTimer = window.setInterval(syncCookingUI, 250);
  }

  function renderMenuItems() {
    const buildGrid = (items, container) => {
      container.innerHTML = '';
      for (const item of items) {
        const card = document.createElement('div');
        card.className = 'menu-card';

        const info = document.createElement('div');
        info.className = 'menu-card-info';
        const title = document.createElement('div');
        title.className = 'menu-card-title';
        title.textContent = item.name;
        const desc = document.createElement('div');
        desc.className = 'menu-card-desc';
        desc.textContent = item.desc;
        info.appendChild(title);
        info.appendChild(desc);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dock-btn is-active';
        btn.textContent = 'Order';
        btn.addEventListener('click', () => {
          if (activeOrder) {
            syncCookingUI();
            return;
          }
          audio.playPour();
          const sentToWs = presence.sendOrder(item.id);
          if (!sentToWs) {
            // Solo/offline 30s local cooking countdown
            startCookingCountdown(item.name, 30000, true);
            showWhisper(`Ordered ${item.name} — the chef is cooking (30s).`);
          }
        });
        orderButtons.push(btn);

        card.appendChild(info);
        card.appendChild(btn);
        container.appendChild(card);
      }
    };
    buildGrid(MENU_CATALOG.drinks, menuDrinksGrid);
    buildGrid(MENU_CATALOG.foods, menuFoodsGrid);
  }
  renderMenuItems();

  function syncLanternUI() {
    const on = renderer.isLanternOn();
    lanternBtn.setAttribute('aria-pressed', String(on));
  }

  function syncMotionButtonUI() {
    if (iconPause) iconPause.hidden = userPaused;
    if (iconPlay) iconPlay.hidden = !userPaused;
    motionToggleBtn.setAttribute('aria-pressed', String(userPaused));
    motionToggleBtn.setAttribute('aria-label', userPaused ? 'Play animation' : 'Pause animation');
    motionToggleBtn.title = userPaused ? 'Play' : 'Pause';
  }

  function syncSitUI() {
    const sitting = viewMode === '2d' ? renderer.isPlayerSitting() : fpRenderer.avatar.sitting;
    sitBtn.setAttribute('aria-pressed', String(sitting));
    sitBtn.textContent = sitting ? 'Sitting' : 'Standing';
  }

  function syncEmoteUI() {
    const activeEmote = renderer.player.emote;
    for (const btn of emoteButtons) {
      const match = btn.getAttribute('data-emote-btn') === activeEmote;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    }
  }

  function updateReadout() {
    const placeLabel = fpRenderer.zone === 'pier' ? 'Seaside Pier' : 'Yatai Meadow';
    badgeText.textContent = `${placeLabel} · ${SEASON_META[activeSeason][activeTimeOfDay]}`;
    if (trainPillText) {
      trainPillText.textContent = fpRenderer.zone === 'pier' ? 'Train → Yatai Meadow' : 'Train → Seaside Pier';
    }
  }

  function renderActiveScene() {
    if (viewMode === '2d') {
      renderer.render();
    } else {
      fpRenderer.render();
    }
  }

  function setViewMode(mode) {
    if (mode !== '2d' && mode !== '3d-third' && mode !== '3d-fpv') return;
    const prevMode = viewMode;
    viewMode = mode;

    for (const btn of viewButtons) {
      const match = btn.getAttribute('data-view-btn') === mode;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    }

    canvas.width = 440;
    canvas.height = 240;

    if (mode === '2d') {
      if (prevMode !== '2d') fpRenderer.syncTo2DPlayer();
      canvas.classList.remove('is-3d');
      showWhisper('2D View: Use WASD / Arrows or click the grass to walk.');
    } else {
      if (prevMode === '2d') fpRenderer.syncFrom2DPlayer();
      fpRenderer.setPerspective(mode === '3d-fpv' ? 'fpv' : 'third');
      canvas.classList.add('is-3d');
      showWhisper(
        mode === '3d-third'
          ? '3D Body: W/S walk forward/back, A/D or drag orbit camera, click grass to walk.'
          : '3D FPV: W/S walk forward/back, A/D or drag look around, click grass to walk.'
      );
    }

    renderActiveScene();
    syncWorldOverlays();
    syncSitUI();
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

    if (userPaused || tabHidden) {
      renderer.update(0);
      renderActiveScene();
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

    if (userPaused || tabHidden) {
      renderer.update(0);
      renderActiveScene();
    }
  }

  const presence = new window.SanctuaryPresence({
    initialProfile: currentProfile,
    onPresence: (snapshot) => {
      renderer.setRemotePeers(snapshot.peers);
      if (snapshot.count <= 1) {
        presenceText.textContent = '1 visitor (you)';
      } else if (snapshot.mode === 'live-ws') {
        presenceText.textContent = `${snapshot.count} visitors here`;
      } else {
        presenceText.textContent = `${snapshot.count} open tabs`;
      }
    },
    onChat: (msg) => {
      if (!msg || !msg.text) return;
      pushChatFeed(msg.name || 'Traveler', msg.text);
      if (msg.id === presence.selfId) {
        renderer.showPlayerChat(msg.text);
      }
    },
    onInteract: (msg) => {
      if (!msg) return;
      if (msg.targetId === presence.selfId) {
        audio.playChime();
        renderer.triggerInteraction('peer');
        showWhisper(`${msg.fromName || 'A visitor'} waved warmly at you.`);
      }
    },
    onOrderEvent: (msg) => {
      if (msg.type === 'order_started') {
        startCookingCountdown(msg.itemName, msg.durationMs || 30000, false);
        showWhisper(`Ordered ${msg.itemName} — the chef is cooking (30s).`);
      } else if (msg.type === 'order_rejected') {
        const sec = Math.ceil((msg.remainingMs || 1000) / 1000);
        showWhisper(`Please wait ${sec}s — your ${msg.itemName || 'dish'} is still cooking.`);
      } else if (msg.type === 'order_ready') {
        finishCookingLocally(msg.itemName);
      }
    }
  });

  function syncAvatarFormFromProfile(p) {
    optName.value = p.name || 'Traveler';
    optOutfitColor.value = p.outfitColor || '#4a8a98';
    optHairColor.value = p.hairColor || '#241c1a';
    optHat.value = p.hat || 'auto';

    for (const btn of genderButtons) {
      const match = btn.getAttribute('data-gender-btn') === p.gender;
      btn.classList.toggle('is-active', match);
      btn.setAttribute('aria-pressed', String(match));
    }
    for (const sw of outfitSwatches) {
      sw.classList.toggle('is-active', sw.getAttribute('data-outfit') === p.outfitColor);
    }
    for (const sw of hairSwatches) {
      sw.classList.toggle('is-active', sw.getAttribute('data-hair') === p.hairColor);
    }
  }

  function applyLiveProfileDraft(draft) {
    currentProfile = Object.assign({}, currentProfile, draft);
    renderer.setPlayerProfile(currentProfile);
    presence.sendProfile(currentProfile);
    if (!shouldRunLoop()) renderActiveScene();
  }

  function syncWorldOverlays() {
    const entities = viewMode === '2d' ? renderer.getOverlayEntities() : fpRenderer.getOverlayEntities();
    const seen = new Set();

    for (const ent of entities) {
      seen.add(ent.id);
      let node = overlayNodes.get(ent.id);
      if (!node) {
        const wrap = document.createElement('div');
        wrap.className = 'player-tag-wrap';
        const bubble = document.createElement('div');
        bubble.className = 'player-chat-bubble';
        bubble.hidden = true;
        const nameEl = document.createElement('div');
        nameEl.className = ent.isYou ? 'player-nameplate is-you' : 'player-nameplate';
        wrap.appendChild(bubble);
        wrap.appendChild(nameEl);
        overlaysEl.appendChild(wrap);
        node = { wrap, bubble, nameEl };
        overlayNodes.set(ent.id, node);
      }

      node.wrap.style.left = `${ent.sx.toFixed(1)}px`;
      node.wrap.style.top = `${ent.sy.toFixed(1)}px`;
      node.nameEl.textContent = ent.isYou ? `${ent.name} (You)` : ent.name;

      if (ent.chat) {
        node.bubble.textContent = ent.chat;
        node.bubble.hidden = false;
      } else {
        node.bubble.hidden = true;
      }
    }

    for (const [id, node] of overlayNodes.entries()) {
      if (!seen.has(id)) {
        node.wrap.remove();
        overlayNodes.delete(id);
      }
    }

    for (const [id, node] of signNodes.entries()) {
      node.btn.remove();
      signNodes.delete(id);
    }
  }

  function updateMovementInputs() {
    if (viewMode !== '2d') {
      let fwd = 0;
      let turn = 0;
      if (keysDown.has('KeyW') || keysDown.has('ArrowUp') || touchDir.has('up')) fwd += 1;
      if (keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchDir.has('down')) fwd -= 1;
      if (keysDown.has('KeyA') || keysDown.has('ArrowLeft') || touchDir.has('left')) turn += 1;
      if (keysDown.has('KeyD') || keysDown.has('ArrowRight') || touchDir.has('right')) turn -= 1;
      fpRenderer.setMovement(fwd, 0, turn);
    } else {
      let x = 0;
      let y = 0;
      if (keysDown.has('KeyA') || keysDown.has('ArrowLeft') || touchDir.has('left')) x -= 1;
      if (keysDown.has('KeyD') || keysDown.has('ArrowRight') || touchDir.has('right')) x += 1;
      if (keysDown.has('KeyW') || keysDown.has('ArrowUp') || touchDir.has('up')) y -= 1;
      if (keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchDir.has('down')) y += 1;
      renderer.setInputVector(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
    }
  }

  function shouldRunLoop() {
    return !userPaused && !tabHidden;
  }

  function tick(now) {
    if (!shouldRunLoop()) {
      rafId = null;
      return;
    }

    const rawDt = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = now;
    const dt = reducedMotionQuery.matches ? rawDt * 0.35 : rawDt;

    if (autoCycle) {
      autoCycleElapsed += rawDt;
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
    if (viewMode !== '2d') {
      fpRenderer.update(dt);
      fpRenderer.render();
    } else {
      renderer.render();
    }
    syncWorldOverlays();
    syncSitUI();
    syncEmoteUI();
    presence.sendMove(renderer.getPlayerPose());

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

  function isTypingTarget(target) {
    if (!target) return false;
    const tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || optionsDialog.open || menuDialog.open;
  }

  window.addEventListener('keydown', (event) => {
    if (isTypingTarget(event.target)) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      keysDown.add(event.code);
      updateMovementInputs();
    } else if (event.code === 'Space' && viewMode !== '2d') {
      event.preventDefault();
      fpRenderer.jump();
    } else if (event.key === 'Enter' && document.activeElement !== chatInput) {
      chatInput.focus();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (keysDown.delete(event.code)) {
      updateMovementInputs();
    }
  });

  window.addEventListener('blur', () => {
    keysDown.clear();
    touchDir.clear();
    updateMovementInputs();
  });

  for (const btn of dpadButtons) {
    const dir = btn.getAttribute('data-dpad');
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      touchDir.add(dir);
      updateMovementInputs();
    });
    const release = () => {
      touchDir.delete(dir);
      updateMovementInputs();
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  }

  for (const btn of viewButtons) {
    btn.addEventListener('click', () => {
      setViewMode(btn.getAttribute('data-view-btn'));
    });
  }

  menuOpenBtn.addEventListener('click', () => {
    syncCookingUI();
    menuDialog.showModal();
  });

  menuDialog.addEventListener('close', () => {
    menuDialog.returnValue = '';
  });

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

  for (const btn of emoteButtons) {
    btn.addEventListener('click', () => {
      const emote = btn.getAttribute('data-emote-btn');
      renderer.triggerPlayerEmote(emote);
      syncEmoteUI();
      presence.sendEmote(emote);
      if (emote === 'tea') {
        audio.playPour();
        showWhisper('You sip a warm cup of tea.');
      } else if (emote === 'calm') {
        audio.playChime();
        showWhisper('You share a quiet moment of calm.');
      } else if (emote === 'wave') {
        showWhisper('You offer a friendly wave to everyone nearby.');
      }
      if (!shouldRunLoop()) renderActiveScene();
    });
  }

  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = '';
    renderer.showPlayerChat(text);
    presence.sendChat(text);
    if (presence.mode !== 'live-ws') {
      pushChatFeed(currentProfile.name, text);
    }
    syncWorldOverlays();
  });

  sitBtn.addEventListener('click', () => {
    if (viewMode !== '2d') {
      const nextSit = !fpRenderer.avatar.sitting;
      fpRenderer.setSitting(nextSit);
      showWhisper(nextSit ? WHISPERS.sit : WHISPERS.stand);
    } else {
      const nextSit = !renderer.isPlayerSitting();
      renderer.setPlayerSitting(nextSit);
      showWhisper(nextSit ? WHISPERS.sit : WHISPERS.stand);
    }
    syncSitUI();
    presence.sendMove(renderer.getPlayerPose());
    if (!shouldRunLoop()) {
      renderActiveScene();
      syncWorldOverlays();
    }
  });

  function toggleLantern() {
    const next = !renderer.isLanternOn();
    renderer.setLantern(next);
    syncLanternUI();
    showWhisper(next ? 'Warm paper lantern glow fills the stall.' : 'The paper lantern rests softly.');
    if (!shouldRunLoop()) renderActiveScene();
  }
  lanternBtn.addEventListener('click', toggleLantern);

  function triggerTrainTravel() {
    if (viewMode === '2d') {
      const nextZone = renderer.zone === 'yatai' ? 'pier' : 'yatai';
      renderer.setZone(nextZone);
      fpRenderer.setZone(nextZone);
      updateReadout();
      audio.playBell();
      showWhisper(nextZone === 'pier' ? 'Arrived at Seaside Pier via Enoden Train!' : 'Returned to Yatai Meadow via Enoden Train!');
      if (!shouldRunLoop()) renderActiveScene();
      return;
    }
    if (fpRenderer.boardTrain()) {
      audio.playBell();
      showWhisper(
        fpRenderer.zone === 'yatai'
          ? 'Riding Enoden Coastal Train to Seaside Pier...'
          : 'Riding Enoden Coastal Train back to Yatai Meadow...'
      );
      if (!shouldRunLoop()) renderActiveScene();
    }
  }

  if (trainPill) {
    trainPill.addEventListener('click', triggerTrainTravel);
  }

  function handleSceneHit(hit) {
    if (hit.kind === 'train') {
      triggerTrainTravel();
    } else if (hit.kind === 'peer') {
      const peer = hit.peer;
      renderer.triggerInteraction('peer', peer.x, peer.y);
      renderer.triggerPlayerEmote('wave');
      presence.sendEmote('wave');
      presence.sendInteract(peer.id, 'wave');
      audio.playChime();
      showWhisper(`You waved hello to ${(peer.profile && peer.profile.name) || 'a visitor'}.`);
    } else if (hit.kind === 'lantern') {
      toggleLantern();
    } else if (hit.kind === 'bell') {
      renderer.triggerInteraction('bell');
      audio.playBell();
      showWhisper(pickWhisper(WHISPERS.bell));
    } else if (hit.kind === 'chime') {
      renderer.triggerInteraction('chime');
      audio.playChime();
      showWhisper(pickWhisper(WHISPERS.chime));
    } else if (hit.kind === 'cat') {
      renderer.triggerInteraction('cat');
      audio.playPurr();
      showWhisper(pickWhisper(WHISPERS.cat));
    } else if (hit.kind === 'bench') {
      sitBtn.click();
    } else if (hit.kind === 'tea') {
      syncCookingUI();
      menuDialog.showModal();
    } else if (hit.kind === 'walk') {
      if (viewMode === '2d') {
        renderer.setWalkTarget(hit.x, hit.y);
      } else {
        fpRenderer.setWalkTarget(hit.wx, hit.wz);
      }
    }
  }

  let dragPointerId = null;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragMoved = 0;

  canvas.addEventListener('pointerdown', (event) => {
    dragPointerId = event.pointerId;
    lastDragX = event.clientX;
    lastDragY = event.clientY;
    dragMoved = 0;
    if (viewMode !== '2d' && canvas.setPointerCapture) {
      canvas.setPointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (viewMode !== '2d' && dragPointerId === event.pointerId) {
      const dx = event.clientX - lastDragX;
      const dy = event.clientY - lastDragY;
      dragMoved += Math.hypot(dx, dy);
      lastDragX = event.clientX;
      lastDragY = event.clientY;
      fpRenderer.lookBy(-dx * 0.0065, -dy * 0.005);
      if (!shouldRunLoop()) renderActiveScene();
      return;
    }

    if (viewMode === '2d' && !userPaused && !reducedMotionQuery.matches) {
      const rect = heroStage.getBoundingClientRect();
      const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      renderer.setPointerParallax(normX);
    }
  });

  canvas.addEventListener('pointerup', (event) => {
    if (dragPointerId !== event.pointerId) return;
    dragPointerId = null;
    if (dragMoved > 8) return;

    if (viewMode !== '2d') {
      const rect = canvas.getBoundingClientRect();
      const hit = fpRenderer.hitTestCenter(
        (event.clientX - rect.left) / rect.width,
        (event.clientY - rect.top) / rect.height
      );
      handleSceneHit(hit);
    } else {
      const hit = renderer.hitTestClient(event.clientX, event.clientY);
      handleSceneHit(hit);
    }
    if (!shouldRunLoop()) renderActiveScene();
  });

  canvas.addEventListener('pointercancel', () => {
    dragPointerId = null;
  });

  heroStage.addEventListener('pointerleave', () => renderer.setPointerParallax(0));

  function switchOptionsTab(tabName) {
    for (const btn of tabButtons) {
      const active = btn.getAttribute('data-tab-btn') === tabName;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    }
    for (const panel of tabPanels) {
      panel.hidden = panel.getAttribute('data-tab-panel') !== tabName;
    }
  }

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => {
      switchOptionsTab(btn.getAttribute('data-tab-btn'));
    });
  }

  optionsOpenBtn.addEventListener('click', () => {
    syncAvatarFormFromProfile(currentProfile);
    switchOptionsTab('avatar');
    optionsDialog.showModal();
  });

  optionsDialog.addEventListener('close', () => {
    optionsDialog.returnValue = '';
  });

  for (const btn of genderButtons) {
    btn.addEventListener('click', () => {
      applyLiveProfileDraft({ gender: btn.getAttribute('data-gender-btn') });
      syncAvatarFormFromProfile(currentProfile);
    });
  }

  for (const sw of outfitSwatches) {
    sw.addEventListener('click', () => {
      applyLiveProfileDraft({ outfitColor: sw.getAttribute('data-outfit') });
      syncAvatarFormFromProfile(currentProfile);
    });
  }

  optOutfitColor.addEventListener('input', () => {
    applyLiveProfileDraft({ outfitColor: optOutfitColor.value });
  });

  for (const sw of hairSwatches) {
    sw.addEventListener('click', () => {
      applyLiveProfileDraft({ hairColor: sw.getAttribute('data-hair') });
      syncAvatarFormFromProfile(currentProfile);
    });
  }

  optHairColor.addEventListener('input', () => {
    applyLiveProfileDraft({ hairColor: optHairColor.value });
  });

  optHat.addEventListener('change', () => {
    applyLiveProfileDraft({ hat: optHat.value });
  });

  avatarForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const cleanName = optName.value.trim().slice(0, 14) || 'Traveler';
    applyLiveProfileDraft({
      name: cleanName,
      outfitColor: optOutfitColor.value,
      hairColor: optHairColor.value,
      hat: optHat.value
    });
    saveStoredProfile(currentProfile);
    syncWorldOverlays();
    optionsDialog.close('save');
    showWhisper(`Welcome to the stall, ${currentProfile.name}. Click "Menu" to order food or switch to 3D Body / 3D FPV!`);
  });

  autoCycleBtn.addEventListener('click', () => {
    autoCycle = !autoCycle;
    autoCycleElapsed = 0;
    autoCycleBtn.setAttribute('aria-pressed', String(autoCycle));
    autoCycleBtn.textContent = autoCycle ? 'Auto: On' : 'Auto: Off';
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

  soundBtn.addEventListener('click', async () => {
    const next = !audio.enabled;
    const ok = await audio.setEnabled(next);
    soundBtn.setAttribute('aria-pressed', String(ok));
    soundLabel.textContent = ok ? 'Sound: On' : 'Sound: Off';
    if (ok) showWhisper('Ambient soundscape started softly.');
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

  function setZen(on) {
    document.body.classList.toggle('is-zen', on);
    zenBtn.setAttribute('aria-pressed', String(on));
    zenRestoreBtn.hidden = !on;
  }
  zenBtn.addEventListener('click', () => setZen(true));
  zenRestoreBtn.addEventListener('click', () => setZen(false));

  let timerSeconds = 25 * 60;
  let timerDuration = 25 * 60;
  let timerInterval = null;

  function renderTimer() {
    const m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const s = String(timerSeconds % 60).padStart(2, '0');
    timerDisplay.textContent = `${m}:${s}`;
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

  thoughtForm.addEventListener('submit', (event) => {
    event.preventDefault();
    thoughtInput.value = '';
    renderer.releaseThought();
    audio.playChime();
    optionsDialog.close();
    showWhisper(WHISPERS.thought);
    if (!shouldRunLoop()) renderActiveScene();
  });

  document.addEventListener('visibilitychange', () => {
    tabHidden = document.hidden;
    syncLoopState();
  });

  reducedMotionQuery.addEventListener('change', () => {
    if (reducedMotionQuery.matches) renderer.setPointerParallax(0);
  });

  syncMotionButtonUI();
  syncSitUI();
  renderTimer();
  selectTimeOfDay('day', true);
  selectSeason('summer', true);
  setViewMode('2d');
  syncLoopState();

  if (!storedProfile) {
    syncAvatarFormFromProfile(currentProfile);
    switchOptionsTab('avatar');
    optionsDialog.showModal();
  }
})();
