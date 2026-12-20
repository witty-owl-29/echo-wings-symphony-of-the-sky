/* ECHO WINGS — SHOW CONDUCTOR: the one central decision system.
   Every few seconds the conductor offers three scored "calls". Each offer's
   reward and feasibility are priced live from the simulated state (fuel,
   smoke, altitude, speed, G, damage, formation sync, wind), so the right
   pick changes with the flight. Press 1/2/3 (or tap a card) to accept one:
   its condition must then be held inside a countdown window. Success pays
   points x combo, lifts the crowd and raises the combo; letting the window
   lapse costs crowd and combo. No call is decorative: progress, pricing and
   payout all read the same physics state the instruments display. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;

  /* Condition functions read only simulated state + context, never timers
     or randomness, so a call can be playtested deterministically. */
  var CALLS = [
    { id: 'crescendo', name: 'CRESCENDO CLIMB', base: 700, hold: 3.2, window: 13,
      need: 'Pitch > 24° · smoke ON · climb',
      test: function (s, c) { return s.pitchDeg > 24 && c.smokeOn && s.verticalSpeed > 6; },
      fit: function (s, c) { return clamp((s.airspeed - 42) / 38, 0, 1) * 0.6 +
        clamp(s.smokeTank / 90, 0, 1) * 0.4; } },
    { id: 'whisper', name: 'WHISPER PASS', base: 650, hold: 3.0, window: 13,
      need: 'Below 95 m · fast · smoke OFF',
      test: function (s, c) { return s.altitude < 95 && s.airspeed > 52 && !c.smokeOn; },
      fit: function (s) { return clamp((240 - s.altitude) / 190, 0, 1) * 0.6 +
        clamp((s.airspeed - 40) / 40, 0, 1) * 0.4; } },
    { id: 'mirror', name: 'MIRROR SLOT', base: 900, hold: 3.4, window: 14,
      need: 'Sync > 74% beside your Echo',
      test: function (s, c) { return c.sync !== null && c.sync > 74; },
      fit: function (s, c) { return c.sync === null ? 0 : clamp(c.sync / 100, 0, 1); } },
    { id: 'ember', name: 'EMBER DIVE', base: 600, hold: 2.6, window: 12,
      need: 'Pitch < -28° · speed building',
      test: function (s) { return s.pitchDeg < -28 && s.verticalSpeed < -10; },
      fit: function (s) { return clamp((s.altitude - 120) / 260, 0, 1); } },
    { id: 'ribbon', name: 'RIBBON WEAVE', base: 750, hold: 3.6, window: 14,
      need: 'Bank past ±38° · smoke ON',
      test: function (s, c) { return Math.abs(s.rollDeg) > 38 && c.smokeOn; },
      fit: function (s) { return clamp(s.smokeTank / 90, 0, 1) * 0.5 +
        clamp((s.airspeed - 38) / 42, 0, 1) * 0.5; } },
    { id: 'still', name: 'STILL AIR', base: 550, hold: 4.0, window: 13,
      need: 'Wings level · 0.8-1.35 G · steady',
      test: function (s) { return Math.abs(s.rollDeg) < 11 && s.gForce > 0.8 && s.gForce < 1.35; },
      fit: function (s) { return clamp(1 - Math.abs(s.rollDeg) / 70, 0, 1); } },
    { id: 'lantern', name: 'LANTERN RUN', base: 800, hold: 3.0, window: 13,
      need: 'Thread the lit ring · smoke ON',
      test: function (s, c) { return c.ringDist !== null && c.ringDist < 46 && c.smokeOn; },
      fit: function (s, c) { return c.ringDist === null ? 0.2 :
        clamp(1 - c.ringDist / 520, 0.05, 1); } },
    { id: 'throttle', name: 'THROTTLE DISCIPLINE', base: 500, hold: 4.0, window: 13,
      need: 'Throttle 35-60% · speed held',
      test: function (s) { return s.throttle > 0.35 && s.throttle < 0.6 && s.airspeed > 44; },
      fit: function (s) { return clamp(s.fuel / 100, 0, 1) * 0.5 +
        clamp((s.airspeed - 36) / 44, 0, 1) * 0.5; } }
  ];
  EW.CONDUCTOR_CALLS = CALLS;

  /* Derived instruments: every readout is computed from the flight state,
     so throttle, bank, wind and damage move them exactly as physics does. */
  EW.deriveInstruments = function (s, ctx) {
    ctx = ctx || {};
    var wind = s.wind || { x: 0, y: 0, z: 0 };
    var windSpeed = Math.sqrt(wind.x * wind.x + wind.z * wind.z);
    var windDir = (Math.atan2(wind.x, -wind.z) * 180 / Math.PI + 360) % 360;
    var flow = s.fuelFlow === undefined ? 0.16 + s.throttle * 0.5 : s.fuelFlow;
    return {
      aoaDeg: (s.angleOfAttack || 0) * 180 / Math.PI,
      stallMarginKmh: Math.max(0, (s.airspeed - 34) * 3.6),
      windKmh: windSpeed * 3.6,
      windDirDeg: windDir,
      fuelFlowPctMin: flow * 60,
      enduranceMin: flow > 0.01 ? s.fuel / (flow * 60) : 99,
      engineTempC: s.engineTemp === undefined ? 62 + s.throttle * 58 : s.engineTemp,
      slip: s.slip || 0,
      boostHeat: s.boostHeat || 0,
      damage: s.damage || 0,
      ringDist: ctx.ringDist === undefined ? null : ctx.ringDist,
      ringBearing: ctx.ringBearing === undefined ? null : ctx.ringBearing,
      echoGap: ctx.echoGap === undefined ? null : ctx.echoGap,
      syncTrend: ctx.syncTrend || 0
    };
  };

  EW.createConductor = function (onEvent) {
    var phase = 'offer';            /* offer | active | cooldown */
    var offers = [], active = null, progress = 0, windowLeft = 0;
    var cooldown = 0, offerAge = 0, rotation = 0;
    var stats = { offered: 0, accepted: 0, completed: 0, failed: 0, points: 0 };

    function price(def, s, ctx) {
      var fit = clamp(def.fit(s, ctx), 0, 1);
      /* Harder right now = pays more; low fuel / damage raise the stakes. */
      var risk = 1 + (1 - fit) * 0.9 + (s.fuel < 30 ? 0.25 : 0) +
        ((s.damage || 0) > 45 ? 0.2 : 0);
      return { def: def, fit: fit, risk: risk,
               reward: Math.round(def.base * risk / 10) * 10 };
    }
    function dealOffers(s, ctx) {
      offers = [];
      var pool = CALLS.filter(function (d) {
        return d.id !== 'mirror' || ctx.sync !== null;
      });
      for (var k = 0; k < 3; k++) {
        var def = pool[(rotation + k * 3) % pool.length];
        if (offers.some(function (o) { return o.def.id === def.id; })) {
          def = pool[(rotation + k * 3 + 1) % pool.length];
        }
        offers.push(price(def, s, ctx));
      }
      rotation = (rotation + 2) % pool.length;
      stats.offered += offers.length;
      offerAge = 0;
    }
    return {
      stats: function () { return stats; },
      reset: function () {
        phase = 'offer'; offers = []; active = null; progress = 0;
        cooldown = 0; rotation = 0;
        stats = { offered: 0, accepted: 0, completed: 0, failed: 0, points: 0 };
      },
      accept: function (index, s, ctx) {
        if (phase !== 'offer' || !offers[index]) return false;
        active = price(offers[index].def, s, ctx);
        phase = 'active'; progress = 0;
        windowLeft = active.def.window;
        stats.accepted++;
        if (onEvent) onEvent('accepted', active, 0);
        return true;
      },
      /* Returns the live view the HUD renders; prices refresh every frame
         while offers are open, so waiting for a better moment is a choice. */
      update: function (s, ctx, dt) {
        if (phase === 'cooldown') {
          cooldown -= dt;
          if (cooldown <= 0) { phase = 'offer'; dealOffers(s, ctx); }
        } else if (phase === 'offer') {
          if (!offers.length) dealOffers(s, ctx);
          offerAge += dt;
          offers = offers.map(function (o) { return price(o.def, s, ctx); });
          if (offerAge > 16) dealOffers(s, ctx);   /* fresh hand, no penalty */
        } else if (phase === 'active' && active) {
          windowLeft -= dt;
          if (active.def.test(s, ctx)) progress += dt;
          else progress = Math.max(0, progress - dt * 0.45);
          if (progress >= active.def.hold) {
            var done = active; active = null; phase = 'cooldown'; cooldown = 2.2;
            stats.completed++; stats.points += done.reward;
            if (onEvent) onEvent('completed', done, done.reward);
          } else if (windowLeft <= 0) {
            var missed = active; active = null; phase = 'cooldown'; cooldown = 2.2;
            stats.failed++;
            if (onEvent) onEvent('failed', missed, 0);
          }
        }
        return {
          phase: phase,
          offers: offers.map(function (o) {
            return { id: o.def.id, name: o.def.name, need: o.def.need,
                     reward: o.reward, fit: Math.round(o.fit * 100),
                     risk: +o.risk.toFixed(2) };
          }),
          active: active ? { id: active.def.id, name: active.def.name,
            need: active.def.need, reward: active.reward,
            progress: clamp(progress / active.def.hold, 0, 1),
            windowLeft: Math.max(0, windowLeft) } : null,
          stats: stats
        };
      }
    };
  };
})();
