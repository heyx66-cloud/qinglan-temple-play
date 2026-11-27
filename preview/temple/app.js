(function () {
  'use strict';
  if (window.fortuneBootFailed) return;
  const $ = id => document.getElementById(id);
  const canvas = $('sky');
  const assets = new URL('assets/',document.currentScript.src);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pendingKey = 'dengyu.temple.pending.v1';
  const pendingCopies = [() => window.sessionStorage, () => window.localStorage];
  let scene = null, ready = false, frame = null, panel = '', previousFocus = null;
  let activeCard = null, activeSaved = false, awaitingPickup = false, drawId = '', saveError = '';
  let readingWalk = false, wishMode = false, wish = null, photoMode = '';
  let phase = 'idle', avatarStyle = 'traveler', toastTimer = null;
  let journal = null, sound = false, audioContext = null, wind = null, windGain = null;
  const keys = new Set(), pointers = new Map();
  let stickPointer = null, pinchDistance = 0, wasPinch = false;
  let stickX = 0, stickY = 0;
  const movementKeys = ['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
  const motion = window.RitualMotion.session({
    start:window.startTempleMotion,atTable:()=>ready&&!document.hidden&&!panel&&state().fortunePhase==='atTable',
    canEnable:()=>ready&&!document.hidden&&!panel&&['atTable','shaking'].includes(state().fortunePhase),
    shake:shakeCup,notify:announce,now:()=>performance.now(),
    changed(value){
      $('motion').textContent=({off:'启用体感',requesting:'等待授权',waiting:'等候体感',on:'体感已开'})[value];
      $('motion').setAttribute('aria-pressed',String(value==='on'));
      if(value==='on')announce('轻轻往返摇动一次，再停稳');
    }
  });
  $('motion').addEventListener('click',()=>{if(motion.status==='off')motion.enable();else motion.stop();});
  try { if (localStorage.getItem('dengyu.avatar.v1') === 'boy') avatarStyle = 'boy'; } catch (_) {}
  try { journal = window.Fortunes.createJournal(localStorage); } catch (_) {}
  try {
    const copies = pendingCopies.map(readPending).filter(value => value && window.Fortunes.find(value.cardId));
    const pending = copies[0];
    if (pending && typeof pending.drawId === 'string' && pending.drawId.startsWith('temple-')) {
      activeCard = window.Fortunes.find(pending.cardId);
      drawId = activeCard ? pending.drawId : '';
      awaitingPickup = pending.picked === false && !copies.some(copy =>
        copy.drawId === drawId && copy.cardId === activeCard.id && copy.picked !== false);
      if (activeCard && journal && journal.list().some(entry => entry.id === drawId)) {
        try { clearPending(); } catch (_) {}
        activeCard = null;
        awaitingPickup = false;
        drawId = '';
      }
    }
  } catch (_) {}

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }
  function button(className, text, fn) {
    const element = node('button', className, text); element.type = 'button';
    element.addEventListener('click', fn); return element;
  }
  function announce(message) {
    clearTimeout(toastTimer); $('toast').textContent = message;
    toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 5000);
  }
  function state() { return scene ? scene.getState() : { fortunePhase: 'idle' }; }
  function cameraInput() {
    const currentPhase = state().fortunePhase;
    return ready && !panel && !wishMode && !photoMode && (currentPhase === 'idle' || currentPhase === 'walking');
  }
  function idleInput() {
    const next = state();
    return ready && !panel && !wishMode && !photoMode && !next.stationMoving && !next.stationTarget && next.fortunePhase === 'idle';
  }
  function setWishMode(active) {
    wishMode = Boolean(active);
    if (wishMode) stopInput(false);
    document.body.classList.toggle('wish-active', wishMode);
    updateState(state());
  }
  function stopInput(stopRoute) {
    keys.clear(); pointers.clear(); stickPointer = null; stickX = stickY = 0; wasPinch = false;
    $('stick').style.transform = '';
    if (scene) { scene.cancelInput(); if (stopRoute) scene.stopNavigation(); }
  }
  function open(name, label) {
    if (!ready) return null;
    if (panel === 'avatar' && scene) scene.setAvatarPreview(false);
    if (!panel) previousFocus = document.activeElement;
    panel = name; stopInput(true);
    $('world').inert = true;
    $('content').replaceChildren();
    $('veil').hidden = false;
    $('veil').classList.toggle('avatar-veil', name === 'avatar');
    $('dialog').dataset.panel = name;
    document.body.classList.toggle('choosing-avatar', name === 'avatar');
    $('dialog').setAttribute('aria-label', label);
    $('dialog').scrollTop = 0;
    $('dialog').focus({ preventScroll: true });
    return $('content');
  }
  function close() {
    if (!panel) return;
    const closed = panel;
    if (closed === 'avatar' && scene) scene.setAvatarPreview(false);
    panel = ''; $('veil').hidden = true;
    $('veil').classList.remove('avatar-veil');
    document.body.classList.remove('choosing-avatar');
    $('world').inert = false; $('content').replaceChildren();
    if (wish && wish.close) wish.close(closed);
    updateState(state());
    if (previousFocus && previousFocus.isConnected && !previousFocus.disabled) previousFocus.focus({ preventScroll: true });
    else canvas.focus({ preventScroll: true });
  }
  function readPending(getStorage) {
    try { return JSON.parse(getStorage().getItem(pendingKey)); } catch (_) { return null; }
  }
  function clearPending() {
    let failed = false;
    for (const getStorage of pendingCopies) {
      const pending = readPending(getStorage);
      if (pending && pending.drawId === drawId) {
        try { getStorage().removeItem(pendingKey); } catch (_) { failed = true; }
      }
    }
    if (failed) throw new Error('待解签暂时无法移除');
  }
  function persistCard() {
    if (activeSaved || !activeCard || awaitingPickup) return;
    try {
      if (!journal) throw new Error('当前浏览器无法保存签册');
      journal.add(activeCard.id, drawId);
      activeSaved = true;
      saveError = '';
      try { clearPending(); } catch (_) {}
    } catch (error) { saveError = error.message || '这支签尚未保存，请重试'; }
  }
  function storePending() {
    let saved = false;
    const pending = JSON.stringify({ cardId: activeCard.id, drawId, picked: !awaitingPickup });
    for (const getStorage of pendingCopies) {
      try { getStorage().setItem(pendingKey, pending); saved = true; } catch (_) {}
    }
    if (!saved) announce('暂时无法保存这支签，刷新可能丢失');
  }
  function onFortuneReady() {
    if (activeCard && !activeSaved) return;
    activeCard = window.Fortunes.draw();
    activeSaved = false;
    awaitingPickup = true;
    saveError = '';
    drawId = 'temple-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    storePending();
    updateState(state());
  }
  function onFortunePicked() {
    if (!activeCard || !awaitingPickup) return;
    awaitingPickup = false;
    storePending();
    showSlip();
  }
  function showSlip() {
    if (!activeCard || activeSaved || awaitingPickup) return;
    const host = open('slip', '竹签，' + activeCard.number);
    if (!host) return;
    const stage = node('div', 'slip-stage');
    const slip = node('div', 'bamboo-slip');
    slip.append(node('span', 'bamboo-number', activeCard.number));
    stage.append(slip);
    const actions = node('div', 'panel-actions slip-actions');
    actions.append(button('primary', '去解签', () => { close(); startReading(); }));
    host.append(stage, actions);
  }
  function readActive() {
    if (!activeCard || activeSaved || awaitingPickup || panel || state().station !== 'reading') return;
    persistCard();
    showCard(activeCard, true);
  }
  function startReading() {
    if (!idleInput() || !activeCard || activeSaved || awaitingPickup) return;
    if (state().station === 'reading') { readActive(); return; }
    stopInput(true);
    readingWalk = scene.goToStation('reading');
    if (!readingWalk) announce('暂时无法前往解签处，请换个位置再试');
    updateState(state());
  }
  function showCard(card, isCurrent) {
    const host = open('fortune', card.grade + '，' + card.number); if (!host) return;
    const paper = node('article', 'fortune-paper'), border = node('div', 'fortune-border');
    const figure = node('div', 'fortune-scene');
    const picture = node('img', 'fortune-picture');
    picture.src = new URL('cards/'+card.id+'.webp',assets).href;
    picture.alt = ({'small-03':'微风中的新叶与山间小径','middle-12':'雨后山溪里撑棹的小舟','great-23':'云开春江，帆舟经过岸边小楼'})[card.id];
    picture.addEventListener('error', () => { picture.hidden = true; });
    figure.append(picture);
    const number = node('div', 'fortune-number');
    number.append(node('span', '', card.number), node('strong', 'fortune-grade', card.grade));
    const poem = node('section', 'fortune-poem'), lines = node('div', 'poem-lines');
    poem.append(node('h2', '', '运势'));
    card.poem.forEach(line => lines.append(node('p', '', line)));
    poem.append(lines);
    const note = node('section', 'fortune-note'); note.append(node('h2', '', '注释'), node('p', '', card.note));
    border.append(figure, number, poem, note); paper.append(border); host.append(paper);
    if (isCurrent && !activeSaved) {
      const error = node('p', 'save-error', saveError || '这支签尚未保存'); error.setAttribute('role', 'alert'); host.append(error);
    }
    const actions = node('div', 'panel-actions');
    if (isCurrent && !activeSaved) actions.append(button('secondary', '重试保存', () => { persistCard(); showCard(card, true); }));
    actions.append(button('primary', '合起签纸', close));
    if (isCurrent && !activeSaved) actions.append(button('discard-fortune', '放弃保存，继续求签', () => {
      if (!activeCard || activeSaved || !window.confirm('放弃后，这支签不会收入签册，关闭后将无法找回。确定继续吗？')) return;
      try { clearPending(); } catch (_) { announce('暂时无法移除待解签，请稍后再试'); return; }
      activeCard = null; activeSaved = false; drawId = ''; saveError = '';
      close();
    }));
    host.append(actions);
  }
  function draw() {
    if (!ready || panel || wishMode) return;
    const currentPhase = state().fortunePhase;
    if (currentPhase === 'atTable') { shakeCup(); return; }
    if (currentPhase === 'fallen') { scene.pickFortune(); return; }
    if (!idleInput()) return;
    if (activeCard && !activeSaved) { startReading(); return; }
    activeCard = null; activeSaved = false; drawId = ''; saveError = '';
    stopInput(true);
    if (!scene.requestFortune()) announce('暂时无法前往签桌，请换个位置再试');
    updateState(state());
  }
  function showJournal() {
    if (!idleInput()) return;
    const host = open('journal', '签册'); if (!host) return;
    const body = node('div', 'plain-panel'); body.append(node('h1', 'panel-title', '签册'));
    const list = node('div', 'journal-list'); body.append(list); host.append(body);
    if (activeCard && !activeSaved) {
      const pending = button('journal-row', '', showSlip);
      pending.append(node('span', 'journal-grade pending-grade', '待解'), node('span', 'journal-number', activeCard.number), node('span', 'journal-arrow', '›'));
      list.append(pending);
    }
    try {
      if (!journal) throw new Error('当前浏览器无法读取签册');
      const entries = journal.list();
      if (!entries.length && (!activeCard || activeSaved)) list.append(node('p', 'empty-state', '还没有收藏的签'));
      entries.forEach(entry => {
        const card = window.Fortunes.find(entry.cardId); if (!card) return;
        const item = button('journal-row', '', () => showCard(card, false));
        const center = node('span'); center.append(node('span', 'journal-number', card.number));
        const date = new Date(entry.createdAt);
        if (!isNaN(date.getTime())) center.append(node('span', 'journal-date', date.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })));
        item.append(node('span', 'journal-grade', card.grade), center, node('span', 'journal-arrow', '›'));
        list.append(item);
      });
    } catch (error) {
      const message = node('p', 'save-error', error.message || '签册暂时无法读取'); message.setAttribute('role', 'alert'); list.append(message);
    }
  }
  function showAvatars() {
    if (!idleInput()) return;
    const host = open('avatar', '选择形象'); if (!host) return;
    scene.setAvatarPreview(true);
    const body = node('div', 'plain-panel avatar-panel'); body.append(node('h1', 'panel-title', '选择形象'));
    const options = node('div', 'avatar-options'); options.setAttribute('role', 'group'); options.setAttribute('aria-label', '角色形象');
    [['traveler', '女生'], ['boy', '男生']].forEach(([value, label]) => {
      const choice = button('avatar-choice ' + value, '', () => {
        if (value === avatarStyle) return;
        scene.setAvatarStyle(value); avatarStyle = value;
        options.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item.dataset.value === value)));
        try { localStorage.setItem('dengyu.avatar.v1', value); } catch (_) { announce('已切换形象，但本机偏好未能保存'); }
      });
      choice.dataset.value = value; choice.setAttribute('aria-pressed', String(value === avatarStyle));
      const dot = node('span', 'avatar-dot'); dot.setAttribute('aria-hidden', 'true');
      choice.append(dot, node('span', '', label)); options.append(choice);
    });
    body.append(options);
    const actions = node('div', 'panel-actions'); actions.append(button('primary', '就用这个', close)); body.append(actions); host.append(body);
  }
  let lastControls='';
  function shakeCup(){
    if(scene&&scene.shakeFortune()){motion.reset();bambooSound(false);}
  }
  function updateState(next) {
    const nextPhase = next.fortunePhase || 'idle';
    const moving = next.stationMoving || Boolean(next.stationTarget);
    const busy = (nextPhase !== 'idle' && nextPhase !== 'fallen') || moving;
    phase = nextPhase;
    const controls=[phase,moving,next.stationTarget,next.station,next.mealPhase,next.nearMeal,next.nearSeat,next.action,next.location,
      Math.round((next.fortuneProgress||0)*100),ready,Boolean(activeCard),activeSaved,panel,wishMode,photoMode].join('|');
    if(controls===lastControls)return;
    lastControls=controls;
    const manual = phase === 'atTable' || phase === 'shaking';
    $('motion').hidden=!manual||!ready;
    if(!manual&&motion.status!=='off')motion.stop();
    const status = manual ? '已摇 '+Math.floor((next.fortuneProgress || 0)*3)+' / 3 次' : phase === 'walking' ? '前往主殿' :
      (moving ? ({wish:'前往许愿树',reading:'前往解签处',photo:'前往留影处'}[next.stationTarget] || '') : '');
    if ($('ritual-label').textContent !== status) $('ritual-label').textContent = status;
    $('ritual-status').hidden = wishMode || (!status && !manual);
    $('cancel-walk').hidden = wishMode || (phase !== 'walking' && !moving && !manual);
    $('cancel-walk').textContent = manual ? '退出求签' : '取消前往';
    $('ritual-track').hidden = !manual;
    $('ritual-progress').style.width = Math.max(0, Math.min(100, (next.fortuneProgress || 0) * 100)) + '%';
    const label = ({atTable:'摇签',shaking:'摇签',dropping:'落签中',fallen:'拾起竹签',picking:'拾签中'})[phase] ||
      (activeCard && !activeSaved ? (next.station === 'reading' ? '解签' : '去解签') :
        next.station === 'draw' ? '求一签' : '进殿求签');
    if ($('draw-label').textContent !== label) $('draw-label').textContent = label;
    const animating = phase === 'shaking' || phase === 'dropping' || phase === 'picking';
    $('draw').disabled = !ready || (busy && !manual && !animating) || wishMode;
    $('draw').setAttribute('aria-disabled', String($('draw').disabled || animating));
    $('avatar').disabled = !ready || phase !== 'idle' || busy || wishMode;
    $('journal').disabled = !ready || phase !== 'idle' || busy || wishMode;
    $('reset').disabled = !ready || phase !== 'idle' || busy || wishMode;
    $('wish').disabled = !ready || phase !== 'idle' || busy;
    const interactive = ready && !panel && !busy && !wishMode && !photoMode && phase === 'idle';
    $('seat').hidden = !interactive || next.mealPhase === 'walking' || !(next.nearSeat || next.action === 'sit');
    $('seat').textContent = next.action === 'sit' ? '起身' : '坐下';
    $('meal').hidden = !interactive || !(next.mealPhase === 'walking' || next.nearMeal && !next.mealPhase);
    $('meal').textContent = next.mealPhase === 'walking' ? '取消入座' : '用斋';
    $('photo').hidden = !interactive || next.location !== '许愿树';
    document.body.classList.toggle('drawing', phase !== 'idle' || Boolean(moving) || wishMode);
  }
  function resize() { if (scene) scene.resize(innerWidth, innerHeight, Math.min(devicePixelRatio || 1, 1.5)); }
  const weatherSession=window.TempleWeather.createSession({
    locate:()=>new Promise((ok,fail)=>navigator.geolocation.getCurrentPosition(p=>ok(p.coords),fail,{timeout:5000,maximumAge:300000})),
    async request(url){
      const response=await fetch(url,{referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw new Error('weather unavailable');
      return response.json();
    },
    display(report){
      if(!ready)return;
      $('weather-label').textContent=report.label;
      $('weather-source').textContent=report.time?'Open-Meteo · '+report.time.replace('T',' '):report.source==='offline'?'天气接口暂不可用':'';
      if(report.kind)scene.setWeather(report.kind);
    }
  });
  function loadWeather(local){$('weather').open=false;return weatherSession.select(local);}
  function startWeather(){
    $('local-weather').onclick=()=>loadWeather(true);
    $('beijing-weather').onclick=()=>loadWeather(false);
    const demo=new URLSearchParams(location.search).get('weatherDemo');
    if(demo==='sun'||demo==='rain'){
      scene.setWeather(demo);
      $('weather-label').textContent='演示 · '+(demo==='rain'?'雨':'晴');
      return;
    }
    loadWeather(false);
  }
  function animate() {
    if (document.hidden || !ready || !scene) { frame = null; return; }
    scene.update(Date.now());
    const next = state();
    updateState(next);
    if (readingWalk && !next.stationMoving && !next.stationTarget) {
      readingWalk = false;
      if (next.station === 'reading') readActive();
      else announce('暂时走不到解签处，请再试一次');
    }
    if (wish) wish.update(next);
    if (photoMode === 'walking' && !next.stationMoving && !next.stationTarget) {
      if (next.station === 'photo') {
        photoMode = 'view'; scene.setPhotoCamera(true);
        document.body.classList.add('scene-portrait');
        $('photo-controls').hidden = false; $('photo-save').focus({ preventScroll: true });
      } else { photoMode = ''; announce('暂时走不到留影处'); }
    }
    frame = requestAnimationFrame(animate);
  }
  function makeAudio() {
    if (audioContext) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) throw new Error('当前浏览器不支持声音');
    audioContext = new Audio();
    const buffer = audioContext.createBuffer(1, audioContext.sampleRate * 4, audioContext.sampleRate);
    const data = buffer.getChannelData(0); let previous = 0;
    for (let i = 0; i < data.length; i++) { previous = (previous + Math.random() * .04 - .02) * .99; data[i] = previous; }
    wind = audioContext.createBufferSource(); wind.buffer = buffer; wind.loop = true;
    const filter = audioContext.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 650;
    windGain = audioContext.createGain(); windGain.gain.value = .16;
    wind.connect(filter); filter.connect(windGain); windGain.connect(audioContext.destination); wind.start();
  }
  function tap(fallen) {
    if (!sound || !audioContext || audioContext.state !== 'running') return;
    const now = audioContext.currentTime;
    for (let i = 0; i < (fallen ? 2 : 3); i++) {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = (fallen ? 620 : 900) + i * 370 + Math.random() * 120;
      const when = now + i * .019;
      gain.gain.setValueAtTime(0, when); gain.gain.linearRampToValueAtTime(fallen ? .05 : .025, when + .002); gain.gain.exponentialRampToValueAtTime(.0001, when + .075);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(when); oscillator.stop(when + .09);
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    }
  }
  function bambooSound(impact) {
    if (!sound || !audioContext || audioContext.state !== 'running') return;
    const now = audioContext.currentTime;
    const knocks = impact ? [0, .078] : [0, .061, .139, .208];
    for (const [index, offset] of knocks.entries()) {
      const voice = audioContext.createOscillator(), gain = audioContext.createGain();
      const start = now + offset;
      voice.type = 'triangle';
      voice.frequency.setValueAtTime(impact ? 480 - index * 90 : 630 - index * 53, start);
      voice.frequency.exponentialRampToValueAtTime(impact ? 210 : 340, start + .025);
      gain.gain.setValueAtTime(.0001, start);
      gain.gain.exponentialRampToValueAtTime(impact ? .13 / (index + 1) : .055, start + .003);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .08);
      voice.connect(gain); gain.connect(audioContext.destination); voice.start(start); voice.stop(start + .085);
      voice.onended = () => { voice.disconnect(); gain.disconnect(); };
    }
  }
  function syncSound() {
    $('sound').setAttribute('aria-pressed', String(sound)); $('sound').classList.toggle('muted', !sound);
    const label = sound ? '关闭声音' : '开启声音'; $('sound').setAttribute('aria-label', label); $('sound').title = label;
  }
  $('sound').addEventListener('click', async () => {
    try { makeAudio(); if (sound) { sound = false; await audioContext.suspend(); } else { await audioContext.resume(); sound = true; } }
    catch (_) { sound = false; announce('声音暂时无法开启'); } syncSound();
  });
  function pointerDistance() { const points = [...pointers.values()]; return points.length > 1 ? Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y) : 0; }
  canvas.addEventListener('pointerdown', event => {
    const ritual = ready && !panel && event.button === 0 && (phase === 'atTable' || phase === 'fallen');
    if (!ritual && (!cameraInput() || (event.button !== 0 && !(event.pointerType === 'mouse' && event.button === 2)))) return;
    canvas.focus({ preventScroll: true }); canvas.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY,
      canWalk: event.button === 0 && idleInput(), ritual: ritual ? phase : '' });
    if (ritual) return;
    if (pointers.size === 1) { wasPinch = false; scene.pointerDown(event.clientX, event.clientY); }
    else { wasPinch = true; pinchDistance = pointerDistance(); scene.cancelInput(); syncMove(); }
  });
  canvas.addEventListener('pointermove', event => {
    const contact = pointers.get(event.pointerId);
    if (!contact) return;
    if (contact.ritual) {
      if (Math.hypot(event.clientX - contact.x, event.clientY - contact.y) > 8) contact.dragged = true;
      return;
    }
    if (!cameraInput()) return;
    contact.x = event.clientX; contact.y = event.clientY;
    if (pointers.size > 1) { const next = pointerDistance(); scene.zoom((pinchDistance - next) * 2); pinchDistance = next; }
    else if (!wasPinch) scene.pointerMove(event.clientX, event.clientY, event.pointerType === 'mouse');
  });
  canvas.addEventListener('pointerup', event => {
    const contact = pointers.get(event.pointerId);
    if (!contact) return;
    if (contact.ritual) {
      pointers.delete(event.pointerId);
      if (!contact.dragged && event.button === 0 && contact.ritual === phase &&
        scene.hitsFortuneProp(event.clientX, event.clientY, event.pointerType === 'touch')) draw();
      return;
    }
    if (contact.canWalk && event.button === 0 && idleInput() && !wasPinch) scene.pointerUp(event.clientX, event.clientY);
    pointers.delete(event.pointerId); if (!pointers.size) { wasPinch = false; if (scene) scene.cancelInput(); }
    syncMove();
  });
  function cancelCanvasPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId); if (!pointers.size) wasPinch = false;
    if (scene) scene.cancelInput(); syncMove();
  }
  canvas.addEventListener('pointercancel', cancelCanvasPointer);
  canvas.addEventListener('lostpointercapture', cancelCanvasPointer);
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('wheel', event => { if (cameraInput()) { event.preventDefault(); scene.zoom(event.deltaY); } }, { passive: false });
  function syncMove() {
    if (!scene || !idleInput()) return;
    const x = stickX + (keys.has('d') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('a') || keys.has('ArrowLeft') ? 1 : 0);
    const y = stickY + (keys.has('s') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('w') || keys.has('ArrowUp') ? 1 : 0);
    const length = Math.max(1, Math.hypot(x, y)); scene.setMove(x / length, y / length);
  }
  document.addEventListener('keydown', event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (panel) {
      if (key === 'Escape') { event.preventDefault(); close(); }
      if (key === 'Tab') {
        const list = [...$('dialog').querySelectorAll('button:not(:disabled),textarea:not(:disabled),input:not(:disabled),summary,a[href],[tabindex="0"]')].filter(el => !el.hidden && el.getClientRects().length);
        if (!list.length) { event.preventDefault(); return; }
        const first = list[0], last = list[list.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === $('dialog'))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === $('dialog'))) { event.preventDefault(); first.focus(); }
      }
      return;
    }
    if (key === 'Escape' && photoMode) { leavePhoto(); return; }
    if ((key==='Enter'||key===' ') && (event.target===canvas||event.target===document.body) && state().fortunePhase==='atTable') {
      event.preventDefault();if (!event.repeat) shakeCup();return;
    }
    if (key === 'Escape' && wish && wish.cancel) { wish.cancel(); }
    if (idleInput() && movementKeys.includes(key)) { event.preventDefault(); keys.add(key); syncMove(); }
  });
  document.addEventListener('keyup', event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (movementKeys.includes(key)) { keys.delete(key); syncMove(); }
  });
  function stickMove(event) {
    if (event.pointerId !== stickPointer || !idleInput()) return;
    const r = $('joystick').getBoundingClientRect(); let x = event.clientX - r.left - r.width / 2, y = event.clientY - r.top - r.height / 2;
    const len = Math.hypot(x, y); if (len > 26) { x *= 26 / len; y *= 26 / len; }
    $('stick').style.transform = 'translate(' + x + 'px,' + y + 'px)'; stickX = x / 26; stickY = y / 26; syncMove();
  }
  $('joystick').addEventListener('pointerdown', event => { if (!idleInput() || stickPointer !== null) return; stickPointer = event.pointerId; $('joystick').setPointerCapture(event.pointerId); stickMove(event); });
  $('joystick').addEventListener('pointermove', stickMove);
  function releaseStick(event) {
    if (event.pointerId !== stickPointer) return;
    stickPointer = null; stickX = stickY = 0; $('stick').style.transform = ''; syncMove();
  }
  $('joystick').addEventListener('pointerup', releaseStick);
  $('joystick').addEventListener('pointercancel', releaseStick);
  $('draw').addEventListener('click', draw); $('journal').addEventListener('click', showJournal); $('avatar').addEventListener('click', showAvatars);
  $('draw').addEventListener('keydown', event => {
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
  });
  $('seat').addEventListener('click', () => { if (idleInput()) scene.sitAt(); });
  $('meal').addEventListener('click', () => {
    if (!idleInput()) return;
    if (state().mealPhase === 'walking') scene.cancelMeal();
    else if (scene.startMeal()) stopInput(false);
    else announce('暂时走不到斋桌，请换个位置再试');
    updateState(state());
  });
  $('photo').addEventListener('click', () => {
    if (!idleInput() || !scene.goToStation('photo')) return;
    stopInput(false); photoMode = 'walking'; updateState(state());
  });
  function leavePhoto() {
    if (!photoMode) return;
    if (photoMode === 'walking') scene.cancelStation();
    scene.setPhotoCamera(false); photoMode = '';
    document.body.classList.remove('scene-portrait'); $('photo-controls').hidden = true;
    updateState(state()); if (!$('photo').hidden) $('photo').focus({ preventScroll: true });
  }
  $('photo-back').addEventListener('click', leavePhoto);
  $('photo-save').addEventListener('click', () => {
    if (!ready || photoMode !== 'view') return;
    scene._camera(1); scene.renderer.render(scene.scene, scene.camera);
    canvas.toBlob(blob => {
      if (!blob || blob.type !== 'image/png') { announce('暂时无法保存照片'); return; }
      const url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = '青岚观-许愿树.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }, 'image/png');
  });
  $('wish').addEventListener('click', () => { if (wish && !panel) wish.open(); });
  $('close').addEventListener('click', close); $('veil').addEventListener('click', event => { if (event.target === $('veil')) close(); });
  $('reset').addEventListener('click', () => { if (idleInput()) scene.resetCamera(); });
  $('cancel-walk').addEventListener('click', () => {
    motion.stop();
    if (!scene) return;
    if (photoMode) { leavePhoto(); return; }
    if (['walking', 'atTable', 'shaking'].includes(state().fortunePhase)) scene.finishFortune();
    else {
      readingWalk = false;
      if (wish && wish.cancel) wish.cancel();
      scene.cancelStation();
    }
    updateState(state());
  });
  $('retry').addEventListener('click', () => location.reload());
  window.addEventListener('resize', resize); window.addEventListener('blur', () => stopInput(false));
  window.addEventListener('storage', event => { if (event.key === 'dengyu.fortunes.v1' && panel === 'journal') { close(); showJournal(); } });
  document.addEventListener('visibilitychange', () => {
    if(document.hidden)motion.stop();
    if(document.hidden)weatherSession.pause();else weatherSession.resume();
    if (document.hidden) { if (frame !== null) cancelAnimationFrame(frame); frame = null; stopInput(false); if (audioContext) audioContext.suspend().catch(() => {}); }
    else { if (scene) scene.lastTimestamp = null; if (frame === null && ready) animate(); if (sound && audioContext) audioContext.resume().catch(() => { sound = false; syncSound(); }); }
  });
  canvas.addEventListener('webglcontextlost', event => {
    motion.stop();
    event.preventDefault(); close(); ready = false; if (frame !== null) cancelAnimationFrame(frame); frame = null; stopInput(false);
    if (audioContext) audioContext.suspend().catch(() => {});
    $('loading').hidden = false; $('load-text').textContent = '画面连接中断，请重新进入'; $('retry').hidden = false; updateState(state());
  });
  window.addEventListener('pagehide', () => {
    motion.stop();
    weatherSession.close();
    if (frame !== null) cancelAnimationFrame(frame);
    if (wish && wish.dispose) wish.dispose();
    if (scene) scene.dispose();
    if (audioContext) audioContext.close().catch(() => {});
  });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  try {
    scene = new window.TempleWorld(window.THREE, canvas, { gateEntry:true, plaquePath:new URL('plaques/',assets).href, width: innerWidth, height: innerHeight,
      pixelRatio: Math.min(devicePixelRatio || 1, 1.5), reducedMotion, onState: updateState, onError: announce,
      onFortuneReady, onFortunePicked, onFortuneImpact: () => bambooSound(true) });
    wish = window.TempleWish.create({ getScene: () => scene, openPanel: open, closePanel: close, announce, node, button, getState: state, idleInput, setWishMode, tap });
    scene.setAvatarStyle(avatarStyle); ready = true; $('loading').hidden = true;
    if (awaitingPickup) scene.restoreFallenFortune();
    window.__fortune = Object.freeze({ getState: () => Object.assign({}, state(), { panel, activeCardId: activeCard ? activeCard.id : null, activeSaved, wish: wish.getState ? wish.getState() : null }), getRenderStats: () => ready && scene && scene.renderer && scene.renderer.info ? JSON.parse(JSON.stringify(scene.renderer.info.render)) : null });
    resize(); animate(); startWeather();
  } catch (error) {
    console.error(error); ready = false; $('loading').hidden = false; $('load-text').textContent = '场景未能打开，请重新进入'; $('retry').hidden = false;
  }
})();
