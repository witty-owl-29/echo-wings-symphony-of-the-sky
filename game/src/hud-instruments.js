/* ECHO WINGS — flight instruments: artificial horizon, cockpit gauge panel,
   and the DOM HUD refresh. Every value comes from the simulated state. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;
  var els = {};
  ['hud-objective', 'hud-timer', 'hud-passpips', 'hud-heading', 'hud-score', 'hud-combo',
   'hud-best', 'hud-alt', 'hud-vsi', 'hud-squad', 'hud-crowd', 'hud-speed', 'hud-throttle',
   'hud-rpm', 'hud-judges', 'hud-sync', 'hud-sync-num', 'hud-smoke', 'hud-smoke-num',
   'hud-fuel', 'hud-gforce', 'hud-feedback', 'hud-prompt', 'hud-warning',
   'hud-aoa', 'hud-wind', 'hud-ring', 'hud-engine', 'hud-flow', 'hud-damage',
   'hud-micro', 'conductor'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  var gauges = document.getElementById('gauges').getContext('2d');

  /* Real analog six-pack, drawn like a flown cockpit panel: machined
     bezels, black dials, printed scales and needles driven by the same
     simulated state the digital tapes show. Airspeed, altimeter,
     attitude, heading, vertical speed and RPM — nothing decorative. */
  function gaugeFace(cx, cy, r, label) {
    var g = gauges;
    var bezel = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.2, cx, cy, r);
    bezel.addColorStop(0, '#6d5a4a'); bezel.addColorStop(0.72, '#3a2f28');
    bezel.addColorStop(1, '#191310');
    g.beginPath(); g.arc(cx, cy, r, 0, 6.29); g.fillStyle = bezel; g.fill();
    g.beginPath(); g.arc(cx, cy, r * 0.88, 0, 6.29);
    g.fillStyle = '#100d10'; g.fill();
    g.strokeStyle = 'rgba(255,214,170,.35)'; g.lineWidth = 2; g.stroke();
    /* Glass glint across the upper-left of the dial. */
    g.save();
    g.beginPath(); g.arc(cx, cy, r * 0.88, 0, 6.29); g.clip();
    var glint = g.createLinearGradient(cx - r, cy - r, cx + r * 0.4, cy + r * 0.5);
    glint.addColorStop(0, 'rgba(255,226,196,.20)');
    glint.addColorStop(0.45, 'rgba(255,226,196,0)');
    g.fillStyle = glint; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();
    g.fillStyle = '#c9a888'; g.font = '800 17px Arial'; g.textAlign = 'center';
    g.fillText(label, cx, cy + r * 0.62);
  }
  function gaugeScale(cx, cy, r, min, max, step, fmt, arc) {
    var g = gauges;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (var v = min; v <= max + 0.001; v += step) {
      var a = Math.PI * 0.75 + (v - min) / (max - min) * Math.PI * 1.5;
      var major = Math.abs(v / (step * 2) - Math.round(v / (step * 2))) < 0.01;
      g.strokeStyle = '#f2e6d4'; g.lineWidth = major ? 4 : 2.4;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
      g.lineTo(cx + Math.cos(a) * r * (major ? 0.64 : 0.70), cy + Math.sin(a) * r * (major ? 0.64 : 0.70));
      g.stroke();
      if (major && fmt) {
        g.fillStyle = '#f7efe0'; g.font = '900 19px Arial';
        g.fillText(fmt(v), cx + Math.cos(a) * r * 0.47, cy + Math.sin(a) * r * 0.47);
      }
    }
    if (arc) {
      g.strokeStyle = arc.color; g.lineWidth = 7;
      g.beginPath();
      g.arc(cx, cy, r * 0.74,
        Math.PI * 0.75 + (arc.from - min) / (max - min) * Math.PI * 1.5,
        Math.PI * 0.75 + (arc.to - min) / (max - min) * Math.PI * 1.5);
      g.stroke();
    }
    g.textBaseline = 'alphabetic';
  }
  function gaugeNeedle(cx, cy, r, frac, color) {
    var g = gauges;
    var a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    g.strokeStyle = color || '#ffc37a'; g.lineCap = 'round';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(cx - Math.cos(a) * r * 0.18, cy - Math.sin(a) * r * 0.18);
    g.lineTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
    g.stroke();
    g.beginPath(); g.arc(cx, cy, 8, 0, 6.29);
    g.fillStyle = '#2a211c'; g.fill();
    g.strokeStyle = '#c9a888'; g.lineWidth = 2.5; g.stroke();
  }
  function drawGauges(s) {
    var g = gauges, cy = 78, r = 66;
    g.clearRect(0, 0, 780, 156);
    var xs = [72, 202, 332, 462, 592, 712];
    /* Airspeed with white/green/yellow/red arcs like a real ASI. */
    gaugeFace(xs[0], cy, r, 'KM/H');
    gaugeScale(xs[0], cy, r, 0, 420, 30, function (v) { return v / 10; },
      { from: 300, to: 420, color: '#b04038' });
    gaugeScale(xs[0], cy, r, 0, 420, 420, null, { from: 110, to: 300, color: '#4a8a5c' });
    gaugeNeedle(xs[0], cy, r, s.airspeed * 3.6 / 420);
    /* Altimeter: long needle hundreds, short needle thousands. */
    gaugeFace(xs[1], cy, r, 'ALT M');
    gaugeScale(xs[1], cy, r, 0, 500, 50, function (v) { return v / 100; }, null);
    gaugeNeedle(xs[1], cy, r, (s.altitude % 500) / 500);
    var ka = Math.PI * 0.75 + clamp(s.altitude / 5000, 0, 1) * Math.PI * 1.5;
    g.strokeStyle = '#f2e6d4'; g.lineWidth = 9; g.lineCap = 'round';
    g.beginPath(); g.moveTo(xs[1], cy);
    g.lineTo(xs[1] + Math.cos(ka) * r * 0.42, cy + Math.sin(ka) * r * 0.42); g.stroke();
    /* Attitude indicator: sky/ground ball, pitch ladder, fixed symbol. */
    gaugeFace(xs[2], cy, r, 'ATTITUDE');
    g.save();
    g.beginPath(); g.arc(xs[2], cy, r * 0.88, 0, 6.29); g.clip();
    g.translate(xs[2], cy);
    g.rotate(-s.rollDeg * Math.PI / 180);
    var pitchPx = clamp(s.pitchDeg, -60, 60) * 1.05;
    g.fillStyle = '#7a5a68'; g.fillRect(-r, -r * 1.4 + pitchPx, r * 2, r * 1.4);
    g.fillStyle = '#4a3421'; g.fillRect(-r, pitchPx, r * 2, r * 1.4);
    g.fillStyle = '#f7efe0'; g.fillRect(-r, pitchPx - 2, r * 2, 4);
    g.strokeStyle = 'rgba(247,239,224,.85)'; g.lineWidth = 3;
    [-30, -15, 15, 30].forEach(function (deg) {
      var y = pitchPx - deg * 1.05, len = deg % 30 === 0 ? 30 : 18;
      g.beginPath(); g.moveTo(-len, y); g.lineTo(len, y); g.stroke();
    });
    g.restore();
    g.strokeStyle = '#ffc37a'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(xs[2] - 42, cy); g.lineTo(xs[2] - 14, cy); g.lineTo(xs[2] - 14, cy + 10);
    g.moveTo(xs[2] + 42, cy); g.lineTo(xs[2] + 14, cy); g.lineTo(xs[2] + 14, cy + 10);
    g.stroke();
    g.fillStyle = '#ffc37a';
    g.beginPath(); g.arc(xs[2], cy, 5, 0, 6.29); g.fill();
    /* Heading compass card rotating under a fixed lubber line. */
    gaugeFace(xs[3], cy, r, 'HEADING');
    g.save();
    g.translate(xs[3], cy);
    g.rotate(-s.headingDeg * Math.PI / 180);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (var d = 0; d < 360; d += 15) {
      var a2 = d * Math.PI / 180 - Math.PI / 2;
      var major2 = d % 45 === 0;
      g.strokeStyle = '#f2e6d4'; g.lineWidth = major2 ? 4 : 2.4;
      g.beginPath();
      g.moveTo(Math.cos(a2) * r * 0.80, Math.sin(a2) * r * 0.80);
      g.lineTo(Math.cos(a2) * r * (major2 ? 0.66 : 0.72), Math.sin(a2) * r * (major2 ? 0.66 : 0.72));
      g.stroke();
      if (major2) {
        var names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
        g.fillStyle = d === 0 ? '#c65a4a' : '#f7efe0';
        g.font = '900 19px Arial';
        g.fillText(names[d], Math.cos(a2) * r * 0.48, Math.sin(a2) * r * 0.48);
      }
    }
    g.restore();
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#ffc37a';
    g.beginPath();
    g.moveTo(xs[3], cy - r * 0.86); g.lineTo(xs[3] - 9, cy - r * 0.66);
    g.lineTo(xs[3] + 9, cy - r * 0.66); g.closePath(); g.fill();
    g.fillStyle = '#f7efe0'; g.font = '900 21px Arial'; g.textAlign = 'center';
    g.fillText(('00' + Math.round(s.headingDeg)).slice(-3) + '°', xs[3], cy + 12);
    /* Vertical speed, zero at nine o'clock like a real VSI. */
    gaugeFace(xs[4], cy, r, 'V/S M/S');
    gaugeScale(xs[4], cy, r, -30, 30, 10, function (v) { return Math.abs(v); }, null);
    gaugeNeedle(xs[4], cy, r, (clamp(s.verticalSpeed, -30, 30) + 30) / 60, '#b8c4c2');
    /* RPM with redline arc. */
    gaugeFace(xs[5], cy, r, 'RPM ×100');
    gaugeScale(xs[5], cy, r, 0, 30, 5, function (v) { return v; },
      { from: 27, to: 30, color: '#b04038' });
    gaugeNeedle(xs[5], cy, r, s.rpm / 3000, '#e8a37e');
  }

  /* The 3D cockpit panel: six round gauges drawn from live state. */
  EW.drawCockpitPanel = function (panelTex, state, sync) {
    var ctx = panelTex.ctx, w = 512, h = 256;
    /* Brushed dark-metal dashboard with amber backlighting, like a real
       aerobatic panel at dusk — no cartoon purple anywhere. */
    var metal = ctx.createLinearGradient(0, 0, 0, h);
    metal.addColorStop(0, '#2b2e30'); metal.addColorStop(0.5, '#1d1f21');
    metal.addColorStop(1, '#141618');
    ctx.fillStyle = metal; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(232,213,186,0.10)'; ctx.lineWidth = 1;
    for (var ly = 6; ly < h; ly += 7) {
      ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(w, ly); ctx.stroke();
    }
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 3;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#c8b490';
    [[16, 16], [w - 16, 16], [16, h - 16], [w - 16, h - 16]].forEach(function (rivet) {
      ctx.beginPath(); ctx.arc(rivet[0], rivet[1], 4, 0, 6.29); ctx.fill();
    });
    ctx.fillStyle = '#e0a458'; ctx.font = '900 25px Arial'; ctx.textAlign = 'center';
    ctx.fillText('SWIFT S1 · ECHO WINGS', w / 2, 34);
    function gauge(cx, cy, r, frac, label, value, color) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
      ctx.fillStyle = '#0f1113'; ctx.fill();
      ctx.strokeStyle = '#9a7a4e'; ctx.lineWidth = 4; ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 6.29);
      ctx.strokeStyle = 'rgba(224,164,88,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
      for (var i = 0; i <= 10; i++) {
        var a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
        ctx.strokeStyle = '#e8d5ba'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
        ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
        ctx.stroke();
      }
      var na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * (r - 13), cy + Math.sin(na) * (r - 13)); ctx.stroke();
      ctx.fillStyle = '#f2e4c8'; ctx.font = '900 21px Arial';
      ctx.fillText(value, cx, cy + r * 0.52);
      ctx.fillStyle = '#d8a860'; ctx.font = '800 15px Arial';
      ctx.fillText(label, cx, cy + r + 19);
    }
    gauge(82, 118, 58, state.airspeed * 3.6 / 420, 'KM/H', Math.round(state.airspeed * 3.6), '#e8a83e');
    gauge(206, 118, 58, state.altitude / 500, 'ALT M', Math.round(state.altitude), '#d8c9a8');
    gauge(330, 118, 58, (state.headingDeg % 360) / 360, 'HEADING', Math.round(state.headingDeg) + '°', '#c98a4a');
    gauge(448, 104, 46, state.rpm / 3000, 'RPM', Math.round(state.rpm), '#c24a3a');
    /* Artificial horizon miniature + sync readout. */
    ctx.save();
    ctx.beginPath(); ctx.arc(448, 205, 34, 0, 6.29); ctx.clip();
    ctx.translate(448, 205); ctx.rotate(-state.rollDeg * Math.PI / 180);
    var pp = clamp(state.pitchDeg, -50, 50) * 0.7;
    ctx.fillStyle = '#7a6a58'; ctx.fillRect(-40, -40 + pp, 80, 40);
    ctx.fillStyle = '#3a2e20'; ctx.fillRect(-40, pp, 80, 40);
    ctx.restore();
    ctx.strokeStyle = '#e8a83e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(428, 205); ctx.lineTo(468, 205); ctx.stroke();
    ctx.fillStyle = '#f2e4c8'; ctx.font = '900 22px Arial'; ctx.textAlign = 'left';
    ctx.fillText('G ' + state.gForce.toFixed(1), 36, 232);
    ctx.fillText('FUEL ' + Math.round(state.fuel) + '%', 150, 232);
    ctx.fillStyle = sync === null ? '#d8a860' : '#a8b878';
    ctx.fillText(sync === null ? 'SOLO' : 'SYNC ' + Math.round(sync) + '%', 292, 232);
    panelTex.texture.needsUpdate = true;
  };

  var feedbackTimer = 0;
  EW.showFeedback = function (title, sub) {
    els['hud-feedback'].innerHTML = title + (sub ? '<small>' + sub + '</small>' : '');
    els['hud-feedback'].style.opacity = 1;
    feedbackTimer = 2.1;
  };

  /* Conductor cards: rebuilt only when their text changes, so hover and
     taps stay stable while live prices tick underneath. */
  var conductorHtml = '';
  function renderConductor(cond) {
    var box = els['conductor'];
    if (!cond || cond.phase === 'cooldown') {
      if (conductorHtml) { box.innerHTML = ''; conductorHtml = ''; }
      return;
    }
    var html;
    if (cond.phase === 'active' && cond.active) {
      var a = cond.active;
      html = '<div class="call-card call-active"><span class="call-key">♪</span>' +
        '<span class="call-name">' + a.name + ' — ' + a.windowLeft.toFixed(0) + 's</span>' +
        '<span class="call-need">' + a.need + ' · hold the condition</span>' +
        '<span class="call-meta">REWARD +' + EW.formatScore(a.reward) + ' × combo</span>' +
        '<div class="call-track"><div class="call-fill" style="width:' +
        Math.round(a.progress * 100) + '%"></div></div></div>';
    } else {
      html = cond.offers.map(function (o, i) {
        return '<button class="call-card" data-call="' + i + '">' +
          '<span class="call-key">' + (i + 1) + '</span>' +
          '<span class="call-name">' + o.name + '</span>' +
          '<span class="call-need">' + o.need + '</span>' +
          '<span class="call-meta">+' + EW.formatScore(o.reward) +
          ' · FIT ' + o.fit + '% · RISK ×' + o.risk.toFixed(2) + '</span></button>';
      }).join('');
    }
    /* Rebuild only when the hand itself changes; live prices update in
       place so a card never detaches under the player's cursor. */
    var signature = cond.phase + ':' + (cond.active ? cond.active.id :
      cond.offers.map(function (o) { return o.id; }).join(','));
    if (signature !== conductorHtml) {
      conductorHtml = signature;
      box.innerHTML = html;
      box.querySelectorAll('[data-call]').forEach(function (btn) {
        btn.onclick = function () {
          if (EW.onConductorPick) EW.onConductorPick(+btn.getAttribute('data-call'));
        };
      });
    } else if (cond.phase === 'offer') {
      box.querySelectorAll('.call-meta').forEach(function (meta, i) {
        var o = cond.offers[i];
        if (o) meta.textContent = '+' + EW.formatScore(o.reward) +
          ' · FIT ' + o.fit + '% · RISK ×' + o.risk.toFixed(2);
      });
    } else if (cond.phase === 'active' && cond.active) {
      var fill = box.querySelector('.call-fill');
      if (fill) fill.style.width = Math.round(cond.active.progress * 100) + '%';
      var name = box.querySelector('.call-name');
      if (name) name.textContent = cond.active.name + ' — ' +
        cond.active.windowLeft.toFixed(0) + 's';
    }
  }

  EW.clearFeedback = function () {
    feedbackTimer = 0;
    els['hud-feedback'].style.opacity = 0;
  };
  EW.updateHud = function (view, dt) {
    var s = view.state;
    els['hud-objective'].textContent = view.objective;
    var remain = Math.max(0, view.timeRemaining);
    els['hud-timer'].textContent = view.freeFlight ? 'FREE' :
      Math.floor(remain / 60) + ':' + ('0' + Math.floor(remain % 60)).slice(-2);
    els['hud-timer'].style.color = remain < 6 && !view.freeFlight ? '#c65a4a' : '#ffffff';
    els['hud-passpips'].innerHTML = view.passPips;
    els['hud-heading'].textContent = 'HDG ' + ('00' + Math.round(s.headingDeg)).slice(-3) + '°';
    els['hud-score'].textContent = EW.formatScore(view.score);
    els['hud-combo'].textContent = 'COMBO ×' + view.combo;
    els['hud-combo'].style.color = view.combo >= 4 ? '#c65a4a' : '#ffc37a';
    els['hud-best'].textContent = 'BEST ' + EW.formatScore(view.best);
    els['hud-alt'].textContent = Math.round(s.altitude) + ' m';
    els['hud-vsi'].textContent = (s.verticalSpeed >= 0 ? '+' : '') + s.verticalSpeed.toFixed(1) + ' m/s';
    els['hud-squad'].innerHTML = view.squadPips;
    els['hud-crowd'].style.width = clamp(view.crowd, 0, 100) + '%';
    els['hud-speed'].textContent = Math.round(s.airspeed * 3.6);
    els['hud-throttle'].style.height = Math.round(s.throttle * 100) + '%';
    els['hud-rpm'].textContent = Math.round(s.rpm) + ' rpm';
    var j = view.judges;
    els['hud-judges'].innerHTML = 'TEC ' + j.technique.toFixed(1) + '<br>ART ' + j.artistry.toFixed(1) +
      '<br>SYN ' + (j.synchronization === null ? '—' : j.synchronization.toFixed(1));
    if (view.sync === null) {
      els['hud-sync'].style.width = '0%';
      els['hud-sync-num'].textContent = 'SOLO';
    } else {
      els['hud-sync'].style.width = clamp(view.sync, 0, 100) + '%';
      els['hud-sync-num'].textContent = Math.round(view.sync) + '% · ' + Math.round(view.echoDistance) + 'm';
    }
    var smokePct = clamp(s.smokeTank / (s.smokeCapacity || 100) * 100, 0, 100);
    els['hud-smoke'].style.width = smokePct + '%';
    els['hud-smoke-num'].textContent = Math.round(smokePct) + '%';
    els['hud-fuel'].style.width = clamp(s.fuel, 0, 100) + '%';
    els['hud-fuel'].style.background = s.fuel < 22 ? '#c23a4a' : '#d9a84d';
    els['hud-gforce'].textContent = s.gForce.toFixed(1) + ' G';
    var ins = view.instruments;
    if (ins) {
      els['hud-aoa'].textContent = ins.aoaDeg.toFixed(1) + '° · +' +
        Math.round(ins.stallMarginKmh) + ' km/h';
      els['hud-aoa'].style.color = ins.stallMarginKmh < 28 ? '#c65a4a' : '#ffffff';
      els['hud-wind'].textContent = Math.round(ins.windKmh) + ' km/h · ' +
        ('00' + Math.round(ins.windDirDeg)).slice(-3) + '°';
      els['hud-ring'].textContent = ins.ringDist === null ? '—' :
        Math.round(ins.ringDist) + ' m · ' +
        ('00' + Math.round(ins.ringBearing)).slice(-3) + '°';
      els['hud-engine'].textContent = Math.round(ins.engineTempC) + '°C · ' +
        Math.round(ins.boostHeat * 100) + '%';
      els['hud-engine'].style.color = ins.engineTempC > 138 ? '#c65a4a' : '#ffffff';
      els['hud-flow'].textContent = ins.fuelFlowPctMin.toFixed(0) + '%/min · ' +
        ins.enduranceMin.toFixed(1) + ' min';
      els['hud-damage'].textContent = Math.round(ins.damage) + '%';
      els['hud-damage'].style.color = ins.damage > 45 ? '#c65a4a' : '#ffffff';
      els['hud-micro'].textContent = 'SLIP ' + ins.slip.toFixed(1) + 'm/s · GAP ' +
        (ins.echoGap === null ? 'SOLO' : Math.round(ins.echoGap) + 'm') +
        ' · SYNC ' + (ins.syncTrend > 0.4 ? '▲ rising' :
          ins.syncTrend < -0.4 ? '▼ falling' : '■ steady');
    }
    renderConductor(view.conductor);
    els['hud-prompt'].textContent = view.prompt || '';
    els['hud-warning'].textContent = view.warning || '';
    drawGauges(s);
    if (feedbackTimer > 0) {
      feedbackTimer -= dt;
      if (feedbackTimer <= 0) els['hud-feedback'].style.opacity = 0;
    }
  };
})();
