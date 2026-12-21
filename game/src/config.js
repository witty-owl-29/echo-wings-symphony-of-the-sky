/* ECHO WINGS — shared configuration: palette, passes, upgrades, save data */
(function () {
  'use strict';
  var EW = window.EW = window.EW || {};

  /* Golden-hour palette: deep metallic airshow paint, warm amber accents
     and dusky blue-violet shadows — saturated enough to read at thumbnail
     size, never neon. */
  EW.PALETTE = {
    navy: 0x1d1626, cyan: 0x5a8a94, coral: 0xc23a3a, gold: 0xd9a84d,
    emerald: 0x2e7a5a, violet: 0x6d5a8a, white: 0xf2e6d4
  };

  /* The five squadron passes: each pass adds one Echo in a new colour. */
  /* Muted dusk-metallic paint + smoke: distinct at thumbnail size, but every
     hue is greyed toward the sunset light — no neon, no cartoon saturation. */
  /* V3: paint deepened and smoke lifted to brick / slate-blue / amber /
     muted teal / warm white so five ribbons read apart at thumbnail size
     while every hue stays a realistic dusk colour, never neon. */
  EW.PASSES = [
    { name: 'CRIMSON', color: 0xa8323c, css: '#b04048', smoke: 0xa03a30, lane: -28, reg: 'EW-01' },
    { name: 'AZURE',   color: 0x2f5d8a, css: '#3f6d9a', smoke: 0x3d618c, lane: -14, reg: 'EW-02' },
    { name: 'GOLD',    color: 0xc08a2e, css: '#c99840', smoke: 0xb9822e, lane: 0,   reg: 'EW-03' },
    { name: 'EMERALD', color: 0x2e6b4f, css: '#3d7a5c', smoke: 0x2e6b57, lane: 14,  reg: 'EW-04' },
    { name: 'VIOLET',  color: 0x6a5a7e, css: '#7a6a8e', smoke: 0xe8d8b8, lane: 28,  reg: 'EW-05' }
  ];

  /* Index order matches the five passes (recorded colour index = pass),
     then free-flight extras. Deep dusk hues: real airshow smoke is vivid,
     so these stay saturated enough to read as five separate ribbons. */
  EW.SMOKE_COLORS = [
    { name: 'Brick red', hex: 0xa03a30 }, { name: 'Slate blue', hex: 0x3d618c },
    { name: 'Amber', hex: 0xb9822e }, { name: 'Deep teal', hex: 0x2e6b57 },
    { name: 'Warm white', hex: 0xe8d8b8 }, { name: 'Dusty violet', hex: 0x6a5a7e },
    { name: 'Sunset', hex: 0xb4703f }, { name: 'Dusty rose', hex: 0xa86a72 }
  ];

  EW.UPGRADES = [
    { id: 'engine',    name: 'Engine Power',      desc: '+9% thrust per level',        max: 5, base: 120 },
    { id: 'roll',      name: 'Roll Response',     desc: '+12% roll rate per level',    max: 5, base: 100 },
    { id: 'stability', name: 'Stability Assist',  desc: 'steadier formation flight',   max: 5, base: 90 },
    { id: 'smoke',     name: 'Smoke Capacity',    desc: '+25% smoke tank per level',   max: 5, base: 80 },
    { id: 'boost',     name: 'Boost Efficiency',  desc: 'stronger, longer boost',      max: 5, base: 110 }
  ];

  EW.QUALITY = {
    low:    { label: 'LOW',    pixelRatio: 1,    shadows: false, shadowSize: 512 },
    medium: { label: 'MEDIUM', pixelRatio: 1.25, shadows: true,  shadowSize: 1024 },
    high:   { label: 'HIGH',   pixelRatio: 1.75, shadows: true,  shadowSize: 2048 },
    ultra:  { label: 'ULTRA',  pixelRatio: 2.5,  shadows: true,  shadowSize: 2048 }
  };

  EW.START = { x: -330, y: 148, z: 300, headingDeg: 48, speed: 54 };
  EW.ARENA_RADIUS = 950;

  function defaultSave() {
    return {
      stars: 260, best: 0, medals: 0,
      upgrades: { engine: 0, roll: 0, stability: 0, smoke: 0, boost: 0 },
      paint: 0x8e2f38, stripe: 0xe8dcc8, helmet: 0xa87c34, reg: 'EW-07',
      smokeColor: 0,
      settings: { quality: 'high', invertPitch: false, sensitivity: 1, assist: true, volume: 0.7, muted: false }
    };
  }

  EW.loadSave = function () {
    try {
      var raw = localStorage.getItem('echo-wings-save-v1');
      if (!raw) return defaultSave();
      var s = JSON.parse(raw), d = defaultSave();
      for (var k in d) if (s[k] === undefined) s[k] = d[k];
      for (var u in d.upgrades) if (s.upgrades[u] === undefined) s.upgrades[u] = 0;
      for (var q in d.settings) if (s.settings[q] === undefined) s.settings[q] = d.settings[q];
      return s;
    } catch (e) { return defaultSave(); }
  };

  EW.storeSave = function (save) {
    try { localStorage.setItem('echo-wings-save-v1', JSON.stringify(save)); } catch (e) { /* private mode */ }
  };

  EW.upgradeCost = function (def, level) { return Math.round(def.base * Math.pow(1.75, level)); };

  /* Deterministic seeded random so the arena is identical every load. */
  EW.seededRandom = function (seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  };

  EW.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  EW.lerp = function (a, b, t) { return a + (b - a) * t; };
  EW.formatScore = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ','); };
})();
