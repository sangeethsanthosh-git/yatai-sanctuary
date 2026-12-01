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
  const enterTrainBtn = document.getElementById('enter-train-btn');
  const enterTrainLabel = document.getElementById('enter-train-label');
  const minimapCanvas = document.getElementById('minimap-canvas');
  const minimapDirBtn = document.getElementById('minimap-dir-btn');
  const minimapDirText = document.getElementById('minimap-dir-text');
  const mapOpenBtn = document.getElementById('map-open-btn');
  const mapDialog = document.getElementById('map-dialog');
  const mapCloseBtn = document.getElementById('map-close-btn');
  const fullmapCanvas = document.getElementById('fullmap-canvas');
  const mapPlacesGrid = document.getElementById('map-places-grid');
  const mapWaypointNote = document.getElementById('map-waypoint-note');
  const pmNearbyBtn = document.getElementById('pm-nearby-btn');
  const pmNearbyLabel = document.getElementById('pm-nearby-label');
  const pmDialog = document.getElementById('pm-dialog');
  const pmTitle = document.getElementById('pm-title');
  const pmCloseBtn = document.getElementById('pm-close-btn');
  const pmThread = document.getElementById('pm-thread');
  const pmForm = document.getElementById('pm-form');
  const pmInput = document.getElementById('pm-input');
  const topRightStack = document.getElementById('top-right-stack');
  const mobileTrayToggle = document.getElementById('mobile-tray-toggle');
  const hudBottom = document.getElementById('hud-bottom');
  const mobileChatToggle = document.getElementById('mobile-chat-toggle');
  const whisperToast = document.getElementById('whisper-toast');
  const chatFeed = document.getElementById('chat-feed');

  const viewButtons = Array.from(document.querySelectorAll('[data-view-btn]'));
  const viewSelect = document.getElementById('view-select');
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
  const artBtn = document.getElementById('art-toggle');
  const artLabel = document.getElementById('art-label');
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
  const libraryDialog = document.getElementById('library-dialog');
  const libraryBooksGrid = document.getElementById('library-books-grid');
  const libraryBookTitle = document.getElementById('library-book-title');
  const libraryBookBody = document.getElementById('library-book-body');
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
  setupDialogOutsideClose(libraryDialog);
  if (mapDialog) setupDialogOutsideClose(mapDialog);
  if (pmDialog) setupDialogOutsideClose(pmDialog);

  const privateThreads = new Map();
  let activePmPeer = null;
  let nearbyPeer = null;

  function renderPmThread(peerId) {
    if (!pmThread) return;
    pmThread.innerHTML = '';
    const msgs = privateThreads.get(peerId) || [];
    if (msgs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'menu-card-desc';
      empty.textContent = 'Only you and this visitor can see messages sent here.';
      pmThread.appendChild(empty);
      return;
    }
    for (const m of msgs) {
      const bubble = document.createElement('div');
      bubble.className = 'pm-msg' + (m.mine ? ' is-mine' : '');
      bubble.textContent = m.mine ? `You: ${m.text}` : `${m.fromName}: ${m.text}`;
      pmThread.appendChild(bubble);
    }
    pmThread.scrollTop = pmThread.scrollHeight;
  }

  function openPrivateChat(peer) {
    if (!peer || !pmDialog) return;
    activePmPeer = peer;
    const name = (peer.profile && peer.profile.name) || 'Visitor';
    if (pmTitle) pmTitle.textContent = `Private Chat · ${name}`;
    renderPmThread(peer.id);
    pmDialog.showModal();
    if (pmInput) pmInput.focus();
  }

  function getNearestPeer() {
    if (!renderer.remotePeersMap || renderer.remotePeersMap.size === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (const peer of renderer.remotePeersMap.values()) {
      const d = viewMode === '2d'
        ? Math.hypot(peer.x - renderer.player.x, peer.y - renderer.player.y)
        : Math.hypot((peer.x - 220) * 0.17 - fpRenderer.avatar.x, ((peer.y - 198) * 0.68 + 1.2) - fpRenderer.avatar.z);
      const maxRange = viewMode === '2d' ? 38 : 4.8;
      if (d <= maxRange && d < bestDist) {
        bestDist = d;
        best = peer;
      }
    }
    return best;
  }

  function syncProximityPmBtn() {
    nearbyPeer = getNearestPeer();
    if (!pmNearbyBtn) return;
    if (!nearbyPeer) {
      pmNearbyBtn.hidden = true;
      return;
    }
    const name = (nearbyPeer.profile && nearbyPeer.profile.name) || 'Visitor';
    if (pmNearbyLabel) pmNearbyLabel.textContent = `Message ${name} (Private)`;
    pmNearbyBtn.hidden = false;
  }

  if (pmNearbyBtn) pmNearbyBtn.addEventListener('click', () => { if (nearbyPeer) openPrivateChat(nearbyPeer); });
  if (pmCloseBtn && pmDialog) pmCloseBtn.addEventListener('click', () => pmDialog.close());
  if (pmForm) {
    pmForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!activePmPeer || !pmInput) return;
      const text = pmInput.value.trim();
      if (!text) return;
      pmInput.value = '';
      presence.sendPrivateChat(activePmPeer.id, text);
    });
  }

  const WORLD_PLACES = [
    { id: 'yatai', name: 'Yatai Tea Stall', short: 'Yatai', x: 0, z: 2.5, color: '#e26c56' },
    { id: 'library', name: 'Hillside Library', short: 'Library', x: 13.5, z: -5.5, color: '#d49a56' },
    { id: 'bakery', name: 'Seaside Bakery', short: 'Bakery', x: 17.9, z: -13.5, color: '#38b2c4' },
    { id: 'vending', name: 'Sakura Vending', short: 'Vending', x: -10.8, z: -6.2, color: '#f28ca8' },
    { id: 'crossing', name: 'Kamakura Station', short: 'Station', x: 7.2, z: -20.2, color: '#ecc648' },
    { id: 'pier', name: 'Seaside Pier', short: 'Pier', x: 26.5, z: 2.0, color: '#4c96d7' },
    { id: 'city', name: 'West Harbor City', short: 'City', x: -56.0, z: -4.0, color: '#94a3b8' },
    { id: 'forest', name: 'Emerald Forest', short: 'Forest', x: 4.0, z: 36.0, color: '#46a868' },
    { id: 'mountains', name: 'Alpine Mountains', short: 'Mountains', x: -34.0, z: 33.0, color: '#7dd3fc' }
  ];
  let activeWaypoint = null;

  function getDirectionInfo(fromX, fromZ, toX, toZ) {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const dist = Math.round(Math.hypot(dx, dz));
    if (dist <= 3) return { arrow: '●', label: 'Here', dist };
    const angle = Math.atan2(dz, dx);
    const dirs = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
    const idx = ((Math.round(angle / (Math.PI / 4)) % 8) + 8) % 8;
    return { arrow: dirs[idx], label: `${dirs[idx]} ${dist}m`, dist };
  }

  function drawWorldMap(canvasEl, showLabels) {
    if (!canvasEl) return;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;
    const cw = canvasEl.width;
    const ch = canvasEl.height;
    // Map world bounds x: [-86..62] (148), z: [-32..62] (94)
    const toMx = (wx) => ((wx + 86) / 148) * cw;
    const toMy = (wz) => ((wz + 32) / 94) * ch;

    ctx.clearRect(0, 0, cw, ch);
    // Meadow land
    ctx.fillStyle = '#3f6e49';
    ctx.fillRect(0, 0, cw, ch);
    // North Sea & East Harbor Ocean
    ctx.fillStyle = '#1e78a6';
    ctx.fillRect(0, 0, cw, toMy(-23));
    ctx.fillRect(toMx(21.5), toMy(-23), cw - toMx(21.5), ch - toMy(-23));
    // Wooden Pier
    ctx.fillStyle = '#b48252';
    ctx.fillRect(toMx(23.2), toMy(-20), toMx(29.8) - toMx(23.2), toMy(13.5) - toMy(-20));
    // SW Alpine Mountains
    ctx.fillStyle = '#4e6785';
    ctx.fillRect(toMx(-72), toMy(22), toMx(-24) - toMx(-72), toMy(58) - toMy(22));
    ctx.fillStyle = '#dcebfa';
    ctx.fillRect(toMx(-62), toMy(40), toMx(-48) - toMx(-62), toMy(52) - toMy(40));
    // Southern Emerald Forest & Stream
    ctx.fillStyle = '#284f34';
    ctx.fillRect(toMx(-20), toMy(20), toMx(21) - toMx(-20), toMy(58) - toMy(20));
    ctx.fillStyle = '#2498b2';
    ctx.fillRect(toMx(-22), toMy(37.5), toMx(21) - toMx(-22), toMy(41.5) - toMy(37.5));
    // West Harbor City
    ctx.fillStyle = '#525d6d';
    ctx.fillRect(toMx(-78), toMy(-18), toMx(-42) - toMx(-78), toMy(12) - toMy(-18));
    // Coastal Rail Line
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = showLabels ? 2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(0, toMy(-23));
    ctx.lineTo(cw, toMy(-23));
    ctx.stroke();

    // Moving Yellow Express Train
    const dock = typeof fpRenderer.getTrainDockState === 'function' ? fpRenderer.getTrainDockState() : null;
    if (dock) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(toMx(dock.trainX) - 5, toMy(-23) - 2.5, 10, 5);
    }

    // Place Pins & Labels
    ctx.font = showLabels ? '600 11px Space Grotesk, sans-serif' : '600 8px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    for (const pl of WORLD_PLACES) {
      const px = toMx(pl.x);
      const py = toMy(pl.z);
      ctx.fillStyle = pl.color;
      ctx.beginPath();
      ctx.arc(px, py, showLabels ? 4.5 : 2.8, 0, Math.PI * 2);
      ctx.fill();
      if (activeWaypoint && activeWaypoint.id === pl.id) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (showLabels) {
        ctx.fillStyle = 'rgba(10, 18, 28, 0.78)';
        ctx.fillText(pl.name, px + 1, py - 7);
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pl.name, px, py - 8);
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.fillText(pl.short, px, py - 5);
      }
    }

    // Player Position & Facing Pointer + Waypoint Line
    const ax = fpRenderer.avatar.x;
    const az = fpRenderer.avatar.z;
    const pmx = toMx(ax);
    const pmy = toMy(az);
    if (activeWaypoint) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = showLabels ? 2 : 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(pmx, pmy);
      ctx.lineTo(toMx(activeWaypoint.x), toMy(activeWaypoint.z));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(pmx, pmy);
    ctx.rotate(-fpRenderer.avatar.bodyYaw);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function setWaypoint(place, walkNow = false) {
    activeWaypoint = place;
    if (walkNow && place) {
      if (viewMode === '2d') setViewMode('3d-third');
      fpRenderer.setWalkTarget(place.x, place.z);
      if (mapDialog && mapDialog.open) mapDialog.close();
      showWhisper(`Heading toward ${place.name}! Follow the yellow pointer on the map.`);
    }
    syncWorldMap();
  }

  function renderMapPlacesList() {
    if (!mapPlacesGrid) return;
    mapPlacesGrid.innerHTML = '';
    const ax = fpRenderer.avatar.x;
    const az = fpRenderer.avatar.z;
    for (const pl of WORLD_PLACES) {
      const info = getDirectionInfo(ax, az, pl.x, pl.z);
      const card = document.createElement('div');
      card.className = 'menu-card';
      const meta = document.createElement('div');
      meta.className = 'menu-card-info';
      const title = document.createElement('div');
      title.className = 'menu-card-title';
      title.textContent = `${pl.name} (${info.label})`;
      const desc = document.createElement('div');
      desc.className = 'menu-card-desc';
      desc.textContent = `Coords: X ${Math.round(pl.x)}, Z ${Math.round(pl.z)}`;
      meta.appendChild(title);
      meta.appendChild(desc);

      const actions = document.createElement('div');
      actions.className = 'place-actions';
      const pointBtn = document.createElement('button');
      pointBtn.type = 'button';
      pointBtn.className = 'dock-btn' + (activeWaypoint && activeWaypoint.id === pl.id ? ' is-active' : '');
      pointBtn.textContent = 'Point';
      pointBtn.addEventListener('click', () => {
        setWaypoint(pl, false);
        renderMapPlacesList();
      });
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'dock-btn is-active';
      goBtn.textContent = 'Go';
      goBtn.addEventListener('click', () => setWaypoint(pl, true));
      actions.appendChild(pointBtn);
      actions.appendChild(goBtn);

      card.appendChild(meta);
      card.appendChild(actions);
      mapPlacesGrid.appendChild(card);
    }
  }

  function syncWorldMap() {
    drawWorldMap(minimapCanvas, false);
    if (mapDialog && mapDialog.open) {
      drawWorldMap(fullmapCanvas, true);
    }
    if (minimapDirText) {
      if (activeWaypoint) {
        const info = getDirectionInfo(fpRenderer.avatar.x, fpRenderer.avatar.z, activeWaypoint.x, activeWaypoint.z);
        minimapDirText.textContent = `${info.arrow} ${activeWaypoint.short} · ${info.dist}m`;
      } else {
        minimapDirText.textContent = `${fpRenderer.currentArea || 'Yatai Meadow'} · Map`;
      }
    }
  }

  function openWorldMap() {
    if (!mapDialog) return;
    renderMapPlacesList();
    drawWorldMap(fullmapCanvas, true);
    mapDialog.showModal();
  }
  if (mapOpenBtn) mapOpenBtn.addEventListener('click', openWorldMap);
  if (minimapCanvas) minimapCanvas.addEventListener('click', openWorldMap);
  if (minimapDirBtn) minimapDirBtn.addEventListener('click', openWorldMap);
  if (mapCloseBtn && mapDialog) mapCloseBtn.addEventListener('click', () => mapDialog.close());
  if (mobileTrayToggle && topRightStack) {
    mobileTrayToggle.addEventListener('click', () => {
      const open = topRightStack.classList.toggle('is-open');
      mobileTrayToggle.classList.toggle('is-open', open);
      mobileTrayToggle.setAttribute('aria-expanded', String(open));
    });
  }
  if (mobileChatToggle && hudBottom) {
    mobileChatToggle.addEventListener('click', () => {
      const open = hudBottom.classList.toggle('is-open');
      mobileChatToggle.classList.toggle('is-open', open);
      mobileChatToggle.setAttribute('aria-expanded', String(open));
    });
  }

  const LIBRARY_BOOKS = [
    {
      title: 'Sea Breeze & Tracks',
      author: 'Kamakura Notes',
      body: 'At 4 PM the green tram rattles softly past the hydrangeas. You can hear the Pacific waves right over the guardrail before the crossing bell fades.'
    },
    {
      title: 'Steam on Cedar',
      author: 'Yatai Recipes',
      body: 'A bowl of shoyu ramen tastes best when the evening lantern warms the counter and someone waves from the wooden bench.'
    },
    {
      title: 'Blue Roof Afternoon',
      author: 'Coastal Sketchbook',
      body: 'Cumulus clouds tower above the bay like whipped cream. Leave your worries on the porch and watch the lighthouse wink across the pier.'
    },
    {
      title: 'Quiet Haiku',
      author: 'Sanctuary Folio',
      body: 'Green tea cools slowly / Salt air drifts through open shelves / Bell rings by the sea.'
    }
  ];

  function openLibraryDialog() {
    if (!libraryDialog) return;
    if (libraryBooksGrid && libraryBooksGrid.childElementCount === 0) {
      for (const bk of LIBRARY_BOOKS) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'menu-card';
        const h = document.createElement('h3');
        h.textContent = bk.title;
        const p = document.createElement('p');
        p.textContent = bk.author;
        card.append(h, p);
        card.addEventListener('click', () => {
          if (libraryBookTitle) libraryBookTitle.textContent = `${bk.title} — ${bk.author}`;
          if (libraryBookBody) libraryBookBody.textContent = bk.body;
          audio.playChime();
        });
        libraryBooksGrid.appendChild(card);
      }
      if (libraryBookTitle) libraryBookTitle.textContent = `${LIBRARY_BOOKS[0].title} — ${LIBRARY_BOOKS[0].author}`;
      if (libraryBookBody) libraryBookBody.textContent = LIBRARY_BOOKS[0].body;
    }
    libraryDialog.showModal();
  }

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
  fpRenderer.onTrainArrival = (destName) => {
    updateReadout();
    syncSitUI();
    showWhisper(`Arrived at ${destName}! Walk around or ride the Enoden train anytime.`);
  };
  let artStyle = 'ghibi';
  document.body.setAttribute('data-art', artStyle);
  renderer.setArtStyle(artStyle);
  fpRenderer.setArtStyle(artStyle);
  if (artBtn) {
    artBtn.addEventListener('click', () => {
      artStyle = artStyle === 'ghibi' ? 'pixel' : 'ghibi';
      document.body.setAttribute('data-art', artStyle);
      renderer.setArtStyle(artStyle);
      fpRenderer.setArtStyle(artStyle);
      artBtn.classList.toggle('is-active', artStyle === 'ghibi');
      artBtn.setAttribute('aria-pressed', String(artStyle === 'ghibi'));
      if (artLabel) artLabel.textContent = artStyle === 'ghibi' ? 'Style: Ghibli' : 'Style: Pixel';
      showWhisper(artStyle === 'ghibi' ? 'Switched to Ghibli Painterly View.' : 'Switched to Classic Pixel Art View.');
      if (!shouldRunLoop()) renderActiveScene();
    });
  }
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
    if (whisperToast) whisperToast.textContent = text;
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
    const area = viewMode === '2d' ? 'Yatai Meadow' : (fpRenderer.currentArea || 'Yatai Meadow');
    badgeText.textContent = `${area} · ${SEASON_META[activeSeason][activeTimeOfDay]}`;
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
    if (viewSelect && viewSelect.value !== mode) {
      viewSelect.value = mode;
    }

    canvas.width = 440;
    canvas.height = 240;

    if (mode === '2d') {
      if (prevMode !== '2d') fpRenderer.syncTo2DPlayer();
      canvas.classList.remove('is-3d');
      showWhisper('2D View: Move cursor to look around, click or drag to walk.');
    } else {
      canvas.style.transform = '';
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
    onPrivateChat: (msg) => {
      if (!msg || !msg.text) return;
      const mine = msg.fromId === presence.selfId;
      const peerId = mine ? msg.targetId : msg.fromId;
      const list = privateThreads.get(peerId) || [];
      list.push({ fromName: msg.fromName || 'Visitor', text: msg.text, mine });
      if (list.length > 40) list.shift();
      privateThreads.set(peerId, list);
      if (pmDialog && pmDialog.open && activePmPeer && activePmPeer.id === peerId) {
        renderPmThread(peerId);
      } else if (!mine) {
        audio.playChime();
        showWhisper(`Private message from ${msg.fromName || 'Visitor'} — click Message to reply!`);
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
    if (viewMode !== '2d') updateReadout();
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
  if (viewSelect) {
    viewSelect.addEventListener('change', () => setViewMode(viewSelect.value));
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

  function syncTrainPill() {
    if (!trainPill || !trainPillText || typeof fpRenderer.getTrainDockState !== 'function') return;
    const dock = fpRenderer.getTrainDockState();
    const bText = `${dock.bogieCount} bogie${dock.bogieCount > 1 ? 's' : ''}`;
    const nearTrain = Math.abs(fpRenderer.avatar.x - dock.trainX) < 10 && fpRenderer.avatar.z < -15;
    const canEnter = !dock.riding && (dock.atStation || nearTrain);
    trainPill.classList.toggle('is-ready', dock.atStation && !dock.riding);
    if (enterTrainBtn) {
      enterTrainBtn.hidden = !canEnter;
      if (enterTrainLabel && canEnter) {
        enterTrainLabel.textContent = dock.atStation
          ? `Enter Train · ${dock.stationName} (${bText})`
          : `Enter Yellow Express (${bText})`;
      }
    }
    if (dock.riding) {
      trainPillText.textContent = `Riding Yellow Express (${bText})`;
    } else if (dock.atStation) {
      trainPillText.textContent = `Enter Train · ${dock.stationName} (${bText})`;
    } else {
      trainPillText.textContent = `Train in ${dock.countdownSec}s · ${bText}`;
    }
  }

  function triggerTrainTravel() {
    if (viewMode === '2d') {
      setViewMode('3d-third');
    }
    if (fpRenderer.boardTrain()) {
      audio.playBell();
      syncTrainPill();
      showWhisper('Entered Yellow Express — look through the transparent windows!');
      if (!shouldRunLoop()) renderActiveScene();
    }
  }

  if (trainPill) {
    trainPill.addEventListener('click', triggerTrainTravel);
    if (enterTrainBtn) enterTrainBtn.addEventListener('click', triggerTrainTravel);
    syncTrainPill();
    syncWorldMap();
    syncProximityPmBtn();
    window.setInterval(() => {
      syncTrainPill();
      syncWorldMap();
      syncProximityPmBtn();
    }, 250);
  }

  function handleSceneHit(hit) {
    if (hit.kind === 'train') {
      triggerTrainTravel();
    } else if (hit.kind === 'station_bench') {
      const benchX = fpRenderer.avatar.x < 16 ? 4.8 : 25.0;
      fpRenderer.sitAtStation(benchX, -20.3);
      audio.playChime();
      showWhisper('Sitting on the station bench — wait for the Yellow Express or click Enter Train!');
    } else if (hit.kind === 'campfire') {
      audio.playChime();
      renderer.triggerPlayerEmote('calm');
      showWhisper('Warming your hands by the crackling Emerald Forest campfire!');
    } else if (hit.kind === 'summit') {
      audio.playBell();
      renderer.triggerPlayerEmote('wave');
      showWhisper('You reached the Alpine Mountain Summit Lookout — what a view!');
    } else if (hit.kind === 'library') {
      openLibraryDialog();
    } else if (hit.kind === 'vending') {
      audio.playChime();
      renderer.triggerPlayerEmote('tea');
      presence.sendEmote('tea');
      showWhisper('Grabbed a warm canned matcha latte from the Sakura Vending Corner!');
    } else if (hit.kind === 'bakery') {
      audio.playBell();
      renderer.triggerPlayerEmote('tea');
      presence.sendEmote('tea');
      showWhisper('Picked up warm melonpan & sea-breeze coffee from the Seaside Bakery!');
    } else if (hit.kind === 'npc') {
      const npc = hit.npc;
      npc.talkUntil = (renderer.time || 0) + 5.5;
      audio.playChime();
      renderer.triggerPlayerEmote('wave');
      presence.sendEmote('wave');
      showWhisper(`${npc.name}: "${npc.say}"`);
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

    if (viewMode === '2d') {
      if (dragPointerId === event.pointerId) {
        const dx = event.clientX - lastDragX;
        const dy = event.clientY - lastDragY;
        dragMoved += Math.hypot(dx, dy);
        lastDragX = event.clientX;
        lastDragY = event.clientY;
        if (dragMoved > 6) {
          const hit = renderer.hitTestClient(event.clientX, event.clientY);
          if (hit.kind === 'walk') renderer.setWalkTarget(hit.x, hit.y);
        }
      }
      if (!userPaused && !reducedMotionQuery.matches) {
        const rect = heroStage.getBoundingClientRect();
        const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const normY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
        renderer.setPointerParallax(normX, normY);
        renderer.lookAtClient(event.clientX);
        canvas.style.transform = `scale(1.04) translate(${(-normX * 14).toFixed(1)}px, ${(-normY * 6).toFixed(1)}px)`;
      }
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

  heroStage.addEventListener('pointerleave', () => {
    renderer.setPointerParallax(0, 0);
    canvas.style.transform = '';
  });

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
