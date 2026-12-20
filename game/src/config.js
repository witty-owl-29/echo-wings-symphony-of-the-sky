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
  EW.PASSES = [
    { name: 'CRIMSON', color: 0xa8162c, css: '#b82a3e', smoke: 0xa8162c, lane: -28, reg: 'EW-01' },
    { name: 'AZURE',   color: 0x1a5296, css: '#2e6aa8', smoke: 0x1a5a9e, lane: -14, reg: 'EW-02' },
    { name: 'GOLD',    color: 0xc9840a, css: '#cf9426', smoke: 0xd98a0d, lane: 0,   reg: 'EW-03' },
    { name: 'EMERALD', color: 0x0d6e4f, css: '#1a8560', smoke: 0x0d7a4c, lane: 14,  reg: 'EW-04' },
    { name: 'VIOLET',  color: 0x5f3f96, css: '#7a58a8', smoke: 0x62389e, lane: 28,  reg: 'EW-05' }
  ];

  EW.SMOKE_COLORS = [
    { name: 'Crimson', hex: 0xc23a4a }, { name: 'Dusk blue', hex: 0x3a7ab8 },
    { name: 'Golden', hex: 0xd9a84d }, { name: 'Emerald', hex: 0x2e9a72 },
    { name: 'Violet', hex: 0x8a6ab8 }, { name: 'Warm white', hex: 0xf2e6d4 },
    { name: 'Sunset', hex: 0xd97a3a }, { name: 'Slate teal', hex: 0x5a8a94 }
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
      paint: 0xa8162c, stripe: 0xf2e6d4, helmet: 0xd9a84d, reg: 'EW-07',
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
