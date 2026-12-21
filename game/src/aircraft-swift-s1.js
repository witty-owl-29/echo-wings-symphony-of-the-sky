/* ECHO WINGS — SWIFT S1 aerobatic aircraft + animated pilot.
   Cross-section fuselage, tapered wings, pivoted control surfaces,
   bubble canopy, racing stripes, registration, blinking nav lights. */
(function () {
  'use strict';
  var EW = window.EW;
  var std = EW.standardMaterial;

  /* Real metallic airshow paint: clearcoat-like sheen from low roughness
     and moderate metalness, so the setting sun streaks along the fuselage
     while the colour itself stays deep and readable. */
  function paintMat(color) {
    return new THREE.MeshStandardMaterial({ color: color, roughness: 0.23, metalness: 0.32 });
  }

  /* Fuselage from a lathe profile, squashed to an elliptical section. Nose -z. */
  function buildFuselage(paint, stripe) {
    var group = new THREE.Group();
    var profile = [
      [0.02, -3.1], [0.55, -3.0], [0.92, -2.7], [1.08, -2.2], [1.12, -1.5],
      [1.05, -0.6], [0.95, 0.4], [0.78, 1.3], [0.55, 2.1], [0.34, 2.8], [0.16, 3.35], [0.03, 3.6]
    ].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    var body = new THREE.Mesh(new THREE.LatheGeometry(profile, 30), paintMat(paint));
    body.rotation.x = Math.PI / 2;            /* lathe axis y -> z, nose toward -z */
    /* Slim elliptical section, longer tail cone: a real aerobatic
       fuselage, not a toy barrel. */
    body.scale.set(0.82, 1.06, 0.95);
    body.castShadow = true;
    group.add(body);
    /* Panel lines: subtle dark rings where cowling and tail sections join,
       plus a dorsal spine fairing running into the fin. */
    [[-1.55, 0.93], [0.55, 0.82], [1.95, 0.55]].forEach(function (ring) {
      var line = new THREE.Mesh(new THREE.TorusGeometry(ring[1], 0.022, 6, 30),
        std(0x1c161c, 0.7));
      line.position.z = ring[0]; line.scale.set(0.84, 0.97, 1);
      group.add(line);
    });
    var spine = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), paintMat(paint));
    spine.scale.set(0.42, 0.55, 3.4); spine.position.set(0, 0.72, 1.55);
    group.add(spine);
    /* Longitudinal panel seams + a dark exhaust stain trailing from each
       stack, so the flanks read as riveted metal, not moulded plastic. */
    [-1, 1].forEach(function (s) {
      [0.52, -0.18].forEach(function (ly) {
        var seam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 4.6),
          std(0x1c161c, 0.75));
        seam.position.set(s * 0.86, ly, 0.15);
        seam.rotation.x = 0.03;
        group.add(seam);
      });
      var stain = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.7),
        new THREE.MeshBasicMaterial({ color: 0x241c18, transparent: true, opacity: 0.34, depthWrite: false }));
      stain.position.set(s * 0.84, -0.62, -1.05);
      stain.rotation.y = s * Math.PI / 2;
      stain.rotation.z = 0.12;
      group.add(stain);
    });
    /* Cowling band + air intakes + exhausts. */
    var cowl = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.15, 10, 28), paintMat(stripe));
    cowl.position.z = -2.3; cowl.scale.set(0.86, 1.0, 1); group.add(cowl);
    [-1, 1].forEach(function (s) {
      var intake = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), std(0x141c26, 0.6));
      intake.scale.set(0.66, 0.78, 1.35); intake.position.set(s * 0.66, -0.34, -2.82);
      group.add(intake);
      var exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.95, 8), std(0x555f6a, 0.45, 0.6));
      exhaust.rotation.x = Math.PI / 2.3; exhaust.position.set(s * 0.7, -0.68, -1.95);
      group.add(exhaust);
      /* Formation light strip on each flank, lit amber at dusk. */
      var strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.09, 1.7),
        new THREE.MeshBasicMaterial({ color: 0xe8b06a }));
      strip.position.set(s * 0.8, 0.34, 0.9); strip.rotation.x = 0.05;
      group.add(strip);
    });
    /* Racing stripes sweeping along both flanks. */
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 2; i++) {
        var stripeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28 - i * 0.1, 4.4),
          paintMat(i === 0 ? stripe : 0x241c2c));
        stripeMesh.position.set(s * (0.87 - i * 0.05), 0.1 - i * 0.36, 0.1);
        stripeMesh.rotation.x = 0.045;
        group.add(stripeMesh);
      }
    });
    return group;
  }

  function wingShape(span, rootChord, tipChord) {
    var s = new THREE.Shape();
    s.moveTo(0, rootChord / 2);
    s.lineTo(span - 0.7, tipChord / 2);
    s.quadraticCurveTo(span, tipChord / 2, span, 0);
    s.quadraticCurveTo(span, -tipChord / 2, span - 0.7, -tipChord / 2);
    s.lineTo(0, -rootChord / 2);
    s.closePath();
    return s;
  }

  function buildWing(paint, stripe) {
    var group = new THREE.Group();
    var ailerons = [];
    [-1, 1].forEach(function (side) {
      var geo = new THREE.ExtrudeGeometry(wingShape(4.6, 1.9, 1.15),
        { depth: 0.17, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.09, bevelSegments: 2 });
      var wing = new THREE.Mesh(geo, paintMat(paint));
      wing.rotation.x = Math.PI / 2;          /* shape plane -> horizontal, chord along z */
      wing.scale.x = side;
      wing.position.set(side * 0.55, -0.42, -0.35);
      wing.castShadow = true;
      group.add(wing);
      /* Root fairing blends wing into fuselage — no hard step at the join. */
      var fairing = new THREE.Mesh(new THREE.SphereGeometry(0.95, 14, 10), paintMat(paint));
      fairing.scale.set(1.35, 0.34, 1.15);
      fairing.position.set(side * 0.78, -0.4, -0.32);
      group.add(fairing);
      /* Chordwise panel lines across the upper wing skin. */
      [1.5, 2.6, 3.7].forEach(function (lx) {
        var wline = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 1.5 - lx * 0.11),
          std(0x1c161c, 0.75));
        wline.position.set(side * lx, -0.27, -0.35);
        group.add(wline);
      });
      var sparLine = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.03, 0.04),
        std(0x1c161c, 0.75));
      sparLine.position.set(side * 2.75, -0.27, -0.95);
      group.add(sparLine);
      /* Stripe + roundel emblem on the upper surface. */
      var band = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 1.28), paintMat(stripe));
      band.position.set(side * 4.35, -0.28, -0.35); group.add(band);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), paintMat(stripe));
      tip.scale.set(1.5, 0.5, 1.7); tip.position.set(side * 5.12, -0.42, -0.35); group.add(tip);
      /* Aileron on its own hinge pivot at the trailing edge. */
      var pivot = new THREE.Group();
      pivot.position.set(side * 3.1, -0.42, 0.42);
      var ailGeo = new THREE.ExtrudeGeometry(wingShape(1.85, 0.62, 0.5),
        { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 1 });
      var ail = new THREE.Mesh(ailGeo, paintMat(stripe));
      ail.rotation.x = Math.PI / 2; ail.scale.x = side;
      ail.position.z = 0.3;
      pivot.add(ail);
      group.add(pivot);
      ailerons.push({ pivot: pivot, side: side });
      /* Nav light at the tip: red left, green right. */
      var nav = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8),
        new THREE.MeshBasicMaterial({ color: side < 0 ? 0xb04a4a : 0x4a7a5c }));
      nav.position.set(side * 5.3, -0.4, -0.35);
      group.add(nav);
      ailerons[ailerons.length - 1].nav = nav;
    });
    return { group: group, ailerons: ailerons };
  }

  function buildTail(paint, stripe, reg) {
    var group = new THREE.Group();
    var stabGeo = new THREE.ExtrudeGeometry(wingShape(2.1, 1.15, 0.8),
      { depth: 0.12, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 1 });
    [-1, 1].forEach(function (side) {
      var stab = new THREE.Mesh(stabGeo, paintMat(paint));
      stab.rotation.x = Math.PI / 2; stab.scale.x = side;
      stab.position.set(side * 0.18, 0.32, 3.0); stab.castShadow = true;
      group.add(stab);
    });
    var elevPivot = new THREE.Group();
    elevPivot.position.set(0, 0.32, 3.52);
    [-1, 1].forEach(function (side) {
      var elevGeo = new THREE.ExtrudeGeometry(wingShape(1.95, 0.55, 0.42),
        { depth: 0.09, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
      var elev = new THREE.Mesh(elevGeo, paintMat(stripe));
      elev.rotation.x = Math.PI / 2; elev.scale.x = side; elev.position.z = 0.26;
      elevPivot.add(elev);
    });
    group.add(elevPivot);
    /* Vertical fin with registration number, rudder on its hinge. */
    var finShape = new THREE.Shape();
    finShape.moveTo(-1.15, 0); finShape.quadraticCurveTo(-0.5, 1.5, 0.25, 1.72);
    finShape.quadraticCurveTo(0.85, 1.78, 0.95, 1.1); finShape.lineTo(1.0, 0); finShape.closePath();
    var fin = new THREE.Mesh(new THREE.ExtrudeGeometry(finShape,
      { depth: 0.13, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 1 }), paintMat(paint));
    fin.rotation.y = Math.PI / 2;
    fin.position.set(0.07, 0.35, 2.62); fin.castShadow = true;
    group.add(fin);
    var regTex = EW.textTexture(function (ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 74px Arial'; ctx.textAlign = 'center';
      ctx.fillText(reg, w / 2, h / 2 + 26);
    }, 256, 110);
    [-1, 1].forEach(function (side) {
      var plate = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.66),
        new THREE.MeshBasicMaterial({ map: regTex.texture, transparent: true }));
      plate.position.set(side * 0.16, 1.35, 3.18);
      plate.rotation.y = side * Math.PI / 2;
      group.add(plate);
    });
    var rudPivot = new THREE.Group();
    rudPivot.position.set(0, 0.4, 3.58);
    var rudShape = new THREE.Shape();
    rudShape.moveTo(0, 0); rudShape.lineTo(0.62, 0.12);
    rudShape.quadraticCurveTo(0.7, 0.9, 0.45, 1.55); rudShape.lineTo(0, 1.6); rudShape.closePath();
    var rud = new THREE.Mesh(new THREE.ExtrudeGeometry(rudShape,
      { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 1 }), paintMat(stripe));
    rud.rotation.y = Math.PI / 2; rud.position.x = 0.05;
    rudPivot.add(rud);
    group.add(rudPivot);
    var tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff }));
    tailLight.position.set(0, 0.42, 4.28);
    group.add(tailLight);
    return { group: group, elevator: elevPivot, rudder: rudPivot, tailLight: tailLight };
  }

  function buildPropeller(stripe) {
    var group = new THREE.Group();
    group.position.z = -3.18;
    var spinner = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.15, 18), paintMat(stripe));
    spinner.rotation.x = -Math.PI / 2; spinner.position.z = -0.42;
    group.add(spinner);
    var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.4, 14), std(0x2a3542, 0.45, 0.5));
    hub.rotation.x = Math.PI / 2;
    group.add(hub);
    var bladeShape = new THREE.Shape();
    bladeShape.moveTo(-0.14, 0.25);
    bladeShape.quadraticCurveTo(-0.3, 1.1, -0.16, 1.95);
    bladeShape.quadraticCurveTo(0, 2.18, 0.17, 1.95);
    bladeShape.quadraticCurveTo(0.3, 1.0, 0.14, 0.25);
    bladeShape.closePath();
    var bladeGeo = new THREE.ExtrudeGeometry(bladeShape,
      { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
    var blades = new THREE.Group();
    for (var i = 0; i < 3; i++) {
      var blade = new THREE.Mesh(bladeGeo, std(0x232c38, 0.4, 0.3));
      blade.rotation.z = i * Math.PI * 2 / 3;
      blade.rotation.y = 0.42;                 /* blade pitch */
      var tipBand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), paintMat(0xd9a84d));
      tipBand.position.y = 1.86;
      var holder = new THREE.Group();
      holder.rotation.z = i * Math.PI * 2 / 3;
      holder.add(tipBand);
      blades.add(blade); blades.add(holder);
    }
    group.add(blades);
    var disc = new THREE.Mesh(new THREE.CircleGeometry(2.18, 40),
      new THREE.MeshBasicMaterial({ color: 0xe8ddca, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false }));
    disc.position.z = -0.06;
    group.add(disc);
    /* Darker inner blur + a pale tip arc: the classic look of a prop at
       full RPM, and all the cockpit camera should ever see of it. */
    var innerDisc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 32),
      new THREE.MeshBasicMaterial({ color: 0x3a3630, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
    innerDisc.position.z = -0.05;
    group.add(innerDisc);
    var tipArc = new THREE.Mesh(new THREE.TorusGeometry(2.12, 0.045, 6, 48),
      new THREE.MeshBasicMaterial({ color: 0xf0e2c8, transparent: true, opacity: 0.38, depthWrite: false }));
    tipArc.position.z = -0.06;
    group.add(tipArc);
    return { group: group, blades: blades, disc: disc, innerDisc: innerDisc, tipArc: tipArc };
  }

  function buildLandingGear(paint) {
    var group = new THREE.Group(), wheels = [];
    [-1, 1].forEach(function (side) {
      var strut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.5, 8), std(0xb9c6d2, 0.4, 0.6));
      strut.position.set(side * 1.55, -1.15, -0.9); strut.rotation.z = side * 0.32;
      group.add(strut);
      var fairing = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), paintMat(paint));
      fairing.scale.set(0.52, 0.85, 1.9);
      fairing.position.set(side * 1.82, -1.85, -0.9); fairing.castShadow = true;
      group.add(fairing);
      var wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), std(0x1c242e, 0.9));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(side * 1.82, -2.15, -0.9);
      group.add(wheel); wheels.push(wheel);
    });
    var tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 12), std(0x1c242e, 0.9));
    tailWheel.rotation.z = Math.PI / 2; tailWheel.position.set(0, -0.55, 3.3);
    group.add(tailWheel); wheels.push(tailWheel);
    return { group: group, wheels: wheels };
  }

  /* Stylised pilot: shaped head, helmet, visor, headset, arms on the stick.
     Head looks toward the formation, body leans with banking, eyes blink. */
  function buildPilot(helmetColor, suitColor) {
    var pilot = new THREE.Group();
    var skin = std(0xf2b98a, 0.75);
    var torso = new THREE.Group();
    var chest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.05, 14), std(suitColor, 0.85));
    chest.position.y = 0.1; chest.scale.z = 0.78;
    torso.add(chest);
    var shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.48, 14, 10), std(suitColor, 0.85));
    shoulders.scale.set(1.25, 0.62, 0.8); shoulders.position.y = 0.58;
    torso.add(shoulders);
    [-1, 1].forEach(function (s) {
      var strap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.95, 0.06), std(0x22344a, 0.9));
      strap.position.set(s * 0.22, 0.18, -0.42); strap.rotation.z = s * 0.16;
      torso.add(strap);
    });
    var buckle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.08), std(0xc8d4de, 0.35, 0.7));
    buckle.position.set(0, -0.18, -0.46); torso.add(buckle);
    pilot.add(torso);

    var headGroup = new THREE.Group();
    headGroup.position.y = 1.02;
    var head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 16), skin);
    head.scale.set(0.9, 1.05, 0.95);
    headGroup.add(head);
    var jaw = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), skin);
    jaw.scale.set(0.85, 0.75, 0.9); jaw.position.set(0, -0.3, -0.1);
    headGroup.add(jaw);
    var nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8), skin);
    nose.rotation.x = -Math.PI / 2.2; nose.position.set(0, -0.05, -0.42);
    headGroup.add(nose);
    [-1, 1].forEach(function (s) {
      var cheek = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), std(0xf09a7a, 0.85));
      cheek.scale.set(1, 0.7, 0.55); cheek.position.set(s * 0.24, -0.16, -0.33);
      headGroup.add(cheek);
    });
    var eyes = [];
    [-1, 1].forEach(function (s) {
      var white = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), std(0xffffff, 0.35));
      white.position.set(s * 0.16, 0.06, -0.37);
      var iris = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), std(0x1c2b3a, 0.3));
      iris.position.set(s * 0.16, 0.06, -0.445);
      headGroup.add(white); headGroup.add(iris);
      eyes.push(white, iris);
      var brow = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.045, 0.04), std(0x4a3220, 0.9));
      brow.position.set(s * 0.16, 0.2, -0.39); brow.rotation.z = -s * 0.18;
      headGroup.add(brow);
    });
    var mouth = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 6, 12, Math.PI), std(0xa8524a, 0.8));
    mouth.rotation.z = Math.PI; mouth.rotation.y = Math.PI;
    mouth.position.set(0, -0.3, -0.38);
    headGroup.add(mouth);
    /* Helmet shell, stripe, visor, headset with mic boom. */
    var helmet = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
      paintMat(helmetColor));
    helmet.scale.set(0.95, 1.05, 1); helmet.position.y = 0.08; helmet.rotation.x = -0.22;
    headGroup.add(helmet);
    var helmetStripe = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 8, 20, Math.PI), paintMat(0xb81f36));
    helmetStripe.rotation.y = Math.PI / 2; helmetStripe.rotation.z = 0.1;
    helmetStripe.position.y = 0.1;
    headGroup.add(helmetStripe);
    var visor = new THREE.Mesh(new THREE.SphereGeometry(0.47, 18, 10, -0.75, 1.5, 1.05, 0.62),
      new THREE.MeshStandardMaterial({ color: 0xd97a3a, roughness: 0.10, metalness: 0.65, transparent: true, opacity: 0.62, side: THREE.DoubleSide }));
    visor.rotation.y = Math.PI; visor.position.y = 0.1;
    headGroup.add(visor);
    [-1, 1].forEach(function (s) {
      var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.14, 12), std(0x22344a, 0.7));
      cup.rotation.z = Math.PI / 2; cup.position.set(s * 0.44, 0.02, 0.02);
      headGroup.add(cup);
    });
    var micBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 6), std(0x22344a, 0.7));
    micBoom.rotation.z = 1.15; micBoom.rotation.x = 0.5;
    micBoom.position.set(0.3, -0.24, -0.3);
    headGroup.add(micBoom);
    pilot.add(headGroup);
    /* Cream flying scarf: wrapped at the neck, tail streaming back over
       the seat and waving with airspeed so the pilot never sits stiff. */
    var scarfMat = std(0xe6d3ac, 0.92);
    var scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.11, 8, 16), scarfMat);
    scarfWrap.rotation.x = Math.PI / 2.25;
    scarfWrap.position.set(0, 0.72, -0.02);
    pilot.add(scarfWrap);
    var scarfTail = new THREE.Group();
    scarfTail.position.set(0.16, 0.74, 0.22);
    var scarfCloth = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.95), scarfMat);
    scarfCloth.position.z = 0.46;
    scarfTail.add(scarfCloth);
    var scarfTip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.4),
      std(0xb04038, 0.92));
    scarfTip.position.set(0, 0.02, 1.05);
    scarfTail.add(scarfTip);
    pilot.add(scarfTail);

    /* Arms reaching forward-down to the control stick, gloves gripping it. */
    var arms = [];
    [-1, 1].forEach(function (s) {
      var shoulder = new THREE.Group();
      shoulder.position.set(s * 0.55, 0.55, -0.05);
      var upper = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.72, 10), std(suitColor, 0.85));
      upper.position.y = -0.34;
      shoulder.add(upper);
      var elbow = new THREE.Group(); elbow.position.y = -0.68;
      var elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), std(suitColor, 0.85));
      elbow.add(elbowBall);
      var fore = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.66, 10), std(suitColor, 0.85));
      fore.position.y = -0.3;
      elbow.add(fore);
      var glove = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), std(0x8a4b2a, 0.85));
      glove.scale.set(0.9, 1.15, 0.9); glove.position.y = -0.66;
      elbow.add(glove);
      shoulder.add(elbow);
      var shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), std(suitColor, 0.85));
      shoulder.add(shoulderBall);
      pilot.add(shoulder);
      arms.push({ shoulder: shoulder, elbow: elbow, side: s });
    });
    /* Legs to the rudder pedals: thigh, knee ball, shin, shaped boot with
       toe + heel. Slightly asymmetric rest pose so the pilot reads alive,
       not mannequin-stiff, even in a still frame. */
    var legs = [];
    [-1, 1].forEach(function (s) {
      var hip = new THREE.Group();
      hip.position.set(s * 0.3, -0.42, -0.12);
      var thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.14, 0.78, 10), std(suitColor, 0.88));
      thigh.position.y = -0.36;
      hip.add(thigh);
      var knee = new THREE.Group(); knee.position.y = -0.74;
      knee.add(new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), std(suitColor, 0.88)));
      var shin = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.72, 10), std(suitColor, 0.88));
      shin.position.y = -0.34;
      knee.add(shin);
      var boot = new THREE.Group(); boot.position.y = -0.72;
      var bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.52), std(0x3a2c22, 0.8));
      bootBody.position.set(0, -0.05, -0.12);
      boot.add(bootBody);
      var toe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), std(0x3a2c22, 0.8));
      toe.scale.set(0.9, 0.72, 1.25); toe.position.set(0, -0.07, -0.38);
      boot.add(toe);
      var heel = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.14, 0.14), std(0x2c211a, 0.85));
      heel.position.set(0, -0.14, 0.1);
      boot.add(heel);
      knee.add(boot);
      hip.add(knee);
      hip.rotation.x = -1.18 + (s > 0 ? 0.1 : -0.04);
      hip.rotation.z = s * 0.14;
      knee.rotation.x = 1.02 + (s > 0 ? -0.12 : 0.06);
      pilot.add(hip);
      legs.push({ hip: hip, knee: knee, side: s });
    });
    return { group: pilot, head: headGroup, torso: torso, eyes: eyes, arms: arms, legs: legs, scarf: scarfTail };
  }

  function buildCockpit(paint, stripe) {
    var group = new THREE.Group();
    var tub = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.7, 2.6), std(0x2a3542, 0.9));
    tub.position.set(0, 0.35, 0.35);
    group.add(tub);
    var seat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.5, 0.28), std(0x8a3324, 0.9));
    seat.position.set(0, 0.95, 1.35); seat.rotation.x = 0.18;
    group.add(seat);
    var headrest = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.2), std(0x6e281c, 0.9));
    headrest.position.set(0, 1.66, 1.52); headrest.rotation.x = 0.18;
    group.add(headrest);
    /* Bubble canopy: transparent shell + frame arcs. */
    var canopy = new THREE.Mesh(new THREE.SphereGeometry(1.02, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.62),
      new THREE.MeshStandardMaterial({ color: 0xd9a06a, roughness: 0.05, metalness: 0.55, transparent: true, opacity: 0.24, side: THREE.DoubleSide, depthWrite: false }));
    canopy.scale.set(0.82, 0.95, 1.75);
    canopy.position.set(0, 0.62, 0.28);
    group.add(canopy);
    var frameMeshes = [];
    [-0.95, 0.1, 1.15].forEach(function (z) {
      var frame = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.055, 8, 22, Math.PI), paintMat(paint));
      frame.position.set(0, 0.66, z);
      frame.scale.set(0.95, 1.05, 1);
      group.add(frame);
      frameMeshes.push(frame);
    });
    var spine = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 2.5), paintMat(paint));
    spine.position.set(0, 1.56, 0.1); spine.rotation.x = 0.06;
    group.add(spine);
    frameMeshes.push(spine);
    /* Instrument panel with a live gauge canvas (drawn by the HUD module). */
    var panelTex = EW.textTexture(function () {}, 512, 256);
    var panel = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.82, 0.14),
      [std(0x1d1f21), std(0x1d1f21), std(0x1d1f21), std(0x1d1f21),
       new THREE.MeshBasicMaterial({ map: panelTex.texture }), std(0x1d1f21)]);
    panel.position.set(0, 0.86, -1.48); panel.rotation.x = -0.46;
    group.add(panel);
    var glareShield = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.06, 0.24), std(0x101a26, 0.95));
    glareShield.position.set(0, 1.24, -1.68); glareShield.rotation.x = 0.2;
    group.add(glareShield);
    /* Control stick + throttle quadrant the pilot's hands follow. */
    var stickPivot = new THREE.Group();
    stickPivot.position.set(0, 0.32, -0.28);
    var stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 8), std(0x1c242e, 0.7));
    stick.position.y = 0.42;
    stickPivot.add(stick);
    var grip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), std(0x4a3428, 0.75));
    grip.position.y = 0.88;
    stickPivot.add(grip);
    group.add(stickPivot);
    var quadrant = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.8), std(0x2a3542, 0.85));
    quadrant.position.set(-0.72, 0.72, -0.35);
    group.add(quadrant);
    /* Dashboard housing + side consoles, shown only from the pilot's
       seat: they ground the raised panel in the airframe so it reads
       as a fitted instrument coaming, never a floating sign. Outside
       views keep the compact cockpit that fits under the canopy. */
    var dashHousing = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.98, 0.52),
      std(0x24262a, 0.72, 0.35));
    dashHousing.position.set(0, 1.26, -1.46); dashHousing.rotation.x = -0.38;
    dashHousing.visible = false;
    group.add(dashHousing);
    var coamingPad = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.13, 0.62),
      std(0x33291f, 0.92));
    coamingPad.position.set(0, 1.72, -1.52); coamingPad.rotation.x = -0.18;
    coamingPad.visible = false;
    group.add(coamingPad);
    var consoles = [];
    [-1, 1].forEach(function (s) {
      var consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.42, 1.5),
        std(0x24262a, 0.8, 0.25));
      consoleBox.position.set(s * 1.04, 0.76, -0.55);
      consoleBox.visible = false;
      group.add(consoleBox);
      consoles.push(consoleBox);
    });
    return {
      group: group, panelTex: panelTex, stick: stickPivot, canopy: canopy,
      tub: tub, seat: seat, headrest: headrest, frames: frameMeshes,
      panel: panel, glareShield: glareShield, quadrant: quadrant,
      dashHousing: dashHousing, coamingPad: coamingPad, consoles: consoles
    };
  }

  /* Build one complete SWIFT S1. Returns handles for animation. */
  EW.createSwiftS1 = function (options) {
    var paint = options.paint, stripe = options.stripe || 0xf7faff;
    var root = new THREE.Group();
    var body = new THREE.Group();              /* vibration / lean layer */
    root.add(body);
    body.add(buildFuselage(paint, stripe));
    var wing = buildWing(paint, stripe);
    body.add(wing.group);
    var tail = buildTail(paint, stripe, options.reg || 'EW-01');
    body.add(tail.group);
    var prop = buildPropeller(stripe);
    body.add(prop.group);
    var gear = buildLandingGear(paint);
    body.add(gear.group);
    var cockpit = buildCockpit(paint, stripe);
    body.add(cockpit.group);
    var pilot = buildPilot(options.helmet || 0xffd166, options.suit || 0x1d4e79);
    pilot.group.position.set(0, 0.72, 0.62);
    pilot.group.scale.setScalar(0.92);
    body.add(pilot.group);
    /* Pitot tube + antenna mast + smoke emitter nozzles at the wingtips. */
    var pitot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6), std(0xc8d4de, 0.4, 0.7));
    pitot.rotation.x = Math.PI / 2; pitot.position.set(-3.4, -0.62, -1.15);
    body.add(pitot);
    var mast = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.75, 6), std(0x2a3542, 0.7));
    mast.position.set(0, 1.35, 1.95); mast.rotation.x = 0.35;
    body.add(mast);
    var emitters = [];
    [-1, 1].forEach(function (s) {
      var nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.5, 8), std(0x555f6a, 0.45, 0.6));
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(s * 5.05, -0.48, 0.42);
      body.add(nozzle);
      emitters.push(new THREE.Vector3(s * 5.05, -0.48, 0.68));
    });
    emitters.push(new THREE.Vector3(0, -0.25, 3.75));

    var blinkPhase = Math.random() * 6.28;
    var cockpitView = false;
    return {
      root: root, body: body, pilot: pilot, cockpit: cockpit,
      emitters: emitters,
      /* From the pilot's seat a spinning prop is a translucent disc,
         never a frozen black blade across the windscreen. */
      setCockpitView: function (on) {
        cockpitView = on;
        prop.blades.visible = !on;
        /* The solid tub, seat and canopy frames exist for outside
           views; from the pilot's eyes they would wall off the nose,
           wings and panel, so they step aside in cockpit view. */
        cockpit.tub.visible = !on;
        cockpit.seat.visible = !on;
        cockpit.headrest.visible = !on;
        /* Canopy frame arcs step aside from the seat: the nearest bow
           would arch straight across the instrument panel. */
        cockpit.frames.forEach(function (f) { f.visible = !on; });
        tail.group.visible = !on;
        cockpit.dashHousing.visible = on;
        cockpit.coamingPad.visible = on;
        cockpit.consoles.forEach(function (c) { c.visible = on; });
        /* The pilot is hidden in this view, so the bare stick grip and
           throttle quadrant would float as stray objects in mid-frame;
           they step aside with him. The instrument panel moves up onto
           the coaming line and grows to dashboard size so its analog
           gauges read over the cowling instead of sinking behind the
           fuselage deck; outside views keep the compact panel that
           fits under the canopy. */
        cockpit.stick.visible = !on;
        cockpit.quadrant.visible = !on;
        cockpit.glareShield.visible = !on;
        if (on) {
          cockpit.panel.position.set(0, 1.31, -1.14);
          cockpit.panel.rotation.x = -0.38;
          cockpit.panel.scale.set(1.26, 1.02, 1);
        } else {
          cockpit.panel.position.set(0, 0.86, -1.48);
          cockpit.panel.rotation.x = -0.46;
          cockpit.panel.scale.set(1, 1, 1);
        }
      },
      setPaint: function (newPaint, newStripe) {
        root.traverse(function (o) {
          if (o.isMesh && o.material && o.material.userData && o.material.userData.paintRole) {
            o.material.color.setHex(o.material.userData.paintRole === 'paint' ? newPaint : newStripe);
          }
        });
      },
      /* surfaces: {aileron, elevator, rudder} in -1..1; rpm; bank for pilot lean;
         lookTarget: world position the pilot glances toward, or null. */
      animate: function (dt, t, surfaces, rpm, bank, lookDirLocal, throttle) {
        prop.blades.rotation.z -= dt * (4 + rpm * 0.028);
        var blur = EW.clamp(rpm / 2600, 0, 1);
        prop.disc.material.opacity = blur * (cockpitView ? 0.20 : 0.16);
        prop.innerDisc.material.opacity = blur * (cockpitView ? 0.14 : 0.16);
        prop.tipArc.material.opacity = blur * (cockpitView ? 0.34 : 0.38);
        if (pilot.scarf) {
          pilot.scarf.rotation.x = -0.14 + Math.sin(t * 9.2) * 0.13 * (0.4 + throttle);
          pilot.scarf.rotation.y = Math.sin(t * 6.7) * 0.22 * (0.4 + throttle) -
            surfaces.rudder * 0.3;
        }
        wing.ailerons.forEach(function (a) {
          a.pivot.rotation.x = surfaces.aileron * 0.5 * a.side;
          var on = Math.sin(t * 4.4 + blinkPhase) > 0.25;
          a.nav.material.color.setHex(on ? (a.side < 0 ? 0xd05244 : 0x4d9a68) : 0x3a2c2c);
        });
        tail.elevator.rotation.x = -surfaces.elevator * 0.45;
        tail.rudder.rotation.y = surfaces.rudder * 0.5;
        tail.tailLight.material.color.setHex(Math.sin(t * 4.4 + blinkPhase) > 0.7 ? 0xffffff : 0x555555);
        cockpit.stick.rotation.x = -surfaces.elevator * 0.38;
        cockpit.stick.rotation.z = -surfaces.aileron * 0.34;
        /* Engine vibration grows with throttle; body leans into the bank. */
        body.position.y = Math.sin(t * 47) * 0.012 * throttle;
        body.rotation.z = Math.sin(t * 39) * 0.004 * throttle;
        pilot.torso.rotation.z = EW.clamp(bank, -1, 1) * 0.22;
        pilot.torso.position.y = Math.sin(t * 1.7) * 0.02;      /* breathing */
        /* Head: glance toward formation, else scan the sky; never frozen. */
        var targetYaw = Math.sin(t * 0.55) * 0.4, targetPitch = Math.sin(t * 0.8) * 0.08;
        if (lookDirLocal) {
          targetYaw = EW.clamp(Math.atan2(-lookDirLocal.x, -lookDirLocal.z), -1.15, 1.15);
          targetPitch = EW.clamp(-Math.asin(EW.clamp(lookDirLocal.y, -1, 1)) * 0.7, -0.5, 0.5);
        }
        pilot.head.rotation.y += (targetYaw - pilot.head.rotation.y) * Math.min(1, dt * 5);
        pilot.head.rotation.x += (targetPitch - pilot.head.rotation.x) * Math.min(1, dt * 5);
        pilot.head.rotation.z = EW.clamp(bank, -1, 1) * -0.28;  /* head counters the bank */
        var blink = (t % 3.7) < 0.11 ? 0.12 : 1;
        pilot.eyes.forEach(function (eye) { eye.scale.y = blink; });
        /* Arms follow the stick: shoulders swing, elbows bend. */
        pilot.arms.forEach(function (arm) {
          /* Asymmetric idle sway: arms never mirror-lock into stiffness. */
          var sway = Math.sin(t * 1.35 + arm.side * 1.7) * 0.035;
          arm.shoulder.rotation.x = -0.72 - surfaces.elevator * 0.3 + sway;
          arm.shoulder.rotation.z = arm.side * (0.34 + surfaces.aileron * 0.16 * arm.side) + sway * 0.6;
          arm.elbow.rotation.x = -0.55 + surfaces.elevator * 0.22 - sway;
        });
        /* Feet work the rudder pedals: push with the rudder input. */
        if (pilot.legs) pilot.legs.forEach(function (leg) {
          var push = surfaces.rudder * leg.side;
          leg.hip.rotation.x = -1.18 + (leg.side > 0 ? 0.1 : -0.04) - push * 0.13 +
            Math.sin(t * 1.1 + leg.side) * 0.012;
          leg.knee.rotation.x = 1.02 + (leg.side > 0 ? -0.12 : 0.06) + push * 0.16;
        });
        pilot.torso.rotation.y = Math.sin(t * 0.6) * 0.05 - surfaces.aileron * 0.08;
      }
    };
  };
})();
