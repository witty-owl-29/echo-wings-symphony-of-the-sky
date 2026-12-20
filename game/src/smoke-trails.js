/* ECHO WINGS — continuous coloured smoke ribbons.
   Distance-sampled, camera-facing, widening and fading with age,
   drifting gently with the sea breeze. Bounded history per aircraft. */
(function () {
  'use strict';
  var EW = window.EW;
  var MAX_POINTS = 1100, LIFE = 15;

  EW.createSmokeTrail = function (scene, colorHex) {
    var points = [];           /* {pos, birth, color} newest last */
    var positions = new Float32Array(MAX_POINTS * 2 * 3);
    var colors = new Float32Array(MAX_POINTS * 2 * 3);
    var indices = new Uint32Array((MAX_POINTS - 1) * 6);
    for (var i = 0; i < MAX_POINTS - 1; i++) {
      var a = i * 2;
      indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    var mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.9,
      side: THREE.DoubleSide, depthWrite: false
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    var baseColor = new THREE.Color(colorHex);
    /* Old smoke dissolves into warm dusk haze, not daytime sky blue. */
    var skyFade = new THREE.Color(0xa87a72);
    var lastEmit = null;
    var dir = new THREE.Vector3(), side = new THREE.Vector3(), camDir = new THREE.Vector3(), tmpC = new THREE.Color();

    return {
      setColor: function (hex) { baseColor.setHex(hex); },
      clear: function () { points.length = 0; lastEmit = null; geo.setDrawRange(0, 0); },
      /* Emit if the aircraft has travelled far enough since the last puff. */
      emit: function (pos, now, force) {
        if (!force && lastEmit && lastEmit.distanceToSquared(pos) < 7.3) return;
        points.push({ pos: pos.clone(), birth: now, color: baseColor.clone() });
        if (points.length > MAX_POINTS) points.shift();
        lastEmit = pos.clone();
      },
      /* Rebuild a trail from recorded samples (replay seeking / finale). */
      rebuildFrom: function (samples, upToTime) {
        points.length = 0; lastEmit = null;
        for (var i = 0; i < samples.length; i++) {
          var s = samples[i];
          if (s.t > upToTime) break;
          if (upToTime - s.t > LIFE) continue;
          if (!s.smoke) { lastEmit = null; continue; }
          var p = new THREE.Vector3(s.x, s.y - 0.4, s.z);
          if (lastEmit && lastEmit.distanceToSquared(p) < 7.3) continue;
          points.push({ pos: p, birth: s.t, color: new THREE.Color(EW.SMOKE_COLORS[s.colorIdx || 0].hex) });
          lastEmit = p.clone();
        }
        while (points.length > MAX_POINTS) points.shift();
      },
      pointCount: function () { return points.length; },
      update: function (now, camera) {
        while (points.length && now - points[0].birth > LIFE) points.shift();
        var n = points.length;
        if (n < 2) { geo.setDrawRange(0, 0); return; }
        for (var i = 0; i < n; i++) {
          var p = points[i];
          var prev = points[Math.max(0, i - 1)].pos, next = points[Math.min(n - 1, i + 1)].pos;
          dir.subVectors(next, prev);
          camDir.subVectors(camera.position, p.pos);
          side.crossVectors(dir, camDir);
          if (side.lengthSq() < 0.001) side.set(0, 1, 0); else side.normalize();
          var age = now - p.birth;
          var width = 0.72 + age * 0.27;
          var drift = age * age * 0.06;
          var cx = p.pos.x + drift * 0.7, cy = p.pos.y + age * 0.55, cz = p.pos.z + drift * 0.35;
          var o = i * 6;
          positions[o] = cx - side.x * width; positions[o + 1] = cy - side.y * width; positions[o + 2] = cz - side.z * width;
          positions[o + 3] = cx + side.x * width; positions[o + 4] = cy + side.y * width; positions[o + 5] = cz + side.z * width;
          var fade = Math.pow(1 - age / LIFE, 0.75);
          tmpC.copy(p.color).lerp(skyFade, (1 - fade) * 0.28);
          /* Bright core colour early, soft atmospheric fade late. */
          colors[o] = tmpC.r; colors[o + 1] = tmpC.g; colors[o + 2] = tmpC.b;
          colors[o + 3] = tmpC.r; colors[o + 4] = tmpC.g; colors[o + 5] = tmpC.b;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        geo.setDrawRange(0, (n - 1) * 6);
      }
    };
  };
})();
