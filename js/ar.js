/* AR mini game: catch floating boxes with both hands in front of the camera.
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

  App.arGame = function (header) {
    if (!App.state.people.some(function (p) { return p.id === player; })) player = nextPlayer();
    var video = h('video', { playsinline: true, autoplay: true });
    video.muted = true;
    var cv = h('canvas.catch.ar', { width: 640, height: 480, 'aria-label': 'ภาพจากกล้องและกล่องของขวัญ' });
    var c = cv.getContext('2d');
    var hud = h('div.hud', '🖐️ ใช้ได้ 2 มือ · ' + SECONDS + ' วินาที');
    var overlay = h('div.catch-over');
    var bar = h('div.ar-bar');
    var wrap = h('div.catch-wrap.ar-wrap', hud, cv, overlay);
    var who = h('div.card.picker.who'), turn, board = h('div');
    var stream = null, detector = null, touchMode = false, dead = false;
    var raf = 0, last = 0, lastTime = -1, hands = [], run = null, cdTimer = 0;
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
        h('button.btn.ghost.sm.dark', {
          type: 'button', onclick: function () {
            if (App.busy) return;
            App.confirm('เริ่มแข่งรอบใหม่?', 'ล้างคะแนนเกมจับของขวัญทั้งหมด', 'เริ่มใหม่', function () {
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
        h('p', 'ยกมือจับของที่ลอยมา ภายใน ' + SECONDS + ' วินาที'),
        h('p', '🎁 กล่องของขวัญ +1'),
        h('p', '🐶 กล่องแฮปปี้กับเล็ก +5'),
        h('p', '💣 กล่องระเบิด −2'),
        h('button.btn.primary.xl', { type: 'button', onclick: openCamera }, '📷 เปิดกล้อง')
      ]);
    }
    function stopCamera() {
      if (stream) stream.getTracks().forEach(function (t) { t.stop(); });
      stream = null; video.srcObject = null; hands = [];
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
        h('p', h('b', touchMode ? 'เล่นแบบแตะหน้าจอ (ใช้หลายนิ้วได้)' : 'ถอยให้กล้องเห็นตัว แล้วยกมือโบกดู')),
        h('button.btn.primary.xl', { type: 'button', onclick: countdown }, '▶ เริ่มจับ ' + SECONDS + ' วินาที')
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
      say([h('p', h('b', 'กำลังเปิดกล้องและระบบจับมือ...')), h('p', 'ครั้งแรกอาจใช้เวลาสักครู่ กรุณากด “อนุญาต” ใช้กล้อง')]);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { useTouch('เครื่องนี้เปิดกล้องไม่ได้ เล่นแบบแตะจอแทน'); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 } }, audio: false }).then(function (s) {
        if (dead) { s.getTracks().forEach(function (t) { t.stop(); }); return null; }
        stream = s; video.srcObject = s;
        return Promise.resolve(video.play()).then(function () {
          cv.width = video.videoWidth || 640; cv.height = video.videoHeight || 480; fit();
          return App.loadHands().then(function (d) {
            if (dead || !stream) return;
            detector = d; touchMode = false; ready();
          }, function () { if (!dead) useTouch('โหลดระบบจับมือไม่ได้ (ต้องต่ออินเทอร์เน็ต) เล่นแบบแตะจอแทน'); });
        });
      }).catch(function () {
        if (!dead) { stopCamera(); intro('เปิดกล้องไม่ได้ ลองกดอนุญาตกล้องในเบราว์เซอร์ หรือ'); overlay.firstChild.appendChild(h('button.btn.ghost.dark', { type: 'button', onclick: function () { useTouch('เล่นแบบแตะจอ'); } }, '👆 เล่นแบบแตะจอ')); }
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
        run = { items: [], pops: [], score: 0, spawn: 0, end: performance.now() + SECONDS * 1000, player: player };
        Sound.play('bark');
      }, 700);
    }

    function spawn() {
      var W = cv.width, H = cv.height, size = Math.min(W, H) * 0.2, r = Math.random();
      var kind = r < 0.14 ? 'dogs' : r < 0.4 ? 'bomb' : 'gift';
      var speed = H * (0.2 + Math.random() * 0.16);
      run.items.push({
        kind: kind, s: kind === 'dogs' ? size * 1.25 : size,
        x: size + Math.random() * (W - size * 2), y: H + size / 2,
        vy: -speed, phase: Math.random() * 7, color: L.pick(['#d7263d', '#ff7aa2', '#1f8a57', '#f2b62b'])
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
    function touched(g) {
      var reach = g.s * 0.5;
      return hands.some(function (points) {
        return points.some(function (p) { return Math.abs(p.x - g.x) < reach && Math.abs(p.y - g.y) < reach; });
      });
    }
    function grab(g) {
      var pts = g.kind === 'dogs' ? 5 : g.kind === 'bomb' ? -2 : 1;
      run.score = Math.max(0, run.score + pts);
      var text = (pts > 0 ? '+' : '−') + Math.abs(pts);
      if (g.kind === 'dogs') text += ' ' + L.pick(PRAISE);
      run.pops.push({ x: g.x, y: g.y, text: text, bad: pts < 0, life: 0.8 });
      Sound.play(g.kind === 'dogs' ? 'gold' : g.kind === 'bomb' ? 'nope' : 'catchIt');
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
            hands = detector.find(video, now).map(function (lm) {
              return [4, 8, 9, 12, 16, 20].map(function (i) { return { x: (1 - lm[i].x) * W, y: lm[i].y * H }; });
            });
          } catch (e) { hands = []; }
        }
      } else if (touchMode) {
        c.fillStyle = 'rgba(15,74,48,.6)'; c.fillRect(0, 0, W, H);
      }
      if (run) {
        var left = Math.max(0, (run.end - now) / 1000);
        run.spawn -= dt;
        if (run.spawn <= 0 && left > 0.8) { run.spawn = 0.4 + Math.random() * 0.25; spawn(); }
        run.items = run.items.filter(function (g) {
          g.y += g.vy * dt; g.phase += dt * 2.5; g.x += Math.sin(g.phase) * W * 0.07 * dt;
          if (touched(g)) { grab(g); return false; }
          return g.y > -g.s;
        });
        run.items.forEach(drawItem);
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
      if (!touchMode) {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = Math.round(Math.min(W, H) * 0.11) + 'px sans-serif';
        c.fillStyle = '#fff';
        hands.forEach(function (points) { c.fillText('🖐️', points[2].x, points[2].y); });
      } else hands = []; /* a tap only counts once */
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
      App.log('จับของขวัญ AR', name, 'ได้ ' + score + ' คะแนน'); App.save();
      Sound.play('fanfare'); Sound.play('applause'); App.FX.cannons();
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
      if (!player) player = id;
    }

    /* fallback without a camera: each finger down counts as one grab */
    cv.addEventListener('pointerdown', function (e) {
      if (!touchMode || !run) return;
      var r = cv.getBoundingClientRect();
      hands.push([{ x: (e.clientX - r.left) / r.width * cv.width, y: (e.clientY - r.top) / r.height * cv.height }]);
      e.preventDefault();
    });
    App.leavers.push(function () { dead = true; closeAll(); });

    drawPicker(); drawBoard(); intro();
    return h('section.screen', header, who, wrap, bar,
      h('p.hint', '🔒 ภาพจากกล้องไม่ถูกบันทึกหรือส่งออกไปไหน'), board);
  };
})();
