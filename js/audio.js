/* All sounds and music are synthesized with the Web Audio API (no third-party audio files). */
(function () {
  'use strict';
  var ctx = null, comp = null, master = null, musicBus = null, sfxBus = null, noiseBuf = null;
  var cfg = { sound: true, music: true, volume: 0.7 };
  var timer = null, nextTime = 0, step = 0;

  function wake() {
    if (ctx && ctx.state !== 'running') { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); }
  }
  function init() {
    if (ctx) { wake(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain(); master.connect(ctx.destination);
      musicBus = ctx.createGain(); musicBus.connect(master);
      sfxBus = ctx.createGain();
      /* keeps stacked effects loud without crackling */
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10; comp.ratio.value = 8; comp.attack.value = 0.002;
      sfxBus.connect(comp); comp.connect(master);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; return false; }
    apply();
    return true;
  }
  function apply() {
    if (!ctx) return;
    master.gain.setTargetAtTime(cfg.sound ? cfg.volume : 0, ctx.currentTime, 0.03);
    musicBus.gain.setTargetAtTime(cfg.music ? 0.22 : 0, ctx.currentTime, 0.1);
    if (cfg.sound && cfg.music) startMusic(); else stopMusic();
  }
  function tone(f, at, dur, type, vol, bus, slideTo) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(bus || sfxBus);
    o.start(at); o.stop(at + dur + 0.05);
  }
  function noise(at, dur, freq, q, vol, type) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(at, Math.random() * 0.5); s.stop(at + dur + 0.05);
  }

  /* one plastic capsule knock: short, hollow "tok" */
  function knock(at, f, vol) {
    tone(f, at, 0.07, 'sine', vol, null, f * 0.6);
    tone(f * 2.7, at, 0.025, 'triangle', vol * 0.35);
    noise(at, 0.018, f * 3, 4, vol * 0.9);
  }
  /* one person shouting "เฮ้!": a buzzy voice through two mouth-shaped filters */
  function voice(at, dur, pitch, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(pitch * 0.8, at);
    o.frequency.linearRampToValueAtTime(pitch * 1.25, at + dur * 0.3);
    o.frequency.linearRampToValueAtTime(pitch * 0.95, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.08);
    g.gain.setValueAtTime(vol, at + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    [[650, 5], [1750, 8]].forEach(function (m) {
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass'; f.frequency.value = m[0] * (0.92 + Math.random() * 0.16); f.Q.value = m[1];
      o.connect(f); f.connect(g);
    });
    g.connect(sfxBus);
    o.start(at); o.stop(at + dur + 0.05);
  }

  /* Original cheerful loop: 16 bars of eighth notes. */
  var MELODY = [
    72, 0, 76, 79, 76, 0, 72, 74, 76, 0, 74, 72, 69, 0, 0, 0,
    69, 0, 72, 77, 76, 0, 74, 72, 74, 0, 79, 76, 74, 0, 0, 0,
    72, 0, 76, 79, 84, 0, 83, 79, 81, 0, 79, 76, 72, 0, 76, 0,
    77, 0, 81, 79, 77, 0, 76, 74, 72, 0, 74, 71, 72, 0, 0, 0
  ];
  var BASS = [48, 45, 41, 43, 48, 45, 41, 43];
  function hz(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function schedule() {
    while (nextTime < ctx.currentTime + 0.3) {
      var n = MELODY[step % MELODY.length];
      if (n) tone(hz(n), nextTime, 0.32, 'triangle', 0.5, musicBus);
      if (step % 2 === 0) {
        var b = BASS[Math.floor(step / 8) % BASS.length] + ((step % 4) ? 7 : 0);
        tone(hz(b), nextTime, 0.25, 'sine', 0.55, musicBus);
      }
      if (step % 4 === 2) tone(hz(96), nextTime, 0.06, 'sine', 0.12, musicBus);
      step++; nextTime += 0.24;
    }
  }
  function startMusic() {
    if (!ctx || timer || document.hidden) return;
    nextTime = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 80);
  }
  function stopMusic() { if (timer) { clearInterval(timer); timer = null; } }
  function duck(sec) {
    if (!ctx || !cfg.music) return;
    var t = ctx.currentTime;
    musicBus.gain.cancelScheduledValues(t);
    musicBus.gain.setTargetAtTime(0.04, t, 0.08);
    musicBus.gain.setTargetAtTime(0.22, t + sec, 0.5);
  }

  /* silence effects still scheduled from the suspense, e.g. after "skip" */
  function cut() {
    if (!ctx) return;
    var old = sfxBus;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    setTimeout(function () { old.disconnect(); }, 200);
    sfxBus = ctx.createGain(); sfxBus.connect(comp);
  }

  var FX = {
    click: function (t) { tone(660, t, 0.08, 'triangle', 0.35, null, 990); },
    pop: function (t) { tone(420, t, 0.12, 'sine', 0.4, null, 900); },
    tick: function (t) { tone(1200, t, 0.03, 'square', 0.08); },
    beep: function (t) { tone(784, t, 0.22, 'square', 0.18); tone(1568, t, 0.18, 'sine', 0.15); },
    bark: function (t) {
      [0, 0.2].forEach(function (d) {
        tone(520, t + d, 0.11, 'sawtooth', 0.22, null, 820);
        tone(1040, t + d + 0.01, 0.09, 'square', 0.07, null, 700);
        noise(t + d, 0.08, 1300, 2, 0.25);
      });
    },
    drum: function (t, len) {
      len = len || 2;
      for (var x = 0, gap = 0.085; x < len; x += gap, gap = Math.max(0.032, gap * 0.95)) {
        noise(t + x, 0.06, 220, 0.8, 0.18 + 0.42 * (x / len), 'lowpass');
        noise(t + x, 0.04, 1800, 1, 0.05 + 0.12 * (x / len));
      }
    },
    open: function (t) {
      tone(220, t, 0.35, 'sawtooth', 0.14, null, 1760);
      [1047, 1319, 1568, 2093].forEach(function (f, i) { tone(f, t + 0.1 + i * 0.07, 0.5, 'sine', 0.22); });
      noise(t, 0.6, 5000, 0.5, 0.18, 'highpass');
    },
    fanfare: function (t) {
      [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.42], [784, 0.62], [1047, 0.76]].forEach(function (n) {
        tone(n[0], t + n[1], 0.3, 'triangle', 0.35); tone(n[0] / 2, t + n[1], 0.3, 'square', 0.07);
      });
    },
    applause: function (t) {
      for (var i = 0; i < 260; i++) {
        var at = Math.random() * 3;
        noise(t + at, 0.035, 900 + Math.random() * 2200, 1.2, 0.16 * (1 - at / 3.4));
      }
    },
    boom: function (t) { noise(t, 0.5, 300, 0.7, 0.5, 'lowpass'); noise(t + 0.12, 0.7, 6000, 0.6, 0.12, 'highpass'); },
    slice: function (t) {
      noise(t, 0.16, 2600, 1.4, 0.7); noise(t + 0.03, 0.2, 6500, 0.8, 0.3, 'highpass');
      tone(2300, t + 0.02, 0.28, 'triangle', 0.18, null, 1500); tone(3450, t + 0.02, 0.18, 'sine', 0.1);
      tone(200, t + 0.05, 0.12, 'sine', 0.3, null, 80);
    },
    /* heartbeat that speeds up, a snare roll and a rising tone */
    suspense: function (t, len) {
      len = len || 3;
      for (var x = 0, gap = 0.62; x < len; x += gap, gap = Math.max(0.2, gap * 0.82)) {
        tone(70, t + x, 0.14, 'sine', 0.9, null, 45); tone(62, t + x + 0.13, 0.14, 'sine', 0.7, null, 40);
      }
      for (var y = 0, step = 0.09; y < len; y += step, step = Math.max(0.028, step * 0.97)) {
        noise(t + y, 0.04, 1900, 0.9, 0.04 + 0.3 * Math.pow(y / len, 2));
      }
      tone(130, t, len, 'sawtooth', 0.1, null, 1040); tone(196, t, len, 'triangle', 0.14, null, 1568);
    },
    /* the box bursts open: explosion, cymbal, brass chord and sparkles */
    burst: function (t) {
      tone(110, t, 0.7, 'sine', 0.9, null, 35); noise(t, 0.5, 400, 0.7, 0.7, 'lowpass'); noise(t, 1.6, 6500, 0.5, 0.35, 'highpass');
      [523, 659, 784, 1047].forEach(function (f) { tone(f, t + 0.08, 1.3, 'sawtooth', 0.09); tone(f * 2, t + 0.08, 1.1, 'triangle', 0.08); });
      for (var i = 0; i < 18; i++) tone(1568 + Math.random() * 2600, t + 0.15 + i * 0.085, 0.3, 'sine', 0.13);
    },
    /* capsules tumbling inside the machine while the knob turns */
    gachaRoll: function (t) {
      for (var i = 0; i < 46; i++) knock(t + i * 0.041 + Math.random() * 0.035, 380 + Math.random() * 750, 0.18 + Math.random() * 0.2);
    },
    /* the winning capsule falls out: ต๊อก ต๊อก ต๊อก ต๊อก, bouncing faster and softer */
    gachaDrop: function (t) {
      [0, 0.27, 0.49, 0.66, 0.79, 0.89, 0.96].forEach(function (d, i) { knock(t + d, 620 + i * 35, 0.85 * Math.pow(0.82, i)); });
      tone(160, t, 0.16, 'sine', 0.5, null, 70);
    },
    /* "เฮ้!!" from a happy crowd, with whistles */
    cheer: function (t) {
      for (var i = 0; i < 16; i++) voice(t + Math.random() * 0.12, 0.9 + Math.random() * 0.7, (i % 2 ? 270 : 165) * (0.9 + Math.random() * 0.35), 0.42);
      noise(t, 1.5, 1500, 0.6, 0.22);
      [0.35, 0.9].forEach(function (d) { tone(1900, t + d, 0.22, 'sine', 0.12, null, 3100); tone(3000, t + d + 0.23, 0.3, 'sine', 0.1, null, 1800); });
    },
    /* a big drum hit under each countdown number, higher every time */
    hit: function (t, n) {
      n = n || 3;
      tone(95, t, 0.4, 'sine', 0.9, null, 42); noise(t, 0.16, 260, 0.8, 0.6, 'lowpass');
      var f = [1047, 880, 784][n - 1] || 784;
      tone(f, t, 0.3, 'square', 0.1); tone(f * 1.5, t, 0.35, 'sine', 0.14);
    },
    /* things bumping about inside the shaking box */
    rattle: function (t, len) {
      len = len || 3;
      for (var x = 0, gap = 0.2; x < len; x += gap, gap = Math.max(0.055, gap * 0.93)) {
        knock(t + x, 150 + Math.random() * 110, 0.12 + 0.3 * (x / len));
        noise(t + x + 0.02, 0.04, 3800, 2, 0.05 + 0.12 * (x / len));
      }
    },
    /* whoosh that sucks in right before the lid flies */
    riser: function (t, len) {
      len = len || 0.6;
      var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.Q.value = 1.5;
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(7000, t + len);
      g.gain.setValueAtTime(0.02, t); g.gain.exponentialRampToValueAtTime(0.7, t + len); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.04);
      s.connect(f); f.connect(g); g.connect(sfxBus);
      s.start(t); s.stop(t + len + 0.08);
      tone(400, t, len, 'triangle', 0.16, null, 2400);
    },
    /* the lid pops off: cork pop and a rain of magic chimes */
    lidPop: function (t) {
      tone(300, t, 0.11, 'sine', 0.9, null, 1100); noise(t, 0.05, 1200, 1, 0.8);
      [2093, 2349, 2637, 3136, 3520, 4186].forEach(function (f, i) { tone(f, t + 0.1 + i * 0.05, 0.45, 'sine', 0.14); });
    },
    catchIt: function (t) { tone(880, t, 0.09, 'sine', 0.3, null, 1320); },
    gold: function (t) { [1319, 1568, 2093, 2637, 3136].forEach(function (f, i) { tone(f, t + i * 0.06, 0.35, 'sine', 0.2); }); },
    crank: function (t) {
      for (var i = 0; i < 14; i++) { noise(t + i * 0.11, 0.035, 2400, 6, 0.5); tone(180 + (i % 3) * 30, t + i * 0.11, 0.05, 'square', 0.1); }
      for (var k = 0; k < 24; k++) noise(t + Math.random() * 1.6, 0.03, 900 + Math.random() * 900, 8, 0.22);
    },
    thud: function (t) { tone(150, t, 0.3, 'sine', 0.8, null, 45); noise(t, 0.12, 500, 1, 0.5, 'lowpass'); tone(880, t + 0.12, 0.12, 'triangle', 0.25, null, 1320); },
    swish: function (t) { noise(t, 0.35, 3200, 0.8, 0.45, 'highpass'); tone(500, t, 0.35, 'sine', 0.2, null, 1900); },
    stamp: function (t) { tone(200, t, 0.14, 'square', 0.3, null, 80); noise(t, 0.08, 700, 1, 0.4, 'lowpass'); [1047, 1568].forEach(function (f, i) { tone(f, t + 0.16 + i * 0.1, 0.3, 'sine', 0.3); }); },
    nope: function (t) { tone(300, t, 0.25, 'sine', 0.3, null, 160); }
  };

  /* ---------- read winners aloud with the device's own Thai voice ---------- */
  var tts = window.speechSynthesis, primed = false, speakTimer = 0, current = null;
  function effects(level) { if (ctx) sfxBus.gain.setTargetAtTime(level, ctx.currentTime, 0.1); }
  function hush() {
    clearTimeout(speakTimer);
    current = null;
    if (tts) tts.cancel();
    effects(1);
  }
  function speak(text, delay) {
    if (!tts || !cfg.sound || !cfg.volume) return;
    hush();
    /* drop emoji and symbols so they are not read out */
    var clean = String(text).replace(/[\u2190-\u2BFF\uFE0F]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ' ').replace(/\s+/g, ' ').trim();
    speakTimer = setTimeout(function () {
      try {
        var u = new SpeechSynthesisUtterance(clean);
        var voices = tts.getVoices().filter(function (v) { return /^th/i.test(v.lang); });
        u.lang = 'th-TH'; if (voices[0]) u.voice = voices[0];
        u.rate = 0.9; u.pitch = 1.1; u.volume = Math.min(1, cfg.volume + 0.3);
        u.onend = u.onerror = function () { if (current === u) effects(1); };
        current = u; /* kept so the browser does not drop it mid-sentence */
        effects(0.25); duck(6);
        tts.speak(u);
      } catch (e) { effects(1); }
    }, delay || 0);
  }
  /* phones only let speech start after a tap has used it once */
  function prime() {
    if (primed || !tts) return;
    primed = true;
    try { var u = new SpeechSynthesisUtterance(' '); u.volume = 0; tts.speak(u); } catch (e) { /* no voice on this device */ }
  }

  /* iPad/iPhone only accept these as a real tap, not pointerdown */
  ['touchend', 'click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, prime, true); });

  window.Sound = {
    speak: speak,
    hush: hush,
    unlock: function () { if (ctx && ctx.state === 'running') return; if (init()) apply(); },
    set: function (next) {
      cfg.sound = next.sound; cfg.music = next.music; cfg.volume = next.volume; if (!cfg.sound) hush(); apply();
    },
    play: function (name, arg) {
      if (!ctx || !cfg.sound || !FX[name]) return;
      try { FX[name](ctx.currentTime + 0.01, arg); } catch (e) { /* sound must never break the game */ }
    },
    duck: duck,
    cut: cut
  };
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stopMusic(); else { wake(); if (ctx && cfg.sound && cfg.music) startMusic(); }
  });
})();
