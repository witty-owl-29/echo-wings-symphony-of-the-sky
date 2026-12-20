/* ECHO WINGS — shared configuration: palette, passes, upgrades, save data */
(function () {
  'use strict';
  var EW = window.EW = window.EW || {};

  EW.PALETTE = {
    navy: 0x08172d, cyan: 0x22d3ee, coral: 0xff465c, gold: 0xffd166,
    emerald: 0x40e0a0, violet: 0x9b5de5, white: 0xf7faff
  };

  /* The five squadron passes: each pass adds one Echo in a new colour. */
  EW.PASSES = [
    { name: 'CRIMSON', color: 0xff2e4d, css: '#ff2e4d', smoke: 0xe8112d, lane: -28, reg: 'EW-01' },
    { name: 'AZURE',   color: 0x1e90ff, css: '#1e90ff', smoke: 0x0b7fd4, lane: -14, reg: 'EW-02' },
    { name: 'GOLD',    color: 0xffb800, css: '#ffb800', smoke: 0xf5a300, lane: 0,   reg: 'EW-03' },
    { name: 'EMERALD', color: 0x12c98a, css: '#12c98a', smoke: 0x00b36b, lane: 14,  reg: 'EW-04' },
    { name: 'VIOLET',  color: 0x9b5de5, css: '#9b5de5', smoke: 0x7d3fd1, lane: 28,  reg: 'EW-05' }
  ];

  EW.SMOKE_COLORS = [
    { name: 'Crimson', hex: 0xff465c }, { name: 'Electric blue', hex: 0x22a8ee },
    { name: 'Golden', hex: 0xffd166 }, { name: 'Emerald', hex: 0x40e0a0 },
    { name: 'Violet', hex: 0x9b5de5 }, { name: 'Pure white', hex: 0xf7faff },
    { name: 'Sunset', hex: 0xff8c42 }, { name: 'Cyan', hex: 0x22d3ee }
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
      paint: 0xff2e4d, stripe: 0xf7faff, helmet: 0xffd166, reg: 'EW-07',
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
