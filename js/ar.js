/* AR mini game: each hand holds a sword; swing fast to slice the falling gift boxes.
   The picture is only shown on screen. It is never recorded, saved or sent anywhere. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;
  var SECONDS = 20;
  var CDN = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  var MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
  var PRAISE = ['เก่งจังเลย! 👏', 'ว้าววว! ⭐', 'สุดยอด! 👍', 'Very Good! 👑'];
  var player = '', loading = null;

  /* hand tracking runs inside this browser; only the library and model are downloaded */
  App.loadHands = function () {
    if (loading) return loading;
    loading = import(CDN + '/vision_bundle.mjs').then(function (v) {
      return v.FilesetResolver.forVisionTasks(CDN + '/wasm').then(function (files) {
        function make(delegate) {
          return v.HandLandmarker.createFromOptions(files, {
            baseOptions: { modelAssetPath: MODEL, delegate: delegate }, runningMode: 'VIDEO', numHands: 2,
            minHandDetectionConfidence: 0.4, minTrackingConfidence: 0.4
          });
        }
        return make('GPU').catch(function () { return make('CPU'); });
      });
    }).then(function (model) {
      return { find: function (video, ts) { return model.detectForVideo(video, ts).landmarks || []; } };
    });
    loading.catch(function () { loading = null; });
    return loading;
  };

  function scores() { return App.state.scores.filter(function (s) { return s.ar; }); }
  /* best score of each player, highest first */
  function ranking() {
    var best = {};
    scores().forEach(function (s) {
      var key = s.personId || s.name;
      if (!best[key] || s.score > best[key].score) best[key] = s;
    });
    return Object.keys(best).map(function (k) { return best[k]; }).sort(function (a, b) { return b.score - a.score; });
  }
  function nextPlayer() {
    var played = {};
    scores().forEach(function (s) { if (s.personId) played[s.personId] = 1; });
    var p = App.state.people.filter(function (x) { return !played[x.id]; })[0];
    return p ? p.id : '';
  }

  /* big winner pop-up: drum roll, then trophy, medals and names; mine = the turn just played */
  function announce(mine, next) {
    var list = ranking();
    if (!list.length || !list[0].score) return;
    var place = function (s) { return list.filter(function (o) { return o.score > s.score; }).length; };
    var winners = list.filter(function (s) { return !place(s); });
    var everyone = App.state.people.length && !nextPlayer();
    var body = h('div.win', h('div.win-wait', '🥁'), h('p.win-kicker', 'และรางวัลที่ 1 คือ...'));
    var buttons = [{ text: 'ปิด' }];
    if (next) buttons.push({ text: next.text, kind: 'primary', run: function () { App.closeModal(); next.run(); return false; } });
    App.modal({ title: everyone ? '🎉 ประกาศผู้ชนะเลิศ 🎉' : '🏆 ผู้นำตอนนี้', body: body, buttons: buttons });
    Sound.duck(5); Sound.play('drum', 1.5);
    setTimeout(function () {
      if (!body.isConnected) return; /* closed during the drum roll */
      body.textContent = '';
      body.appendChild(h('div.win-cup', h('span', '🏆')));
      body.appendChild(h('p.win-kicker', '🥇 รางวัลที่ 1' + (winners.length > 1 ? ' (เสมอกัน)' : '')));
      body.appendChild(h('div.win-name', winners.map(function (s) { return s.name; }).join(' & ')));
      body.appendChild(h('p.win-score', winners[0].score + ' คะแนน'));
      list.slice(winners.length, winners.length + 2).filter(function (s) { return place(s) < 3; }).forEach(function (s) {
        body.appendChild(h('p.win-row', (place(s) === 1 ? '🥈 ที่ 2  ' : '🥉 ที่ 3  ') + s.name + ' · ' + s.score + ' คะแนน'));
      });
      if (mine && !winners.some(function (s) { return (s.personId || s.name) === (mine.id || mine.name); })) {
        body.appendChild(h('p.win-mine', 'รอบนี้ ' + mine.name + ' ได้ ' + mine.score + ' คะแนน'));
      }
      Sound.play('fanfare'); Sound.play('applause');
      App.FX.cannons(); App.FX.firework(); setTimeout(App.FX.rain, 600);
    }, 1600);
  }

  App.arGame = function (header) {
    if (!App.state.people.some(function (p) { return p.id === player; })) player = nextPlayer();
    var video = h('video', { playsinline: true, autoplay: true });
    video.muted = true;
    var cv = h('canvas.catch.ar', { width: 640, height: 480, 'aria-label': 'ภาพจากกล้อง ดาบ และกล่องของขวัญ' });
    var c = cv.getContext('2d');
    var hud = h('div.hud', '⚔️ ดาบ 2 มือ · ' + SECONDS + ' วินาที');
    var overlay = h('div.catch-over');
    var bar = h('div.ar-bar');
    var wrap = h('div.catch-wrap.ar-wrap', hud, cv, overlay);
    var who = h('div.card.picker.who'), turn, board = h('div');
    var stream = null, detector = null, touchMode = false, dead = false;
    var raf = 0, last = 0, lastTime = -1, blades = [], fingers = {}, run = null, cdTimer = 0;
    var dogs = new Image(); dogs.src = 'assets/duo_peek.webp';

    function drawPicker() {
      who.textContent = '';
      if (!App.state.people.length) { who.appendChild(h('p', 'ลงทะเบียนชื่อก่อน จะได้จัดอันดับได้ (ลองเล่นก่อนก็ได้)')); return; }
      turn = h('h3.turn', 'ตาของ ', h('em', player ? App.nameOf(player) : 'ใคร? แตะชื่อเลย'));
      who.appendChild(turn);
      who.appendChild(App.namePicker(App.state.people, player, function (id) { player = id; turn.lastChild.textContent = App.nameOf(id); }));
    }
    function drawBoard() {
      board.textContent = '';
      var list = ranking();
      if (!list.length) return;
      board.appendChild(h('div.card.center',
        h('h3', '🏆 อันดับคะแนน'),
        h('ol.board', list.map(function (s) {
          return h('li', h('span', (s.score === list[0].score ? '👑 ' : '') + s.name), h('b', s.score));
        })),
        h('button.btn.gold', { type: 'button', onclick: function () { if (!App.busy) announce(); } }, '🏆 ประกาศผู้ชนะ'),
        ' ',
        h('button.btn.ghost.sm.dark', {
          type: 'button', onclick: function () {
            if (App.busy) return;
            App.confirm('เริ่มแข่งรอบใหม่?', 'ล้างคะแนนเกมฟันของขวัญทั้งหมด', 'เริ่มใหม่', function () {
              App.state.scores = []; player = ''; App.save(); App.render();
            });
          }
        }, '🔄 เริ่มแข่งรอบใหม่')));
    }
    function say(content) {
      overlay.hidden = false; overlay.textContent = '';
      overlay.appendChild(h('div.center', content));
    }

    function intro(problem) {
      say([
        problem ? h('p', h('b', problem)) : null,
        h('p', 'มือคือดาบ! เหวี่ยงเร็ว ๆ ฟันของที่ตกลงมา ภายใน ' + SECONDS + ' วินาที'),
        h('p', '🎁 กล่องของขวัญ +1'),
        h('p', '🐶 กล่องแฮปปี้กับเล็ก +5'),
        h('p', '💣 กล่องระเบิด −2'),
        h('button.btn.primary.xl', { type: 'button', onclick: openCamera }, '📷 เปิดกล้อง')
      ]);
    }
    function stopCamera() {
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null; video.srcObject = null; blades = []; fingers = {};
    }
    function closeAll() {
      cancelAnimationFrame(raf); clearInterval(cdTimer);
      if (run) run = null;
      stopCamera(); touchMode = false; App.busy = false;
    }
    function ready() {
      bar.textContent = '';
      bar.appendChild(h('button.btn.ghost.sm', { type: 'button', onclick: function () { closeAll(); bar.textContent = ''; c.clearRect(0, 0, cv.width, cv.height); intro(); } }, '📷 ปิดกล้อง'));
      say([
        h('p', h('b', touchMode ? 'ลากนิ้วบนจอเร็ว ๆ เพื่อฟัน (ใช้หลายนิ้วได้)' : 'ถอยให้กล้องเห็นตัว แล้วลองเหวี่ยงดาบดู')),
        h('button.btn.primary.xl', { type: 'button', onclick: countdown }, '▶ เริ่มฟัน ' + SECONDS + ' วินาที')
      ]);
      cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(frame);
    }
    function useTouch(reason) {
      stopCamera(); touchMode = true;
      cv.width = 640; cv.height = 800; fit();
      ready();
      App.toast(reason);
    }
    function fit() { wrap.style.width = 'min(100%, calc(70vh * ' + (cv.width / cv.height).toFixed(3) + '))'; }

    function openCamera() {
      if (App.busy) return;
      Sound.play('click');
      say([h('p', h('b', 'กำลังเปิดกล้องและระบบมองมือ...')), h('p', 'ครั้งแรกอาจใช้เวลาสักครู่ กรุณากด “อนุญาต” ใช้กล้อง')]);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { useTouch('เครื่องนี้เปิดกล้องไม่ได้ ลากนิ้วฟันแทน'); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 } }, audio: false }).then(function (s) {
        if (dead) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
        stream = s; video.srcObject = s;
        return Promise.resolve(video.play()).then(function () {
          cv.width = video.videoWidth || 640; cv.height = video.videoHeight || 480; fit();
          return App.loadHands().then(function (d) {
            if (dead || !stream) return;
            detector = d; touchMode = false; ready();
          }, function () { if (!dead) useTouch('โหลดระบบมองมือไม่ได้ (ต้องต่ออินเทอร์เน็ต) ลากนิ้วฟันแทน'); });
        });
      }).catch(function () {
        if (!dead) { stopCamera(); intro('เปิดกล้องไม่ได้ ลองกดอนุญาตกล้องในเบราว์เซอร์ หรือ'); overlay.firstChild.appendChild(h('button.btn.ghost.dark', { type: 'button', onclick: function () { useTouch('ลากนิ้วเพื่อฟัน'); } }, '👆 เล่นแบบลากนิ้วฟัน')); }
      });
    }

    function countdown() {
      if (App.busy || App.modalOpen()) return;
      if (App.state.people.length && !player) { Sound.play('nope'); App.toast('แตะชื่อคนเล่นก่อนนะคะ'); who.scrollIntoView({ behavior: 'smooth' }); return; }
      App.busy = true;
      var n = 3, cd = h('div.count.pulse', n);
      say(cd); Sound.play('beep');
      wrap.scrollIntoView({ block: 'center', behavior: 'smooth' });
      cdTimer = setInterval(function () {
        n--;
        if (n > 0) { cd.textContent = n; Sound.play('beep'); return; }
        clearInterval(cdTimer);
        overlay.hidden = true;
        run = { items: [], pops: [], bits: [], sparks: [], cheers: [], score: 0, spawn: 0, end: performance.now() + SECONDS * 1000, player: player };
        Sound.play('bark');
      }, 700);
    }

    function spawn() {
      var W = cv.width, H = cv.height, size = Math.min(W, H) * 0.2, r = Math.random();
      var kind = r < 0.14 ? 'dogs' : r < 0.4 ? 'bomb' : 'gift';
      var speed = H * (0.42 + Math.random() * 0.24);
      run.items.push({
        kind: kind, s: kind === 'dogs' ? size * 1.25 : size,
        x: size + Math.random() * (W - size * 2), y: -size / 2,
        vy: speed, phase: Math.random() * 7, color: L.pick(['#d7263d', '#ff7aa2', '#1f8a57', '#f2b62b'])
      });
    }
    function drawItem(g) {
      var s = g.s;
      c.save(); c.translate(g.x, g.y); c.rotate(Math.sin(g.phase) * 0.15);
      if (g.kind === 'dogs' && dogs.complete && dogs.naturalWidth) {
        c.shadowColor = '#ffe27a'; c.shadowBlur = 30;
        var w = s * 1.15, hh = w * dogs.naturalHeight / dogs.naturalWidth;
        c.drawImage(dogs, -w / 2, -hh / 2, w, hh);
      } else {
        var bomb = g.kind === 'bomb';
        c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 12;
        c.fillStyle = bomb ? '#2b2b33' : g.color;
        c.fillRect(-s * 0.4, -s * 0.24, s * 0.8, s * 0.64);
        c.fillRect(-s * 0.46, -s * 0.38, s * 0.92, s * 0.18);
        c.shadowBlur = 0;
        if (bomb) {
          c.font = Math.round(s * 0.46) + 'px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('💣', 0, s * 0.08);
        } else {
          c.fillStyle = '#fff1b8';
          c.fillRect(-s * 0.07, -s * 0.38, s * 0.14, s * 0.78);
          c.beginPath(); c.ellipse(-s * 0.14, -s * 0.46, s * 0.15, s * 0.09, 0.5, 0, 7); c.ellipse(s * 0.14, -s * 0.46, s * 0.15, s * 0.09, -0.5, 0, 7); c.fill();
        }
      }
      c.restore();
    }
    /* a blade's sweep: distance from a point to the line it travelled */
    function near(px, py, a, b, reach) {
      var dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
      var t = len ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / len)) : 0;
      return Math.hypot(px - a.x - dx * t, py - a.y - dy * t) < reach;
    }
    function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
    /* cuts only while moving fast, so a hand held still scores nothing */
    function swing(p, q, secs) {
      if (!run) return;
      var unit = Math.min(cv.width, cv.height), dt = Math.max(1 / 120, secs);
      var grip = Math.hypot(q.grip.x - p.grip.x, q.grip.y - p.grip.y) / dt / unit;
      var tip = Math.hypot(q.tip.x - p.tip.x, q.tip.y - p.tip.y) / dt / unit;
      if (touchMode ? tip < 0.8 : grip < 1.1 && tip < 1.8) return;
      var lines = [[p.tip, q.tip], [p.grip, q.grip], [mid(p.grip, p.tip), mid(q.grip, q.tip)], [q.grip, q.tip]];
      var angle = Math.atan2(q.tip.y - p.tip.y, q.tip.x - p.tip.x);
      run.items = run.items.filter(function (g) {
        var hit = lines.some(function (l) { return near(g.x, g.y, l[0], l[1], g.s * 0.45); });
        if (hit) slice(g, angle);
        return !hit;
      });
    }
    /* follow each hand from the last camera frame to this one */
    function track(found, now) {
      var unit = Math.min(cv.width, cv.height), pairs = [], used = [], done = [];
      found.forEach(function (f, i) {
        blades.forEach(function (b, j) {
          var d = Math.hypot(f.grip.x - b.grip.x, f.grip.y - b.grip.y);
          if (d < unit * 0.6 && now - b.t < 250) pairs.push({ i: i, j: j, d: d });
        });
      });
      pairs.sort(function (a, b) { return a.d - b.d; }).forEach(function (p) {
        if (done[p.i] || used[p.j]) return;
        done[p.i] = blades[p.j]; used[p.j] = true;
      });
      blades = found.map(function (f, i) {
        var old = done[i];
        f.t = now; f.trail = old ? old.trail : [];
        f.trail.push({ x: f.tip.x, y: f.tip.y, t: now });
        if (old) swing(old, f, (now - old.t) / 1000);
        return f;
      });
    }
    function drawTrail(list, now) {
      var unit = Math.min(cv.width, cv.height);
      while (list.length && now - list[0].t > 180) list.shift();
      c.lineCap = 'round';
      for (var i = 1; i < list.length; i++) {
        var fresh = Math.max(0, 1 - (now - list[i].t) / 180);
        c.strokeStyle = 'rgba(190,240,255,' + (fresh * 0.85).toFixed(2) + ')';
        c.lineWidth = unit * 0.035 * fresh + 1;
        c.beginPath(); c.moveTo(list[i - 1].x, list[i - 1].y); c.lineTo(list[i].x, list[i].y); c.stroke();
      }
    }
    function drawSword(b) {
      var unit = Math.min(cv.width, cv.height), w = unit * 0.028;
      var len = Math.hypot(b.tip.x - b.grip.x, b.tip.y - b.grip.y);
      c.save(); c.translate(b.grip.x, b.grip.y); c.rotate(Math.atan2(b.tip.y - b.grip.y, b.tip.x - b.grip.x));
      c.shadowColor = '#8fe4ff'; c.shadowBlur = 18;
      c.fillStyle = '#eefaff';
      c.beginPath(); c.moveTo(w, -w); c.lineTo(len - w * 2.5, -w * 0.8); c.lineTo(len, 0); c.lineTo(len - w * 2.5, w * 0.8); c.lineTo(w, w); c.closePath(); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#9fc7da'; c.fillRect(w, -w * 0.12, len - w * 4, w * 0.24);
      c.fillStyle = '#f2b62b'; c.fillRect(0, -w * 2.4, w * 1.1, w * 4.8);
      c.fillStyle = '#7a1f2b'; c.fillRect(-w * 3.2, -w * 0.7, w * 3.2, w * 1.4);
      c.fillStyle = '#f2b62b'; c.beginPath(); c.arc(-w * 3.4, 0, w * 0.9, 0, 7); c.fill();
      c.restore();
    }
    function burst(x, y, colors, n) {
      var unit = Math.min(cv.width, cv.height);
      for (var i = 0; i < n; i++) {
        var a = Math.random() * 6.28, v = unit * (0.25 + Math.random() * 0.8);
        run.sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: L.pick(colors), r: unit * (0.008 + Math.random() * 0.014), life: 0.6 });
      }
    }
    function slice(g, angle) {
      var pts = g.kind === 'dogs' ? 5 : g.kind === 'bomb' ? -2 : 1;
      run.score = Math.max(0, run.score + pts);
      var text = (pts > 0 ? '+' : '−') + Math.abs(pts);
      if (g.kind === 'dogs') text += ' ' + L.pick(PRAISE);
      run.pops.push({ x: g.x, y: g.y, text: text, bad: pts < 0, life: 0.8 });
      if (g.kind === 'dogs') {
        /* the puppies are never cut: they cheer among the stars */
        run.cheers.push({ x: g.x, y: g.y, s: g.s, life: 0.9 });
        burst(g.x, g.y, ['#ffe27a', '#fff', '#ff9ec4'], 26);
        Sound.play('gold'); Sound.play('bark');
      } else if (g.kind === 'bomb') {
        burst(g.x, g.y, ['#ff5a36', '#ffb13b', '#555'], 30);
        Sound.play('boom'); Sound.play('nope');
      } else {
        var nx = -Math.sin(angle), ny = Math.cos(angle), push = cv.width * 0.3;
        [-1, 1].forEach(function (side) {
          run.bits.push({ g: g, side: side, angle: angle, x: g.x, y: g.y, vx: nx * side * push, vy: ny * side * push - cv.height * 0.15, turn: 0, life: 0.9 });
        });
        burst(g.x, g.y, [g.color, '#fff1b8'], 10);
        Sound.play('slice');
      }
    }
    function drawEffects(dt) {
      var H = cv.height;
      run.bits = run.bits.filter(function (b) {
        b.life -= dt; b.vy += H * 1.4 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.side * 3 * dt;
        if (b.life <= 0) return false;
        var s = b.g.s;
        c.save(); c.translate(b.x, b.y); c.rotate(b.turn);
        c.rotate(b.angle); c.beginPath(); c.rect(-s, b.side > 0 ? 0 : -s, s * 2, s); c.clip(); c.rotate(-b.angle);
        c.translate(-b.g.x, -b.g.y); drawItem(b.g);
        c.restore();
        return true;
      });
      run.cheers = run.cheers.filter(function (d) {
        d.life -= dt;
        if (d.life <= 0 || !dogs.naturalWidth) return d.life > 0;
        var w = d.s * (1.3 + (0.9 - d.life) * 0.3), hh = w * dogs.naturalHeight / dogs.naturalWidth;
        c.save(); c.globalAlpha = Math.min(1, d.life * 2.5);
        c.translate(d.x, d.y - Math.abs(Math.sin(d.life * 11)) * d.s * 0.3);
        c.drawImage(dogs, -w / 2, -hh / 2, w, hh); c.restore();
        return true;
      });
      run.sparks = run.sparks.filter(function (p) {
        p.life -= dt; p.vy += H * 0.6 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.life <= 0) return false;
        c.globalAlpha = Math.min(1, p.life * 2); c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha = 1;
        return true;
      });
    }

    function frame(now) {
      if (dead) return;
      var dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
      var W = cv.width, H = cv.height;
      c.clearRect(0, 0, W, H);
      if (stream && video.readyState >= 2) {
        /* mirrored, so it behaves like looking in a mirror */
        c.save(); c.translate(W, 0); c.scale(-1, 1); c.drawImage(video, 0, 0, W, H); c.restore();
        if (detector && video.currentTime !== lastTime) {
          lastTime = video.currentTime;
          try {
            var reach = Math.min(W, H) * 0.34;
            track(detector.find(video, now).map(function (lm) {
              var grip = { x: (1 - lm[9].x) * W, y: lm[9].y * H };
              var dx = grip.x - (1 - lm[0].x) * W, dy = grip.y - lm[0].y * H, len = Math.hypot(dx, dy) || 1;
              return { grip: grip, tip: { x: grip.x + dx / len * reach, y: grip.y + dy / len * reach } };
            }), now);
          } catch (e) { blades = []; }
        }
      } else if (touchMode) {
        c.fillStyle = 'rgba(15,74,48,.6)'; c.fillRect(0, 0, W, H);
      }
      if (run) {
        var left = Math.max(0, (run.end - now) / 1000);
        run.spawn -= dt;
        if (run.spawn <= 0 && left > 0.8) { run.spawn = 0.3 + Math.random() * 0.22; spawn(); }
        run.items = run.items.filter(function (g) {
          g.y += g.vy * dt; g.phase += dt * 2.5; g.x += Math.sin(g.phase) * W * 0.07 * dt;
          return g.y < H + g.s;
        });
        run.items.forEach(drawItem);
        drawEffects(dt);
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = '700 ' + Math.round(Math.min(W, H) * 0.08) + 'px Mali, sans-serif';
        c.lineWidth = 6; c.strokeStyle = '#4a0612';
        run.pops = run.pops.filter(function (p) { p.life -= dt; p.y -= H * 0.12 * dt; return p.life > 0; });
        run.pops.forEach(function (p) {
          c.fillStyle = p.bad ? '#ff8080' : '#ffe27a';
          c.strokeText(p.text, p.x, p.y); c.fillText(p.text, p.x, p.y);
        });
        hud.textContent = '⏱ ' + Math.ceil(left) + ' วิ    ⭐ ' + run.score + ' คะแนน';
      }
      if (touchMode) Object.keys(fingers).forEach(function (id) { drawTrail(fingers[id].trail, now); });
      else blades.forEach(function (b) { drawTrail(b.trail, now); drawSword(b); });
      if (run && now >= run.end) finish();
      raf = requestAnimationFrame(frame);
    }

    function finish() {
      var score = run.score, id = run.player;
      run = null; App.busy = false;
      App.sync();
      var name = id ? App.nameOf(id) : 'ผู้เล่น';
      App.state.scores.push({ ar: true, name: name, personId: id, score: score, ts: Date.now() });
      if (App.state.scores.length > 500) App.state.scores.shift();
      App.log('ดาบฟันของขวัญ AR', name, 'ได้ ' + score + ' คะแนน'); App.save();
      var list = ranking(), top = list[0] && score === list[0].score && score > 0;
      App.say(L.pick(['happy', 'lek']), top ? name + ' นำอยู่ตอนนี้!' : L.pick(PRAISE), 'excited');
      player = nextPlayer();
      drawPicker(); drawBoard();
      say([
        h('div.big-score', score),
        h('p', h('b', name + ' ได้ ' + score + ' คะแนน!')),
        h('p', top ? '👑 ขึ้นอันดับ 1' : L.pick(PRAISE)),
        h('button.btn.primary.xl', { type: 'button', onclick: countdown }, player ? 'คนต่อไป: ' + App.nameOf(player) + ' ▶' : '▶ เล่นอีกครั้ง')
      ]);
      var more = player ? 'คนต่อไป: ' + App.nameOf(player) + ' ▶' : '▶ เล่นอีกครั้ง';
      if (!player) player = id;
      if (ranking()[0] && ranking()[0].score > 0) announce({ id: id, name: name, score: score }, { text: more, run: countdown });
      else Sound.play('fanfare');
    }

    /* fallback without a camera: drag a finger quickly to slice */
    function finger(e) {
      var r = cv.getBoundingClientRect(), now = performance.now();
      var p = { x: (e.clientX - r.left) / r.width * cv.width, y: (e.clientY - r.top) / r.height * cv.height };
      return { grip: p, tip: p, t: now, trail: [] };
    }
    cv.addEventListener('pointerdown', function (e) {
      if (!touchMode) return;
      var f = fingers[e.pointerId] = finger(e);
      f.trail.push({ x: f.tip.x, y: f.tip.y, t: f.t });
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* pointer already gone */ }
      e.preventDefault();
    });
    cv.addEventListener('pointermove', function (e) {
      var old = fingers[e.pointerId];
      if (!touchMode || !old) return;
      var f = fingers[e.pointerId] = finger(e);
      f.trail = old.trail; f.trail.push({ x: f.tip.x, y: f.tip.y, t: f.t });
      swing(old, f, (f.t - old.t) / 1000);
    });
    ['pointerup', 'pointercancel'].forEach(function (type) {
      cv.addEventListener(type, function (e) { delete fingers[e.pointerId]; });
    });
    App.leavers.push(function () { dead = true; closeAll(); });

    drawPicker(); drawBoard(); intro();
    return h('section.screen', header, who, wrap, bar,
      h('p.hint', '🔒 ภาพจากกล้องไม่ถูกบันทึกหรือส่งออกไปไหน'), board);
  };
})();
