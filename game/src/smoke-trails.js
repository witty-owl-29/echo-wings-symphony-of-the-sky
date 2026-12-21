/* ECHO WINGS — continuous coloured smoke ribbons.
   Distance-sampled, camera-facing, widening and fading with age,
   drifting gently with the sea breeze. Bounded history per aircraft. */
(function () {
  'use strict';
  var EW = window.EW;
  var MAX_POINTS = 1400, LIFE = 18;

  EW.createSmokeTrail = function (scene, colorHex) {
    var points = [];           /* {pos, birth, color} newest last */
    var positions = new Float32Array(MAX_POINTS * 2 * 3);
    var colors = new Float32Array(MAX_POINTS * 2 * 3);
    var indices = new Uint32Array((MAX_POINTS - 1) * 6);
    for (var i = 0; i < MAX_POINTS - 1; i++) {
      var a = i * 2;
      indices.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6);
    }
    var alphas = new Float32Array(MAX_POINTS * 2);
    var edges = new Float32Array(MAX_POINTS * 2);
    for (var e = 0; e < MAX_POINTS; e++) { edges[e * 2] = -1; edges[e * 2 + 1] = 1; }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setAttribute('aEdge', new THREE.BufferAttribute(edges, 1));
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
    /* Soft smoke shader: dense coloured core, feathered edges, alpha that
       dissolves with age — real display smoke, not a solid plastic strip. */
    var smokeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
      vertexShader: [
        'attribute float aAlpha; attribute float aEdge;',
        'varying vec3 vColor; varying float vAlpha; varying float vEdge;',
        'void main() {',
        '  vColor = color; vAlpha = aAlpha; vEdge = aEdge;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor; varying float vAlpha; varying float vEdge;',
        'void main() {',
        '  float feather = 1.0 - smoothstep(0.25, 1.0, abs(vEdge));',
        '  float core = 0.55 + 0.45 * feather;',
        '  gl_FragColor = vec4(vColor, vAlpha * core * feather);',
        '  #include <tonemapping_fragment>',
        '  #include <encodings_fragment>',
        '}'
      ].join('\n'),
      vertexColors: true
    });
    var mesh = new THREE.Mesh(geo, smokeMat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    scene.add(mesh);
    /* Billowing puffs layered over the ribbon core: soft round sprites
       that swell, drift apart and dissolve, so the trail reads as real
       display smoke instead of a straight plastic strip. Deterministic
       jitter comes from each puff's birth time, never Math.random. */
    var puffPos = new Float32Array(MAX_POINTS * 3);
    var puffCol = new Float32Array(MAX_POINTS * 3);
    var puffSize = new Float32Array(MAX_POINTS);
    var puffAlpha = new Float32Array(MAX_POINTS);
    var puffGeo = new THREE.BufferGeometry();
    puffGeo.setAttribute('position', new THREE.BufferAttribute(puffPos, 3));
    puffGeo.setAttribute('color', new THREE.BufferAttribute(puffCol, 3));
    puffGeo.setAttribute('aSize', new THREE.BufferAttribute(puffSize, 1));
    puffGeo.setAttribute('aAlpha', new THREE.BufferAttribute(puffAlpha, 1));
    var puffMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, vertexColors: true,
      vertexShader: [
        'attribute float aSize; attribute float aAlpha;',
        'varying vec3 vColor; varying float vAlpha;',
        'void main() {',
        '  vColor = color; vAlpha = aAlpha;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_PointSize = aSize * 430.0 / max(1.0, -mv.z);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor; varying float vAlpha;',
        'void main() {',
        '  vec2 q = gl_PointCoord - 0.5;',
        '  float d = length(q) * 2.0;',
        '  float body = 1.0 - smoothstep(0.15, 1.0, d);',
        '  float grain = 0.86 + 0.14 * sin(q.x * 21.0 + q.y * 17.0);',
        '  gl_FragColor = vec4(vColor, vAlpha * pow(body, 1.35) * grain);',
        '  #include <tonemapping_fragment>',
        '  #include <encodings_fragment>',
        '}'
      ].join('\n')
    });
    var puffs = new THREE.Points(puffGeo, puffMat);
    puffs.frustumCulled = false;
    puffs.renderOrder = 6;
    scene.add(puffs);
    var baseColor = new THREE.Color(colorHex).convertSRGBToLinear();
    /* Old smoke dissolves into warm dusk haze, not daytime sky blue. */
    var skyFade = new THREE.Color(0xa87a72).convertSRGBToLinear();
    var lastEmit = null;
    var dir = new THREE.Vector3(), side = new THREE.Vector3(), camDir = new THREE.Vector3(), tmpC = new THREE.Color();

    return {
      setColor: function (hex) { baseColor.setHex(hex).convertSRGBToLinear(); },
      clear: function () {
        points.length = 0; lastEmit = null;
        geo.setDrawRange(0, 0); puffGeo.setDrawRange(0, 0);
      },
      /* Emit if the aircraft has travelled far enough since the last puff. */
      emit: function (pos, now, force) {
        if (!force && lastEmit && lastEmit.distanceToSquared(pos) < 3.1) return;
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
          if (lastEmit && lastEmit.distanceToSquared(p) < 3.1) continue;
          points.push({ pos: p, birth: s.t, color: new THREE.Color(EW.SMOKE_COLORS[s.colorIdx || 0].hex).convertSRGBToLinear() });
          lastEmit = p.clone();
        }
        while (points.length > MAX_POINTS) points.shift();
      },
      pointCount: function () { return points.length; },
      setVisible: function (v) { mesh.visible = v; puffs.visible = v; },
      update: function (now, camera) {
        while (points.length && now - points[0].birth > LIFE) points.shift();
        var n = points.length;
        if (n < 2) { geo.setDrawRange(0, 0); puffGeo.setDrawRange(0, 0); return; }
        for (var i = 0; i < n; i++) {
          var p = points[i];
          var prev = points[Math.max(0, i - 1)].pos, next = points[Math.min(n - 1, i + 1)].pos;
          dir.subVectors(next, prev);
          camDir.subVectors(camera.position, p.pos);
          side.crossVectors(dir, camDir);
          if (side.lengthSq() < 0.001) side.set(0, 1, 0); else side.normalize();
          var age = now - p.birth;
          /* Ribbon core under billowing puffs: thick enough that all
             five colours read at a glance against sea and town, soft
             enough to stay smoke rather than a solid plastic strip. */
          var width = Math.min(1.2 + age * 0.58, 5.8);
          var drift = age * age * 0.06;
          var cx = p.pos.x + drift * 0.7, cy = p.pos.y + age * 0.55, cz = p.pos.z + drift * 0.35;
          /* Puff centre wanders off the ribbon line as it ages: seeded
             by birth time so replays and screenshots stay deterministic. */
          var seedA = Math.sin(p.birth * 127.1) * 43758.5453;
          var seedB = Math.sin(p.birth * 311.7) * 12543.1234;
          var jx = (seedA - Math.floor(seedA) - 0.5) * Math.min(age * 0.85, 5.2);
          var jy = (seedB - Math.floor(seedB) - 0.5) * Math.min(age * 0.62, 3.8);
          var po = i * 3;
          puffPos[po] = cx + jx; puffPos[po + 1] = cy + jy; puffPos[po + 2] = cz + jx * 0.4;
          puffSize[i] = 4.4 + age * 2.7;
          puffAlpha[i] = Math.min(age / 0.3, 1) * Math.pow(1 - age / LIFE, 0.58) * 0.94;
          var o = i * 6;
          positions[o] = cx - side.x * width; positions[o + 1] = cy - side.y * width; positions[o + 2] = cz - side.z * width;
          positions[o + 3] = cx + side.x * width; positions[o + 4] = cy + side.y * width; positions[o + 5] = cz + side.z * width;
          var fade = Math.pow(1 - age / LIFE, 0.75);
          tmpC.copy(p.color).lerp(skyFade, (1 - fade) * 0.22);
          /* Bright core colour early, soft atmospheric fade late. */
          colors[o] = tmpC.r; colors[o + 1] = tmpC.g; colors[o + 2] = tmpC.b;
          colors[o + 3] = tmpC.r; colors[o + 4] = tmpC.g; colors[o + 5] = tmpC.b;
          puffCol[po] = tmpC.r; puffCol[po + 1] = tmpC.g; puffCol[po + 2] = tmpC.b;
          /* Alpha: quick bloom at the nozzle, long dissolve behind. */
          var alpha = Math.min(age / 0.25, 1) * Math.pow(1 - age / LIFE, 0.52) * 0.96;
          alphas[i * 2] = alpha; alphas[i * 2 + 1] = alpha;
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.color.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
        geo.setDrawRange(0, (n - 1) * 6);
        puffGeo.attributes.position.needsUpdate = true;
        puffGeo.attributes.color.needsUpdate = true;
        puffGeo.attributes.aSize.needsUpdate = true;
        puffGeo.attributes.aAlpha.needsUpdate = true;
        puffGeo.setDrawRange(0, n);
      }
    };
  };
})();
