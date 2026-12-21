/* ECHO WINGS: SYMPHONY OF THE SKY — main game orchestration.
   Modes (Quick Show / Championship / Free Flight), ECHO FLIGHT pass flow,
   grand finale replay director, workshop, settings, results, input, audio. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp, lerp = EW.lerp;

  /* ---------------- renderer / scene ---------------- */
  var save = EW.loadSave();
  var canvas = document.getElementById('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputEncoding = THREE.sRGBEncoding;
  /* ACES filmic roll-off keeps the amber horizon and metallic paint from
     clipping while shadow detail survives — the realistic-sunset look. */
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  var scene = new THREE.Scene();
  scene.fog = new THREE.Fog(EW.SUNSET.fogColor, 1700, 4600);
  var camera = new THREE.PerspectiveCamera(66, 1, 0.5, 6000);
  camera.position.set(-260, 150, 420);

  /* Dusky violet sky bounce over warm earth bounce. */
  var hemi = new THREE.HemisphereLight(EW.SUNSET.hemiSky, EW.SUNSET.hemiGround, 0.38);
  scene.add(hemi);
  /* Low warm sun over the sea: long soft shadows, golden rim light. The
     light rig follows the camera along the shared sunset direction. */
  var sun = new THREE.DirectionalLight(EW.SUNSET.sunColor, 1.5);
  sun.position.copy(EW.SUNSET.dir).multiplyScalar(950);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -460; sun.shadow.camera.right = 460;
  sun.shadow.camera.top = 460; sun.shadow.camera.bottom = -460;
  sun.shadow.camera.near = 80;
  sun.shadow.camera.far = 2400;
  sun.shadow.bias = -0.0006;
  sun.shadow.radius = 4;
  scene.add(sun); scene.add(sun.target);
  /* Faint cool counter-fill from the north-west so the shadow side of the
     hero aircraft stays readable against the dusk instead of going black. */
  var duskFill = new THREE.DirectionalLight(0x5a6fa8, 0.30);
  duskFill.position.set(-520, 420, -640);
  scene.add(duskFill); scene.add(duskFill.target);

  function applyQuality() {
    var q = EW.QUALITY[save.settings.quality] || EW.QUALITY.high;
    var ratio = Math.min(window.devicePixelRatio || 1, q.pixelRatio);
    if (window.__ewForcePixelRatio) ratio = window.__ewForcePixelRatio;
    renderer.setPixelRatio(ratio);
    renderer.shadowMap.enabled = q.shadows;
    if (sun.shadow.mapSize.x !== q.shadowSize) {
      sun.shadow.mapSize.set(q.shadowSize, q.shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    scene.traverse(function (o) { if (o.material) o.material.needsUpdate = true; });
    onResize();
  }
  function onResize() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', onResize);

  var world = EW.createAzureBay(scene);
  world.setScoreboard(0, 'AZURE BAY', null);

  /* ---------------- aircraft pool ---------------- */
  var planes = [], trails = [];
  EW.PASSES.forEach(function (pass, i) {
    var plane = EW.createSwiftS1({
      paint: pass.color, stripe: 0xf2e6d4, reg: pass.reg,
      helmet: [0xd9a84d, 0x4a6b7a, 0xb81f36, 0xf2e6d4, 0xd9a84d][i],
      suit: [0x1d4e79, 0x7a1f2b, 0x14532d, 0x3b2a63, 0x7a4a12][i]
    });
    plane.root.visible = false;
    scene.add(plane.root);
    planes.push(plane);
    trails.push(EW.createSmokeTrail(scene, pass.smoke));
  });
  /* Hero aircraft for menu / workshop (player paint + registration). */
  var hero = null;
  function buildHero() {
    if (hero) scene.remove(hero.root);
    hero = EW.createSwiftS1({ paint: save.paint, stripe: save.stripe, reg: save.reg, helmet: save.helmet, suit: 0x1d4e79 });
    hero.root.position.set(150, 7.2, 96);
    hero.root.rotation.y = -Math.PI / 2 + 0.35;
    scene.add(hero.root);
  }
  buildHero();
  /* Distant demonstration trio circling the stadium in the menu. */
  var demoPlanes = [0, 1, 2].map(function (i) {
    var p = planes[i];
    return { plane: p, trail: trails[i], phase: i * 0.55, radius: 235 + i * 26, height: 185 + i * 22 };
  });

  /* Formation slot guide + corridor rings derived from the lead Echo. */
  var slotMarker = new THREE.Mesh(new THREE.TorusGeometry(6.5, 0.32, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xffc37a, transparent: true, opacity: 0.95 }));
  slotMarker.visible = false;
  scene.add(slotMarker);
  var corridorRings = [0, 1, 2].map(function () {
    var r = new THREE.Mesh(new THREE.TorusGeometry(6, 0.35, 8, 30),
      new THREE.MeshBasicMaterial({ color: 0xb87a26, transparent: true, opacity: 0.35 }));
    r.visible = false; scene.add(r); return r;
  });
  /* Confetti over the stadium at peak crowd excitement / finale. */
  var confettiGeo = new THREE.BufferGeometry();
  var confettiPos = new Float32Array(600 * 3), confettiCol = new Float32Array(600 * 3);
  var confettiVel = [];
  (function () {
    var cols = [new THREE.Color(0xb04038), new THREE.Color(0xd09a44), new THREE.Color(0x5a7fa8),
                new THREE.Color(0x4a8a7c), new THREE.Color(0xf0e2c8)];
    for (var i = 0; i < 600; i++) {
      confettiPos.set([-40 + (Math.random() - 0.5) * 260, -50, -55 + (Math.random() - 0.5) * 180], i * 3);
      var c = cols[i % 5];
      confettiCol.set([c.r, c.g, c.b], i * 3);
      confettiVel.push([(Math.random() - 0.5) * 9, 14 + Math.random() * 16, (Math.random() - 0.5) * 9]);
    }
  })();
  confettiGeo.setAttribute('position', new THREE.BufferAttribute(confettiPos, 3));
  confettiGeo.setAttribute('color', new THREE.BufferAttribute(confettiCol, 3));
  var confetti = new THREE.Points(confettiGeo, new THREE.PointsMaterial({
    size: 2.6, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false }));
  confetti.frustumCulled = false;
  scene.add(confetti);
  var confettiActive = 0;
  function launchConfetti() {
    confettiActive = 6;
    for (var i = 0; i < 600; i++) {
      confettiPos[i * 3] = -40 + (Math.random() - 0.5) * 280;
      confettiPos[i * 3 + 1] = 26 + Math.random() * 14;
      confettiPos[i * 3 + 2] = -55 + (Math.random() - 0.5) * 190;
    }
  }

  /* ---------------- audio: procedural engine / wind / chimes ---------------- */
  var audio = { ctx: null, engineOsc: null, engineGain: null, windGain: null, master: null };
  function initAudio() {
    if (audio.ctx) { if (audio.ctx.resume) audio.ctx.resume(); return; }
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = audio.ctx = new AC();
      audio.master = ctx.createGain();
      audio.master.gain.value = save.settings.muted ? 0 : save.settings.volume * 0.5;
      audio.master.connect(ctx.destination);
      audio.engineOsc = ctx.createOscillator();
      audio.engineOsc.type = 'sawtooth';
      var engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass'; engineFilter.frequency.value = 520;
      audio.engineGain = ctx.createGain(); audio.engineGain.gain.value = 0;
      audio.engineOsc.connect(engineFilter); engineFilter.connect(audio.engineGain);
      audio.engineGain.connect(audio.master);
      audio.engineOsc.start();
      /* Propeller blade-pass harmonic: three blades at engine RPM, the
         buzz you actually hear in an aerobatic cockpit. */
      audio.propOsc = ctx.createOscillator();
      audio.propOsc.type = 'triangle';
      audio.propGain = ctx.createGain(); audio.propGain.gain.value = 0;
      audio.propOsc.connect(audio.propGain); audio.propGain.connect(audio.master);
      audio.propOsc.start();
      var noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      var wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
      var windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass'; windFilter.frequency.value = 900;
      audio.windFilter = windFilter;
      audio.windGain = ctx.createGain(); audio.windGain.gain.value = 0;
      wind.connect(windFilter); windFilter.connect(audio.windGain); audio.windGain.connect(audio.master);
      wind.start();
    } catch (e) { /* audio is optional */ }
  }
  function chime(freq) {
    if (!audio.ctx) return;
    var ctx = audio.ctx, osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.16, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain); gain.connect(audio.master);
    osc.start(); osc.stop(ctx.currentTime + 0.6);
  }
  function updateAudio(state, flying) {
    if (!audio.ctx) return;
    var t = audio.ctx.currentTime;
    audio.engineOsc.frequency.setTargetAtTime(42 + state.rpm * 0.045, t, 0.08);
    audio.engineGain.gain.setTargetAtTime(flying ? 0.028 + state.throttle * 0.05 : 0, t, 0.12);
    if (audio.propOsc) {
      audio.propOsc.frequency.setTargetAtTime(state.rpm / 60 * 3, t, 0.08);
      audio.propGain.gain.setTargetAtTime(flying ? 0.012 + state.throttle * 0.03 : 0, t, 0.12);
    }
    if (audio.windFilter) {
      audio.windFilter.frequency.setTargetAtTime(420 + state.airspeed * 11, t, 0.15);
    }
    audio.windGain.gain.setTargetAtTime(flying ? clamp(state.airspeed / 900, 0, 0.13) : 0, t, 0.15);
  }

  /* ---------------- game state ---------------- */
  var screen = 'menu';            /* menu | flying | review | finale | results | workshop | settings | paused */
  var mode = 'quick';             /* quick | championship | free */
  var passIndex = 0, passCount = 3, passDuration = 28;
  var recordings = [];            /* accepted Echo recordings, by pass */
  var recorder = EW.createRecorder();
  var judges = EW.createJudges();
  var conductorView = null, conductorCtx = { sync: null, smokeOn: false, ringDist: null };
  var syncHistory = [];
  /* Live show-radio log: tower, conductor and crowd calls driven by the
     real event stream (pass clearances, accepted/completed/missed
     calls, scored maneuvers, the finale) — never scripted decoration.
     Keeps the last three transmissions on the HUD. */
  var radioLog = [];
  function pushRadio(speaker, text) {
    radioLog.push({ speaker: speaker, text: text });
    if (radioLog.length > 24) radioLog.shift();
    var box = document.getElementById('radio-lines');
    if (!box) return;
    box.innerHTML = radioLog.slice(-3).map(function (r) {
      return '<div class="radio-line"><b>' + r.speaker + '</b> ' + r.text + '</div>';
    }).join('');
  }
  function clearRadio() {
    radioLog = [];
    var box = document.getElementById('radio-lines');
    if (box) box.innerHTML = '';
  }
  var conductor = EW.createConductor(function (kind, call, reward) {
    if (kind === 'accepted') {
      EW.showFeedback('♪ ' + call.def.name, call.def.need + ' — hold it!');
      pushRadio('CONDUCTOR', call.def.name + ' accepted');
      chime(660);
    } else if (kind === 'completed') {
      var gained = Math.round(reward * combo);
      score += gained;
      combo = Math.min(5, combo + 1); comboTimer = 9;
      crowd = clamp(crowd + 11, 0, 100);
      maneuverLog.push({ id: 'conductor-' + call.def.id, name: '♪ ' + call.def.name,
        points: gained, pass: passIndex + 1 });
      EW.showFeedback('♪ CALL COMPLETE', call.def.name + '  +' + EW.formatScore(gained));
      pushRadio('TOWER', call.def.name + ' complete +' + EW.formatScore(gained) +
        ' · crowd ' + Math.round(crowd) + '%');
      chime(880);
    } else if (kind === 'failed') {
      crowd = clamp(crowd - 8, 0, 100);
      combo = Math.max(1, combo - 1);
      EW.showFeedback('♪ CALL MISSED', call.def.name + ' window closed');
      pushRadio('CONDUCTOR', call.def.name + ' missed');
      chime(220);
    }
  });
  EW.onConductorPick = function (index) {
    if (screen === 'flying' && state && conductor.accept(index, state, conductorCtx)) {
      conductorView = conductor.update(state, conductorCtx, 0);
      EW.updateHud(hudView(), 0.016);
    }
  };
  var state = null;               /* player flight state */
  var score = 0, combo = 1, comboTimer = 0, crowd = 24, lastManeuverId = null, sameCount = 0;
  var cameraMode = 'chase';       /* chase | cockpit | overview | ground */
  var syncNow = null, echoDistance = 0, slotError = 0;
  var ringIndex = 0, ringCooldown = 0, smokeUsedThisPass = false, promptText = '';
  var maneuverLog = [], showStats = null;
  var replay = { t: 0, playing: true, speed: 1, duration: 0, director: true, cutTimer: 0, cam: 'chase' };
  var simTime = 0, panelReturn = 'menu';
  var echoSamples = [null, null, null, null, null];
  var prevRates = { pitch: 0, roll: 0 };

  var detector = EW.createManeuverDetector(function (id, def) {
    if (screen !== 'flying') return;
    if (id === lastManeuverId) sameCount++; else { sameCount = 0; lastManeuverId = id; }
    var diminishing = Math.pow(0.72, sameCount);
    var gained = Math.round(def.points * combo * diminishing);
    score += gained;
    comboTimer = 9;
    combo = Math.min(5, combo + (def.points >= 500 ? 1 : 0));
    if (judges.stats()) judges.stats().comboBest = Math.max(judges.stats().comboBest, combo);
    crowd = clamp(crowd + def.points / 42, 0, 100);
    if (crowd >= 96) { launchConfetti(); crowd = 78; score += 500; EW.showFeedback('CROWD GOES WILD!', '+500 bonus'); }
    else EW.showFeedback(def.praise, def.name + '  +' + EW.formatScore(gained));
    pushRadio('ECHO ' + (passIndex + 1), def.name + ' +' + EW.formatScore(gained) +
      (combo > 1 ? ' · combo ×' + combo : ''));
    judges.recordManeuver(id, def.points);
    if (id === 'precision') judges.stats().rings++;
    maneuverLog.push({ id: id, name: def.name, points: gained, pass: passIndex + 1 });
    chime(520 + combo * 90);
  });

  /* ---------------- input ---------------- */
  var keys = {};
  var touch = { roll: 0, pitch: 0, smoke: false, boost: false, throttle: null, assist: false };
  window.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    keys[k] = true;
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].indexOf(k) >= 0) ev.preventDefault();
    initAudio();
    if (screen === 'flying') {
      if (k === '1' || k === '2' || k === '3') EW.onConductorPick(+k - 1);
      if (k === 'c') cycleCamera();
      if (k === 'p' || k === 'escape') pauseGame();
      if (k === 'r') retryPass();
    } else if (screen === 'paused' && (k === 'p' || k === 'escape')) resumeGame();
    else if (screen === 'finale' && k === 'c') cycleReplayCamera();
    else if ((screen === 'workshop' || screen === 'settings') && k === 'escape') backToMenu();
  });
  window.addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; });
  if ('ontouchstart' in window) document.body.classList.add('touch');

  function readInput() {
    var sens = save.settings.sensitivity;
    var roll = ((keys['d'] || keys['arrowright']) ? 1 : 0) - ((keys['a'] || keys['arrowleft']) ? 1 : 0) + touch.roll;
    var pitch = ((keys['w'] || keys['arrowup']) ? 1 : 0) - ((keys['s'] || keys['arrowdown']) ? 1 : 0) + touch.pitch;
    if (save.settings.invertPitch) pitch = -pitch;
    var throttleDelta = (keys['shift'] ? 1 : 0) - (keys['control'] ? 1 : 0);
    return {
      roll: clamp(roll * sens, -1, 1),
      pitch: clamp(pitch * sens, -1, 1),
      yaw: (keys['e'] ? 1 : 0) - (keys['q'] ? 1 : 0),
      throttleDelta: throttleDelta,
      throttleSet: touch.throttle,
      boost: !!keys['b'] || touch.boost,
      smoke: !!keys[' '] || touch.smoke,
      levelAssist: !!keys['f'] || touch.assist
    };
  }

  /* Touch joystick / buttons / throttle slider with multi-touch. */
  (function bindTouch() {
    var joy = document.getElementById('joystick'), knob = document.getElementById('joystick-knob');
    var joyId = null;
    function joyMove(ev) {
      var r = joy.getBoundingClientRect();
      var dx = (ev.clientX - (r.left + r.width / 2)) / (r.width / 2);
      var dy = (ev.clientY - (r.top + r.height / 2)) / (r.height / 2);
      touch.roll = clamp(dx, -1, 1);
      touch.pitch = clamp(-dy, -1, 1);
      knob.style.transform = 'translate(calc(-50% + ' + clamp(dx, -1, 1) * 34 + 'px), calc(-50% + ' + clamp(dy, -1, 1) * 34 + 'px))';
    }
    joy.addEventListener('pointerdown', function (ev) { joyId = ev.pointerId; try { joy.setPointerCapture(joyId); } catch (e) {} joyMove(ev); initAudio(); });
    joy.addEventListener('pointermove', function (ev) { if (ev.pointerId === joyId) joyMove(ev); });
    function joyEnd(ev) {
      if (ev.pointerId !== joyId) return;
      joyId = null; touch.roll = 0; touch.pitch = 0;
      knob.style.transform = 'translate(-50%,-50%)';
    }
    joy.addEventListener('pointerup', joyEnd);
    joy.addEventListener('pointercancel', joyEnd);
    function hold(id, prop) {
      var el = document.getElementById(id);
      el.addEventListener('pointerdown', function (ev) { ev.preventDefault(); touch[prop] = true; el.classList.add('on'); initAudio(); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (e) {
        el.addEventListener(e, function () { touch[prop] = false; el.classList.remove('on'); });
      });
    }
    hold('btn-smoke', 'smoke');
    hold('btn-boost', 'boost');
    hold('btn-assist', 'assist');
    document.getElementById('btn-camera').addEventListener('click', function () {
      if (screen === 'flying') cycleCamera();
    });
    var thr = document.getElementById('touch-throttle'), thrFill = document.getElementById('touch-throttle-fill');
    var thrId = null;
    function thrMove(ev) {
      var r = thr.getBoundingClientRect();
      touch.throttle = clamp(1 - (ev.clientY - r.top) / r.height, 0, 1);
      thrFill.style.height = Math.round(touch.throttle * 100) + '%';
    }
    thr.addEventListener('pointerdown', function (ev) { thrId = ev.pointerId; try { thr.setPointerCapture(thrId); } catch (e) {} thrMove(ev); });
    thr.addEventListener('pointermove', function (ev) { if (ev.pointerId === thrId) thrMove(ev); });
    thr.addEventListener('pointerup', function () { thrId = null; });
  })();

  /* ---------------- DOM helpers ---------------- */
  var menuEl = document.getElementById('menu');
  var hudEl = document.getElementById('hud');
  var panelEl = document.getElementById('panel-screen');
  var panelCard = document.getElementById('panel-card');
  var replayBar = document.getElementById('replay-bar');
  function showPanel(html, align) {
    panelCard.innerHTML = html;
    panelEl.classList.remove('hidden');
    panelEl.style.justifyContent = align === 'right' ? 'flex-end' : 'center';
    panelEl.style.paddingRight = align === 'right' ? '3vw' : '0';
    panelCard.style.width = align === 'right' ? 'min(520px,94vw)' : 'min(640px,94vw)';
  }
  function hidePanel() { panelEl.classList.add('hidden'); }
  function passPips() {
    var out = '';
    for (var i = 0; i < passCount; i++) {
      var c = EW.PASSES[i].css;
      out += '<span style="color:' + c + '">' + (i < passIndex ? '●' : i === passIndex ? '◉' : '○') + '</span>';
    }
    return out;
  }
  function squadPips() {
    var out = '';
    for (var i = 0; i < passCount; i++) {
      out += '<span style="color:' + EW.PASSES[i].css + '">' + (i <= passIndex ? '✈' : '·') + '</span>';
    }
    return out;
  }
  function objectiveText() {
    if (mode === 'free') return 'Free Flight · paint the sky, thread rings';
    var pass = EW.PASSES[passIndex];
    if (passIndex === 0) return 'Pass 1 · ' + pass.name + ' solo — record your line';
    return 'Pass ' + (passIndex + 1) + ' · ' + pass.name + ' — hold formation with your Echoes';
  }

  /* ---------------- show flow ---------------- */
  function upgradeMods() {
    return {
      engine: save.upgrades.engine, roll: save.upgrades.roll,
      stability: save.upgrades.stability, smoke: save.upgrades.smoke, boost: save.upgrades.boost
    };
  }
  function startShow(newMode) {
    shotFreeze = false;
    initAudio();
    mode = newMode;
    passCount = mode === 'championship' ? 5 : mode === 'quick' ? 3 : 1;
    passDuration = mode === 'championship' ? 40 : 28;
    recordings = [];
    score = 0; combo = 1; comboTimer = 0; crowd = 26; maneuverLog = [];
    judges.reset(); conductor.reset(); conductorView = null; syncHistory = [];
    clearRadio();
    hero.root.visible = false;
    menuEl.classList.add('hidden');
    hidePanel(); replayBar.classList.add('hidden');
    hudEl.classList.remove('hidden');
    startPass(0);
  }
  function startPass(index) {
    passIndex = index;
    screen = 'flying';
    cameraMode = 'chase';
    var lane = mode === 'free' ? 0 : EW.PASSES[index].lane;
    state = EW.createFlightState(EW.START, lane);
    state.fuel = 100;
    state.smokeTank = 100 * (1 + save.upgrades.smoke * 0.25);
    state.smokeCapacity = state.smokeTank;
    detector.reset();
    recorder.start();
    ringIndex = 0; ringCooldown = 0; smokeUsedThisPass = false;
    syncNow = null; prevRates = { pitch: 0, roll: 0 };
    planes.forEach(function (plane, i) {
      plane.root.visible = i <= index && (mode !== 'free' || i === 0);
      trails[i].setVisible(true);
      trails[i].clear();
      trails[i].setColor(i === index && mode === 'free'
        ? EW.SMOKE_COLORS[save.smokeColor].hex : EW.PASSES[i].smoke);
    });
    if (mode === 'free') {
      planes[0].root.visible = true;
      /* Free flight flies the player's own paint via the hero colours on plane 1. */
    }
    replayBar.classList.add('hidden');
    EW.clearFeedback();
    promptText = index === 0 ? 'HOLD SPACE — SMOKE TO BEGIN YOUR SHOW' : 'MATCH YOUR ECHO — HOLD THE GOLD SLOT';
    pushRadio('TOWER', 'Echo ' + (index + 1) + ' ' + EW.PASSES[index].name +
      ' cleared' + (index ? ' — form up' : ' — solo line'));
    world.rings.forEach(function (r) { r.mesh.material.color.setHex(0xa8742a); });
    snapCameraBehind();
    updateScoreboard();
  }
  function updateScoreboard() {
    world.setScoreboard(score,
      mode === 'free' ? 'FREE FLIGHT' : 'PASS ' + (passIndex + 1) + ' / ' + passCount,
      syncNow);
  }
  function endPass() {
    var samples = recorder.stop();
    screen = 'review';
    slotMarker.visible = false;
    corridorRings.forEach(function (r) { r.visible = false; });
    var isLast = passIndex >= passCount - 1;
    var j = judges.scores(passIndex > 0), fb = judges.feedback(passIndex > 0);
    showPanel(
      '<h1>PASS ' + (passIndex + 1) + ' COMPLETE</h1>' +
      '<h2>' + EW.PASSES[passIndex].name + ' AIRCRAFT RECORDED · ' + samples.length + ' SAMPLES</h2>' +
      '<p>' + (isLast
        ? 'Your full squadron is recorded. Accept to watch the grand finale — all ' + passCount + ' aircraft flying your own lines together.'
        : 'Next pass, this ' + EW.PASSES[passIndex].name.toLowerCase() + ' aircraft returns as an Echo, replaying exactly what you just flew. You will fly the ' +
          EW.PASSES[passIndex + 1].name.toLowerCase() + ' aircraft beside it.') + '</p>' +
      '<div class="judge-row">' +
      judgeCard('TECHNIQUE', j.technique, fb.technique) +
      judgeCard('ARTISTRY', j.artistry, fb.artistry) +
      judgeCard('SYNCHRONIZATION', j.synchronization, fb.synchronization) +
      '</div>' +
      '<div class="stat-grid">' +
      '<div><span>Score so far</span><b>' + EW.formatScore(score) + '</b></div>' +
      '<div><span>Sync average</span><b>' + (passIndex ? j.syncAverage + '%' : 'solo') + '</b></div>' +
      '<div><span>Maneuvers</span><b>' + judges.stats().maneuvers + '</b></div>' +
      '<div><span>Damage</span><b>' + Math.round(state.damage) + '%</b></div>' +
      '</div>' +
      '<div class="btn-row">' +
      '<button class="btn primary" id="rv-accept">' + (isLast ? '★ ACCEPT — GRAND FINALE' : '▶ ACCEPT — NEXT PASS') + '</button>' +
      '<button class="btn" id="rv-retry">↺ RETRY PASS</button>' +
      '<button class="btn" id="rv-preview">👁 PREVIEW ECHOES</button>' +
      '<button class="btn" id="rv-restart">⟲ RESTART SHOW</button>' +
      '</div>');
    document.getElementById('rv-accept').onclick = acceptPass;
    document.getElementById('rv-retry').onclick = function () { hidePanel(); startPass(passIndex); };
    document.getElementById('rv-preview').onclick = function () {
      recordings[passIndex] = samples;
      startFinale(true);
    };
    document.getElementById('rv-restart').onclick = function () { startShow(mode); };
    pendingSamples = samples;
  }
  var pendingSamples = null;
  function judgeCard(name, value, note) {
    return '<div class="judge-card"><div class="jname">' + name + '</div>' +
      '<div class="jscore">' + (value === null ? '—' : value.toFixed(1)) + '</div>' +
      '<div class="jnote">' + note + '</div></div>';
  }
  function acceptPass() {
    recordings[passIndex] = pendingSamples;
    hidePanel();
    if (passIndex >= passCount - 1) startFinale(false);
    else startPass(passIndex + 1);
  }
  function retryPass() {
    if (mode === 'free') { startPass(0); return; }
    hidePanel();
    startPass(passIndex);
  }
  function pauseGame() {
    if (screen !== 'flying') return;
    screen = 'paused';
    showPanel('<h1>PAUSED</h1><h2>ECHO RECORDING HELD — SYNC PRESERVED</h2>' +
      '<p>Pass ' + (passIndex + 1) + ' of ' + passCount + ' · score ' + EW.formatScore(score) + '</p>' +
      '<div class="btn-row">' +
      '<button class="btn primary" id="pz-resume">▶ RESUME</button>' +
      '<button class="btn" id="pz-retry">↺ RETRY PASS</button>' +
      '<button class="btn" id="pz-settings">☰ SETTINGS</button>' +
      '<button class="btn" id="pz-quit">✕ QUIT TO MENU</button></div>');
    document.getElementById('pz-resume').onclick = resumeGame;
    document.getElementById('pz-retry').onclick = function () { hidePanel(); startPass(passIndex); };
    document.getElementById('pz-settings').onclick = function () { panelReturn = 'paused'; openSettings(); };
    document.getElementById('pz-quit').onclick = backToMenu;
  }
  function resumeGame() { hidePanel(); screen = 'flying'; }

  /* ---------------- finale / replay director ---------------- */
  function startFinale(isPreview) {
    screen = 'finale';
    hidePanel();
    menuEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    replayBar.classList.remove('hidden');
    hero.root.visible = false;
    var available = recordings.filter(Boolean);
    replay.duration = Math.max.apply(null, available.map(function (r) { return EW.recordingDuration(r); }).concat([1]));
    replay.t = 0; replay.playing = true; replay.speed = 1; replay.director = true; replay.cutTimer = 0;
    replay.cam = 'chase'; replay.preview = !!isPreview;
    planes.forEach(function (plane, i) {
      plane.root.visible = !!recordings[i];
      trails[i].clear();
    });
    launchConfetti();
    crowd = 92;
    syncNow = null; echoDistance = 0;
    EW.clearFeedback();
    pushRadio('TOWER', 'Grand finale — ' + available.length + ' aircraft, smoke on');
    document.getElementById('rp-finish').textContent = isPreview ? '← BACK TO REVIEW' : 'RESULTS →';
    updateReplayBar();
    seekReplay(0);
  }
  function seekReplay(t) {
    replay.t = clamp(t, 0, replay.duration);
    planes.forEach(function (plane, i) {
      if (!recordings[i]) return;
      trails[i].rebuildFrom(recordings[i], replay.t + recordings[i][0].t);
    });
    poseReplayPlanes();
  }
  function poseReplayPlanes() {
    planes.forEach(function (plane, i) {
      if (!recordings[i]) return;
      var s = EW.sampleRecording(recordings[i], replay.t + recordings[i][0].t, echoSamples[i] || (echoSamples[i] = {}));
      plane.root.position.copy(s.pos);
      plane.root.quaternion.copy(s.quat);
      var axes = EW.flightAxes(s.quat);
      var bank = clamp(-axes.right.y, -1, 1);
      plane.animate(0.016, simTime, { aileron: s.aileron, elevator: s.elevator, rudder: s.rudder },
        s.rpm, bank, null, s.throttle);
    });
  }
  function updateReplayBar() {
    document.getElementById('rp-play').textContent = replay.playing ? '⏸' : '▶';
    document.getElementById('rp-speed').textContent = replay.speed + '×';
    document.getElementById('rp-camera').textContent = 'CAM: ' + replay.cam.toUpperCase();
    document.getElementById('rp-seek').value = Math.round(replay.t / replay.duration * 1000);
  }
  function cycleReplayCamera() {
    var order = ['chase', 'overview', 'cockpit', 'ground'];
    replay.cam = order[(order.indexOf(replay.cam) + 1) % order.length];
    replay.director = false;
    updateReplayBar();
  }
  document.getElementById('rp-play').onclick = function () { replay.playing = !replay.playing; updateReplayBar(); };
  document.getElementById('rp-restart').onclick = function () { seekReplay(0); replay.playing = true; updateReplayBar(); };
  document.getElementById('rp-speed').onclick = function () {
    replay.speed = replay.speed === 1 ? 2 : replay.speed === 2 ? 0.5 : 1;
    updateReplayBar();
  };
  document.getElementById('rp-camera').onclick = cycleReplayCamera;
  document.getElementById('rp-seek').addEventListener('input', function (ev) {
    seekReplay(ev.target.value / 1000 * replay.duration);
  });
  document.getElementById('rp-finish').onclick = function () {
    replayBar.classList.add('hidden');
    if (replay.preview) { screen = 'review'; endPassReviewAgain(); }
    else showResults();
  };
  function endPassReviewAgain() {
    /* Re-open the review for the pass just previewed. */
    var keep = pendingSamples;
    endPass.__fromPreview = true;
    screen = 'review';
    var samples = keep;
    pendingSamples = samples;
    var isLast = passIndex >= passCount - 1;
    showPanel('<h1>PASS ' + (passIndex + 1) + ' PREVIEWED</h1><h2>YOUR ECHOES FLY TRUE</h2>' +
      '<p>Accept this performance, or fly the pass again for a cleaner line.</p>' +
      '<div class="btn-row">' +
      '<button class="btn primary" id="rv-accept">' + (isLast ? '★ ACCEPT — GRAND FINALE' : '▶ ACCEPT — NEXT PASS') + '</button>' +
      '<button class="btn" id="rv-retry">↺ RETRY PASS</button></div>');
    document.getElementById('rv-accept').onclick = acceptPass;
    document.getElementById('rv-retry').onclick = function () { hidePanel(); startPass(passIndex); };
  }

  function showResults() {
    screen = 'results';
    replayBar.classList.add('hidden');
    var j = judges.scores(passCount > 1), fb = judges.feedback(passCount > 1);
    var st = judges.stats();
    var medal = EW.medalFor(score, j.total);
    var starsEarned = Math.round(score / 16) + { BRONZE: 40, SILVER: 90, GOLD: 160, PLATINUM: 260, LEGEND: 420 }[medal];
    if (!showResults.__awarded) {
      showResults.__awarded = true;
      save.stars += starsEarned;
      save.medals++;
      if (score > save.best) save.best = Math.round(score);
      EW.storeSave(save);
    }
    var kinds = {};
    maneuverLog.forEach(function (m) { kinds[m.name] = (kinds[m.name] || 0) + 1; });
    var kindText = Object.keys(kinds).map(function (k) { return k + ' ×' + kinds[k]; }).join(' · ') || 'No maneuvers scored';
    showPanel(
      '<h1>SHOW RESULTS</h1><h2>AZURE BAY · ' + (mode === 'championship' ? 'CHAMPIONSHIP' : 'QUICK SHOW') +
      ' · ' + passCount + ' AIRCRAFT SQUADRON</h2>' +
      '<div class="medal">🏅 ' + medal + ' MEDAL</div>' +
      '<div class="judge-row">' +
      judgeCard('TECHNIQUE', j.technique, fb.technique) +
      judgeCard('ARTISTRY', j.artistry, fb.artistry) +
      judgeCard('SYNCHRONIZATION', j.synchronization, fb.synchronization) +
      '</div>' +
      '<div class="stat-grid">' +
      '<div><span>Total score</span><b>' + EW.formatScore(score) + '</b></div>' +
      '<div><span>Stars earned</span><b>★ ' + starsEarned + '</b></div>' +
      '<div><span>Best combo</span><b>×' + st.comboBest + '</b></div>' +
      '<div><span>Sync average / best</span><b>' + j.syncAverage + '% / ' + Math.round(st.syncBest) + '%</b></div>' +
      '<div><span>Max speed</span><b>' + Math.round(st.maxSpeed) + ' km/h</b></div>' +
      '<div><span>Max altitude</span><b>' + Math.round(st.maxAltitude) + ' m</b></div>' +
      '<div><span>Max G-force</span><b>' + st.maxG.toFixed(1) + ' G</b></div>' +
      '<div><span>Rings threaded</span><b>' + st.rings + '</b></div>' +
      '<div><span>Smoke painted</span><b>' + Math.round(st.smokeTime) + ' s</b></div>' +
      '<div><span>Crowd peak</span><b>' + Math.round(st.crowdPeak) + '%</b></div>' +
      '</div>' +
      '<p>' + kindText + '</p>' +
      '<canvas id="results-path" width="560" height="150" style="width:100%;border-radius:10px;background:#2a2438;margin-top:10px"></canvas>' +
      '<div class="btn-row">' +
      '<button class="btn primary" id="rs-replay">🎬 WATCH REPLAY</button>' +
      '<button class="btn" id="rs-next">▶ NEXT SHOW</button>' +
      '<button class="btn" id="rs-workshop">⚙ WORKSHOP</button>' +
      '<button class="btn" id="rs-menu">☰ MAIN MENU</button></div>');
    drawResultsPath();
    document.getElementById('rs-replay').onclick = function () { showResults.__awarded = true; startFinale(false); };
    document.getElementById('rs-next').onclick = function () { showResults.__awarded = false; startShow(mode); };
    document.getElementById('rs-workshop').onclick = function () { panelReturn = 'menu'; openWorkshop(); };
    document.getElementById('rs-menu').onclick = backToMenu;
    updateWallet();
  }
  function drawResultsPath() {
    var c = document.getElementById('results-path');
    if (!c) return;
    var ctx = c.getContext('2d');
    ctx.fillStyle = '#2a2438'; ctx.fillRect(0, 0, 560, 150);
    ctx.fillStyle = '#14304e'; ctx.fillRect(0, 104, 560, 46);
    ctx.fillStyle = '#4a5c38'; ctx.fillRect(0, 88, 560, 18);
    ctx.fillStyle = '#e8c9a8'; ctx.font = '800 12px Arial';
    ctx.fillText('YOUR SQUADRON PATHS OVER AZURE BAY (top-down, from recordings)', 12, 18);
    recordings.forEach(function (rec, i) {
      if (!rec) return;
      ctx.strokeStyle = EW.PASSES[i].css; ctx.lineWidth = 2.4; ctx.beginPath();
      rec.forEach(function (s, k) {
        var x = 280 + s.x * 0.62, y = 82 + s.z * 0.16;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
  }

  /* ---------------- workshop & settings ---------------- */
  var PAINTS = [0x8e2f38, 0x33597e, 0xa87c34, 0x2e5f4c, 0x55486e, 0x9a5a34, 0x465e66, 0xe8dcc8];
  function swatches(current, attr) {
    return '<div class="swatch-row">' + PAINTS.map(function (c) {
      return '<button class="swatch' + (c === current ? ' sel' : '') + '" data-' + attr + '="' + c +
        '" style="background:#' + c.toString(16).padStart(6, '0') + '" aria-label="colour"></button>';
    }).join('') + '</div>';
  }
  function openWorkshop() {
    screen = 'workshop';
    menuEl.classList.add('hidden');
    hudEl.classList.add('hidden');
    replayBar.classList.add('hidden');
    hero.root.visible = true;
    hero.root.position.set(150, 7.2, 96);
    hero.root.rotation.set(0, 2.6, 0);
    planes.forEach(function (p) { p.root.visible = false; });
    trails.forEach(function (t) { t.clear(); });
    var rows = EW.UPGRADES.map(function (def) {
      var lvl = save.upgrades[def.id];
      var cost = lvl >= def.max ? null : EW.upgradeCost(def, lvl);
      var pips = '';
      for (var i = 0; i < def.max; i++) pips += i < lvl ? '●' : '○';
      return '<div class="upgrade-row"><div class="uinfo"><div class="uname">' + def.name +
        '</div><div class="udesc">' + def.desc + '</div></div>' +
        '<div class="pips">' + pips + '</div>' +
        '<button class="btn" data-upgrade="' + def.id + '"' +
        (cost === null || save.stars < cost ? ' disabled' : '') + '>' +
        (cost === null ? 'MAX' : '★ ' + cost) + '</button></div>';
    }).join('');
    showPanel(
      '<h1>WORKSHOP</h1><h2>SWIFT S1 · ★ ' + save.stars + ' STARS</h2>' +
      '<p>Every upgrade changes the real flight model. Drag to orbit your aircraft.</p>' + rows +
      '<div class="set-row"><span>Paint</span></div>' + swatches(save.paint, 'paint') +
      '<div class="set-row"><span>Stripe</span></div>' + swatches(save.stripe, 'stripe') +
      '<div class="set-row"><span>Helmet</span></div>' + swatches(save.helmet, 'helmet') +
      '<div class="set-row"><span>Registration</span>' +
      '<input type="text" id="ws-reg" maxlength="7" value="' + save.reg + '"></div>' +
      '<div class="set-row"><span>Free-flight smoke</span><div class="swatch-row" style="margin:0">' +
      EW.SMOKE_COLORS.map(function (c, i) {
        return '<button class="swatch' + (i === save.smokeColor ? ' sel' : '') + '" data-smoke="' + i +
          '" style="background:#' + c.hex.toString(16).padStart(6, '0') + '" title="' + c.name + '"></button>';
      }).join('') + '</div></div>' +
      '<div class="btn-row"><button class="btn primary" id="ws-back">← BACK</button>' +
      '<button class="btn" id="ws-fly">✈ TEST IN FREE FLIGHT</button></div>', 'right');
    panelCard.querySelectorAll('[data-upgrade]').forEach(function (btn) {
      btn.onclick = function () { buyUpgrade(btn.getAttribute('data-upgrade')); };
    });
    ['paint', 'stripe', 'helmet'].forEach(function (attr) {
      panelCard.querySelectorAll('[data-' + attr + ']').forEach(function (btn) {
        btn.onclick = function () {
          save[attr] = parseInt(btn.getAttribute('data-' + attr), 10);
          EW.storeSave(save); buildHero();
          hero.root.position.set(150, 7.2, 96); hero.root.rotation.set(0, 2.25, 0);
          openWorkshop();
        };
      });
    });
    panelCard.querySelectorAll('[data-smoke]').forEach(function (btn) {
      btn.onclick = function () {
        save.smokeColor = parseInt(btn.getAttribute('data-smoke'), 10);
        EW.storeSave(save); openWorkshop();
      };
    });
    document.getElementById('ws-reg').addEventListener('change', function (ev) {
      save.reg = (ev.target.value || 'EW-07').toUpperCase().slice(0, 7);
      EW.storeSave(save); buildHero();
      hero.root.position.set(150, 7.2, 96); hero.root.rotation.set(0, 2.25, 0);
    });
    document.getElementById('ws-back').onclick = backToMenu;
    document.getElementById('ws-fly').onclick = function () { startShow('free'); };
  }
  function buyUpgrade(id) {
    var def = EW.UPGRADES.filter(function (u) { return u.id === id; })[0];
    var lvl = save.upgrades[id];
    if (!def || lvl >= def.max) return false;
    var cost = EW.upgradeCost(def, lvl);
    if (save.stars < cost) return false;
    save.stars -= cost;
    save.upgrades[id]++;
    EW.storeSave(save);
    chime(880);
    if (screen === 'workshop') openWorkshop();
    return true;
  }
  function openSettings() {
    screen = 'settings';
    menuEl.classList.add('hidden');
    var s = save.settings;
    showPanel(
      '<h1>SETTINGS</h1><h2>QUALITY · CONTROLS · SOUND</h2>' +
      '<div class="set-row"><span>Graphics quality</span><select id="st-quality">' +
      Object.keys(EW.QUALITY).map(function (q) {
        return '<option value="' + q + '"' + (s.quality === q ? ' selected' : '') + '>' + EW.QUALITY[q].label + '</option>';
      }).join('') + '</select></div>' +
      '<div class="set-row"><span>Invert pitch (W = nose down)</span>' +
      '<input type="checkbox" id="st-invert"' + (s.invertPitch ? ' checked' : '') + '></div>' +
      '<div class="set-row"><span>Flight assist (level + stability)</span>' +
      '<input type="checkbox" id="st-assist"' + (s.assist ? ' checked' : '') + '></div>' +
      '<div class="set-row"><span>Control sensitivity</span>' +
      '<input type="range" id="st-sens" min="0.5" max="1.6" step="0.1" value="' + s.sensitivity + '"></div>' +
      '<div class="set-row"><span>Sound volume</span>' +
      '<input type="range" id="st-vol" min="0" max="1" step="0.05" value="' + s.volume + '"></div>' +
      '<div class="set-row"><span>Mute</span><input type="checkbox" id="st-mute"' + (s.muted ? ' checked' : '') + '></div>' +
      '<p style="margin-top:12px">Controls — A/D roll · W/S pitch · Q/E rudder · SHIFT/CTRL throttle · ' +
      'SPACE smoke · B boost · C camera · F level assist · P pause · R retry pass. ' +
      'Touch: left joystick, right throttle + SMOKE/BOOST buttons.</p>' +
      '<div class="btn-row"><button class="btn primary" id="st-back">← BACK</button></div>', 'right');
    document.getElementById('st-quality').onchange = function (ev) {
      save.settings.quality = ev.target.value; EW.storeSave(save); applyQuality();
    };
    document.getElementById('st-invert').onchange = function (ev) {
      save.settings.invertPitch = ev.target.checked; EW.storeSave(save);
    };
    document.getElementById('st-assist').onchange = function (ev) {
      save.settings.assist = ev.target.checked; EW.storeSave(save);
    };
    document.getElementById('st-sens').oninput = function (ev) {
      save.settings.sensitivity = parseFloat(ev.target.value); EW.storeSave(save);
    };
    document.getElementById('st-vol').oninput = function (ev) {
      save.settings.volume = parseFloat(ev.target.value); EW.storeSave(save);
      if (audio.master) audio.master.gain.value = save.settings.muted ? 0 : save.settings.volume * 0.5;
    };
    document.getElementById('st-mute').onchange = function (ev) {
      save.settings.muted = ev.target.checked; EW.storeSave(save);
      if (audio.master) audio.master.gain.value = save.settings.muted ? 0 : save.settings.volume * 0.5;
    };
    document.getElementById('st-back').onclick = function () {
      if (panelReturn === 'paused') { screen = 'paused'; pauseGame(); }
      else backToMenu();
    };
  }
  function updateWallet() {
    document.getElementById('menu-wallet').textContent =
      '★ ' + save.stars + ' stars · Best score ' + EW.formatScore(save.best) + ' · ' + save.medals + ' medals';
    document.getElementById('menu-replay-btn').disabled = !recordings.some(Boolean);
  }
  function backToMenu() {
    screen = 'menu';
    hidePanel();
    replayBar.classList.add('hidden');
    hudEl.classList.add('hidden');
    menuEl.classList.remove('hidden');
    hero.root.visible = true;
    hero.root.position.set(150, 7.2, 96);
    hero.root.rotation.set(0, -Math.PI / 2 + 0.35, 0);
    planes.forEach(function (p, i) { p.root.visible = i < 3; });
    trails.forEach(function (t) { t.clear(); });
    slotMarker.visible = false;
    corridorRings.forEach(function (r) { r.visible = false; });
    updateWallet();
    world.setScoreboard(save.best, 'AZURE BAY', null);
  }
  document.querySelectorAll('#menu-buttons .menu-btn').forEach(function (btn) {
    btn.addEventListener('click', function () {
      initAudio();
      var action = btn.getAttribute('data-action');
      showResults.__awarded = false;
      if (action === 'quick') startShow('quick');
      else if (action === 'championship') startShow('championship');
      else if (action === 'free') startShow('free');
      else if (action === 'workshop') { panelReturn = 'menu'; openWorkshop(); }
      else if (action === 'settings') { panelReturn = 'menu'; openSettings(); }
      else if (action === 'replay' && recordings.some(Boolean)) startFinale(false);
    });
  });
  /* Drag to orbit in workshop. */
  var orbit = { yaw: 0.65, pitch: 0.18, dist: 26, dragging: false, lx: 0, ly: 0 };
  canvas.addEventListener('pointerdown', function (ev) {
    if (screen !== 'workshop') return;
    orbit.dragging = true; orbit.lx = ev.clientX; orbit.ly = ev.clientY;
  });
  window.addEventListener('pointermove', function (ev) {
    if (!orbit.dragging) return;
    orbit.yaw -= (ev.clientX - orbit.lx) * 0.008;
    orbit.pitch = clamp(orbit.pitch + (ev.clientY - orbit.ly) * 0.006, -0.15, 1.1);
    orbit.lx = ev.clientX; orbit.ly = ev.clientY;
  });
  window.addEventListener('pointerup', function () { orbit.dragging = false; });
  canvas.addEventListener('wheel', function (ev) {
    if (screen === 'workshop') orbit.dist = clamp(orbit.dist + ev.deltaY * 0.03, 16, 70);
    if (screen === 'flying') state.throttle = clamp(state.throttle - ev.deltaY * 0.0007, 0, 1);
  }, { passive: true });

  /* ---------------- cameras ---------------- */
  var camPos = new THREE.Vector3(-260, 150, 420), camLook = new THREE.Vector3(0, 80, 0);
  var tmpV = new THREE.Vector3(), tmpV2 = new THREE.Vector3();
  function cycleCamera() {
    var order = ['chase', 'cockpit', 'overview', 'ground'];
    cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
    EW.showFeedback('CAMERA: ' + cameraMode.toUpperCase(), '');
  }
  function snapCameraBehind() {
    if (!state) return;
    var axes = EW.flightAxes(state.quat);
    camPos.copy(state.pos).addScaledVector(axes.fwd, -30).addScaledVector(axes.up, 8);
    camLook.copy(state.pos).addScaledVector(axes.fwd, 60);
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }
  function updateCamera(dt, focusPos, focusQuat, modeName, boostFov) {
    var axes = EW.flightAxes(focusQuat);
    var targetFov = modeName === 'cockpit' ? 72 : boostFov ? 76 : 66;
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 4);
    camera.updateProjectionMatrix();
    if (modeName === 'cockpit') {
      /* Over the pilot's shoulder: the dashboard sits on the coaming
         line low in frame, cowling shoulders and prop blur ahead, both
         wings sweeping the lower corners, horizon and course ring
         readable above the panel. Nothing floats in mid-frame. */
      tmpV.copy(focusPos).addScaledVector(axes.up, 2.62).addScaledVector(axes.fwd, -2.0);
      camera.position.copy(tmpV);
      tmpV2.copy(focusPos).addScaledVector(axes.fwd, 120).addScaledVector(axes.up, -26);
      camera.up.copy(axes.up);
      camera.lookAt(tmpV2);
      camera.up.set(0, 1, 0);
      return;
    }
    var desired = tmpV, look = tmpV2;
    if (modeName === 'overview') {
      desired.copy(focusPos).add(new THREE.Vector3(-95, 62, 95));
      look.copy(focusPos);
    } else if (modeName === 'ground') {
      desired.set(-40, 26, 120);
      look.copy(focusPos);
    } else {
      /* Chase: behind and above, horizon kept readable, roll damped. */
      var flatFwd = axes.fwd.clone(); flatFwd.y *= 0.55; flatFwd.normalize();
      desired.copy(focusPos).addScaledVector(flatFwd, -31).add(new THREE.Vector3(0, 9.5, 0));
      look.copy(focusPos).addScaledVector(axes.fwd, 55).add(new THREE.Vector3(0, 1.5, 0));
    }
    var groundY = Math.max(EW.terrainHeight(desired.x, desired.z), 1) + 3;
    if (desired.y < groundY) desired.y = groundY;
    var damp = 1 - Math.exp(-dt * (modeName === 'chase' ? 4.6 : 2.4));
    camPos.lerp(desired, damp);
    camLook.lerp(look, 1 - Math.exp(-dt * 7));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
  }

  /* ---------------- per-frame flying update ---------------- */
  function stepFlying(dt, forcedInput) {
    var input = forcedInput || readInput();
    var surfaces = { aileron: input.roll, elevator: input.pitch, rudder: input.yaw };
    if (mode === 'free' || state.unlimitedSmoke) state.smokeTank = state.smokeCapacity;
    var smokeOn = input.smoke && state.smokeTank > 0.5;
    var events = EW.stepFlight(state, input, dt, upgradeMods(), save.settings.assist);
    if (smokeOn) smokeUsedThisPass = true;
    recorder.capture(state, surfaces, smokeOn,
      mode === 'free' ? save.smokeColor : passIndex, dt);
    var axes = EW.flightAxes(state.quat);
    var bank = clamp(-axes.right.y, -1, 1);

    /* Echoes replay their recordings; formation sync vs the lead Echo slot. */
    syncNow = null;
    var leadSample = null;
    for (var i = 0; i < passIndex; i++) {
      if (!recordings[i]) continue;
      var s = EW.sampleRecording(recordings[i], state.time + recordings[i][0].t,
        echoSamples[i] || (echoSamples[i] = {}));
      planes[i].root.position.copy(s.pos);
      planes[i].root.quaternion.copy(s.quat);
      var eAxes = EW.flightAxes(s.quat);
      var lookLocal = null;
      planes[i].animate(dt, simTime,
        { aileron: s.aileron, elevator: s.elevator, rudder: s.rudder },
        s.rpm, clamp(-eAxes.right.y, -1, 1), lookLocal, s.throttle);
      if (s.smoke) {
        trails[i].setColor(EW.SMOKE_COLORS[s.colorIdx].hex);
        tmpV.copy(s.pos).addScaledVector(eAxes.up, -0.4);
        trails[i].emit(tmpV, state.time);
      }
      leadSample = s;
    }
    if (leadSample && passIndex > 0) {
      var laneDelta = EW.PASSES[passIndex].lane - EW.PASSES[passIndex - 1].lane;
      var form = EW.formationSync(state, leadSample, laneDelta);
      syncNow = form.sync; echoDistance = form.echoDistance; slotError = form.slotError;
      slotMarker.visible = cameraMode !== 'cockpit';
      slotMarker.position.copy(form.slot);
      slotMarker.quaternion.copy(leadSample.quat);
      var slotScale = 1 + Math.sin(simTime * 5) * 0.08;
      slotMarker.scale.set(slotScale, slotScale, slotScale);
      slotMarker.material.color.setHex(syncNow > 82 ? 0x2e9a72 : syncNow > 55 ? 0xd9a84d : 0xc23a4a);
      corridorRings.forEach(function (ring, k) {
        var future = EW.sampleRecording(recordings[passIndex - 1],
          state.time + recordings[passIndex - 1][0].t + (k + 1) * 2.6, {});
        if (future && !future.finished) {
          var fAxes = EW.flightAxes(future.quat);
          ring.visible = cameraMode !== 'cockpit';
          ring.position.copy(future.pos).addScaledVector(fAxes.right, laneDelta);
          ring.quaternion.copy(future.quat);
        } else ring.visible = false;
      });
      if (syncNow > 70) score += dt * (syncNow - 60) * 0.35 * combo;
      crowd = clamp(crowd + (syncNow > 80 ? dt * 2.4 : -dt * 0.5), 0, 100);
    } else {
      slotMarker.visible = false;
      corridorRings.forEach(function (r) { r.visible = false; });
    }

    /* Player aircraft pose + pilot glance toward the lead Echo. */
    var playerPlane = planes[passIndex];
    playerPlane.root.position.copy(state.pos);
    playerPlane.root.quaternion.copy(state.quat);
    var lookLocal2 = null;
    if (leadSample) {
      tmpV.subVectors(leadSample.pos, state.pos).normalize();
      var invQ = state.quat.clone().invert();
      lookLocal2 = tmpV.applyQuaternion(invQ);
    }
    playerPlane.animate(dt, simTime, surfaces, state.rpm, bank, lookLocal2, state.throttle);
    if (smokeOn) {
      tmpV.copy(state.pos).addScaledVector(axes.up, -0.4);
      trails[passIndex].emit(tmpV, state.time);
    }

    /* Course rings: thread the highlighted ring for a Precision Pass. */
    ringCooldown = Math.max(0, ringCooldown - dt);
    var ring = world.rings[ringIndex % world.rings.length];
    world.rings.forEach(function (r, i) {
      var active = i === ringIndex % world.rings.length;
      r.mesh.material.color.setHex(active ? 0xe8a83e : 0xa8742a);
      r.mesh.material.opacity = active ? 1 : 0.82;
    });
    if (ringCooldown === 0 && state.pos.distanceTo(ring.pos) < 16.5) {
      detector.ringPassed(state.time);
      ringIndex++;
      ringCooldown = 1.2;
    }

    /* Show Conductor: priced and judged from this same live state. */
    var ringDelta = ring.pos.clone().sub(state.pos);
    conductorCtx = {
      sync: syncNow, smokeOn: smokeOn,
      ringDist: ringDelta.length(),
      ringBearing: (Math.atan2(ringDelta.x, -ringDelta.z) * 180 / Math.PI + 360) % 360,
      echoGap: syncNow === null ? null : echoDistance
    };
    conductorView = conductor.update(state, conductorCtx, dt);
    if (syncNow !== null) {
      syncHistory.push(syncNow);
      if (syncHistory.length > 90) syncHistory.shift();
    }

    /* Maneuvers, judges, combo decay, crowd. */
    detector.update(state, dt, syncNow);
    var jerk = Math.abs(state.pitchRate - prevRates.pitch) + Math.abs(state.rollRate - prevRates.roll);
    prevRates = { pitch: state.pitchRate, roll: state.rollRate };
    judges.sample(state, dt, smokeOn, mode === 'free' ? save.smokeColor : passIndex,
      syncNow, jerk / Math.max(dt, 0.001) * 0.02, crowd);
    if (comboTimer > 0) { comboTimer -= dt; if (comboTimer <= 0) combo = 1; }
    crowd = clamp(crowd - dt * 0.55, 8, 100);
    if (events.groundHit) {
      EW.showFeedback('HARD CONTACT!', 'damage ' + Math.round(state.damage) + '%');
      crowd = clamp(crowd - 9, 0, 100);
      chime(140);
    }
    if (state.damage >= 100) {
      EW.showFeedback('AIRCRAFT DAMAGED OUT', 'retry the pass');
      state.damage = 55;
      state.pos.y = Math.max(state.pos.y, 130);
      state.vel.y = Math.abs(state.vel.y) + 12;
    }
    promptText = '';
    if (mode !== 'free' && state.time < 5 && !smokeUsedThisPass) {
      promptText = passIndex === 0 ? 'HOLD SPACE — SMOKE TO BEGIN YOUR SHOW' : 'MATCH YOUR ECHO — HOLD THE GOLD SLOT';
    } else if (state.stalled) promptText = 'STALL — NOSE DOWN, ADD THROTTLE';
    else if (state.fuel < 18) promptText = 'LOW FUEL — EASE THE THROTTLE';
    var warning = '';
    if (events.outOfBounds) warning = 'RETURN TO THE AIRSHOW ARENA';
    else if (syncNow !== null && echoDistance < 7.5) warning = 'TOO CLOSE TO YOUR ECHO';
    else if (state.damage > 65) warning = 'HEAVY DAMAGE ' + Math.round(state.damage) + '%';
    stepFlying.__warning = warning;
    stepFlying.__input = input;

    if (mode !== 'free' && state.time >= passDuration) endPass();
  }

  function hudView() {
    var j = judges.scores(passIndex > 0 || screen === 'finale');
    return {
      state: state, objective: objectiveText(),
      timeRemaining: mode === 'free' ? 0 : passDuration - (state ? state.time : 0),
      freeFlight: mode === 'free',
      passPips: mode === 'free' ? '<span style="color:#ffc37a">FREE FLIGHT</span>' : passPips(),
      score: score, combo: combo, best: Math.max(save.best, Math.round(score)),
      squadPips: squadPips(), crowd: crowd,
      judges: j, sync: syncNow, echoDistance: echoDistance,
      conductor: screen === 'flying' ? conductorView : null,
      instruments: state ? EW.deriveInstruments(state, {
        ringDist: conductorCtx.ringDist, ringBearing: conductorCtx.ringBearing,
        echoGap: syncNow === null ? null : echoDistance,
        syncTrend: syncHistory.length > 30 ?
          (syncHistory[syncHistory.length - 1] - syncHistory[0]) / 10 : 0
      }) : null,
      prompt: promptText, warning: stepFlying.__warning || ''
    };
  }

  /* ---------------- menu / workshop scene animation ---------------- */
  function animateMenu(dt) {
    var t = simTime;
    demoPlanes.forEach(function (d, i) {
      if (!d.plane.root.visible) return;
      var a = t * 0.11 + d.phase;
      var pos = new THREE.Vector3(-40 + Math.cos(a) * d.radius, d.height + Math.sin(t * 0.5 + i) * 14,
        -30 + Math.sin(a) * d.radius * 0.78);
      var ahead = new THREE.Vector3(-40 + Math.cos(a + 0.05) * d.radius, pos.y,
        -30 + Math.sin(a + 0.05) * d.radius * 0.78);
      d.plane.root.position.copy(pos);
      d.plane.root.lookAt(ahead);
      d.plane.root.rotateZ(-0.55);
      d.plane.animate(dt, t, { aileron: 0.4, elevator: 0.15, rudder: 0 }, 2300, 0.5, null, 0.8);
      d.trail.emit(pos.clone().add(new THREE.Vector3(0, -0.5, 0)), t);
      d.trail.update(t, camera);
    });
    hero.animate(dt, t, { aileron: Math.sin(t * 0.7) * 0.3, elevator: Math.sin(t * 0.5) * 0.2, rudder: 0 },
      900 + Math.sin(t * 0.8) * 250, 0, null, 0.25);
    var ca = t * 0.045;
    camPos.set(-40 + Math.cos(ca) * 330, 128 + Math.sin(t * 0.12) * 26, 60 + Math.sin(ca) * 330);
    camera.position.lerp(camPos, 1 - Math.exp(-dt * 2));
    camera.lookAt(-30, 95, -20);
    camera.fov += (62 - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }
  function animateWorkshop(dt) {
    var t = simTime;
    hero.animate(dt, t, { aileron: Math.sin(t * 0.9) * 0.55, elevator: Math.sin(t * 0.7) * 0.4, rudder: Math.sin(t * 0.6) * 0.4 },
      1500, Math.sin(t * 0.8) * 0.25, null, 0.45);
    hero.root.rotation.y += dt * (orbit.dragging ? 0 : 0.16);
    var cx = 150, cy = 9, cz = 96;
    camera.position.set(
      cx + Math.sin(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist,
      cy + Math.sin(orbit.pitch) * orbit.dist,
      cz + Math.cos(orbit.yaw) * Math.cos(orbit.pitch) * orbit.dist);
    camera.lookAt(cx + 7, cy, cz);
    camera.fov += (55 - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
  }

  /* Finale HUD from the replayed focus aircraft's recorded state. */
  function updateFinaleHud(focus, focusIdx, dt) {
    if (!state || !focus) return;
    var pseudo = {
      pos: focus.pos, quat: focus.quat, vel: focus.vel,
      airspeed: focus.vel.length(), altitude: focus.pos.y,
      verticalSpeed: focus.vel.y, throttle: focus.throttle, rpm: focus.rpm,
      fuel: focus.fuel, smokeTank: focus.smokeTank, smokeCapacity: 540,
      gForce: focus.g, engineTemp: focus.temp, damage: focus.damage,
      angleOfAttack: 0, boostHeat: 0, slip: 0,
      wind: state ? state.wind : { x: 0, y: 0, z: 0 },
      fuelFlow: 0.16 + focus.throttle * 0.5,
      headingDeg: (Math.atan2(-focus.vel.x, focus.vel.z) * 180 / Math.PI + 360) % 360,
      pitchDeg: 0, rollDeg: 0
    };
    var axesF = EW.flightAxes(focus.quat);
    pseudo.headingDeg = (Math.atan2(axesF.fwd.x, -axesF.fwd.z) * 180 / Math.PI + 360) % 360;
    pseudo.pitchDeg = Math.asin(clamp(axesF.fwd.y, -1, 1)) * 180 / Math.PI;
    pseudo.rollDeg = Math.atan2(-axesF.right.y, axesF.up.y) * 180 / Math.PI;
    var view = hudView();
    view.state = pseudo;
    view.conductor = null;
    view.instruments = EW.deriveInstruments(pseudo, {
      ringDist: null, ringBearing: null,
      echoGap: view.echoDistance || null, syncTrend: 0
    });
    view.objective = 'GRAND FINALE · ' + recordings.filter(Boolean).length + ' aircraft, your own recorded lines';
    view.timeRemaining = replay.duration - replay.t;
    view.freeFlight = false;
    view.prompt = '';
    view.warning = '';
    if (focusIdx > 0 && echoSamples[focusIdx - 1]) {
      var formF = EW.formationSync(pseudo, echoSamples[focusIdx - 1],
        EW.PASSES[focusIdx].lane - EW.PASSES[focusIdx - 1].lane);
      view.sync = formF.sync;
      view.echoDistance = formF.echoDistance;
    }
    EW.updateHud(view, dt);
  }

  /* ---------------- main loop ---------------- */
  var clock = new THREE.Clock();
  var scoreboardTimer = 0, panelTimer = 0;
  /* Screenshot director freeze: holds a posed frame exactly as composed
     (camera, trails, HUD) while the renderer keeps presenting it. */
  var shotFreeze = false;
  function frame() {
    requestAnimationFrame(frame);
    var dt = Math.min(clock.getDelta(), 0.1);
    if (shotFreeze) { renderer.render(scene, camera); return; }
    if (screen !== 'paused') simTime += dt;
    world.update(simTime, crowd, dt);
    sun.position.copy(camera.position).addScaledVector(EW.SUNSET.dir, 950);
    sun.target.position.copy(camera.position);
    duskFill.position.set(camera.position.x - 520, camera.position.y + 420, camera.position.z - 640);
    duskFill.target.position.copy(camera.position);
    if (confettiActive > 0) {
      confettiActive -= dt;
      for (var i = 0; i < 600; i++) {
        confettiPos[i * 3] += confettiVel[i][0] * dt;
        confettiPos[i * 3 + 1] += confettiVel[i][1] * dt;
        confettiPos[i * 3 + 2] += confettiVel[i][2] * dt;
        confettiVel[i][1] -= dt * 7;
        if (confettiPos[i * 3 + 1] < 8) confettiPos[i * 3 + 1] = 8;
      }
      confettiGeo.attributes.position.needsUpdate = true;
      confetti.material.opacity = clamp(confettiActive / 2, 0, 0.95);
    } else confetti.material.opacity = 0;

    if (screen === 'menu' || screen === 'settings') animateMenu(dt);
    else if (screen === 'workshop') animateWorkshop(dt);
    else if (screen === 'flying') {
      /* Fixed-step physics substeps for stability at any frame rate. */
      var steps = Math.max(1, Math.round(dt / (1 / 120)));
      var sub = dt / steps;
      for (var sIdx = 0; sIdx < steps && screen === 'flying'; sIdx++) stepFlying(sub);
      if (state) {
        planes[passIndex].pilot.group.visible = cameraMode !== 'cockpit';
        planes[passIndex].setCockpitView(cameraMode === 'cockpit');
        trails.forEach(function (t, ti) { t.setVisible(!(cameraMode === 'cockpit' && ti === passIndex)); });
        planes[passIndex].cockpit.canopy.visible = cameraMode !== 'cockpit';
        updateCamera(dt, state.pos, state.quat, cameraMode, state.boosting);
        trails.forEach(function (t) { t.update(state.time, camera); });
        EW.updateHud(hudView(), dt);
        panelTimer -= dt;
        if (panelTimer <= 0) {
          panelTimer = 0.12;
          EW.drawCockpitPanel(planes[passIndex].cockpit.panelTex, state, syncNow);
        }
        scoreboardTimer -= dt;
        if (scoreboardTimer <= 0) { scoreboardTimer = 0.8; updateScoreboard(); }
        updateAudio(state, true);
      }
    } else if (screen === 'finale') {
      if (replay.playing) {
        replay.t += dt * replay.speed;
        if (replay.t >= replay.duration) { replay.t = replay.duration; replay.playing = false; }
        poseReplayPlanes();
        planes.forEach(function (plane, i) {
          if (!recordings[i]) return;
          var s = echoSamples[i];
          if (s && s.smoke) {
            trails[i].setColor(EW.SMOKE_COLORS[s.colorIdx].hex);
            trails[i].emit(s.pos.clone().add(new THREE.Vector3(0, -0.4, 0)), replay.t);
          }
        });
        updateReplayBar();
      }
      trails.forEach(function (t) { t.update(replay.t, camera); });
      var focusIdx = Math.min(passCount - 1, recordings.filter(Boolean).length - 1);
      var focus = echoSamples[focusIdx];
      if (replay.director) {
        replay.cutTimer += dt;
        if (replay.cutTimer > 7) {
          replay.cutTimer = 0;
          var order = ['chase', 'overview', 'ground', 'cockpit'];
          replay.cam = order[(order.indexOf(replay.cam) + 1) % order.length];
          updateReplayBar();
        }
      }
      if (focus) {
        planes.forEach(function (pl, pi) {
          pl.setCockpitView(replay.cam === 'cockpit' && pi === focusIdx);
          if (pi === focusIdx) {
            pl.pilot.group.visible = replay.cam !== 'cockpit';
            pl.cockpit.canopy.visible = replay.cam !== 'cockpit';
          }
        });
        updateCamera(dt, focus.pos, focus.quat, replay.cam, false);
        updateFinaleHud(focus, focusIdx, dt);
      }
      updateAudio(state || { rpm: 2000, throttle: 0.7, airspeed: 70 }, true);
      updateAudio(state || { rpm: 2000, throttle: 0.7, airspeed: 70 }, true);
    } else if (screen === 'review' || screen === 'results') {
      /* Slow orbit around the squadron's last positions behind the panel. */
      var focusPos = state ? state.pos : new THREE.Vector3(0, 150, 0);
      var a = simTime * 0.08;
      camera.position.lerp(tmpV.set(focusPos.x + Math.cos(a) * 130, focusPos.y + 34, focusPos.z + Math.sin(a) * 130),
        1 - Math.exp(-dt * 2));
      camera.lookAt(focusPos);
      trails.forEach(function (t) { t.update(state ? state.time : simTime, camera); });
      updateAudio(state || { rpm: 0, throttle: 0, airspeed: 0 }, false);
    }
    renderer.render(scene, camera);
  }
  applyQuality();
  onResize();
  backToMenu();
  frame();

  /* ---------------- autopilot demo + test API ----------------
     The demo flies real passes through the same physics + recorder the player
     uses (identical inputs from offset lanes = a synchronized squadron), so
     screenshots and playtests show genuine recorded Echo flight. */
  function autopilotInput(t, passIdx) {
    /* Attitude PD controller: desired bank / pitch-attitude schedule with
       full-loop and barrel-roll segments. The law depends only on attitude
       and altitude, so offset lanes fly exactly parallel — a real squadron. */
    /* Throttle discipline by segment: power for climbs, ease off in turns —
       RPM, fuel flow and temperature all move with the schedule. */
    /* V3 show line: a hard opening turn onto the eastbound display line
       along the shore (sea and setting sun ahead), then loop, barrel roll
       and reversing turns — low over the bay the whole pass. */
    var thr = t < 6 ? 0.84 : t < 10.2 ? 0.94 : t < 12.4 ? 0.72 :
      t < 18 ? 0.68 : t < 22.2 ? 0.92 : t < 27 ? 0.7 : 0.78;
    var input = { roll: 0, pitch: 0.05, yaw: 0, throttleDelta: 0, throttleSet: thr,
                  boost: false, smoke: true, levelAssist: false };
    var bank = state ? state.rollDeg : 0;
    var pitchAtt = state ? state.pitchDeg : 0;
    function holdBank(desiredDeg, desiredPitchDeg) {
      input.roll = clamp((desiredDeg - bank) * 0.045, -1, 1);
      input.pitch = clamp((desiredPitchDeg - pitchAtt) * 0.04, -0.7, 0.7);
    }
    if (t < 2.2) holdBank(7, 5);          /* wings-level opening climb */
    else if (t < 6.4) holdBank(52, 0);
    else if (t < 10.2) { input.pitch = 0.88; input.roll = clamp((0 - bank) * 0.04, -0.6, 0.6); input.boost = t < 8.2; }
    else if (t < 12.4) { input.roll = 1; input.pitch = 0.14; }
    else if (t < 18) holdBank(-54, 0);
    else if (t < 22.2) { input.pitch = 0.88; input.roll = clamp((0 - bank) * 0.04, -0.6, 0.6); input.boost = t < 20.2; }
    else if (t < 27) holdBank(54, 0);
    else if (t < 29.2) { input.roll = -1; input.pitch = 0.14; }
    else if (t < 35) holdBank(-50, 0);
    else holdBank(46, 0);
    if (t > 13.4 && t < 14.2) input.smoke = false;
    if (t > 23.4 && t < 24.2) input.smoke = false;
    if (state) {
      var looping = (t >= 6 && t < 10.2) || (t >= 18 && t < 22.2);
      if (!looping) input.pitch += clamp((165 - state.pos.y) * 0.008, -0.5, 0.4);
      if (state.pos.y < 118) { input.pitch = Math.max(input.pitch, 0.34); input.boost = true; }
      if (state.pos.y > 340) input.pitch = Math.min(input.pitch, -0.14);
    }
    return input;
  }
  function flyDemoPass(index, seconds) {
    passIndex = index;
    screen = 'flying';
    state = EW.createFlightState(EW.START, EW.PASSES[index].lane);
    /* A full show tank: smoke drains at the real rate all pass and the
       gauge falls honestly, without running dry mid-formation. */
    state.smokeCapacity = 540; state.smokeTank = 540; state.fuel = 100;
    detector.reset();
    recorder.start();
    planes.forEach(function (plane, i) { plane.root.visible = i <= index; trails[i].clear(); });
    var dt = 1 / 60, steps = Math.round(seconds / dt);
    for (var i = 0; i < steps; i++) {
      var demoInput = autopilotInput(state.time, index);
      /* The demo pilot plays the Conductor too: accept the best-fitting
         call whenever a fresh hand is open, exactly as a player would. */
      if (conductorView && conductorView.phase === 'offer' && state.time > 1.2) {
        var bestIdx = 0;
        conductorView.offers.forEach(function (o, oi) {
          if (o.fit > conductorView.offers[bestIdx].fit) bestIdx = oi;
        });
        conductor.accept(bestIdx, state, conductorCtx);
      }
      stepFlying(dt, demoInput);
      if (screen !== 'flying') break;      /* endPass fired */
    }
    return recorder.samples();
  }
  function generateDemoShow(passes, seconds) {
    shotFreeze = false;
    mode = passes >= 5 ? 'championship' : 'quick';
    passCount = passes; passDuration = seconds;
    recordings = []; score = 0; combo = 1; comboTimer = 0; crowd = 40; maneuverLog = [];
    lastManeuverId = null; sameCount = 0; ringIndex = 0; ringCooldown = 0;
    judges.reset(); conductor.reset(); conductorView = null; syncHistory = [];
    hero.root.visible = false;
    menuEl.classList.add('hidden');
    hidePanel();
    hudEl.classList.remove('hidden');
    for (var i = 0; i < passes; i++) {
      var samples = flyDemoPass(i, seconds);
      recordings[i] = samples.slice();
      pendingSamples = samples;
    }
    hidePanel();
    return recordings.map(function (r) { return r.length; });
  }

  /* Horizontal right vector for camera framing: formation lanes are laid
     out horizontally, so framing offsets must not follow the banked wing. */
  function flatAxes(quat) {
    var axes = EW.flightAxes(quat);
    var right = new THREE.Vector3(axes.right.x, 0, axes.right.z).normalize();
    var fwd = new THREE.Vector3(axes.fwd.x, 0, axes.fwd.z).normalize();
    return { fwd: fwd, right: right };
  }

  window.EWGame = {
    version: 'echo-wings-3.0',
    debugPlanes: function () {
      return planes.map(function (p) {
        return { visible: p.root.visible,
          x: Math.round(p.root.position.x), y: Math.round(p.root.position.y),
          z: Math.round(p.root.position.z) };
      });
    },
    acceptCall: function (i) { EW.onConductorPick(i); return this.snapshot(); },
    screen: function () { return screen; },
    snapshot: function () {
      return {
        screen: screen, mode: mode, passIndex: passIndex, passCount: passCount,
        score: Math.round(score), combo: combo, crowd: Math.round(crowd),
        sync: syncNow === null ? null : Math.round(syncNow),
        echoDistance: Math.round(echoDistance), slotError: Math.round(slotError),
        recordings: recordings.map(function (r) { return r ? r.length : 0; }),
        maneuvers: maneuverLog.slice(),
        radio: radioLog.slice(),
        conductor: conductorView,
        conductorStats: conductor.stats(),
        instruments: state ? EW.deriveInstruments(state, conductorCtx) : null,
        judges: judges.scores(passIndex > 0),
        stars: save.stars, upgrades: JSON.parse(JSON.stringify(save.upgrades)),
        quality: save.settings.quality,
        pixelRatio: renderer.getPixelRatio(),
        shadows: renderer.shadowMap.enabled,
        state: state ? {
          x: Math.round(state.pos.x), y: Math.round(state.pos.y), z: Math.round(state.pos.z),
          speedKmh: Math.round(state.airspeed * 3.6), altitude: Math.round(state.altitude),
          heading: Math.round(state.headingDeg), pitch: Math.round(state.pitchDeg),
          roll: Math.round(state.rollDeg), throttle: +state.throttle.toFixed(2),
          rpm: Math.round(state.rpm), fuel: Math.round(state.fuel),
          smoke: Math.round(state.smokeTank), damage: Math.round(state.damage),
          g: +state.gForce.toFixed(2), time: +state.time.toFixed(2), stalled: state.stalled
        } : null,
        replay: { t: +replay.t.toFixed(2), duration: +replay.duration.toFixed(2), cam: replay.cam, playing: replay.playing }
      };
    },
    startQuick: function () { showResults.__awarded = false; startShow('quick'); },
    startChampionship: function () { showResults.__awarded = false; startShow('championship'); },
    startFree: function () { startShow('free'); },
    openWorkshop: function () { panelReturn = 'menu'; openWorkshop(); },
    openSettings: function () { panelReturn = 'menu'; openSettings(); },
    backToMenu: backToMenu,
    pause: pauseGame, resume: resumeGame,
    acceptPass: acceptPass, retryPass: retryPass,
    buyUpgrade: buyUpgrade,
    setCamera: function (m) { cameraMode = m; },
    cameraMode: function () { return cameraMode; },
    cycleCamera: cycleCamera,
    generateDemoShow: generateDemoShow,
    flyDemoPass: flyDemoPass,
    startFinale: function () { startFinale(false); },
    seekReplay: function (t) { seekReplay(t); updateReplayBar(); },
    setReplayCamera: function (cam) { replay.cam = cam; replay.director = false; updateReplayBar(); },
    showResults: function () { replayBar.classList.add('hidden'); showResults(); },
    /* Fly the current pass with a scripted input for N sim-seconds (playtest). */
    simulate: function (seconds, scriptName) {
      var dt = 1 / 60, steps = Math.round(seconds / dt);
      for (var i = 0; i < steps && screen === 'flying'; i++) {
        var input;
        if (scriptName === 'autopilot') input = autopilotInput(state.time, passIndex);
        else if (scriptName === 'roll') input = { roll: 1, pitch: 0.3, yaw: 0, throttleSet: 0.745, smoke: true, boost: false, levelAssist: false };
        else if (scriptName === 'loop') input = { roll: 0, pitch: 0.95, yaw: 0, throttleSet: 0.9, smoke: true, boost: true, levelAssist: false };
        else if (scriptName === 'smoke') input = { roll: 0.3, pitch: 0.25, yaw: 0, throttleSet: 0.74, smoke: true, boost: false, levelAssist: false };
        else input = { roll: 0, pitch: 0.15, yaw: 0, throttleSet: 0.75, smoke: false, boost: false, levelAssist: false };
        stepFlying(dt, input);
      }
      if (state) {
        planes[passIndex].root.position.copy(state.pos);
        planes[passIndex].root.quaternion.copy(state.quat);
        updateCamera(0.5, state.pos, state.quat, cameraMode, false);
        trails.forEach(function (t) { t.update(state.time, camera); });
        EW.updateHud(hudView(), 0.016);
        EW.drawCockpitPanel(planes[passIndex].cockpit.panelTex, state, syncNow);
      }
      return this.snapshot();
    },
    /* Measure Echo playback fidelity: sampled position vs stored sample. */
    playbackError: function () {
      var maxErr = 0;
      recordings.forEach(function (rec) {
        if (!rec) return;
        for (var i = 0; i < rec.length; i += 17) {
          var s = EW.sampleRecording(rec, rec[i].t, {});
          var err = s.pos.distanceTo(new THREE.Vector3(rec[i].x, rec[i].y, rec[i].z));
          if (err > maxErr) maxErr = err;
        }
      });
      return maxErr;
    },
    recordingHash: function () {
      var h = 2166136261;
      recordings.forEach(function (rec) {
        if (!rec) return;
        rec.forEach(function (s) {
          var str = s.x.toFixed(3) + ',' + s.y.toFixed(3) + ',' + s.z.toFixed(3) + ',' + s.smoke;
          for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        });
      });
      return (h >>> 0).toString(16);
    },
    trajectoryStats: function () {
      return recordings.map(function (rec) {
        if (!rec || !rec.length) return null;
        var minY = 1e9, maxY = -1e9, maxR = 0;
        rec.forEach(function (s) {
          minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
          maxR = Math.max(maxR, Math.sqrt(s.x * s.x + s.z * s.z));
        });
        var last = rec[rec.length - 1];
        var marks = [];
        for (var mt = 0; mt <= 40; mt += 4) {
          var ms = EW.sampleRecording(rec, mt + rec[0].t, {});
          var mAxes = EW.flightAxes(ms.quat);
          marks.push([mt, Math.round(ms.pos.x), Math.round(ms.pos.y), Math.round(ms.pos.z),
            Math.round((Math.atan2(mAxes.fwd.x, -mAxes.fwd.z) * 180 / Math.PI + 360) % 360)]);
        }
        return { samples: rec.length, minY: Math.round(minY), maxY: Math.round(maxY), marks: marks,
                 maxRadius: Math.round(maxR),
                 end: [Math.round(last.x), Math.round(last.y), Math.round(last.z)] };
      });
    },
    setQuality: function (q) { save.settings.quality = q; EW.storeSave(save); applyQuality(); },
    grantStars: function (n) { save.stars += n; EW.storeSave(save); },
    saveData: function () { return JSON.parse(JSON.stringify(save)); },
    /* Frame the whole squadron from a formation-relative offset: the
       camera sits `back` metres behind the formation centre (negative =
       ahead of it), `side` metres to its right and `up` metres above it,
       looking at a point `lookAhead` / `lookSide` / `lookUp` from centre.
       Used by the screenshot poses so all five aircraft stay in frame. */
    frameFormation: function (back, side, up, lookAhead, lookSide, lookUp, fov) {
      var axes = flatAxes(state.quat);
      var centre = state.pos.clone()
        .addScaledVector(axes.right, -EW.PASSES[passIndex].lane);
      camPos.copy(centre).addScaledVector(axes.fwd, -back)
        .addScaledVector(axes.right, side).add(new THREE.Vector3(0, up, 0));
      camLook.copy(centre).addScaledVector(axes.fwd, lookAhead)
        .addScaledVector(axes.right, lookSide).add(new THREE.Vector3(0, lookUp, 0));
      camera.position.copy(camPos); camera.lookAt(camLook);
      camera.fov = fov || 62; camera.updateProjectionMatrix();
      trails.forEach(function (t) { t.update(state.time, camera); });
      return { centre: [Math.round(centre.x), Math.round(centre.y), Math.round(centre.z)],
               cam: [Math.round(camPos.x), Math.round(camPos.y), Math.round(camPos.z)] };
    },
    /* Same framing for the finale replay, centred on the gold aircraft. */
    frameReplay: function (back, side, up, lookAhead, lookSide, lookUp, fov) {
      var focus = echoSamples[2];
      var axes = flatAxes(focus.quat);
      var centre = focus.pos.clone();
      camPos.copy(centre).addScaledVector(axes.fwd, -back)
        .addScaledVector(axes.right, side).add(new THREE.Vector3(0, up, 0));
      camLook.copy(centre).addScaledVector(axes.fwd, lookAhead)
        .addScaledVector(axes.right, lookSide).add(new THREE.Vector3(0, lookUp, 0));
      camera.position.copy(camPos); camera.lookAt(camLook);
      camera.fov = fov || 62; camera.updateProjectionMatrix();
      trails.forEach(function (t) { t.update(replay.t, camera); });
      return { centre: [Math.round(centre.x), Math.round(centre.y), Math.round(centre.z)],
               cam: [Math.round(camPos.x), Math.round(camPos.y), Math.round(camPos.z)] };
    },
    /* Stage a live pass beside its recorded Echoes at a chosen moment. */
    stagePass: function (pass, seconds) {
      generateDemoShow(pass, 40);
      mode = 'championship'; passCount = 5; passDuration = 40;
      conductor.reset(); conductorView = null;
      startPass(pass);
      this.simulate(seconds, 'autopilot');
      EW.clearFeedback();
      EW.updateHud(hudView(), 0.016);
      shotFreeze = true;
      return this.snapshot();
    },
    /* Deterministic screenshot poses, all from real simulated flight. */
    shotCover: function () {
      /* Cover: live fifth pass from the front quarter, low over the bay.
         All five aircraft bank across the frame with five soft coloured
         ribbons trailing behind them, shore town and blue dusk sea below,
         Conductor hand open over the analog six-pack. */
      this.stagePass(4, 5.2);
      slotMarker.visible = false;
      corridorRings.forEach(function (r) { r.visible = false; });
      world.rings.forEach(function (r) { r.mesh.visible = false; });
      /* Rear-quarter from further off the azure flank: the azure Echo
         stays the big hero at left-centre with its pilot readable,
         the echelon runs diagonally across open frame, and the violet
         leader finishes clear of the right-hand HUD panel while five
         thick smoke ribbons stream back toward the camera. */
      this.frameFormation(30, -22, 9, 24, 17.5, -14, 54);
      EW.updateHud(hudView(), 0.016);
      shotFreeze = true;
      return this.snapshot();
    },
    shotCockpit: function () {
      /* Cockpit: red Echo ahead-left in the canopy, gold ring and runway
         ahead, lit analog panel and six-pack below. */
      generateDemoShow(2, 40);
      mode = 'championship'; passCount = 5; passDuration = 40;
      recordings = recordings.slice(0, 1);
      conductor.reset(); conductorView = null;
      startPass(1);
      this.simulate(1.5, 'autopilot');
      if (conductorView && conductorView.phase === 'offer') {
        var bestIdx = 0;
        conductorView.offers.forEach(function (o, oi) {
          if (o.fit > conductorView.offers[bestIdx].fit) bestIdx = oi;
        });
        conductor.accept(bestIdx, state, conductorCtx);
        this.simulate(0.55, 'autopilot');
      }
      var axesC = EW.flightAxes(state.quat);
      state.pos.addScaledVector(axesC.fwd, -25).addScaledVector(axesC.right, 5).add(new THREE.Vector3(0, -3, 0));
      planes[passIndex].root.position.copy(state.pos);
      this.simulate(0.05, 'autopilot');
      cameraMode = 'cockpit';
      trails[passIndex].setVisible(false);
      slotMarker.visible = false;
      corridorRings.forEach(function (r) { r.visible = false; });
      planes[passIndex].pilot.group.visible = false;
      planes[passIndex].cockpit.canopy.visible = false;
      planes[passIndex].setCockpitView(true);
      planes[passIndex].animate(0.016, simTime,
        { aileron: 0.15, elevator: 0.1, rudder: 0 }, state.rpm, 0, null, state.throttle);
      updateCamera(0.5, state.pos, state.quat, 'cockpit', false);
      trails.forEach(function (t) { t.update(state.time, camera); });
      EW.drawCockpitPanel(planes[passIndex].cockpit.panelTex, state, syncNow);
      EW.clearFeedback();
      EW.updateHud(hudView(), 0.016);
      shotFreeze = true;
      return this.snapshot();
    },
    shotFinale: function () {
      /* Grand finale replay from the front quarter: the whole squadron
         large against the shore town, five ribbons sweeping behind,
         replay director bar and live gauges below. */
      generateDemoShow(5, 40);
      startFinale(false);
      replay.director = false; replay.cam = 'overview'; replay.playing = false;
      seekReplay(6.4);
      world.rings.forEach(function (r) { r.mesh.visible = false; });
      corridorRings.forEach(function (r) { r.visible = false; });
      slotMarker.visible = false;
      /* Camera ahead-right and slightly above the formation, looking
         down past it: all five aircraft large on the diagonal with the
         shore town, stadium crowd, runway and dusk sea below them
         instead of empty sky. */
      this.frameReplay(-34, 30, 4, -2, 0, -16, 54);
      launchConfetti();
      EW.clearFeedback();
      updateFinaleHud(echoSamples[2], 2, 0.016);
      updateReplayBar();
      shotFreeze = true;
      return this.snapshot();
    },
    shotConductor: function () {
      /* Decision depth in action: rear-quarter chase on the live fifth
         pass, three Conductor calls priced from fuel, smoke, sync and
         judges on the HUD, ribbons curving away over the town. */
      this.stagePass(4, 6.1);
      this.frameFormation(36, 28, 12, 24, -2, -12, 56);
      EW.updateHud(hudView(), 0.016);
      shotFreeze = true;
      return this.snapshot();
    },
    shotWorkshop: function () {
      backToMenu();
      openWorkshop();
      orbit.yaw = 0.65; orbit.pitch = 0.14; orbit.dist = 15.5;
      animateWorkshop(0.5);
      return this.snapshot();
    },
    shotMenu: function () { backToMenu(); animateMenu(0.5); return this.snapshot(); }
  };
})();
