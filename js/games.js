/* Bonus mini games: kept apart from the main draw. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;
  var game = 'menu';

  function openGame(g) { if (App.busy) return; game = g; Sound.play('pop'); App.render(); }
  function head(title, sub) {
    return h('div.game-head',
      h('button.btn.ghost.sm', { type: 'button', onclick: function () { openGame('menu'); } }, '◀ เกมทั้งหมด'),
      h('h2.title', title), sub ? h('p.hint', sub) : null);
  }
  function alive(id) { return App.state.people.some(function (p) { return p.id === id; }) ? id : ''; }
  function playerSelect(id, value, onchange, placeholder) {
    return h('select', { id: id, 'aria-label': 'ผู้เล่น', onchange: function (e) { onchange(e.target.value); } },
      App.options(App.state.people, value, null, placeholder || '— เลือกผู้เล่น —'));
  }

  /* ---------------- Find Happy & Lek ---------------- */
  var findPlayer = '';
  function findGame() {
    findPlayer = alive(findPlayer);
    App.roundLive = false;
    var round = null, grid = h('div.find-grid'), msg = h('p.hint'), size = 9;
    var timers = [];
    App.leavers.push(function () { timers.forEach(clearTimeout); App.roundLive = false; });
    function start() {
      timers.forEach(clearTimeout);
      App.roundLive = false;
      var spots = L.shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8]);
      round = { happy: spots[0], lek: spots[1], tries: 5, found: 0, over: false };
      grid.textContent = '';
      msg.textContent = 'เปิดได้ 5 กล่อง หาน้องให้ครบทั้ง 2 ตัว!';
      var styles = ['red', 'pink', 'gold', 'green', 'cream'];
      for (var i = 0; i < size; i++) grid.appendChild(cell(i, styles[i % 5]));
      App.say('happy', 'หนูกับเล็กซ่อนแล้ว หาให้เจอนะคะ', 'excited');
    }
    function cell(i, style) {
      var btn = h('button.box-btn', { type: 'button', 'aria-label': 'กล่องที่ ' + (i + 1) }, App.giftBox(style));
      btn.addEventListener('click', function () {
        if (round.over || btn.disabled || App.modalOpen()) return;
        btn.disabled = true;
        var who = i === round.happy ? 'happy' : i === round.lek ? 'lek' : null;
        round.tries--;
        App.roundLive = true;
        btn.firstChild.classList.add('open');
        if (who) {
          round.found++;
          btn.appendChild(App.img(who, 'peek', App.WHO[who]));
          Sound.play('bark'); App.FX.burst(btn.getBoundingClientRect().left + btn.offsetWidth / 2, btn.getBoundingClientRect().top);
          App.say(who, who === 'happy' ? 'เจอหนูแล้วววว!' : 'โอ๊ะ! เจอผมแล้วครับ', 'excited');
        } else {
          Sound.play('nope');
          btn.appendChild(h('span.empty-mark', L.pick(['🦴', '🎀', '🧦', '🍪', '❄️'])));
        }
        if (round.found === 2) end(true);
        else if (round.tries === 0) end(false);
        else msg.textContent = 'เหลือเปิดได้อีก ' + round.tries + ' กล่อง · เจอแล้ว ' + round.found + '/2';
      });
      return btn;
    }
    function end(win) {
      round.over = true;
      App.roundLive = false;
      var name = findPlayer ? App.nameOf(findPlayer) : 'ผู้เล่น';
      msg.textContent = win ? '🎉 ' + name + ' หาเจอครบทั้งคู่!' : round.found === 1 ? 'เกือบแล้ว! เจอ 1 ตัว 🐶 เก่งมาก' : 'ว้า หมดโอกาสแล้ว ลองใหม่นะ';
      if (win) {
        Sound.play('fanfare'); Sound.play('applause'); App.FX.cannons();
        App.log('Find Happy & Lek', name, 'ตามหาน้องเจอครบ'); App.save();
      } else {
        Array.prototype.forEach.call(grid.children, function (btn, i) {
          var who = i === round.happy ? 'happy' : i === round.lek ? 'lek' : null;
          if (who && !btn.disabled) { btn.firstChild.classList.add('open'); btn.appendChild(App.img(who, 'peek faded', App.WHO[who])); }
        });
        App.say('lek', 'พวกเราอยู่ตรงนี้ครับ ฮิฮิ', 'happyj');
      }
    }
    var el = h('section.screen', head('🔍 Find Happy & Lek'),
      h('div.card.picker', h('label', 'ผู้เล่น'), playerSelect('find-player', findPlayer, function (v) { findPlayer = v; }, 'ไม่ระบุ'),
        h('button.btn.primary', { type: 'button', onclick: function () { Sound.play('click'); start(); } }, '🔄 เริ่มใหม่')),
      msg, grid);
    timers.push(setTimeout(start, 0));
    return el;
  }

  /* ---------------- Lucky Wheel ---------------- */
  var wheelPlayer = '', wheelAngle = 0, wheelPrizes = true;
  function segments() {
    var s = App.state, list = [];
    if (wheelPrizes) L.inStock(s, ['normal', 'special']).forEach(function (p) {
      list.push({ label: p.name, prizeId: p.id, tier: p.tier });
    });
    s.settings.dares.forEach(function (d) { list.push({ label: d }); });
    return list;
  }
  function drawWheel(cv, list) {
    var c = cv.getContext('2d'), R = cv.width / 2, n = list.length, step = Math.PI * 2 / n;
    var cols = ['#d7263d', '#fff1cf', '#ff7aa2', '#1f7a4d', '#f5b82e'];
    c.clearRect(0, 0, cv.width, cv.height);
    list.forEach(function (seg, i) {
      var col = cols[i % cols.length];
      if (i === n - 1 && i % cols.length === 0) col = cols[2];
      c.beginPath(); c.moveTo(R, R); c.arc(R, R, R - 14, i * step - Math.PI / 2, (i + 1) * step - Math.PI / 2); c.closePath();
      c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#ffd86b'; c.stroke();
      c.save(); c.translate(R, R); c.rotate((i + 0.5) * step - Math.PI / 2);
      c.fillStyle = (col === '#fff1cf' || col === '#f5b82e') ? '#5a0d18' : '#fff';
      var fs = Math.max(17, Math.min(34, 300 / n));
      c.font = '600 ' + fs + 'px Mali, Kanit, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
      var t = (seg.prizeId ? '🎁 ' : '') + seg.label, chars = Array.from(t);
      while (fs > 19 && c.measureText(t).width > R * 0.7) { fs -= 1; c.font = '600 ' + fs + 'px Mali, Kanit, sans-serif'; }
      while (chars.length > 3 && c.measureText(chars.join('')).width > R * 0.7) chars.pop();
      c.fillText(chars.join('') + (chars.length < Array.from(t).length ? '…' : ''), R - 34, 0);
      c.restore();
    });
    c.beginPath(); c.arc(R, R, R - 8, 0, 7); c.lineWidth = 14; c.strokeStyle = '#f5b82e'; c.stroke();
    for (var k = 0; k < 24; k++) {
      var a = k / 24 * Math.PI * 2;
      c.beginPath(); c.arc(R + Math.cos(a) * (R - 8), R + Math.sin(a) * (R - 8), 4, 0, 7); c.fillStyle = '#fff8dc'; c.fill();
    }
  }
  function wheelGame() {
    wheelPlayer = alive(wheelPlayer);
    var list = segments();
    var cv = h('canvas.wheel', { width: 800, height: 800, 'aria-label': 'วงล้อนำโชค' });
    var spinning = false, raf = 0, landTimer = 0, btn;
    App.leavers.push(function () { cancelAnimationFrame(raf); clearTimeout(landTimer); if (spinning) { spinning = false; App.busy = false; } });
    function paint() { if (list.length) drawWheel(cv, list); cv.style.transform = 'rotate(' + wheelAngle + 'deg)'; }
    function spin() {
      if (App.busy || App.modalOpen() || spinning) return;
      list = segments(); paint();
      if (list.length < 2) { App.toast('ต้องมีอย่างน้อย 2 ช่องบนวงล้อ'); return; }
      var player = wheelPlayer = alive(wheelPlayer);
      if (!player && App.state.people.length) player = L.pick(App.state.people).id;
      if (!player && list.some(function (x) { return x.prizeId; })) {
        Sound.play('nope'); App.toast('ลงทะเบียนชื่อก่อนนะคะ'); return;
      }
      var n = list.length, idx = L.randInt(n), slice = 360 / n;
      var target = (360 - (idx + 0.2 + Math.random() * 0.6) * slice) % 360;
      var from = wheelAngle, to = from - (from % 360) + 360 * 6 + target, t0 = performance.now(), dur = 5000, lastTick = -1;
      spinning = App.busy = true; btn.disabled = true;
      Sound.play('click'); App.say('happy', 'หมุน ๆๆ จะได้อะไรน้า', 'excited');
      (function anim(now) {
        var p = Math.min(1, Math.max(0, (now - t0) / dur)), e = 1 - Math.pow(1 - p, 4);
        wheelAngle = from + (to - from) * e;
        cv.style.transform = 'rotate(' + wheelAngle + 'deg)';
        var tick = Math.floor(wheelAngle / slice);
        if (tick !== lastTick) { lastTick = tick; Sound.play('tick'); }
        if (p < 1) raf = requestAnimationFrame(anim); else land(list[idx], player);
      })(t0);
    }
    function land(seg, player) {
      App.sync();
      var name = player ? App.nameOf(player) : 'ผู้เล่น';
      if (seg.prizeId) {
        var r = L.awardPrize(App.state, seg.prizeId, player, 'wheel');
        if (r.error) { spinning = false; App.busy = false; App.toast(r.error); App.render(); return; }
      }
      wheelPlayer = '';
      App.log('Lucky Wheel', name, (seg.prizeId ? 'ได้รับ ' : 'ภารกิจ: ') + seg.label, seg.tier);
      var what = seg.prizeId ? '🎁 ได้รับ ' + seg.label : '😆 ภารกิจ: ' + seg.label;
      var info = {
        kicker: player ? 'วงล้อเลือก...' : seg.prizeId ? 'ได้รางวัล' : 'ได้ภารกิจ',
        name: player ? name : seg.label, detail: player ? what : '', tier: seg.tier || '', instant: true
      };
      /* result is saved at once; hold a beat so everyone sees where the wheel stopped */
      App.state.pending = info; App.save();
      landTimer = setTimeout(function () { spinning = false; App.commitAndReveal(info); }, 1100);
    }
    function editDares() {
      var area = h('textarea', { rows: 8, value: App.state.settings.dares.join('\n') });
      App.modal({
        title: 'แก้ไขภารกิจบนวงล้อ (บรรทัดละ 1 ข้อ)', body: area,
        buttons: [{ text: 'ยกเลิก' }, {
          text: 'บันทึก', kind: 'primary', run: function () {
            App.state.settings.dares = area.value.split('\n').map(function (x) { return x.trim().slice(0, 40); }).filter(Boolean).slice(0, 16);
            App.save(); App.render();
          }
        }]
      });
    }
    btn = h('button.btn.primary.xl', { type: 'button', onclick: spin }, '🎡 หมุนเลย!');
    var el = h('section.screen', App.backToPlay(), h('h2.title', '🎡 วงล้อนำโชค'),
      h('div.card.picker.who',
        h('h3.turn', 'ใครหมุน?'),
        h('p.hint-dark', 'ไม่เลือกก็ได้ ระบบจะสุ่มคนให้'),
        App.namePicker(App.state.people, wheelPlayer, function (v) { wheelPlayer = v; }, 'สุ่มคนให้'),
        h('label.check', h('input', { type: 'checkbox', checked: wheelPrizes, onchange: function (e) { wheelPrizes = e.target.checked; if (!App.busy) App.render(); } }), ' ใส่ของรางวัลบนวงล้อ (ยกเว้นแจ็กพอต)'),
        h('button.btn.ghost.sm.dark', { type: 'button', onclick: function () { if (!App.busy) editDares(); } }, '✏️ แก้ภารกิจ')),
      list.length >= 2 ? h('div.wheel-wrap', h('div.pointer'), cv, App.img('lek', 'wheel-dog', '')) : h('p.hint', 'เพิ่มภารกิจหรือรางวัลอย่างน้อย 2 อย่างก่อนนะ'),
      h('div.center', btn),
      App.prizeBox());
    paint();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);
    return el;
  }

  /* ---------------- Catch the Gifts ---------------- */
  var catchPlayer = '', catchDog = 'happy';
  function catchGame() {
    catchPlayer = alive(catchPlayer);
    var W = 800, H = 1000, cv = h('canvas.catch', { width: W, height: H, 'aria-label': 'สนามรับของขวัญ' });
    var c = cv.getContext('2d');
    var run = null, raf = 0, keys = {};
    var dogs = { happy: new Image(), lek: new Image() };
    dogs.happy.src = 'assets/happy.webp'; dogs.lek.src = 'assets/lek.webp';
    var overlay = h('div.catch-over'), hud = h('div.hud');

    function gift(x, y, s, kind, rot) {
      var col = { red: ['#d7263d', '#ffd86b'], pink: ['#ff7aa2', '#fff'], green: ['#1f8a57', '#ffd86b'], gold: ['#f7c23c', '#d7263d'] }[kind];
      c.save(); c.translate(x, y); c.rotate(rot);
      if (kind === 'gold') { c.shadowColor = '#fff3a0'; c.shadowBlur = 30; }
      c.fillStyle = col[0]; c.fillRect(-s / 2, -s / 3, s, s * 0.78); c.fillRect(-s * 0.57, -s / 2, s * 1.14, s * 0.24);
      c.shadowBlur = 0; c.fillStyle = col[1]; c.fillRect(-s * 0.09, -s / 2, s * 0.18, s * 0.95);
      c.beginPath(); c.ellipse(-s * 0.17, -s * 0.6, s * 0.18, s * 0.11, 0.5, 0, 7); c.ellipse(s * 0.17, -s * 0.6, s * 0.18, s * 0.11, -0.5, 0, 7); c.fill();
      c.restore();
    }
    function paint() {
      c.clearRect(0, 0, W, H);
      if (!run) return;
      run.items.forEach(function (g) { gift(g.x, g.y, g.s, g.kind, g.rot); });
      var img = dogs[catchDog];
      if (img.complete && img.naturalWidth) {
        var w = 190, hh = w * img.naturalHeight / img.naturalWidth;
        c.drawImage(img, run.x - w / 2, H - hh - 6, w, hh);
      }
      c.font = '700 46px Mali, sans-serif'; c.textAlign = 'center';
      run.pops.forEach(function (p) { c.fillStyle = 'rgba(255,240,170,' + Math.max(0, p.life * 2) + ')'; c.fillText(p.text, p.x, p.y); });
    }
    function step(now) {
      if (!run) return;
      var dt = Math.min(0.05, Math.max(0, (now - run.last) / 1000)); run.last = now;
      var left = Math.max(0, (run.end - now) / 1000);
      if (keys.ArrowLeft) run.x -= 900 * dt;
      if (keys.ArrowRight) run.x += 900 * dt;
      run.x = Math.max(95, Math.min(W - 95, run.x));
      run.spawn -= dt;
      if (run.spawn <= 0) {
        run.spawn = 0.28 + Math.random() * 0.2;
        var gold = Math.random() < 0.09;
        run.items.push({
          x: 60 + Math.random() * (W - 120), y: -50, s: gold ? 70 : 78, rot: (Math.random() - 0.5) * 0.6,
          vy: (gold ? 560 : 340 + Math.random() * 180) + (15 - left) * 14, vr: (Math.random() - 0.5) * 1.6,
          kind: gold ? 'gold' : L.pick(['red', 'pink', 'green'])
        });
      }
      run.items = run.items.filter(function (g) {
        g.y += g.vy * dt; g.rot += g.vr * dt;
        if (g.y > H - 300 && g.y < H - 70 && Math.abs(g.x - run.x) < 120) {
          var pts = g.kind === 'gold' ? 5 : 1;
          run.score += pts; run.pops.push({ x: g.x, y: g.y, text: '+' + pts, life: 0.6 });
          Sound.play(g.kind === 'gold' ? 'gold' : 'catchIt');
          return false;
        }
        return g.y < H + 60;
      });
      run.pops = run.pops.filter(function (p) { p.life -= dt; p.y -= 90 * dt; return p.life > 0; });
      hud.textContent = '⏱ ' + Math.ceil(left) + ' วิ    🎁 ' + run.score + ' คะแนน';
      paint();
      if (left <= 0) return finish();
      raf = requestAnimationFrame(step);
    }
    function start() {
      if (App.busy || App.modalOpen()) return;
      App.busy = true;
      overlay.hidden = false; overlay.textContent = '';
      var n = 3, cd = h('div.count.pulse', n);
      overlay.appendChild(cd); Sound.play('beep');
      var iv = setInterval(function () {
        n--;
        if (n > 0) { cd.textContent = n; Sound.play('beep'); return; }
        clearInterval(iv);
        overlay.hidden = true;
        var now = performance.now();
        run = { x: W / 2, items: [], pops: [], score: 0, spawn: 0, last: now, end: now + 15000, player: catchPlayer };
        Sound.play('bark');
        raf = requestAnimationFrame(step);
      }, 650);
      stopCd = function () { clearInterval(iv); };
      cv.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    var stopCd = function () {};
    function finish() {
      App.sync();
      var score = run.score;
      var name = run.player ? App.nameOf(run.player) : 'ผู้เล่น';
      run = null; App.busy = false; paint();
      App.state.scores.push({ name: name, score: score, ts: Date.now() });
      App.state.scores.sort(function (a, b) { return b.score - a.score; });
      App.state.scores.length = Math.min(App.state.scores.length, 10);
      App.log('Catch the Gifts', name, 'ได้ ' + score + ' คะแนน'); App.save();
      Sound.play('fanfare'); Sound.play('applause'); App.FX.cannons();
      App.say(catchDog, score >= 25 ? 'สุดยอดมากกก!' : 'เก่งมากเลย ลองอีกรอบไหม', 'excited');
      overlay.hidden = false; overlay.textContent = '';
      overlay.appendChild(h('div.center',
        h('div.big-score', score), h('p', name + ' ได้ ' + score + ' คะแนน!'),
        h('button.btn.primary.xl', { type: 'button', onclick: start }, 'เล่นอีกครั้ง'),
        board()));
    }
    function board() {
      if (!App.state.scores.length) return null;
      return h('ol.board', App.state.scores.slice(0, 5).map(function (s) { return h('li', h('span', s.name), h('b', s.score)); }));
    }
    function move(e) {
      if (!run) return;
      var r = cv.getBoundingClientRect();
      run.x = (e.clientX - r.left) / r.width * W;
      e.preventDefault();
    }
    cv.addEventListener('pointerdown', move);
    cv.addEventListener('pointermove', move);
    function key(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      keys[e.key] = e.type === 'keydown'; if (run) e.preventDefault();
    }
    addEventListener('keydown', key); addEventListener('keyup', key);
    App.leavers.push(function () {
      cancelAnimationFrame(raf); stopCd(); run = null; App.busy = false;
      removeEventListener('keydown', key); removeEventListener('keyup', key);
    });

    overlay.appendChild(h('div.center', h('p', 'ลากนิ้ว/เมาส์ หรือกดลูกศร ซ้าย-ขวา เพื่อรับของขวัญ'),
      h('p', 'กล่องทอง = 5 คะแนน · มีเวลา 15 วินาที'),
      h('button.btn.primary.xl', { type: 'button', onclick: start }, '▶ เริ่มเกม'), board()));
    function dogBtn(id) {
      return h('button.seg', {
        type: 'button', class: catchDog === id ? 'on' : '',
        onclick: function (e) {
          if (App.busy) return;
          catchDog = id; Sound.play('bark');
          Array.prototype.forEach.call(e.currentTarget.parentNode.children, function (b) { b.classList.remove('on'); });
          e.currentTarget.classList.add('on');
        }
      }, id === 'happy' ? '🎀 แฮปปี้' : '💙 เล็ก');
    }
    return h('section.screen', head('🧺 Catch the Gifts'),
      h('div.card.picker', h('label', 'ผู้เล่น'), playerSelect('catch-player', catchPlayer, function (v) { catchPlayer = v; }, 'ไม่ระบุ'),
        h('div.segs.sm', dogBtn('happy'), dogBtn('lek'))),
      h('div.catch-wrap', hud, cv, overlay));
  }

  /* ---------------- Golden Surprise ---------------- */
  var goldTimer = 0;
  function jackpots() { return L.inStock(App.state, ['jackpot']); }
  function hideGold() { var g = App.$('#golden'); g.hidden = true; }
  function canShow() { return jackpots().length && App.state.people.length && !App.busy && !App.modalOpen() && !App.roundLive; }
  App.scheduleGold = function (soon) {
    clearTimeout(goldTimer);
    if (!App.state.settings.golden) { hideGold(); return; }
    goldTimer = setTimeout(function () {
      if (!canShow()) { App.scheduleGold(true); return; }
      showGold();
    }, soon ? 15000 : 90000 + L.randInt(90000));
  };
  function showGold() {
    var g = App.$('#golden');
    g.hidden = false;
    Sound.play('gold'); App.say('happy', 'ว้าย! กล่องทองคำโผล่มาแล้ว!!', 'shock');
    clearTimeout(goldTimer);
    goldTimer = setTimeout(function expire() {
      if (App.busy || App.modalOpen() || App.roundLive) { goldTimer = setTimeout(expire, 8000); return; }
      hideGold(); App.scheduleGold();
    }, 20000);
  }
  App.openGold = function () {
    if (App.busy || App.modalOpen()) return;
    if (App.roundLive) { App.toast('เล่นรอบนี้ให้จบก่อนนะคะ'); return; }
    var prizes = jackpots();
    if (!prizes.length || !App.state.people.length) { hideGold(); App.toast('ยังไม่มีรางวัลแจ็กพอตหรือรายชื่อ'); return; }
    hideGold(); App.scheduleGold(); /* keeps going even if the dialog is dismissed with Esc */
    var person = '', prize = prizes[0].id;
    Sound.play('gold');
    App.modal({
      title: '✨ Golden Surprise ✨',
      body: h('div.form', App.img('duo_goldbox', 'empty-img'),
        h('label', 'ใครเป็นคนเปิดกล่องทอง?'), playerSelect('gold-player', '', function (v) { person = v; }),
        h('label', 'รางวัลแจ็กพอต'),
        h('select', { onchange: function (e) { prize = e.target.value; } }, App.options(prizes, prize, function (p) { return p.name + ' — เหลือ ' + L.remaining(App.state, p); }))),
      buttons: [
        { text: 'ไว้ก่อน', run: function () { App.scheduleGold(); } },
        {
          text: '🔓 เปิดกล่องทอง', kind: 'primary', run: function () {
            if (!person) { App.toast('เลือกชื่อก่อนนะคะ'); return false; }
            var r = L.awardPrize(App.state, prize, person, 'golden');
            if (r.error) { App.toast(r.error); return false; }
            var p = App.state.prizes.filter(function (z) { return z.id === prize; })[0];
            App.log('Golden Surprise', App.nameOf(person), p.name, 'jackpot');
            App.closeModal();
            App.commitAndReveal({ kicker: 'กล่องทองคำเป็นของ...', name: App.nameOf(person), detail: '💎 ' + p.name, tier: 'jackpot', keep: function () { return App.screen === 'people' || (App.screen === 'games' && game === 'find'); }, onClose: function () { App.scheduleGold(); } });
          }
        }
      ]
    });
  };

  function goldenCard() {
    var s = App.state, left = jackpots().reduce(function (n, p) { return n + L.remaining(s, p); }, 0);
    return h('div.card.golden-card',
      h('h3', '✨ Golden Surprise'),
      h('p', 'กล่องทองคำจะโผล่มาแบบสุ่มระหว่างงาน (ทุก 1.5–3 นาที) เพื่อแจกแจ็กพอต'),
      h('p', 'รางวัลแจ็กพอตคงเหลือ: ', h('b', left), left ? null : ' (เพิ่มได้ที่ “ของรางวัล” ในหน้าจับผู้โชคดี)'),
      h('label.switch', h('input', {
        type: 'checkbox', checked: s.settings.golden,
        onchange: function (e) { App.state.settings.golden = e.target.checked; App.save(); App.scheduleGold(); App.render(); }
      }), h('i'), h('span', s.settings.golden ? 'เปิดระบบอยู่' : 'ปิดระบบอยู่')),
      s.settings.golden ? h('button.btn.gold', {
        type: 'button', onclick: function () {
          if (!canShow()) { App.toast('ต้องมีรายชื่อและรางวัลแจ็กพอตคงเหลือ'); return; }
          showGold();
        }
      }, 'เรียกกล่องทองตอนนี้') : null);
  }

  App.openGameMenu = function () { game = 'menu'; };
  App.openGame = function (g) { if (App.busy) return; game = g; App.go('games'); };
  App.views.games = function () {
    if (game === 'find') return findGame();
    if (game === 'wheel') return wheelGame();
    if (game === 'catch') return catchGame();
    function card(id, pic, title, text) {
      return h('button.game-card', { type: 'button', onclick: function () { openGame(id); } }, App.img(pic), h('h3', title), h('p', text));
    }
    return h('section.screen', App.backToPlay(), h('h2.title', '🎮 เกมอื่น ๆ'),
      h('div.game-grid',
        card('find', 'duo_peek', 'ตามหาแฮปปี้กับเล็ก', 'เปิดกล่องปริศนาตามหาน้องหมาที่ซ่อนอยู่'),
        card('catch', 'gift_pile', 'รับของขวัญ', 'รับกล่องของขวัญให้ได้มากที่สุดใน 15 วินาที')),
      goldenCard());
  };
})();
