/* ECHO WINGS — Azure Bay: terrain, turquoise sea, coastal city, airshow stadium,
   runway, suspension bridge, balloons, boats and layered flat clouds. */
(function () {
  'use strict';
  var EW = window.EW;
  var clamp = EW.clamp;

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

  function buildSky(scene) {
    var c = document.createElement('canvas'); c.width = 4; c.height = 256;
    var g = c.getContext('2d'), grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#1b6fd0'); grad.addColorStop(0.45, '#3f9fe8');
    grad.addColorStop(0.78, '#bfe9ff'); grad.addColorStop(1, '#eaf7ff');
    g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
    var tex = new THREE.CanvasTexture(c);
    var sky = new THREE.Mesh(
      new THREE.SphereGeometry(4200, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    scene.add(sky);
  }

  function buildTerrain(scene) {
    var size = 3400, seg = 150;
    var geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    var pos = geo.attributes.position, colors = [];
    var sand = new THREE.Color(0xeed49a), grass = new THREE.Color(0x3d9e57),
        meadow = new THREE.Color(0x6fbf5e), forest = new THREE.Color(0x1f6b3e),
        rock = new THREE.Color(0x77806b), seabed = new THREE.Color(0xc2b184),
        plaza = new THREE.Color(0x9fb2ba), col = new THREE.Color();
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), z = pos.getZ(i), h = EW.terrainHeight(x, z);
      pos.setY(i, h);
      var n = fbm(x * 0.02 + 31, z * 0.02 + 17);
      if (h < 1.2) col.copy(seabed);
      else if (h < 5) col.copy(sand).lerp(grass, clamp((h - 2.5) / 3, 0, 1));
      else if (h < 42) col.copy(meadow).lerp(grass, n);
      else if (h < 95) col.copy(grass).lerp(forest, clamp((h - 42) / 53, 0, 1) * 0.8 + n * 0.2);
      else col.copy(forest).lerp(rock, clamp((h - 95) / 80, 0, 1));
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

  function buildSea(scene, animated) {
    var deep = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200),
      new THREE.MeshStandardMaterial({ color: 0x0a6cb4, roughness: 0.32, metalness: 0.08, transparent: true, opacity: 0.94 }));
    deep.rotation.x = -Math.PI / 2; deep.position.y = 0.4;
    scene.add(deep);
    /* Turquoise shallows hugging the shore. */
    var shallow = new THREE.Mesh(new THREE.PlaneGeometry(3400, 340),
      new THREE.MeshStandardMaterial({ color: 0x14c2b2, roughness: 0.4, metalness: 0.05, transparent: true, opacity: 0.55 }));
    shallow.rotation.x = -Math.PI / 2; shallow.position.set(0, 0.65, 265);
    scene.add(shallow);
    /* Foam edge that breathes against the beach. */
    var foam = new THREE.Mesh(new THREE.PlaneGeometry(2600, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(0, 0.9, 168);
    scene.add(foam);
    animated.push(function (t) {
      foam.position.z = 168 + Math.sin(t * 0.55) * 7;
      foam.material.opacity = 0.35 + Math.sin(t * 0.55) * 0.16;
      shallow.material.opacity = 0.5 + Math.sin(t * 0.4) * 0.07;
    });
  }

  function buildCity(scene) {
    var rand = EW.seededRandom(777);
    var count = 340;
    var bodyGeo = new THREE.BoxGeometry(1, 1, 1);
    var bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
    var bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
    var roofGeo = new THREE.ConeGeometry(0.72, 0.5, 4);
    var roofs = new THREE.InstancedMesh(roofGeo, new THREE.MeshStandardMaterial({ roughness: 0.9 }), count);
    var palette = [0xf5f0e6, 0xffe3b3, 0xffb59d, 0x9fd4f2, 0xffd97a, 0xe8f2f8, 0xffa8b8];
    var roofPalette = [0xe84a3c, 0x17809e, 0xf07f13, 0x2b62a8, 0xc22e42];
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
      v.set(x, h + tall / 2 - 1, z); sc.set(w, tall, d);
      m.compose(v, q, sc); bodies.setMatrixAt(placed, m);
      bodies.setColorAt(placed, col.setHex(palette[(rand() * palette.length) | 0]));
      v.set(x, h + tall + 2.5, z); sc.set(w, 7 + rand() * 5, d);
      m.compose(v, q, sc); roofs.setMatrixAt(placed, m);
      roofs.setColorAt(placed, col.setHex(roofPalette[(rand() * roofPalette.length) | 0]));
      placed++;
    }
    bodies.count = roofs.count = placed;
    bodies.castShadow = bodies.receiveShadow = true;
    scene.add(bodies); scene.add(roofs);
    /* Lighthouse on the headland. */
    var lh = new THREE.Group();
    for (var i = 0; i < 5; i++) {
      var segMesh = new THREE.Mesh(new THREE.CylinderGeometry(4.4 - i * 0.35, 4.8 - i * 0.35, 7, 12),
        standard(i % 2 ? 0xffffff : 0xff465c, 0.7));
      segMesh.position.y = 3.5 + i * 7; lh.add(segMesh);
    }
    var lamp = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff3a0 }));
    lamp.position.y = 38; lh.add(lamp);
    lh.position.set(-545, EW.terrainHeight(-545, 300), 300);
    scene.add(lh);
  }

  function buildTrees(scene) {
    var rand = EW.seededRandom(4242), count = 520;
    var trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.7, 3.4, 6), standard(0x7a5230, 0.95), count);
    var crown = new THREE.InstancedMesh(new THREE.SphereGeometry(3.1, 8, 7),
      new THREE.MeshStandardMaterial({ roughness: 0.95 }), count);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(),
        sc = new THREE.Vector3(), col = new THREE.Color();
    var greens = [0x1f8a47, 0x2fa355, 0x14663a, 0x4cb85e, 0x23804a];
    var placed = 0, guard = 0;
    while (placed < count && guard++ < 9000) {
      var x = (rand() - 0.5) * 2100, z = -650 + rand() * 850;
      var h = EW.terrainHeight(x, z);
      if (h < 4 || h > 105) continue;
      if (Math.abs(x) < 320 && z > -140 && z < 170) continue;
      var s = 0.8 + rand() * 1.5;
      v.set(x, h + 1.6 * s, z); sc.set(s, s, s); m.compose(v, q, sc);
      trunk.setMatrixAt(placed, m);
      v.set(x, h + (3.4 + 2.2) * s, z); sc.set(s, s * (0.85 + rand() * 0.4), s); m.compose(v, q, sc);
      crown.setMatrixAt(placed, m);
      crown.setColorAt(placed, col.setHex(greens[(rand() * greens.length) | 0]));
      placed++;
    }
    trunk.count = crown.count = placed;
    crown.castShadow = true;
    scene.add(trunk); scene.add(crown);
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
      new THREE.MeshStandardMaterial({ color: 0xe8f2f8, roughness: 0.8, side: THREE.DoubleSide }));
    bowl.scale.set(1.45, 1, 1); bowl.position.set(cx, 19, cz);
    bowl.castShadow = bowl.receiveShadow = true;
    g.add(bowl);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(96, 3.2, 8, 44), standard(0x22a8ee, 0.6));
    rim.rotation.x = Math.PI / 2; rim.scale.set(1.45, 1, 1); rim.position.set(cx, 34.5, cz);
    g.add(rim);
    var field = new THREE.Mesh(new THREE.CircleGeometry(88, 36), standard(0x35a356, 0.95));
    field.rotation.x = -Math.PI / 2; field.scale.set(1.45, 1, 1); field.position.set(cx, 4.6, cz);
    field.receiveShadow = true;
    g.add(field);
    var emblem = new THREE.Mesh(new THREE.RingGeometry(26, 33, 36),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    emblem.rotation.x = -Math.PI / 2; emblem.position.set(cx, 4.9, cz);
    g.add(emblem);
    /* Crowd: instanced colourful spectators in tiered rows, gently bouncing. */
    var rand = EW.seededRandom(99), crowdCount = 1500;
    var crowd = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 2.0, 0.95),
      new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowdCount);
    var m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(),
        v = new THREE.Vector3(), sc = new THREE.Vector3(1, 1, 1), col = new THREE.Color();
    var crowdCols = [0xff465c, 0xffd166, 0x22d3ee, 0x40e0a0, 0x9b5de5, 0xffffff, 0xff8c42];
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
      [standard(0x08172d), standard(0x08172d), standard(0x08172d), standard(0x08172d),
       new THREE.MeshBasicMaterial({ map: board.texture }), standard(0x08172d)]);
    boardMesh.position.set(cx, 52, cz - 108);
    g.add(boardMesh);
    var towerL = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 52, 8), standard(0x9fb6c4, 0.6, 0.3));
    towerL.position.set(cx - 150, 30, cz - 70); g.add(towerL);
    var towerR = towerL.clone(); towerR.position.x = cx + 150; g.add(towerR);
    /* Championship flags around the rim. */
    var flagCols = [0xff465c, 0xffd166, 0x40e0a0, 0x22d3ee, 0x9b5de5];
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
      ctx.fillStyle = '#39424c'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff';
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
      var walls = new THREE.Mesh(new THREE.BoxGeometry(44, 13, 30), standard(0xdfe9f0, 0.8));
      walls.position.y = 6.5; walls.castShadow = true; hangar.add(walls);
      var roof = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 44, 14, 1, false, 0, Math.PI),
        standard([0xff6b5e, 0x2a9db8, 0xffb800][i + 1], 0.65));
      roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2;
      roof.position.y = 13; roof.castShadow = true; hangar.add(roof);
      var door = new THREE.Mesh(new THREE.PlaneGeometry(30, 11), standard(0x08172d, 0.7));
      door.position.set(0, 5.5, 15.2); hangar.add(door);
      hangar.position.set(120 + i * 62, 4.5, 38);
      g.add(hangar);
    });
    /* Control tower with glass cab. */
    var tower = new THREE.Group();
    var shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 6.5, 34, 10), standard(0xf2f6f9, 0.75));
    shaft.position.y = 17; shaft.castShadow = true; tower.add(shaft);
    var cab = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 7, 6.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x9fdcf5, roughness: 0.15, metalness: 0.35, transparent: true, opacity: 0.85 }));
    cab.position.y = 37; tower.add(cab);
    var cap = new THREE.Mesh(new THREE.ConeGeometry(9.5, 4.5, 10), standard(0xff465c, 0.65));
    cap.position.y = 42.5; tower.add(cap);
    tower.position.set(310, 4.5, 55);
    g.add(tower);
    /* Windsock that swings with the wind. */
    var sockPole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 15, 6), standard(0xdfe9f0, 0.5, 0.4));
    sockPole.position.set(52, 12, 92); g.add(sockPole);
    var sock = new THREE.Mesh(new THREE.ConeGeometry(1.7, 8, 10, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xff8c42, side: THREE.DoubleSide, roughness: 0.85 }));
    sock.position.set(56, 19, 92); sock.rotation.z = Math.PI / 2.25;
    g.add(sock);
    animated.push(function (t) { sock.rotation.y = Math.sin(t * 0.6) * 0.5 + 0.4; });
    scene.add(g);
  }

  function buildBridgeAndBoats(scene, animated) {
    var g = new THREE.Group();
    var deckMat = standard(0xe8f2f8, 0.7), cableMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    var deck = new THREE.Mesh(new THREE.BoxGeometry(560, 4, 17), deckMat);
    deck.position.set(640, 34, 430); deck.rotation.y = -0.5; deck.castShadow = true;
    g.add(deck);
    [-150, 150].forEach(function (off) {
      var tx = 640 + Math.cos(-0.5) * off, tz = 430 - Math.sin(-0.5) * off;
      [-8, 8].forEach(function (side) {
        var pylon = new THREE.Mesh(new THREE.BoxGeometry(5, 96, 5), standard(0xff6b5e, 0.65));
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
      var hull = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 0.8, 11, 6), standard(0xffffff, 0.6));
      hull.rotation.z = Math.PI / 2; hull.scale.set(1, 1, 0.55); boat.add(hull);
      var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 12, 5), standard(0x8a6a44, 0.8));
      mast.position.y = 6; boat.add(mast);
      var sailShape = new THREE.Shape();
      sailShape.moveTo(0, 0); sailShape.lineTo(0, 10.5); sailShape.lineTo(6.4, 0.6); sailShape.closePath();
      var sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
        new THREE.MeshStandardMaterial({ color: [0xffffff, 0xffd166, 0xff8fab, 0x9fdcf5][b % 4], side: THREE.DoubleSide, roughness: 0.85 }));
      sail.position.y = 1.2; boat.add(sail);
      boat.position.set(-620 + rand() * 1300, 1.2, 330 + rand() * 520);
      boat.rotation.y = rand() * 6.28;
      scene.add(boat);
      boats.push({ g: boat, phase: rand() * 6.28, speed: 1.2 + rand() * 2 });
    }
    var ship = new THREE.Group();
    var hullBig = new THREE.Mesh(new THREE.BoxGeometry(120, 13, 20), standard(0x1d4e79, 0.55));
    hullBig.position.y = 6; ship.add(hullBig);
    for (var deckI = 0; deckI < 3; deckI++) {
      var dk = new THREE.Mesh(new THREE.BoxGeometry(96 - deckI * 14, 7, 17), standard(0xffffff, 0.6));
      dk.position.set(-4 + deckI * 3, 16 + deckI * 7, 0); ship.add(dk);
    }
    var funnel = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.6, 13, 10), standard(0xff465c, 0.6));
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
    var cols = [[0xff465c, 0xffd166], [0x22d3ee, 0xffffff], [0x9b5de5, 0xffd166], [0x40e0a0, 0xff8c42], [0xff8fab, 0x22d3ee]];
    for (var i = 0; i < 5; i++) {
      var bal = new THREE.Group();
      var env = new THREE.Mesh(new THREE.SphereGeometry(13, 18, 14),
        new THREE.MeshStandardMaterial({ color: cols[i][0], roughness: 0.75 }));
      env.scale.set(1, 1.18, 1); bal.add(env);
      var band = new THREE.Mesh(new THREE.TorusGeometry(12.4, 2.6, 8, 22), standard(cols[i][1], 0.75));
      band.rotation.x = Math.PI / 2; band.position.y = -1; bal.add(band);
      var basket = new THREE.Mesh(new THREE.BoxGeometry(5, 4.4, 5), standard(0x9a6b3f, 0.9));
      basket.position.y = -20; bal.add(basket);
      bal.position.set(-480 + i * 235 + rand() * 60, 205 + rand() * 90, -180 + rand() * 420);
      scene.add(bal);
      balloons.push({ g: bal, phase: rand() * 6.28, baseY: bal.position.y });
    }
    /* Flat layered clouds: wide merged ellipsoids, never round eggs. */
    var cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.94, fog: false });
    var clouds = [];
    for (var c = 0; c < 26; c++) {
      var cloud = new THREE.Group();
      var puffs = 4 + (rand() * 4 | 0);
      for (var p = 0; p < puffs; p++) {
        var puff = new THREE.Mesh(new THREE.SphereGeometry(16 + rand() * 20, 12, 9), cloudMat);
        puff.scale.set(1.9, 0.42, 1);
        puff.position.set((p - puffs / 2) * 24 + rand() * 10, rand() * 5, rand() * 22 - 11);
        cloud.add(puff);
      }
      cloud.position.set((rand() - 0.5) * 2600, 330 + rand() * 220, (rand() - 0.5) * 2200);
      scene.add(cloud);
      clouds.push(cloud);
    }
    animated.push(function (t, ex, dt) {
      balloons.forEach(function (b) {
        b.g.position.y = b.baseY + Math.sin(t * 0.35 + b.phase) * 7;
        b.g.position.x += (dt || 0.016) * 2.4;
        if (b.g.position.x > 950) b.g.position.x = -950;
      });
      clouds.forEach(function (cl) {
        cl.position.x += (dt || 0.016) * 3.4;
        if (cl.position.x > 1500) cl.position.x = -1500;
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
      var ring = new THREE.Mesh(new THREE.TorusGeometry(15, 0.95, 10, 36),
        new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0e7d99, roughness: 0.4, transparent: true, opacity: 0.92 }));
      ring.position.set(r.x, r.y, r.z);
      ring.lookAt(next.x, next.y, next.z);
      scene.add(ring);
      var inner = new THREE.Mesh(new THREE.TorusGeometry(11.8, 0.35, 8, 32),
        new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9 }));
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
    var rings = buildRings(scene, animated);
    return {
      rings: rings,
      stadiumCenter: stadium.center,
      setScoreboard: function (score, passLabel, sync) {
        var ctx = stadium.board.ctx;
        ctx.fillStyle = '#08172d'; ctx.fillRect(0, 0, 512, 160);
        ctx.fillStyle = '#22d3ee'; ctx.font = '900 34px Arial'; ctx.textAlign = 'center';
        ctx.fillText('ECHO WINGS', 256, 44);
        ctx.fillStyle = '#ffd166'; ctx.font = '900 58px Arial';
        ctx.fillText(EW.formatScore(score), 256, 108);
        ctx.fillStyle = '#f7faff'; ctx.font = '700 26px Arial';
        ctx.fillText(passLabel + (sync === null ? '' : '   SYNC ' + Math.round(sync) + '%'), 256, 144);
        stadium.board.texture.needsUpdate = true;
      },
      update: function (t, excitement, dt) {
        for (var i = 0; i < animated.length; i++) animated[i](t, excitement, dt);
      }
    };
  };
})();
