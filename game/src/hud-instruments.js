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
   'hud-fuel', 'hud-gforce', 'hud-feedback', 'hud-prompt', 'hud-warning'].forEach(function (id) {
    els[id] = document.getElementById(id);
  });
  var horizon = document.getElementById('horizon').getContext('2d');

  function drawHorizon(pitchDeg, rollDeg) {
    var w = 132, h = 92, cx = w / 2, cy = h / 2;
    horizon.save();
    horizon.beginPath(); horizon.rect(0, 0, w, h); horizon.clip();
    horizon.translate(cx, cy);
    horizon.rotate(-rollDeg * Math.PI / 180);
    var pitchPx = clamp(pitchDeg, -60, 60) * 1.15;
    horizon.fillStyle = '#3fa9e0'; horizon.fillRect(-w, -h + pitchPx, w * 2, h);
    horizon.fillStyle = '#7a5c38'; horizon.fillRect(-w, pitchPx, w * 2, h);
    horizon.fillStyle = '#ffffff'; horizon.fillRect(-w, pitchPx - 1.5, w * 2, 3);
    horizon.strokeStyle = 'rgba(255,255,255,.75)'; horizon.lineWidth = 1.6;
    [-30, -15, 15, 30].forEach(function (deg) {
      var y = pitchPx - deg * 1.15, len = deg % 30 === 0 ? 26 : 15;
      horizon.beginPath(); horizon.moveTo(-len, y); horizon.lineTo(len, y); horizon.stroke();
    });
    horizon.restore();
    /* Fixed aircraft symbol + roll pointer. */
    horizon.strokeStyle = '#ffd166'; horizon.lineWidth = 3.4; horizon.lineCap = 'round';
    horizon.beginPath();
    horizon.moveTo(cx - 34, cy); horizon.lineTo(cx - 11, cy); horizon.lineTo(cx - 11, cy + 7);
    horizon.moveTo(cx + 34, cy); horizon.lineTo(cx + 11, cy); horizon.lineTo(cx + 11, cy + 7);
    horizon.stroke();
    horizon.fillStyle = '#ffd166';
    horizon.beginPath(); horizon.arc(cx, cy, 3.4, 0, 6.29); horizon.fill();
    var rollRad = -rollDeg * Math.PI / 180;
    horizon.beginPath();
    horizon.moveTo(cx + Math.sin(rollRad) * 40, cy - Math.cos(rollRad) * 40);
    horizon.lineTo(cx + Math.sin(rollRad) * 31 - 5, cy - Math.cos(rollRad) * 31);
    horizon.lineTo(cx + Math.sin(rollRad) * 31 + 5, cy - Math.cos(rollRad) * 31);
    horizon.closePath(); horizon.fill();
  }

  /* The 3D cockpit panel: six round gauges drawn from live state. */
  EW.drawCockpitPanel = function (panelTex, state, sync) {
    var ctx = panelTex.ctx, w = 512, h = 256;
    ctx.fillStyle = '#16222f'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#22d3ee'; ctx.font = '900 25px Arial'; ctx.textAlign = 'center';
    ctx.fillText('SWIFT S1 · ECHO WINGS', w / 2, 34);
    function gauge(cx, cy, r, frac, label, value, color) {
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.29);
      ctx.fillStyle = '#0b1624'; ctx.fill();
      ctx.strokeStyle = '#3d5a73'; ctx.lineWidth = 4; ctx.stroke();
      for (var i = 0; i <= 10; i++) {
        var a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
        ctx.strokeStyle = '#bfe9ff'; ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
        ctx.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
        ctx.stroke();
      }
      var na = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * (r - 13), cy + Math.sin(na) * (r - 13)); ctx.stroke();
      ctx.fillStyle = '#ffffff'; ctx.font = '900 21px Arial';
      ctx.fillText(value, cx, cy + r * 0.52);
      ctx.fillStyle = '#8fd8f2'; ctx.font = '800 15px Arial';
      ctx.fillText(label, cx, cy + r + 19);
    }
    gauge(82, 118, 58, state.airspeed * 3.6 / 420, 'KM/H', Math.round(state.airspeed * 3.6), '#ffd166');
    gauge(206, 118, 58, state.altitude / 500, 'ALT M', Math.round(state.altitude), '#22d3ee');
    gauge(330, 118, 58, (state.headingDeg % 360) / 360, 'HEADING', Math.round(state.headingDeg) + '°', '#40e0a0');
    gauge(448, 104, 46, state.rpm / 3000, 'RPM', Math.round(state.rpm), '#ff465c');
    /* Artificial horizon miniature + sync readout. */
    ctx.save();
    ctx.beginPath(); ctx.arc(448, 205, 34, 0, 6.29); ctx.clip();
    ctx.translate(448, 205); ctx.rotate(-state.rollDeg * Math.PI / 180);
    var pp = clamp(state.pitchDeg, -50, 50) * 0.7;
    ctx.fillStyle = '#3fa9e0'; ctx.fillRect(-40, -40 + pp, 80, 40);
    ctx.fillStyle = '#7a5c38'; ctx.fillRect(-40, pp, 80, 40);
    ctx.restore();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(428, 205); ctx.lineTo(468, 205); ctx.stroke();
    ctx.fillStyle = '#f7faff'; ctx.font = '900 22px Arial'; ctx.textAlign = 'left';
    ctx.fillText('G ' + state.gForce.toFixed(1), 36, 232);
    ctx.fillText('FUEL ' + Math.round(state.fuel) + '%', 150, 232);
    ctx.fillStyle = sync === null ? '#8fd8f2' : '#40e0a0';
    ctx.fillText(sync === null ? 'SOLO' : 'SYNC ' + Math.round(sync) + '%', 292, 232);
    panelTex.texture.needsUpdate = true;
  };

  var feedbackTimer = 0;
  EW.showFeedback = function (title, sub) {
    els['hud-feedback'].innerHTML = title + (sub ? '<small>' + sub + '</small>' : '');
    els['hud-feedback'].style.opacity = 1;
    feedbackTimer = 2.1;
  };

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
    els['hud-timer'].style.color = remain < 6 && !view.freeFlight ? '#ff465c' : '#ffffff';
    els['hud-passpips'].innerHTML = view.passPips;
    els['hud-heading'].textContent = 'HDG ' + ('00' + Math.round(s.headingDeg)).slice(-3) + '°';
    els['hud-score'].textContent = EW.formatScore(view.score);
    els['hud-combo'].textContent = 'COMBO ×' + view.combo;
    els['hud-combo'].style.color = view.combo >= 4 ? '#ff465c' : '#ffd166';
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
    els['hud-fuel'].style.background = s.fuel < 22 ? '#ff465c' : '#ffd166';
    els['hud-gforce'].textContent = s.gForce.toFixed(1) + ' G';
    els['hud-prompt'].textContent = view.prompt || '';
    els['hud-warning'].textContent = view.warning || '';
    drawHorizon(s.pitchDeg, s.rollDeg);
    if (feedbackTimer > 0) {
      feedbackTimer -= dt;
      if (feedbackTimer <= 0) els['hud-feedback'].style.opacity = 0;
    }
  };
})();
