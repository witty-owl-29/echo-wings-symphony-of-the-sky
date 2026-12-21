/* ECHO WINGS — arcade-aerodynamic flight model.
   Quaternion orientation (loops, rolls, inverted flight, no gimbal lock),
   thrust / lift / drag / gravity / wind, stall, G-force from real acceleration. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;
  var V = function () { return new THREE.Vector3(); };

  EW.createFlightState = function (start, laneOffset) {
    var heading = start.headingDeg * Math.PI / 180;
    var state = {
      pos: new THREE.Vector3(start.x, start.y, start.z),
      vel: new THREE.Vector3(Math.sin(heading) * start.speed, 0, -Math.cos(heading) * start.speed),
      quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -heading, 0, 'YXZ')),
      throttle: 0.72, rpm: 1750,
      pitchRate: 0, rollRate: 0, yawRate: 0,
      airspeed: start.speed, altitude: start.y, verticalSpeed: 0,
      headingDeg: start.headingDeg, pitchDeg: 0, rollDeg: 0,
      gForce: 1, angleOfAttack: 0, stalled: false, fuel: 100, damage: 0,
      smokeTank: 100, boostHeat: 0, time: 0,
      wind: { x: 0, y: 0, z: 0 }, fuelFlow: 0.52, engineTemp: 104, slip: 0
    };
    /* Shift sideways into this pass's formation lane. */
    var right = new THREE.Vector3(1, 0, 0).applyQuaternion(state.quat);
    state.pos.addScaledVector(right, laneOffset || 0);
    return state;
  };

  var fwd = V(), right = V(), up = V(), accel = V(), prevVel = V(), dq = new THREE.Quaternion(),
      axis = V(), windVec = V();

  /* input: {roll, pitch, yaw, throttleDelta, throttleSet, boost, smoke, levelAssist}
     mods:  {engine, roll, stability, smoke, boost} upgrade levels 0..5
     Returns events {crashed, groundHit} for damage feedback. */
  EW.stepFlight = function (state, input, dt, mods, assistOn) {
    var events = {};
    state.time += dt;
    fwd.set(0, 0, -1).applyQuaternion(state.quat);
    right.set(1, 0, 0).applyQuaternion(state.quat);
    up.set(0, 1, 0).applyQuaternion(state.quat);
    state.airspeed = state.vel.length();

    /* --- throttle, RPM, fuel, boost --- */
    if (input.throttleSet !== null && input.throttleSet !== undefined) {
      state.throttle = clamp(input.throttleSet, 0, 1);
    } else {
      state.throttle = clamp(state.throttle + (input.throttleDelta || 0) * dt * 0.85, 0, 1);
    }
    var boosting = input.boost && state.boostHeat < 1 && state.fuel > 0;
    state.boostHeat = clamp(state.boostHeat + (boosting ? dt * 0.34 : -dt * 0.22), 0, 1);
    state.fuelFlow = 0.16 + state.throttle * 0.5 + (boosting ? 0.7 : 0);
    state.fuel = clamp(state.fuel - dt * state.fuelFlow, 0, 100);
    /* Cylinder-head temperature chases throttle/boost, cools with airflow. */
    var tempTarget = 58 + (state.fuel > 0 ? state.throttle : 0) * 62 + (boosting ? 26 : 0) -
      clamp(state.airspeed - 55, 0, 45) * 0.22;
    state.engineTemp += (tempTarget - state.engineTemp) * Math.min(1, dt * 0.55);
    var power = state.fuel > 0 ? state.throttle : 0;
    var targetRpm = 620 + power * 1980 + (boosting ? 320 : 0);
    state.rpm += (targetRpm - state.rpm) * Math.min(1, dt * 2.6);

    /* --- angular rates: responsive at speed, mushy in a stall --- */
    var authority = clamp(state.airspeed / 52, 0.32, 1.12) * (1 + mods.stability * 0.03);
    var rollTarget = input.roll * 2.55 * (1 + mods.roll * 0.12) * authority;
    var pitchTarget = input.pitch * 1.62 * authority;
    var yawTarget = input.yaw * 0.62 * authority;
    /* Coordinated turn: banked lift yaws the nose around the horizon. */
    var bankSin = -right.y;
    yawTarget += bankSin * clamp(state.airspeed / 90, 0, 1) * 0.13 * (up.y > -0.2 ? 1 : -0.4);
    if (assistOn && input.levelAssist) {
      /* Gentle wings-level: roll toward upright, pitch toward horizon. */
      rollTarget += clamp(Math.asin(clamp(right.y, -1, 1)) * 2.2, -1.6, 1.6);
      pitchTarget += clamp(-Math.asin(clamp(fwd.y, -1, 1)) * 1.4, -1, 1) * (up.y > 0 ? 1 : -1);
    }
    var damp = 1 - Math.exp(-dt * (7.5 + mods.stability * 0.7));
    state.rollRate += (rollTarget - state.rollRate) * damp;
    state.pitchRate += (pitchTarget - state.pitchRate) * damp;
    state.yawRate += (yawTarget - state.yawRate) * (1 - Math.exp(-dt * 5));

    /* Stall: slow + nose high -> buffet, nose drops, lift fades. */
    state.angleOfAttack = Math.asin(clamp(state.vel.clone().normalize().dot(up), -1, 1)) * -1;
    state.stalled = state.airspeed < 34 && fwd.y > -0.25;
    if (state.stalled) state.pitchRate -= dt * 1.5;

    /* Integrate orientation with local-axis quaternion increments. */
    axis.set(1, 0, 0); dq.setFromAxisAngle(axis, state.pitchRate * dt); state.quat.multiply(dq);
    axis.set(0, 1, 0); dq.setFromAxisAngle(axis, -state.yawRate * dt); state.quat.multiply(dq);
    axis.set(0, 0, 1); dq.setFromAxisAngle(axis, -state.rollRate * dt); state.quat.multiply(dq);
    state.quat.normalize();
    fwd.set(0, 0, -1).applyQuaternion(state.quat);
    right.set(1, 0, 0).applyQuaternion(state.quat);
    up.set(0, 1, 0).applyQuaternion(state.quat);

    /* --- forces --- */
    prevVel.copy(state.vel);
    var thrust = power * 28 * (1 + mods.engine * 0.09) + (boosting ? 19 * (1 + mods.boost * 0.14) : 0);
    accel.copy(fwd).multiplyScalar(thrust);
    var pull = 1 + clamp(input.pitch, 0, 1) * 1.05 + clamp(-input.pitch, 0, 1) * 0.35;
    var lift = 9.81 * clamp(state.airspeed / 62, 0, 1.04) * pull * (state.stalled ? 0.45 : 1);
    accel.addScaledVector(up, lift);
    accel.y -= 9.81;
    /* Parasite + induced drag: pulling G bleeds energy, so a loop entered
       slow really does run out of speed over the top. */
    var dragK = 0.0052 + Math.abs(state.angleOfAttack) * 0.012 +
      Math.max(0, pull - 1) * 0.0045;
    accel.addScaledVector(state.vel, -dragK * state.airspeed);
    /* Sea-breeze wind with slow gusts. */
    windVec.set(Math.sin(state.time * 0.13) * 2.2 + 1.6, Math.sin(state.time * 0.4) * 0.5,
                Math.cos(state.time * 0.09) * 1.8);
    accel.addScaledVector(windVec, 0.12);
    state.wind.x = windVec.x; state.wind.y = windVec.y; state.wind.z = windVec.z;
    /* Slip/skid: lateral airflow the ball instrument reports, in m/s. */
    state.slip = state.vel.dot(right);
    state.vel.addScaledVector(accel, dt);

    /* Aerodynamic grip: sideways / vertical slip is damped toward the nose,
       which is what makes loops and rolls carve instead of sliding. */
    var vf = state.vel.dot(fwd), vr = state.vel.dot(right), vu = state.vel.dot(up);
    var grip = 1 - Math.exp(-dt * (2.1 + mods.stability * 0.28) * clamp(state.airspeed / 60, 0.25, 1.2));
    vr *= (1 - grip); vu *= (1 - grip * 0.82);
    state.vel.copy(fwd).multiplyScalar(vf).addScaledVector(right, vr).addScaledVector(up, vu);

    state.pos.addScaledVector(state.vel, dt);

    /* Soft arena boundary: a firm headwind pushes the show back over the bay. */
    var distC = Math.sqrt(state.pos.x * state.pos.x + state.pos.z * state.pos.z);
    if (distC > EW.ARENA_RADIUS) {
      state.vel.x -= state.pos.x / distC * dt * 26;
      state.vel.z -= state.pos.z / distC * dt * 26;
      events.outOfBounds = true;
    }
    if (state.pos.y > 620) { state.pos.y = 620; state.vel.y = Math.min(state.vel.y, 0); }

    /* Terrain / water contact: bounce, damage, speed loss — never a hard stop. */
    var groundY = Math.max(EW.terrainHeight(state.pos.x, state.pos.z), 0.6) + 2.4;
    if (state.pos.y < groundY) {
      var impact = -state.vel.y;
      state.pos.y = groundY;
      state.vel.y = Math.abs(state.vel.y) * 0.35 + 4;
      state.vel.multiplyScalar(0.82);
      if (impact > 7) {
        state.damage = clamp(state.damage + (impact - 6) * 2.4, 0, 100);
        events.groundHit = impact;
      }
      /* Level the wings a touch so a scrape is recoverable. */
      var levelQ = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, Math.atan2(-fwd.x, -fwd.z), 0, 'YXZ'));
      state.quat.slerp(levelQ, 0.35);
    }

    /* Derived instrument values, all from the simulated state. */
    state.airspeed = state.vel.length();
    state.altitude = state.pos.y;
    state.verticalSpeed = state.vel.y;
    state.headingDeg = (Math.atan2(fwd.x, -fwd.z) * 180 / Math.PI + 360) % 360;
    state.pitchDeg = Math.asin(clamp(fwd.y, -1, 1)) * 180 / Math.PI;
    state.rollDeg = Math.atan2(-right.y, up.y) * 180 / Math.PI;
    /* Load factor from wing lift: ~1 G level, rising in a pull/loop,
       easing toward 0 over the top — what a G meter actually reports. */
    var loadG = lift / 9.81 * (up.y >= 0 ? 1 : -0.55);
    state.gForce += (clamp(loadG, -2, 9) - state.gForce) * Math.min(1, dt * 6);

    /* Smoke tank: consumption while painting, slow regeneration. */
    var capacity = Math.max(100 * (1 + mods.smoke * 0.25), state.smokeCapacity || 0);
    if (input.smoke && state.smokeTank > 0) state.smokeTank = clamp(state.smokeTank - dt * 13, 0, capacity);
    else state.smokeTank = clamp(state.smokeTank + dt * 4.2, 0, capacity);
    state.smokeCapacity = capacity;
    state.boosting = boosting;
    return events;
  };

  EW.flightAxes = function (quat) {
    return {
      fwd: new THREE.Vector3(0, 0, -1).applyQuaternion(quat),
      right: new THREE.Vector3(1, 0, 0).applyQuaternion(quat),
      up: new THREE.Vector3(0, 1, 0).applyQuaternion(quat)
    };
  };
})();
