/* ECHO WINGS — ECHO FLIGHT signature system.
   Records the player's real trajectory at 25 samples/second (position,
   quaternion, velocity, throttle, RPM, control surfaces, smoke state+colour)
   and replays it exactly with interpolation + quaternion slerp. */
(function () {
  'use strict';
  var EW = window.EW;
  var SAMPLE_DT = 1 / 25;

  EW.createRecorder = function () {
    var samples = [], accumulator = 0, recording = false;
    return {
      start: function () { samples = []; accumulator = 0; recording = true; },
      stop: function () { recording = false; return samples; },
      isRecording: function () { return recording; },
      samples: function () { return samples; },
      /* Call every physics step; stores a sample at 25 Hz of sim time. */
      capture: function (state, surfaces, smokeOn, colorIdx, dt) {
        if (!recording) return;
        accumulator += dt;
        if (samples.length && accumulator < SAMPLE_DT) return;
        accumulator -= SAMPLE_DT;
        samples.push({
          t: state.time,
          x: state.pos.x, y: state.pos.y, z: state.pos.z,
          qx: state.quat.x, qy: state.quat.y, qz: state.quat.z, qw: state.quat.w,
          vx: state.vel.x, vy: state.vel.y, vz: state.vel.z,
          throttle: state.throttle, rpm: state.rpm,
          fuel: state.fuel, smokeTank: state.smokeTank, g: state.gForce,
          temp: state.engineTemp, damage: state.damage,
          ail: surfaces.aileron, ele: surfaces.elevator, rud: surfaces.rudder,
          smoke: smokeOn ? 1 : 0, colorIdx: colorIdx
        });
      }
    };
  };

  /* Sample a recording at time t: position lerp, quaternion slerp,
     surfaces/smoke from the nearest stored sample. */
  var qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  EW.sampleRecording = function (samples, t, out) {
    out = out || {};
    if (!samples.length) return null;
    var lo = 0, hi = samples.length - 1;
    if (t <= samples[0].t) { lo = hi = 0; }
    else if (t >= samples[hi].t) { lo = hi; }
    else {
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (samples[mid].t <= t) lo = mid; else hi = mid; }
    }
    var a = samples[lo], b = samples[hi];
    var span = Math.max(b.t - a.t, 0.0001);
    var f = EW.clamp((t - a.t) / span, 0, 1);
    out.pos = out.pos || new THREE.Vector3();
    out.pos.set(EW.lerp(a.x, b.x, f), EW.lerp(a.y, b.y, f), EW.lerp(a.z, b.z, f));
    out.quat = out.quat || new THREE.Quaternion();
    qa.set(a.qx, a.qy, a.qz, a.qw); qb.set(b.qx, b.qy, b.qz, b.qw);
    out.quat.copy(qa).slerp(qb, f);
    out.vel = out.vel || new THREE.Vector3();
    out.vel.set(EW.lerp(a.vx, b.vx, f), EW.lerp(a.vy, b.vy, f), EW.lerp(a.vz, b.vz, f));
    var near = f < 0.5 ? a : b;
    out.throttle = EW.lerp(a.throttle, b.throttle, f);
    out.rpm = EW.lerp(a.rpm, b.rpm, f);
    out.fuel = EW.lerp(a.fuel === undefined ? 100 : a.fuel, b.fuel === undefined ? 100 : b.fuel, f);
    out.smokeTank = EW.lerp(a.smokeTank === undefined ? 80 : a.smokeTank,
      b.smokeTank === undefined ? 80 : b.smokeTank, f);
    out.g = EW.lerp(a.g === undefined ? 1 : a.g, b.g === undefined ? 1 : b.g, f);
    out.temp = EW.lerp(a.temp === undefined ? 104 : a.temp, b.temp === undefined ? 104 : b.temp, f);
    out.damage = EW.lerp(a.damage || 0, b.damage || 0, f);
    out.aileron = near.ail; out.elevator = near.ele; out.rudder = near.rud;
    out.smoke = !!near.smoke; out.colorIdx = near.colorIdx;
    out.finished = t >= samples[samples.length - 1].t;
    return out;
  };

  /* Formation analysis: how precisely the player holds the slot derived from
     the lead Echo's recorded trajectory (side + vertical offset in its frame). */
  EW.formationSync = function (playerState, leadSample, laneDelta) {
    var axes = EW.flightAxes(leadSample.quat);
    var slot = leadSample.pos.clone()
      .addScaledVector(axes.right, laneDelta)
      .addScaledVector(axes.up, 0);
    var error = playerState.pos.distanceTo(slot);
    var playerFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(playerState.quat);
    var headingError = Math.acos(EW.clamp(playerFwd.dot(axes.fwd), -1, 1)) * 180 / Math.PI;
    var speedError = Math.abs(playerState.airspeed - leadSample.vel.length());
    var nearestEchoDist = playerState.pos.distanceTo(leadSample.pos);
    var sync = 100
      - EW.clamp(error * 1.9, 0, 62)
      - EW.clamp(headingError * 0.85, 0, 26)
      - EW.clamp(speedError * 0.55, 0, 12);
    if (nearestEchoDist < 7) sync -= (7 - nearestEchoDist) * 4;   /* too close is unsafe */
    return {
      sync: EW.clamp(sync, 0, 100),
      slotError: error,
      headingError: headingError,
      speedError: speedError,
      echoDistance: nearestEchoDist,
      slot: slot
    };
  };

  EW.recordingDuration = function (samples) {
    return samples.length ? samples[samples.length - 1].t - samples[0].t : 0;
  };
})();
