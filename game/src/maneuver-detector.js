/* ECHO WINGS — aerobatic maneuver recognition from real orientation history,
   plus the three live judges (Technique / Artistry / Synchronization),
   combo multiplier and crowd excitement. No random scores anywhere. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;

  EW.MANEUVERS = {
    precision:  { name: 'PRECISION PASS',    praise: 'THREADED THE RING',      points: 100 },
    knife:      { name: 'KNIFE EDGE',        praise: 'ON THE KNIFE EDGE',      points: 200 },
    roll:       { name: 'BARREL ROLL',       praise: 'CLEAN ROLL',             points: 300 },
    inverted:   { name: 'INVERTED FLIGHT',   praise: 'UPSIDE-DOWN & STEADY',   points: 350 },
    vertical:   { name: 'VERTICAL CLIMB',    praise: 'STRAIGHT AT THE SKY',    points: 400 },
    loop:       { name: 'FULL LOOP',         praise: 'PERFECT LOOP',           points: 500 },
    splits:     { name: 'SPLIT-S',           praise: 'SPLIT-S ESCAPE',         points: 600 },
    formroll:   { name: 'FORMATION ROLL',    praise: 'SYNCHRONIZED ROLL',      points: 800 },
    perfect:    { name: 'PERFECT FORMATION', praise: 'BEAUTIFUL FORMATION',    points: 1500 }
  };

  EW.createManeuverDetector = function (onManeuver) {
    var prevQuat = null, rollAccum = 0, pitchAccum = 0, rollTimer = 0, pitchTimer = 0;
    var invertedTime = 0, knifeTime = 0, verticalTime = 0, syncHoldTime = 0;
    var cooldowns = {}, wasInverted = false, splitArmed = 0, startAltitude = 0;
    var dq = new THREE.Quaternion(), inv = new THREE.Quaternion();

    function fire(id, now) {
      if (cooldowns[id] && now - cooldowns[id] < 4) return false;
      cooldowns[id] = now;
      onManeuver(id, EW.MANEUVERS[id]);
      return true;
    }

    return {
      reset: function () {
        prevQuat = null; rollAccum = pitchAccum = 0; rollTimer = pitchTimer = 0;
        invertedTime = knifeTime = verticalTime = syncHoldTime = 0;
        cooldowns = {}; wasInverted = false; splitArmed = 0;
      },
      ringPassed: function (now) { fire('precision', now); },
      /* state: flight state; sync: 0..100 or null when solo. */
      update: function (state, dt, sync) {
        var now = state.time;
        var axes = EW.flightAxes(state.quat);
        if (prevQuat) {
          inv.copy(prevQuat).invert();
          dq.copy(inv).multiply(state.quat);
          /* Signed rotation about the local forward (z) and right (x) axes. */
          var rollDelta = 2 * Math.atan2(dq.z, dq.w);
          var pitchDelta = 2 * Math.atan2(dq.x, dq.w);
          if (Math.abs(rollDelta) > 0.0004) { rollAccum += rollDelta; rollTimer = 0; }
          if (Math.abs(pitchDelta) > 0.0004) { pitchAccum += pitchDelta; pitchTimer = 0; }
        }
        prevQuat = prevQuat || new THREE.Quaternion();
        prevQuat.copy(state.quat);
        rollTimer += dt; pitchTimer += dt;
        if (rollTimer > 1.1) rollAccum *= Math.max(0, 1 - dt * 2.2);
        if (pitchTimer > 1.4) pitchAccum *= Math.max(0, 1 - dt * 1.6);

        if (Math.abs(rollAccum) >= Math.PI * 2 - 0.35) {
          if (sync !== null && sync > 58) fire('formroll', now); else fire('roll', now);
          rollAccum = 0;
        }
        if (Math.abs(pitchAccum) >= Math.PI * 2 - 0.4) {
          fire('loop', now);
          pitchAccum = 0;
        }
        /* Split-S: from inverted, half a loop while descending. */
        var inverted = axes.up.y < -0.68;
        if (inverted && !wasInverted) { splitArmed = 6; startAltitude = state.altitude; }
        if (splitArmed > 0) {
          splitArmed -= dt;
          if (!inverted && axes.up.y > 0.6 && state.altitude < startAltitude - 18 &&
              Math.abs(pitchAccum) > Math.PI * 0.8) {
            fire('splits', now); splitArmed = 0; pitchAccum = 0;
          }
        }
        wasInverted = inverted;
        invertedTime = inverted ? invertedTime + dt : 0;
        if (invertedTime > 2.2) { fire('inverted', now); invertedTime = -6; }

        var knife = Math.abs(axes.right.y) > 0.94 && Math.abs(axes.up.y) < 0.32 && axes.fwd.y > -0.3;
        knifeTime = knife ? knifeTime + dt : 0;
        if (knifeTime > 1.6) { fire('knife', now); knifeTime = -5; }

        var vertical = axes.fwd.y > 0.86 && state.verticalSpeed > 14;
        verticalTime = vertical ? verticalTime + dt : 0;
        if (verticalTime > 1.8) { fire('vertical', now); verticalTime = -6; }

        if (sync !== null && sync > 86) {
          syncHoldTime += dt;
          if (syncHoldTime > 3) { fire('perfect', now); syncHoldTime = -8; }
        } else syncHoldTime = Math.min(syncHoldTime, 0);

        return {
          rollProgress: clamp(Math.abs(rollAccum) / (Math.PI * 2), 0, 1),
          loopProgress: clamp(Math.abs(pitchAccum) / (Math.PI * 2), 0, 1),
          inverted: inverted, knife: knife
        };
      }
    };
  };

  /* Live judging from accumulated real performance statistics. */
  EW.createJudges = function () {
    var stats = null;
    function fresh() {
      return {
        maneuvers: 0, maneuverKinds: {}, maneuverPoints: 0,
        smokeTime: 0, flightTime: 0, smokeColors: {}, pathCurvature: 0,
        syncSum: 0, syncSamples: 0, syncBest: 0, smoothness: 1, jerkSum: 0, jerkSamples: 0,
        rings: 0, maxSpeed: 0, maxAltitude: 0, maxG: 0, comboBest: 1, crowdPeak: 0
      };
    }
    stats = fresh();
    return {
      reset: function () { stats = fresh(); },
      stats: function () { return stats; },
      recordManeuver: function (id, points) {
        stats.maneuvers++;
        stats.maneuverKinds[id] = (stats.maneuverKinds[id] || 0) + 1;
        stats.maneuverPoints += points;
      },
      sample: function (state, dt, smokeOn, colorIdx, sync, angularJerk, crowd) {
        stats.flightTime += dt;
        if (smokeOn) { stats.smokeTime += dt; stats.smokeColors[colorIdx] = 1; }
        if (sync !== null && sync !== undefined) {
          stats.syncSum += sync; stats.syncSamples++;
          stats.syncBest = Math.max(stats.syncBest, sync);
        }
        stats.jerkSum += angularJerk; stats.jerkSamples++;
        stats.maxSpeed = Math.max(stats.maxSpeed, state.airspeed * 3.6);
        stats.maxAltitude = Math.max(stats.maxAltitude, state.altitude);
        stats.maxG = Math.max(stats.maxG, state.gForce);
        stats.crowdPeak = Math.max(stats.crowdPeak, crowd || 0);
      },
      scores: function (hasFormation) {
        var variety = Object.keys(stats.maneuverKinds).length;
        var smoothness = stats.jerkSamples
          ? clamp(1 - (stats.jerkSum / stats.jerkSamples) * 0.16, 0.25, 1) : 0.7;
        var technique = clamp(
          stats.maneuvers * 0.2 + variety * 0.5 + stats.rings * 0.35 + smoothness * 1.4, 0, 10);
        var smokeRatio = stats.flightTime > 1 ? stats.smokeTime / stats.flightTime : 0;
        var artistry = clamp(
          smokeRatio * 2.6 + Object.keys(stats.smokeColors).length * 0.35 + variety * 0.45 +
          clamp(stats.maneuverPoints / 9000, 0, 1) * 1.4, 0, 10);
        var syncAvg = stats.syncSamples ? stats.syncSum / stats.syncSamples : 0;
        var synchronization = hasFormation ? clamp(syncAvg / 10.5 + (stats.syncBest > 90 ? 0.7 : 0), 0, 10) : null;
        var total = synchronization === null
          ? technique * 0.57 + artistry * 0.43
          : technique * 0.4 + artistry * 0.3 + synchronization * 0.3;
        return {
          technique: Math.round(technique * 10) / 10,
          artistry: Math.round(artistry * 10) / 10,
          synchronization: synchronization === null ? null : Math.round(synchronization * 10) / 10,
          total: Math.round(total * 10) / 10,
          syncAverage: Math.round(syncAvg)
        };
      },
      feedback: function (hasFormation) {
        var s = this.scores(hasFormation);
        return {
          technique: s.technique >= 8 ? 'EXCELLENT TIMING' : s.technique >= 5.5 ? 'SMOOTH EXIT' : 'KEEP PRACTISING',
          artistry: s.artistry >= 8 ? 'CLEAN SMOKE PATTERN' : s.artistry >= 5.5 ? 'COLOURFUL SKY' : 'PAINT MORE SMOKE',
          synchronization: s.synchronization === null ? 'SOLO PASS'
            : s.synchronization >= 8.5 ? 'PERFECT SYNCHRONIZATION'
            : s.synchronization >= 6 ? 'TIGHT FORMATION' : 'FORMATION TOO WIDE'
        };
      }
    };
  };

  EW.medalFor = function (totalScore, judgeTotal) {
    var combined = judgeTotal * 10 + clamp(totalScore / 220, 0, 30);
    if (combined >= 118) return 'LEGEND';
    if (combined >= 98) return 'PLATINUM';
    if (combined >= 78) return 'GOLD';
    if (combined >= 56) return 'SILVER';
    return 'BRONZE';
  };
})();
