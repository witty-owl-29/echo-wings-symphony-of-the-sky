/* ECHO WINGS — Azure Bay at golden hour: amber-to-dusky-violet sunset sky,
   deep blue dusk sea with a gold sun-glitter path, olive coastal hills,
   warm concrete city with lit windows, floodlit stadium, runway, bridge,
   balloons, boats and flat stratus clouds rimmed by the setting sun. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;

  /* One shared sunset: the sun sits low over the south-eastern sea, so its
     glitter path falls on blue water and every roof and wing catches warm
     rim light. Direction points from the scene toward the sun. */
  EW.SUNSET = {
    dir: new THREE.Vector3(0.58, 0.235, 0.78).normalize(),
    sunColor: 0xff9a4d,
    fogColor: 0xb08a72,
    hemiSky: 0x8a94b8,
    hemiGround: 0x5a4030
  };

  /* Smooth value noise for rolling green mountains (seeded, deterministic). */
  function makeNoise(seed) {
    var rand = EW.seededRandom(seed), grid = [], N = 64, i;
    for (i = 0; i < N * N; i++) grid.push(rand());
    function at(x, y) { return grid[((y & 63) * N) + (x & 63)]; }
    return function (x, y) {
      var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
      return EW.lerp(EW.lerp(at(xi, yi), at(xi + 1, yi), u), EW.lerp(at(xi, yi + 1), at(xi + 1, yi + 1), u), v);
    };
  }
  var noise = makeNoise(20261220);
  function fbm(x, y) {
    return noise(x, y) * 0.55 + noise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + noise(x * 4.3 + 13, y * 4.3 + 9) * 0.15;
  }

  /* Coast runs east-west: sea to the south (+z), city on the shore, rounded
     green mountains inland (-z). Stadium + runway sit on a flat apron. */
  EW.terrainHeight = function (x, z) {
    var shore = 150 + Math.sin(x * 0.004) * 55 + Math.sin(x * 0.011 + 2) * 22;
    var inland = shore - z;                       /* metres inland from the waterline */
    var h;
    if (inland < 0) h = Math.max(-14, inland * 0.12);
    else {
      var rise = clamp(inland / 520, 0, 1);
      h = 3 + rise * rise * 150 * (0.45 + fbm(x * 0.004, z * 0.004) * 1.15);
      h += clamp((inland - 60) / 300, 0, 1) * fbm(x * 0.012 + 5, z * 0.012) * 26;
    }
    /* Flatten the airshow apron around stadium (0,40) and runway. */
    var dApron = Math.sqrt(Math.pow(x / 330, 2) + Math.pow((z - 30) / 190, 2));
    if (dApron < 1.25) h = EW.lerp(4, h, clamp((dApron - 0.72) / 0.53, 0, 1));
    /* A headland arm reaching into the bay on the west side. */
    var dHead = Math.sqrt(Math.pow((x + 560) / 260, 2) + Math.pow((z - 260) / 300, 2));
    if (dHead < 1) h = Math.max(h, (1 - dHead) * 52 * (0.6 + fbm(x * 0.01, z * 0.01)));
    return h;
  };

  function standard(color, rough, metal) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: rough === undefined ? 0.85 : rough, metalness: metal || 0 });
  }
  EW.standardMaterial = standard;

  /* Sunset dome shader: dusky violet-blue zenith melting through mauve and
     peach into an amber horizon, hottest toward the sun's azimuth, with a
     low sun disc and a soft warm halo. Colours are authored as final
     display values (toneMapped off) so the horizon never blows out. */
  function buildSky(scene) {
    var skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uSunDir: { value: EW.SUNSET.dir } },
      vertexShader: [
        'varying vec3 vDir;',
        'void main() {',
        '  vDir = normalize(position);',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vDir;',
        'uniform vec3 uSunDir;',
        'void main() {',
        '  vec3 d = normalize(vDir);',
        '  float h = clamp(d.y, -0.08, 1.0);',
        '  vec3 zenith = vec3(0.24, 0.32, 0.47);',
        '  vec3 upper  = vec3(0.44, 0.44, 0.54);',
        '  vec3 mauve  = vec3(0.62, 0.50, 0.46);',
        '  vec3 peach  = vec3(0.92, 0.62, 0.40);',
        '  vec3 amber  = vec3(0.95, 0.55, 0.26);',
        '  vec3 col = mix(amber, peach, smoothstep(0.0, 0.10, h));',
        '  col = mix(col, mauve, smoothstep(0.08, 0.26, h));',
        '  col = mix(col, upper, smoothstep(0.24, 0.52, h));',
        '  col = mix(col, zenith, smoothstep(0.50, 0.92, h));',
        '  float sunAmt = max(dot(d, uSunDir), 0.0);',
        '  float azim = max(dot(normalize(vec3(d.x, 0.0, d.z)),',
        '                       normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0);',
        '  float horizonBand = exp(-max(h, 0.0) * 7.5);',
        '  col += vec3(0.30, 0.13, 0.02) * pow(azim, 3.0) * horizonBand;',
        '  col += vec3(0.70, 0.32, 0.09) * pow(sunAmt, 14.0) * 0.45;',
        '  col += vec3(0.95, 0.52, 0.18) * pow(sunAmt, 90.0) * 0.45;',
        '  float disc = smoothstep(0.9993, 0.9997, sunAmt);',
        '  col = mix(col, vec3(1.0, 0.82, 0.55), disc);',
        '  float away = pow(1.0 - azim, 2.0) * horizonBand;',
        '  col = mix(col, vec3(0.42, 0.40, 0.50), away * 0.40);',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    skyMat.toneMapped = false;
    var sky = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 20), skyMat);
    sky.renderOrder = -10;
    scene.add(sky);
  }

  function buildTerrain(scene) {
    var size = 3400, seg = 150;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, colors = [];
    /* Dusk-muted land: warm wet sand, olive meadow, deep pine forest and
       grey-brown rock — saturation pulled down so the low sun does the
       colouring instead of the albedo. */
    var sand = new THREE.Color(0xb89a6e), grass = new THREE.Color(0x35522e),
        meadow = new THREE.Color(0x4c6034), forest = new THREE.Color(0x1f3824),
        rock = new THREE.Color(0x554a40), seabed = new THREE.Color(0x6e5c46),
        plaza = new THREE.Color(0x7d7264), col = new THREE.Color();
    var dry = new THREE.Color(0x77683c), scrub = new THREE.Color(0x5c5c33);
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i), h = EW.terrainHeight(x, z);
      pos.setY(i, h);
      var n = fbm(x * 0.02 + 31, z * 0.02 + 17);
      var fine = fbm(x * 0.11 + 7, z * 0.11 + 3);
      /* Slope from the height field itself: steep faces break into
         grey-brown rock ribs, gentle ground stays olive scrub, so the
         rounded mountains carry real ridge texture at dusk. */
      var slope = Math.abs(EW.terrainHeight(x + 14, z) - h) +
        Math.abs(EW.terrainHeight(x, z + 14) - h);
      if (h < 1.2) col.copy(seabed);
      else if (h < 5) col.copy(sand).lerp(grass, clamp((h - 2.5) / 3, 0, 1));
      else if (h < 42) col.copy(meadow).lerp(grass, n).lerp(dry, clamp(fine - 0.42, 0, 0.55));
      else if (h < 95) col.copy(grass).lerp(forest, clamp((h - 42) / 53, 0, 1) * 0.8 + n * 0.2)
        .lerp(scrub, clamp(fine - 0.5, 0, 0.4));
      else col.copy(forest).lerp(rock, clamp((h - 95) / 80, 0, 1));
      if (h > 18) col.lerp(rock, clamp((slope - 7) / 16, 0, 0.72));
      var shade = 0.9 + fine * 0.2;
      col.multiplyScalar(shade);
      var dApron = Math.sqrt(Math.pow(x / 300, 2) + Math.pow((z - 30) / 165, 2));
      if (dApron < 0.85 && h > 1) col.lerp(plaza, 0.55);
      colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    var ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
    ground.receiveShadow = true;
    scene.add(ground);
  }

  /* Dusk sea shader — the water stays BLUE at sunset: deep dusky blue far
     out, dark teal-blue in the shallows, mauve sky reflection at grazing
     angles, and a broken orange-gold glitter path where the low sun
     reflects. Animated value-noise ripples perturb the normal so the
     glitter sparkles instead of painting a flat orange stripe. A thin
     foam line breathes along the real shoreline curve. */
  function buildSea(scene, animated) {
    var seaUniforms = {
      uTime: { value: 0 },
      uSunDir: { value: EW.SUNSET.dir },
      uFogColor: { value: new THREE.Color(EW.SUNSET.fogColor) }
    };
    var seaMat = new THREE.ShaderMaterial({
      uniforms: seaUniforms, fog: false,
      vertexShader: [
        'varying vec3 vWorld;',
        'void main() {',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorld = wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vWorld;',
        'uniform float uTime;',
        'uniform vec3 uSunDir;',
        'uniform vec3 uFogColor;',
        'float hash(vec2 p) {',
        '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
        '}',
        'float vnoise(vec2 p) {',
        '  vec2 i = floor(p), f = fract(p);',
        '  vec2 u = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);',
        '}',
        'float waveH(vec2 p, float t) {',
        '  float h = vnoise(p * 0.055 + vec2(t * 0.22, t * 0.13)) * 0.55;',
        '  h += vnoise(p * 0.16 + vec2(-t * 0.31, t * 0.24)) * 0.30;',
        '  h += vnoise(p * 0.45 + vec2(t * 0.55, -t * 0.42)) * 0.15;',
        '  return h;',
        '}',
        'void main() {',
        '  vec2 p = vWorld.xz;',
        '  float e = 2.6;',
        '  float hC = waveH(p, uTime);',
        '  float hX = waveH(p + vec2(e, 0.0), uTime);',
        '  float hZ = waveH(p + vec2(0.0, e), uTime);',
        '  vec3 n = normalize(vec3((hC - hX) * 1.85, 1.0, (hC - hZ) * 1.85));',
        '  vec3 viewDir = normalize(cameraPosition - vWorld);',
        '  float dist = length(cameraPosition - vWorld);',
        '  float shore = 150.0 + sin(vWorld.x * 0.004) * 55.0 + sin(vWorld.x * 0.011 + 2.0) * 22.0;',
        '  float offshore = clamp((vWorld.z - shore) / 260.0, 0.0, 1.0);',
        '  vec3 shallowBlue = vec3(0.055, 0.27, 0.37);',
        '  vec3 deepBlue = vec3(0.045, 0.17, 0.40);',
        '  vec3 col = mix(shallowBlue, deepBlue, offshore);',
        '  col *= 0.82 + hC * 0.36;',
        '  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);',
        '  vec3 skyRefl = mix(vec3(0.16, 0.20, 0.42), vec3(0.62, 0.36, 0.38), 0.45);',
        '  col = mix(col, skyRefl, clamp(fres * 0.85, 0.0, 0.72));',
        '  vec3 refl = reflect(-viewDir, n);',
        '  float spec = max(dot(refl, uSunDir), 0.0);',
        '  float glitter = pow(spec, 150.0) * 2.3 + pow(spec, 30.0) * 0.95;',
        '  float sparkle = 0.72 + 0.62 * vnoise(p * 0.55 + vec2(uTime * 0.9, -uTime * 0.7));',
        '  float crest = smoothstep(0.78, 0.98, vnoise(p * 0.32 + vec2(uTime * 0.45, uTime * 0.3)));',
        '  col += vec3(1.0, 0.52, 0.16) * glitter * sparkle;',
        '  col += vec3(0.85, 0.55, 0.34) * crest * 0.10 * offshore;',
        '  float sheen = pow(spec, 7.0) * 0.42;',
        '  col += vec3(0.95, 0.45, 0.14) * sheen * (0.6 + 0.4 * hC);',
        '  float foamBand = exp(-abs(vWorld.z - shore - 6.0 - sin(uTime * 0.55) * 5.0) * 0.16);',
        '  float foamTex = 0.45 + 0.55 * vnoise(vec2(vWorld.x * 0.35, vWorld.z * 0.8 - uTime * 0.7));',
        '  col = mix(col, vec3(0.92, 0.78, 0.68), clamp(foamBand * foamTex, 0.0, 0.75));',
        '  float fogF = smoothstep(1700.0, 4600.0, dist);',
        '  col = mix(col, uFogColor, fogF * 0.85);',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    });
    seaMat.toneMapped = false;
    var sea = new THREE.Mesh(new THREE.PlaneGeometry(5600, 5600), seaMat);
    sea.rotation.x = -Math.PI / 2; sea.position.y = 0.4;
    scene.add(sea);
    animated.push(function (t) { seaUniforms.uTime.value = t; });
  }

  function buildCity(scene) {
    var rand = EW.seededRandom(777);
    var count = 340;
    var bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    /* Facade texture: window grid with shutters, balcony shadows and a
       few windows already lit for the evening, multiplied by each
       building's plaster tint so no two blocks read as plain boxes. */
    /* Three facade families — shuttered plaster, balconied apartments,
       narrow old-town fronts — so neighbouring blocks never repeat the
       same window grid at the same scale. */
    function facadeTexture(seed, base, cols, rows, litRatio, shutter) {
      var tex = textTexture(function (ctx, w, h) {
        ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
        var frand = EW.seededRandom(seed);
        var cw = w / cols, ch = h / rows;
        for (var fy = 0; fy < rows; fy++) {
          ctx.fillStyle = 'rgba(90,64,44,.35)';
          ctx.fillRect(0, (fy + 1) * ch - 3, w, 3);
          for (var fx = 0; fx < cols; fx++) {
            var ww = cw * 0.44, wh = ch * 0.52;
            var wx = fx * cw + (cw - ww) / 2, wy = fy * ch + ch * 0.2;
            var lit = frand() < litRatio;
            ctx.fillStyle = lit ? (frand() < 0.5 ? '#ffb35c' : '#ffd9a0') : '#2c3542';
            ctx.fillRect(wx, wy, ww, wh);
            ctx.fillStyle = 'rgba(255,240,220,.5)';
            ctx.fillRect(wx, wy, ww, 3);
            ctx.fillStyle = shutter;
            ctx.fillRect(wx - ww * 0.28, wy, ww * 0.2, wh);
            ctx.fillRect(wx + ww * 1.08, wy, ww * 0.2, wh);
            ctx.fillStyle = 'rgba(70,50,36,.85)';
            ctx.fillRect(wx - 3, wy + wh + 2, ww + 6, 3);
            if (frand() < 0.3) {
              ctx.fillStyle = 'rgba(120,64,44,.75)';
              ctx.fillRect(wx - 2, wy - 5, ww + 4, 4);
            }
          }
        }
        ctx.fillStyle = 'rgba(60,44,32,.28)';
        ctx.fillRect(0, h - 14, w, 14);
      }, 256, 256);
      tex.texture.wrapS = tex.texture.wrapT = THREE.RepeatWrapping;
      return tex.texture;
    }
    var facadeMaps = [
      facadeTexture(31, '#e8dcc8', 6, 8, 0.26, 'rgba(70,50,36,.8)'),
      facadeTexture(97, '#ded2bc', 5, 10, 0.36, 'rgba(52,66,58,.85)'),
      facadeTexture(53, '#e2d4c2', 7, 6, 0.18, 'rgba(96,52,40,.85)')
    ];
    var bodiesList = facadeMaps.map(function (map) {
      return new THREE.InstancedMesh(bodyGeo, new THREE.MeshStandardMaterial({
        map: map, roughness: 0.85, metalness: 0 }), count);
    });
    var bodiesUsed = [0, 0, 0];
    /* Rooftop plant: water tanks, lift houses and AC boxes on the taller
       blocks, so rooflines break up against the sunset. */
    var roofUnits = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), count);
    var roofUnitCount = 0;
    var roofGeo = new THREE.ConeGeometry(0.72, 0.5, 4);
    var roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), count);
    /* Warm concrete, sandstone and weathered plaster under terracotta and
       slate roofs — a coastal town at dusk, not pastel toy blocks. */
    var palette = [0xa88f6e, 0x9a7c5c, 0xb59a78, 0x8f7460, 0xa58a6a, 0x97805f,
      0xad9373, 0xc2b096, 0x9c6a52, 0x7d7a6e, 0xb08a5e, 0x8a7a68];
    var roofPalette = [0x6e3426, 0x5e2e22, 0x3e4248, 0x7a3c28, 0x4c3428,
      0x5a4a3a, 0x704838];
    var windowPts = [];
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    var placed = 0, guard = 0;
    while (placed < count && guard++ < 6000) {
      var x = (rand() - 0.5) * 1500, z = -170 + rand() * 300;
      if (Math.abs(x) < 300 && z > -120 && z < 150) continue;      /* keep apron clear */
      var h = EW.terrainHeight(x, z);
      if (h < 3 || h > 46) continue;
      var w = 16 + rand() * 26, d = 16 + rand() * 26;
      var tall = rand() < 0.16 ? 46 + rand() * 58 : 13 + rand() * 30;
      e.set(0, (rand() - 0.5) * 0.5, 0); q.setFromEuler(e);
      var variant = (rand() * 3) | 0;
      v.set(x, h + tall / 2 - 1, z); sc.set(w, tall, d);
      m.compose(v, q, sc);
      bodiesList[variant].setMatrixAt(bodiesUsed[variant], m);
      bodiesList[variant].setColorAt(bodiesUsed[variant],
        col.setHex(palette[(rand() * palette.length) | 0]));
      bodiesUsed[variant]++;
      /* Pyramid roof turned 45 degrees so its eaves sit square on the
         walls with a slight overhang, height varied per block. */
      var roofH = 5 + rand() * 6;
      var qRoof = q.clone().multiply(
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)));
      v.set(x, h + tall + roofH / 2 - 1.6, z);
      sc.set(w * 0.76, roofH * 2, d * 0.76);
      m.compose(v, qRoof, sc); roofs.setMatrixAt(placed, m);
      roofs.setColorAt(placed, col.setHex(roofPalette[(rand() * roofPalette.length) | 0]));
      if (tall > 30 && roofUnitCount < count) {
        v.set(x + (rand() - 0.5) * w * 0.4, h + tall + 6.5, z + (rand() - 0.5) * d * 0.4);
        sc.set(5 + rand() * 6, 4 + rand() * 4, 5 + rand() * 6);
        m.compose(v, q, sc); roofUnits.setMatrixAt(roofUnitCount, m);
        roofUnits.setColorAt(roofUnitCount,
          col.setHex(palette[(rand() * palette.length) | 0]));
        roofUnitCount++;
      }
      /* Windows switching on for the evening: warm points scattered over
         the sea-facing and side facades of each block. */
      var litCount = 3 + (rand() * 7 | 0);
      for (var wi = 0; wi < litCount; wi++) {
        var face = rand();
        var wy = h + 3 + rand() * Math.max(4, tall - 6);
        if (face < 0.4) windowPts.push(x + (rand() - 0.5) * w * 0.86, wy, z + d / 2 + 0.4);
        else if (face < 0.62) windowPts.push(x + (rand() - 0.5) * w * 0.86, wy, z - d / 2 - 0.4);
        else if (face < 0.82) windowPts.push(x + w / 2 + 0.4, wy, z + (rand() - 0.5) * d * 0.86);
        else windowPts.push(x - w / 2 - 0.4, wy, z + (rand() - 0.5) * d * 0.86);
      }
      placed++;
    }
    roofs.count = placed;
    roofUnits.count = roofUnitCount;
    bodiesList.forEach(function (b, bi) {
      b.count = bodiesUsed[bi];
      b.castShadow = b.receiveShadow = true;
      scene.add(b);
    });
    scene.add(roofs); scene.add(roofUnits);
    /* Shore road following the coast curve, with a lit centre line, plus
       cross streets climbing into the town grid. */
    var roadMat = standard(0x35302c, 0.95);
    var lineMat = new THREE.MeshBasicMaterial({ color: 0xd8c49a });
    for (var rx = -760; rx < 760; rx += 40) {
      var rz = 150 + Math.sin(rx * 0.004) * 55 + Math.sin(rx * 0.011 + 2) * 22 - 30;
      var seg = new THREE.Mesh(new THREE.PlaneGeometry(42, 13), roadMat);
      seg.rotation.x = -Math.PI / 2;
      seg.rotation.z = Math.atan2(
        (150 + Math.sin((rx + 40) * 0.004) * 55 + Math.sin((rx + 40) * 0.011 + 2) * 22) -
        (150 + Math.sin(rx * 0.004) * 55 + Math.sin(rx * 0.011 + 2) * 22), 40);
      seg.position.set(rx + 20, EW.terrainHeight(rx + 20, rz) + 0.35, rz);
      seg.receiveShadow = true;
      scene.add(seg);
      var dash = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.9), lineMat);
      dash.rotation.copy(seg.rotation);
      dash.position.copy(seg.position); dash.position.y += 0.08;
      scene.add(dash);
    }
    [-520, -360, 360, 520, 660].forEach(function (sx) {
      var street = new THREE.Mesh(new THREE.PlaneGeometry(12, 300), roadMat);
      street.rotation.x = -Math.PI / 2;
      street.position.set(sx, EW.terrainHeight(sx, -20) + 0.4, -20);
      street.receiveShadow = true;
      scene.add(street);
    });
    /* Round soft sprite so lit windows and lamps glow instead of
       reading as square pixels. */
    var glowTex = textTexture(function (ctx, w, h) {
      var grad = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      grad.addColorStop(0, 'rgba(255,240,214,1)');
      grad.addColorStop(0.35, 'rgba(255,205,140,.85)');
      grad.addColorStop(1, 'rgba(255,180,100,0)');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    }, 64, 64).texture;
    var winGeo = new THREE.BufferGeometry();
    winGeo.setAttribute('position', new THREE.Float32BufferAttribute(windowPts, 3));
    var windows = new THREE.Points(winGeo, new THREE.PointsMaterial({
      color: 0xffc37a, size: 3.1, sizeAttenuation: true, map: glowTex,
      transparent: true, opacity: 0.95, depthWrite: false }));
    scene.add(windows);
    /* Promenade + cross-street lamps waking up for the evening show,
       each on a real pole along the shore road. */
    var lampPts = [], polePts = [];
    for (var lx = -720; lx <= 720; lx += 48) {
      var lz = 150 + Math.sin(lx * 0.004) * 55 + Math.sin(lx * 0.011 + 2) * 22 - 26;
      var ly = EW.terrainHeight(lx, lz);
      lampPts.push(lx, ly + 7.4, lz);
      polePts.push([lx, ly, lz]);
    }
    [-520, -360, 360, 520, 660].forEach(function (sx) {
      for (var sz = -150; sz <= 110; sz += 44) {
        lampPts.push(sx + 8, EW.terrainHeight(sx + 8, sz) + 7.4, sz);
      }
    });
    var lampGeo = new THREE.BufferGeometry();
    lampGeo.setAttribute('position', new THREE.Float32BufferAttribute(lampPts, 3));
    scene.add(new THREE.Points(lampGeo, new THREE.PointsMaterial({
      color: 0xffb35c, size: 4.6, sizeAttenuation: true, map: glowTex,
      transparent: true, opacity: 0.92, depthWrite: false })));
    var poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.22, 7.4, 6), standard(0x33302c, 0.8),
      polePts.length);
    polePts.forEach(function (pp, pi) {
      m.compose(v.set(pp[0], pp[1] + 3.7, pp[2]),
        q.identity(), sc.set(1, 1, 1));
      poles.setMatrixAt(pi, m);
    });
    scene.add(poles);
    /* Lighthouse on the headland. */
    var lh = new THREE.Group();
    for (var i = 0; i < 5; i++) {
      var segMesh = new THREE.Mesh(new THREE.CylinderGeometry(4.4 - i * 0.35, 4.8 - i * 0.35, 7, 12),
        standard(i % 2 ? 0xe6dcc8 : 0xa63a2e, 0.75));
      segMesh.position.y = 3.5 + i * 7; lh.add(segMesh);
    }
    var lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    lamp.position.y = 38; lh.add(lamp);
    var lampGlow = new THREE.Mesh(new THREE.SphereGeometry(7.5, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xffb35c, transparent: true, opacity: 0.22, depthWrite: false }));
    lampGlow.position.y = 38; lh.add(lampGlow);
    lh.position.set(-545, EW.terrainHeight(-545, 300), 300);
    scene.add(lh);
  }

  function buildTrees(scene) {
    var rand = EW.seededRandom(4242), count = 520;
    var trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 3.4, 6), standard(0x5d4230, 0.95), count);
    /* Faceted crowns in two overlapping layers plus dark pines mixed in,
       so the hills read as woodland, not rows of lollipops. */
    var crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(3.1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), count);
    var crownTop = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.1, 1),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), count);
    var pine = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 7.5, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), count);
    var pineUsed = 0;
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(),
        sc = new THREE.Vector3(), col = new THREE.Color();
    var greens = [0x2f4a2c, 0x3a5a32, 0x223d26, 0x465e34, 0x2c4830];
    var placed = 0, guard = 0;
    while (placed < count && guard++ < 9000) {
      var x = (rand() - 0.5) * 2100, z = -650 + rand() * 850;
      var h = EW.terrainHeight(x, z);
      if (h < 4 || h > 105) continue;
      if (Math.abs(x) < 320 && z > -140 && z < 170) continue;
      var s = 0.8 + rand() * 1.5;
      var yaw = new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, rand() * Math.PI * 2, 0));
      v.set(x, h + 1.6 * s, z); sc.set(s, s, s); m.compose(v, yaw, sc);
      trunk.setMatrixAt(placed, m);
      var green = greens[(rand() * greens.length) | 0];
      if (rand() < 0.38) {
        /* Pine: one tall dark cone, crown instances parked underground. */
        v.set(x, h + 5.6 * s, z); sc.set(s, s, s); m.compose(v, yaw, sc);
        pine.setMatrixAt(pineUsed, m);
        pine.setColorAt(pineUsed, col.setHex(0x223d26).offsetHSL(0, 0, rand() * 0.05));
        pineUsed++;
        v.set(x, -60, z); sc.set(0.01, 0.01, 0.01); m.compose(v, yaw, sc);
        crown.setMatrixAt(placed, m);
        crownTop.setMatrixAt(placed, m);
      } else {
        v.set(x, h + 5.4 * s, z);
        sc.set(s * (1 + rand() * 0.35), s * (0.8 + rand() * 0.45), s * (1 + rand() * 0.3));
        m.compose(v, yaw, sc);
        crown.setMatrixAt(placed, m);
        crown.setColorAt(placed, col.setHex(green));
        v.set(x + (rand() - 0.5) * 2.2 * s, h + 7.3 * s, z + (rand() - 0.5) * 2.2 * s);
        sc.set(s, s * 0.85, s); m.compose(v, yaw, sc);
        crownTop.setMatrixAt(placed, m);
        crownTop.setColorAt(placed,
          col.setHex(green).offsetHSL(0.01, 0, 0.045));
      }
      placed++;
    }
    trunk.count = crown.count = crownTop.count = placed;
    pine.count = pineUsed;
    crown.castShadow = crownTop.castShadow = pine.castShadow = true;
    scene.add(trunk); scene.add(crown); scene.add(crownTop); scene.add(pine);
  }

  function textTexture(draw, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c); t.anisotropy = 4;
    return { canvas: c, ctx: c.getContext('2d'), texture: t };
  }
  EW.textTexture = textTexture;

  function buildStadium(scene, animated) {
    var g = new THREE.Group();
    var cx = -40, cz = -55;
    /* Oval grandstand bowl. */
    var bowl = new THREE.Mesh(new THREE.CylinderGeometry(96, 74, 30, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xb5a48e, roughness: 0.85, side: THREE.DoubleSide }));
    bowl.scale.set(1.45, 1, 1); bowl.position.set(cx, 19, cz);
    bowl.castShadow = bowl.receiveShadow = true;
    g.add(bowl);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(96, 3.2, 8, 44), standard(0x8a5a44, 0.55, 0.35));
    rim.rotation.x = Math.PI / 2; rim.scale.set(1.45, 1, 1); rim.position.set(cx, 34.5, cz);
    g.add(rim);
    var field = new THREE.Mesh(new THREE.CircleGeometry(88, 36), standard(0x3d5c33, 0.95));
    field.rotation.x = -Math.PI / 2; field.scale.set(1.45, 1, 1); field.position.set(cx, 4.6, cz);
    field.receiveShadow = true;
    g.add(field);
    var emblem = new THREE.Mesh(new THREE.RingGeometry(26, 33, 36),
      new THREE.MeshBasicMaterial({ color: 0xe8dcc4, transparent: true, opacity: 0.8 }));
    emblem.rotation.x = -Math.PI / 2; emblem.position.set(cx, 4.9, cz);
    g.add(emblem);
    /* Crowd: instanced colourful spectators in tiered rows, gently bouncing. */
    var rand = EW.seededRandom(99), crowdCount = 1500;
    var crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 2.0, 0.95),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdCount);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    var crowdCols = [0xa63a3a, 0xc9a24d, 0x4a6b7a, 0x5a7a52, 0x6d5a7a, 0xd8cfc0, 0xb06a42];
    var spots = [];
    for (var i = 0; i < crowdCount; i++) {
      var ang = rand() * Math.PI * 2, tier = rand();
      var r = 80 + tier * 15;
      var px = cx + Math.cos(ang) * r * 1.45, pz = cz + Math.sin(ang) * r;
      var py = 13 + tier * 19;
      spots.push([px, py, pz, -ang + Math.PI / 2, rand() * 6.28]);
      e.set(0, -ang + Math.PI / 2, 0); q.setFromEuler(e);
      v.set(px, py, pz); m.compose(v, q, sc);
      crowd.setMatrixAt(i, m);
      crowd.setColorAt(i, col.setHex(crowdCols[(rand() * crowdCols.length) | 0]));
    }
    g.add(crowd);
    animated.push(function (t, excitement) {
      var amp = 0.25 + (excitement || 0) * 0.02;
      for (var j = 0; j < crowdCount; j += 3) {
        var s = spots[j];
        e.set(0, s[3], 0); q.setFromEuler(e);
        v.set(s[0], s[1] + Math.abs(Math.sin(t * 3.2 + s[4])) * amp, s[2]);
        m.compose(v, q, sc); crowd.setMatrixAt(j, m);
      }
      crowd.instanceMatrix.needsUpdate = true;
    });
    /* LED scoreboard showing the live score. */
    var board = textTexture(function () {}, 512, 160);
    var boardMesh = new THREE.Mesh(new THREE.BoxGeometry(74, 24, 3),
      [standard(0x241c2c), standard(0x241c2c), standard(0x241c2c), standard(0x241c2c),
       new THREE.MeshBasicMaterial({ map: board.texture }), standard(0x241c2c)]);
    boardMesh.position.set(cx, 52, cz - 108);
    g.add(boardMesh);
    var towerL = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 52, 8), standard(0x7a7d82, 0.55, 0.45));
    towerL.position.set(cx - 150, 30, cz - 70); g.add(towerL);
    var towerR = towerL.clone(); towerR.position.x = cx + 150; g.add(towerR);
    /* Floodlights already on for the evening show: warm lamp banks on both
       masts plus one soft warm wash over the bowl. */
    [-150, 150].forEach(function (off) {
      var bank = new THREE.Mesh(new THREE.BoxGeometry(15, 5, 1.6),
        new THREE.MeshBasicMaterial({ color: 0xffe2b0 }));
      bank.position.set(cx + off, 57, cz - 70);
      bank.lookAt(cx, 20, cz);
      g.add(bank);
      var bankGlow = new THREE.Mesh(new THREE.SphereGeometry(11, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffc37a, transparent: true, opacity: 0.16, depthWrite: false }));
      bankGlow.position.copy(bank.position);
      g.add(bankGlow);
    });
    var bowlWash = new THREE.PointLight(0xffc37a, 0.85, 420, 1.6);
    bowlWash.position.set(cx, 85, cz);
    g.add(bowlWash);
    /* Championship flags around the rim. */
    var flagCols = [0xa63a3a, 0xc9a24d, 0x5a7a52, 0x4a6b7a, 0x6d5a7a];
    var flags = [];
    for (var f = 0; f < 14; f++) {
      var fa = f / 14 * Math.PI * 2;
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 17, 6), standard(0xdfe9f0, 0.5, 0.4));
      pole.position.set(cx + Math.cos(fa) * 140, 42, cz + Math.sin(fa) * 97);
      g.add(pole);
      var flagGeo = new THREE.PlaneGeometry(9, 5.4, 6, 1);
      var flag = new THREE.Mesh(flagGeo, new THREE.MeshStandardMaterial({
        color: flagCols[f % 5], side: THREE.DoubleSide, roughness: 0.85 }));
      flag.position.set(pole.position.x + 4.6, 47.5, pole.position.z);
      g.add(flag); flags.push(flag);
    }
    animated.push(function (t) {
      for (var k = 0; k < flags.length; k++) {
        var p = flags[k].geometry.attributes.position;
        for (var vi = 0; vi < p.count; vi++) {
          var fx = p.getX(vi);
          p.setZ(vi, Math.sin(t * 5 + fx * 0.8 + k) * 0.55 * (fx + 4.5) / 9);
        }
        p.needsUpdate = true;
      }
    });
    scene.add(g);
    return { board: board, center: new THREE.Vector3(cx, 30, cz) };
  }

  function buildAirfield(scene, animated) {
    var g = new THREE.Group();
    /* Runway along the shore, east of the stadium. */
    var rwTex = textTexture(function (ctx, w, h) {
      ctx.fillStyle = '#3a3632'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#e8dcc4';
      for (var i = 0; i < 14; i++) ctx.fillRect(30 + i * 72, h / 2 - 4, 42, 8);
      ctx.fillRect(0, 6, w, 5); ctx.fillRect(0, h - 11, w, 5);
      for (var s = 0; s < 6; s++) { ctx.fillRect(14, 18 + s * 30, 44, 13); ctx.fillRect(w - 58, 18 + s * 30, 44, 13); }
      ctx.font = '900 54px Arial'; ctx.fillText('09', 78, h / 2 + 58);
      ctx.save(); ctx.translate(w - 78, h / 2 - 10); ctx.rotate(Math.PI); ctx.fillText('27', -30, 48); ctx.restore();
    }, 1024, 192);
    var runway = new THREE.Mesh(new THREE.PlaneGeometry(430, 44),
      new THREE.MeshStandardMaterial({ map: rwTex.texture, roughness: 0.9 }));
    runway.rotation.x = -Math.PI / 2; runway.rotation.z = 0.06;
    runway.position.set(215, 4.7, 108);
    runway.receiveShadow = true;
    g.add(runway);
    /* Hangars with curved roofs. */
    [-1, 0, 1].forEach(function (i) {
      var hangar = new THREE.Group();
      var walls = new THREE.Mesh(new THREE.BoxGeometry(44, 13, 30), standard(0xcabfa8, 0.85));
      walls.position.y = 6.5; walls.castShadow = true; hangar.add(walls);
      var roof = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 44, 14, 1, false, 0, Math.PI),
        standard([0x9a4a34, 0x4a6b7a, 0xa87a34][i + 1], 0.6, 0.25));
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
      roof.position.y = 13; roof.castShadow = true; hangar.add(roof);
      var door = new THREE.Mesh(new THREE.PlaneGeometry(30, 11), standard(0x2c2622, 0.7));
      door.position.set(0, 5.5, 15.2); hangar.add(door);
      hangar.position.set(120 + i * 62, 4.5, 38);
      g.add(hangar);
    });
    /* Control tower with glass cab. */
    var tower = new THREE.Group();
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.5, 34, 10), standard(0xd8cbb4, 0.8));
    shaft.position.y = 17; shaft.castShadow = true; tower.add(shaft);
    var cab = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 7, 6.5, 10),
      new THREE.MeshStandardMaterial({ color: 0xd9a86a, emissive: 0x8a5a26, roughness: 0.18, metalness: 0.3, transparent: true, opacity: 0.92 }));
    cab.position.y = 37; tower.add(cab);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(9.5, 4.5, 10), standard(0x8a4230, 0.7));
    cap.position.y = 42.5; tower.add(cap);
    tower.position.set(310, 4.5, 55);
    g.add(tower);
    /* Windsock that swings with the wind. */
    var sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 15, 6), standard(0xdfe9f0, 0.5, 0.4));
    sockPole.position.set(52, 12, 92); g.add(sockPole);
    var sock = new THREE.Mesh(new THREE.ConeGeometry(1.7, 8, 10, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xc46a34, side: THREE.DoubleSide, roughness: 0.85 }));
    sock.position.set(56, 19, 92); sock.rotation.z = Math.PI / 2.25;
    g.add(sock);
    animated.push(function (t) { sock.rotation.y = Math.sin(t * 0.6) * 0.5 + 0.4; });
    /* Runway edge lights on for dusk operations, following the strip angle. */
    var edgePts = [];
    for (var ri = -10; ri <= 10; ri++) {
      [-24, 24].forEach(function (sideOff) {
        var along = ri * 20;
        edgePts.push(215 + Math.cos(0.06) * along - Math.sin(0.06) * sideOff, 5.6,
                     108 - Math.sin(0.06) * along - Math.cos(0.06) * sideOff);
      });
    }
    var edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePts, 3));
    g.add(new THREE.Points(edgeGeo, new THREE.PointsMaterial({
      color: 0xffd9a0, size: 3.0, sizeAttenuation: true,
      transparent: true, opacity: 0.95, depthWrite: false })));
    scene.add(g);
  }

  function buildBridgeAndBoats(scene, animated) {
    var g = new THREE.Group();
    var deckMat = standard(0x9a8a76, 0.75), cableMat = new THREE.LineBasicMaterial({ color: 0xc9b49a });
    var deck = new THREE.Mesh(new THREE.BoxGeometry(560, 4, 17), deckMat);
    deck.position.set(640, 34, 430); deck.rotation.y = -0.5; deck.castShadow = true;
    g.add(deck);
    [-150, 150].forEach(function (off) {
      var tx = 640 + Math.cos(-0.5) * off, tz = 430 - Math.sin(-0.5) * off;
      [-8, 8].forEach(function (side) {
        var pylon = new THREE.Mesh(new THREE.BoxGeometry(5, 96, 5), standard(0x9a4a34, 0.6, 0.3));
        pylon.position.set(tx + Math.sin(-0.5) * side, 48, tz + Math.cos(-0.5) * side);
        pylon.castShadow = true; g.add(pylon);
      });
      var pts = [];
      for (var i = -14; i <= 14; i++) {
        var along = i * 19, sag = Math.abs(i) / 14;
        pts.push(new THREE.Vector3(
          640 + Math.cos(-0.5) * (off + along), 36 + sag * sag * 52, 430 - Math.sin(-0.5) * (off + along)));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cableMat));
    });
    scene.add(g);
    /* Sailboats + a cruise ship drifting on the bay. */
    var rand = EW.seededRandom(31337), boats = [];
    for (var b = 0; b < 16; b++) {
      var boat = new THREE.Group();
      var hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.8, 11, 6), standard(0xd8cfc0, 0.6));
      hull.rotation.z = Math.PI / 2; hull.scale.set(1, 1, 0.55); boat.add(hull);
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 12, 5), standard(0x8a6a44, 0.8));
      mast.position.y = 6; boat.add(mast);
      var sailShape = new THREE.Shape();
      sailShape.moveTo(0, 0); sailShape.lineTo(0, 10.5); sailShape.lineTo(6.4, 0.6); sailShape.closePath();
      var sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
        new THREE.MeshStandardMaterial({ color: [0xe6dcc8, 0xc9a24d, 0xa66a5a, 0x7a8a94][b % 4], side: THREE.DoubleSide, roughness: 0.85 }));
      sail.position.y = 1.2; boat.add(sail);
      boat.position.set(-620 + rand() * 1300, 1.2, 330 + rand() * 520);
      boat.rotation.y = rand() * 6.28;
      scene.add(boat);
      boats.push({ g: boat, phase: rand() * 6.28, speed: 1.2 + rand() * 2 });
    }
    var ship = new THREE.Group();
    var hullBig = new THREE.Mesh(new THREE.BoxGeometry(120, 13, 20), standard(0x24384e, 0.5, 0.3));
    hullBig.position.y = 6; ship.add(hullBig);
    for (var deckI = 0; deckI < 3; deckI++) {
      var dk = new THREE.Mesh(new THREE.BoxGeometry(96 - deckI * 14, 7, 17), standard(0xd8cfc0, 0.65));
      dk.position.set(-4 + deckI * 3, 16 + deckI * 7, 0); ship.add(dk);
    }
    var funnel = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.6, 13, 10), standard(0x8a4230, 0.6));
    funnel.position.set(-34, 36, 0); ship.add(funnel);
    ship.position.set(-420, 0.6, 760); ship.rotation.y = 0.5;
    scene.add(ship);
    animated.push(function (t, ex, dt) {
      boats.forEach(function (bt) {
        bt.g.position.y = 1.2 + Math.sin(t * 1.1 + bt.phase) * 0.45;
        bt.g.rotation.z = Math.sin(t * 0.9 + bt.phase) * 0.07;
        bt.g.position.x += Math.sin(bt.g.rotation.y) * bt.speed * (dt || 0.016);
        bt.g.position.z += Math.cos(bt.g.rotation.y) * bt.speed * (dt || 0.016);
        if (bt.g.position.x > 820) bt.g.position.x = -820;
        if (bt.g.position.z > 980) bt.g.position.z = 320;
      });
      ship.position.x += (dt || 0.016) * 3.2;
      if (ship.position.x > 900) ship.position.x = -900;
    });
  }

  function buildBalloonsAndClouds(scene, animated) {
    var rand = EW.seededRandom(2026), balloons = [];
    var cols = [[0xa63a3a, 0xc9a24d], [0x4a6b7a, 0xd8cfc0], [0x6d5a7a, 0xc9a24d], [0x5a7a52, 0xb06a42], [0xa66a5a, 0x4a6b7a]];
    for (var i = 0; i < 5; i++) {
      var bal = new THREE.Group();
      var env = new THREE.Mesh(new THREE.SphereGeometry(13, 18, 14),
        new THREE.MeshStandardMaterial({ color: cols[i][0], roughness: 0.75 }));
      env.scale.set(1, 1.18, 1); bal.add(env);
      var band = new THREE.Mesh(new THREE.TorusGeometry(12.4, 2.6, 8, 22), standard(cols[i][1], 0.75));
      band.rotation.x = Math.PI / 2; band.position.y = -1; bal.add(band);
      var basket = new THREE.Mesh(new THREE.BoxGeometry(5, 4.4, 5), standard(0x9a6b3f, 0.9));
      basket.position.y = -20; bal.add(basket);
      bal.position.set(-480 + i * 235 + rand() * 60, 325 + rand() * 90, -180 + rand() * 420);
      scene.add(bal);
      balloons.push({ g: bal, phase: rand() * 6.28, baseY: bal.position.y });
    }
    /* Sunset stratus: long flat merged bands, never round eggs and never
       cartoon white. Each band stacks a dusky mauve belly under a thinner
       peach-lit top skin, so the low sun rims the upper edge. Higher
       bands run pinker, lower bands deeper violet-grey. */
    var cloudBodies = [0x3d3542, 0x463c48, 0x4c3f46, 0x352f3c];
    var cloudTops = [0xb07a58, 0xb8805c, 0x9c6c50, 0x86604c];
    var clouds = [];
    for (var c = 0; c < 26; c++) {
      var cloud = new THREE.Group();
      var band = c % 4;
      var bodyMat = new THREE.MeshBasicMaterial({
        color: cloudBodies[band], transparent: true, opacity: 0.84, fog: false });
      bodyMat.toneMapped = false;
      var topMat = new THREE.MeshBasicMaterial({
        color: cloudTops[band], transparent: true, opacity: 0.34, fog: false });
      topMat.toneMapped = false;
      var puffs = 5 + (rand() * 4 | 0);
      for (var p = 0; p < puffs; p++) {
        var puffR = 16 + rand() * 20;
        var puff = new THREE.Mesh(new THREE.SphereGeometry(puffR, 12, 9), bodyMat);
        puff.scale.set(3.6, 0.15, 1.35);
        puff.position.set((p - puffs / 2) * 34 + rand() * 10, rand() * 3, rand() * 22 - 11);
        cloud.add(puff);
        var rimPuff = new THREE.Mesh(new THREE.SphereGeometry(puffR * 0.5, 12, 9), topMat);
        rimPuff.scale.set(3.6, 0.09, 1.0);
        rimPuff.position.set(puff.position.x + 13, puff.position.y + puffR * 0.24, puff.position.z + 9);
        cloud.add(rimPuff);
      }
      cloud.position.set((rand() - 0.5) * 2600, 330 + rand() * 220, (rand() - 0.5) * 2200);
      scene.add(cloud);
      clouds.push(cloud);
    }
    /* Thin horizon stratus strips silhouetted against the amber band. */
    for (var sIdx = 0; sIdx < 7; sIdx++) {
      var strip = new THREE.Mesh(new THREE.SphereGeometry(60, 14, 8),
        new THREE.MeshBasicMaterial({ color: 0x5d4a63, transparent: true, opacity: 0.66, fog: false }));
      strip.scale.set(4.6 + rand() * 2.4, 0.10, 0.55);
      var stripAng = Math.atan2(EW.SUNSET.dir.x, EW.SUNSET.dir.z) + (rand() - 0.5) * 1.7;
      strip.position.set(Math.sin(stripAng) * 2350, 150 + rand() * 190, Math.cos(stripAng) * 2350);
      strip.rotation.y = stripAng + Math.PI / 2;
      scene.add(strip);
      clouds.push(strip);
    }
    animated.push(function (t, ex, dt) {
      balloons.forEach(function (b) {
        b.g.position.y = b.baseY + Math.sin(t * 0.35 + b.phase) * 7;
        b.g.position.x += (dt || 0.016) * 2.4;
        if (b.g.position.x > 950) b.g.position.x = -950;
      });
      clouds.forEach(function (cl) {
        cl.position.x += (dt || 0.016) * 3.4;
        if (cl.position.x > 2600) cl.position.x = -2600;
      });
    });
  }

  /* Course / formation guide rings the pilot threads for Precision Pass points. */
  EW.COURSE_RINGS = [
    { x: -150, y: 150, z: 140 }, { x: 60, y: 168, z: 30 }, { x: 240, y: 150, z: 130 },
    { x: 300, y: 190, z: 330 }, { x: 90, y: 215, z: 470 }, { x: -170, y: 195, z: 430 },
    { x: -330, y: 165, z: 250 }, { x: -300, y: 205, z: 20 }
  ];

  function buildRings(scene, animated) {
    var rings = [];
    EW.COURSE_RINGS.forEach(function (r, i) {
      var next = EW.COURSE_RINGS[(i + 1) % EW.COURSE_RINGS.length];
      var ring = new THREE.Mesh(new THREE.TorusGeometry(15, 1.45, 10, 36),
        new THREE.MeshStandardMaterial({ color: 0xc98a2e, emissive: 0x6a3f0c, roughness: 0.35, metalness: 0.4, transparent: true, opacity: 0.97 }));
      ring.position.set(r.x, r.y, r.z);
      ring.lookAt(next.x, next.y, next.z);
      scene.add(ring);
      var inner = new THREE.Mesh(new THREE.TorusGeometry(11.8, 0.5, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xd99434, transparent: true, opacity: 0.9 }));
      inner.position.copy(ring.position); inner.quaternion.copy(ring.quaternion);
      scene.add(inner);
      rings.push({ mesh: ring, inner: inner, pos: ring.position.clone(), index: i });
    });
    animated.push(function (t) {
      rings.forEach(function (r, i) {
        var s = 1 + Math.sin(t * 2.4 + i) * 0.03;
        r.mesh.scale.set(s, s, s);
      });
    });
    return rings;
  }

  /* Showground density: striped airshow pylons marking the display line,
     dusk searchlight beams sweeping from the stadium, and flag rows along
     the crowd line — all muted canvas/paint colours under sunset light. */
  function buildShowground(scene, animated) {
    var g = new THREE.Group();
    var pylonCols = [0x9a4a50, 0xe8dcc8, 0x4a6d8c, 0xe8dcc8, 0xb08a4c];
    [[-260, 210], [-90, 320], [110, 380], [300, 250], [330, 40], [-330, 30]].forEach(function (p, i) {
      var baseY = Math.max(EW.terrainHeight(p[0], p[1]), 1);
      for (var band = 0; band < 5; band++) {
        var seg = new THREE.Mesh(new THREE.CylinderGeometry(3.4 - band * 0.42, 3.7 - band * 0.42, 11, 12),
          standard(pylonCols[(band + i) % pylonCols.length], 0.8));
        seg.position.set(p[0], baseY + 5.5 + band * 11, p[1]);
        seg.castShadow = true;
        g.add(seg);
      }
      var cap = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), standard(0x8e2f38, 0.6));
      cap.position.set(p[0], baseY + 57, p[1]);
      g.add(cap);
    });
    var beams = [];
    [[-150, -130], [70, -130], [-150, 30], [70, 30]].forEach(function (p, i) {
      var pivot = new THREE.Group();
      pivot.position.set(p[0], 16, p[1]);
      var beam = new THREE.Mesh(new THREE.ConeGeometry(11, 340, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xe8d9b8, transparent: true, opacity: 0.016,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      beam.position.y = 170;
      pivot.add(beam);
      var lamp = new THREE.Mesh(new THREE.SphereGeometry(2.2, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xf2e2c0 }));
      pivot.add(lamp);
      g.add(pivot);
      beams.push({ pivot: pivot, phase: i * 1.63 });
    });
    var flagCols = [0x9a4a50, 0xb08a4c, 0x466f5c, 0x4a6d8c, 0x685c7e];
    for (var f = 0; f < 28; f++) {
      var fx = -230 + f * 11, fz = 88 + Math.sin(f * 0.7) * 6;
      var pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 13, 6), standard(0x6d5a4a, 0.8));
      pole.position.set(fx, Math.max(EW.terrainHeight(fx, fz), 1) + 6.5, fz);
      g.add(pole);
      var flag = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.4),
        new THREE.MeshStandardMaterial({ color: flagCols[f % flagCols.length],
          roughness: 0.9, side: THREE.DoubleSide }));
      flag.position.set(fx + 2.3, pole.position.y + 5.2, fz);
      g.add(flag);
    }
    scene.add(g);
    animated.push(function (t, excitement) {
      beams.forEach(function (b) {
        b.pivot.rotation.z = Math.sin(t * 0.24 + b.phase) * 0.42;
        b.pivot.rotation.x = Math.cos(t * 0.19 + b.phase * 1.3) * 0.3;
      });
    });
  }

  EW.createAzureBay = function (scene) {
    var animated = [];
    buildSky(scene);
    buildTerrain(scene);
    buildSea(scene, animated);
    buildCity(scene);
    buildTrees(scene);
    var stadium = buildStadium(scene, animated);
    buildAirfield(scene, animated);
    buildBridgeAndBoats(scene, animated);
    buildBalloonsAndClouds(scene, animated);
    buildShowground(scene, animated);
    var rings = buildRings(scene, animated);
    return {
      rings: rings,
      stadiumCenter: stadium.center,
      setScoreboard: function (score, passLabel, sync) {
        var ctx = stadium.board.ctx;
        ctx.fillStyle = '#1d1626'; ctx.fillRect(0, 0, 512, 160);
        ctx.fillStyle = '#e8a37e'; ctx.font = '900 34px Arial'; ctx.textAlign = 'center';
        ctx.fillText('ECHO WINGS', 256, 44);
        ctx.fillStyle = '#ffc37a'; ctx.font = '900 58px Arial';
        ctx.fillText(EW.formatScore(score), 256, 108);
        ctx.fillStyle = '#f2e6d4'; ctx.font = '700 26px Arial';
        ctx.fillText(passLabel + (sync === null ? '' : '   SYNC ' + Math.round(sync) + '%'), 256, 144);
        stadium.board.texture.needsUpdate = true;
      },
      update: function (t, excitement, dt) {
        for (var i = 0; i < animated.length; i++) animated[i](t, excitement, dt);
      }
    };
  };
})();
