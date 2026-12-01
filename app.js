(function () {
  'use strict';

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
  const whisperToast = document.getElementById('whisper-toast');
  const chatFeed = document.getElementById('chat-feed');

  const viewToggleBtn = document.getElementById('view-toggle');
  const viewLabel = document.getElementById('view-label');

  const seasonButtons = Array.from(document.querySelectorAll('[data-season-btn]'));
  const timeButtons = Array.from(document.querySelectorAll('[data-time-btn]'));
  const emoteButtons = Array.from(document.querySelectorAll('[data-emote-btn]'));
  const dpadButtons = Array.from(document.querySelectorAll('[data-dpad]'));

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

  const chatForm = document.getElementById('chat-form');
  const chatInput = document.getElementById('chat-input');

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

  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    optionsDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, optionsDialog);
    });
    optionsDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, optionsDialog)) optionsDialog.close();
    });
  }

  function loadStoredProfile() {
    try {
      const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore storage failures
    }
    return null;
  }

  function saveStoredProfile(profile) {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage failures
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
  const audio = new window.CozyAudioEngine();
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let viewMode = '2d'; // '2d' | '3d'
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

  function syncLanternUI() {
    const on = renderer.isLanternOn();
    lanternBtn.setAttribute('aria-pressed', String(on));
  }

  function syncMotionButtonUI() {
    motionLabel.textContent = userPaused ? 'Play' : 'Pause';
  }

  function syncSitUI() {
    const sitting = viewMode === '3d' ? fpRenderer.cam.sitting : renderer.isPlayerSitting();
    sitBtn.setAttribute('aria-pressed', String(sitting));
    sitBtn.textContent = sitting ? 'Sitting' : 'Standing';
  }

  function updateReadout() {
    badgeText.textContent = SEASON_META[activeSeason][activeTimeOfDay];
  }

  function renderActiveScene() {
    if (viewMode === '3d') {
      fpRenderer.render();
    } else {
      renderer.render();
    }
  }

  function setViewMode(mode) {
    if (mode !== '2d' && mode !== '3d') return;
    if (mode === viewMode) return;
    viewMode = mode;

    if (viewMode === '3d') {
      fpRenderer.syncFrom2DPlayer();
      canvas.width = 440;
      canvas.height = 240;
      canvas.classList.add('is-3d');
      viewToggleBtn.setAttribute('aria-pressed', 'true');
      viewLabel.textContent = '2D View';
      showWhisper('1st-Person 3D: Drag to look around, WASD to walk, Space to hop, click objects or visitors.');
    } else {
      fpRenderer.syncTo2DPlayer();
      canvas.width = 440;
      canvas.height = 240;
      canvas.classList.remove('is-3d');
      viewToggleBtn.setAttribute('aria-pressed', 'false');
      viewLabel.textContent = '1st Person';
      showWhisper('2D View: Use WASD / Arrows or click the grass to walk.');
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
        presenceText.textContent = '1 quiet visitor (you)';
      } else if (snapshot.mode === 'live-ws') {
        presenceText.textContent = `${snapshot.count} quiet visitors here`;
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
    const entities = viewMode === '3d' ? fpRenderer.getOverlayEntities() : renderer.getOverlayEntities();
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
  }

  function updateMovementInputs() {
    let x = 0;
    let y = 0;
    if (keysDown.has('KeyA') || touchDir.has('left')) x -= 1;
    if (keysDown.has('KeyD') || touchDir.has('right')) x += 1;
    if (keysDown.has('KeyW') || keysDown.has('ArrowUp') || touchDir.has('up')) y -= 1;
    if (keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchDir.has('down')) y += 1;

    if (viewMode === '3d') {
      let turn = 0;
      if (keysDown.has('ArrowLeft') || keysDown.has('KeyQ')) turn += 1;
      if (keysDown.has('ArrowRight') || keysDown.has('KeyE')) turn -= 1;
      // In 3D: fwd = -y (W=+1, S=-1), strafe = x (D=+1, A=-1)
      fpRenderer.setMovement(-y, x, turn);
    } else {
      if (keysDown.has('ArrowLeft')) x -= 1;
      if (keysDown.has('ArrowRight')) x += 1;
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
    if (viewMode === '3d') {
      fpRenderer.update(dt);
      fpRenderer.render();
    } else {
      renderer.render();
    }
    syncWorldOverlays();
    syncSitUI();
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
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || optionsDialog.open;
  }

  window.addEventListener('keydown', (event) => {
    if (isTypingTarget(event.target)) return;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) {
      event.preventDefault();
      keysDown.add(event.code);
      updateMovementInputs();
    } else if (event.code === 'Space' && viewMode === '3d') {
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

  // Touch D-pad handlers for phones/tablets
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

  // View toggle button (2D <-> 1st Person)
  viewToggleBtn.addEventListener('click', () => {
    setViewMode(viewMode === '2d' ? '3d' : '2d');
  });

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

  for (const btn of emoteButtons) {
    btn.addEventListener('click', () => {
      const emote = btn.getAttribute('data-emote-btn');
      renderer.triggerPlayerEmote(emote);
      presence.sendEmote(emote);
      if (emote === 'tea') {
        audio.playPour();
        showWhisper(pickWhisper(WHISPERS.tea));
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
    if (viewMode === '3d') {
      const nextSit = !fpRenderer.cam.sitting;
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

  function handleSceneHit(hit) {
    if (hit.kind === 'peer') {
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
      renderer.triggerInteraction('tea');
      audio.playPour();
      showWhisper(pickWhisper(WHISPERS.tea));
    } else if (hit.kind === 'walk' && viewMode === '2d') {
      renderer.setWalkTarget(hit.x, hit.y);
    }
  }

  // Canvas Pointer Drag-to-Look (3D) + Click Interaction (2D & 3D)
  let dragPointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let lastDragX = 0;
  let lastDragY = 0;
  let dragMoved = 0;

  canvas.addEventListener('pointerdown', (event) => {
    dragPointerId = event.pointerId;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    lastDragX = event.clientX;
    lastDragY = event.clientY;
    dragMoved = 0;
    if (viewMode === '3d' && canvas.setPointerCapture) {
      canvas.setPointerCapture(event.pointerId);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    if (viewMode === '3d' && dragPointerId === event.pointerId) {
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
    if (dragMoved > 8) return; // Was a drag-look gesture, not a tap

    if (viewMode === '3d') {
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

  // Options dialog & tabs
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
    showWhisper(`Welcome to the stall, ${currentProfile.name}. Click "1st Person" anytime to step inside!`);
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
  renderActiveScene();
  syncWorldOverlays();
  syncLoopState();

  if (!storedProfile) {
    syncAvatarFormFromProfile(currentProfile);
    switchOptionsTab('avatar');
    optionsDialog.showModal();
  }
})();
