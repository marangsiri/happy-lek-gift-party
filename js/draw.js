/* Draw screen: gachapon machine, ribbon reveal and hidden prize boxes. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;
  var giverSel = '', prizeSel = null, boxPlayer = '', boxCount = 0;

  var COLORS = ['red', 'pink', 'gold', 'green', 'cream'];
  App.giftBox = function (style, extra) {
    return h('span.gift.g-' + style, { class: extra || '' }, h('span.lid', h('span.knot')), h('span.base'), h('span.glow'));
  };
  function capsule(color, extra) {
    return h('span.capsule.g-' + color, { class: extra || '' }, h('span.cap-top'), h('span.cap-bottom'));
  }
  function alive(id) { return App.state.people.some(function (p) { return p.id === id; }) ? id : ''; }

  /* ---------- reveal show ---------- */
  var ASK = {
    happy: ['อยากรู้ไหมคะว่าได้อะไร?', 'หนูห่อริบบิ้นมาให้แล้วค่ะ!', 'ใจเต้นตุ้บ ๆ เลยค่ะ'],
    lek: ['ดึงริบบิ้นเลยครับ!', 'ลุ้นสุดตัวเลยครับ!', 'ผมวิ่งมาส่งแล้วครับ!']
  };
  var CHEERS = ['ยินดีด้วยยย!', 'ปังมากกก!', 'โชคดีสุด ๆ!', 'เฮงมาก ๆ เลย!', 'ว้าววว!'];

  /*
   * opts: { kicker, name, detail, tier, style, box, ask, speak, instant, keep, onClose }
   * The result is already decided and saved before this runs; this is only the show.
   */
  App.reveal = function (opts) {
    var stage = App.$('#stage');
    var timers = [], who = L.pick(['happy', 'lek']);
    var jackpot = opts.tier === 'jackpot';
    var done = false, pulled = false;
    App.busy = true;
    stage.textContent = '';
    stage.className = 'stage' + (jackpot ? ' jackpot' : '');
    stage.hidden = false;
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

    var count = h('div.count', { 'aria-live': 'polite' });
    var talk = h('div.stage-talk', App.WHO[who] + ': ' + L.pick(ASK[who]));
    var ball = capsule(jackpot ? 'gold' : (opts.style || L.pick(COLORS)), 'huge');
    var wrap = h('button.wrapped', { type: 'button', 'aria-label': 'ดึงริบบิ้นเปิดแคปซูล', onclick: pull },
      ball, h('span.rib.rib-h'), h('span.rib.rib-v'), App.img('bow', 'rib-bow', ''));
    var pullBtn = h('button.btn.gold.xl.pull', { type: 'button', onclick: pull }, '🎀 ดึงริบบิ้นเลย!');
    var show = h('div.show', talk,
      h('div.runner', App.img(who, 'runner-dog', App.WHO[who]), wrap),
      count, pullBtn, h('button.skip', { type: 'button', onclick: finish }, 'ข้าม ▸▸'));

    function pull() {
      if (pulled || done) return;
      pulled = true;
      pullBtn.hidden = true;
      talk.textContent = 'เฮ้! กำลังจะรู้แล้ววว...';
      wrap.classList.add('shaking');
      Sound.play('drum', 2.4); Sound.duck(6);
      [3, 2, 1].forEach(function (n, i) {
        at(i * 750, function () {
          count.textContent = n; count.classList.remove('pulse'); void count.offsetWidth; count.classList.add('pulse');
          Sound.play('beep');
        });
      });
      at(2300, function () { count.textContent = ''; wrap.classList.remove('shaking'); wrap.classList.add('untied'); Sound.play('swish'); });
      at(2800, function () { ball.classList.add('open'); Sound.play('lidPop'); Sound.play('open'); App.FX.burst(); });
      at(3400, finish);
    }

    function finish() {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout); timers = [];
      Sound.cut();
      var name = h('div.winner', opts.name);
      if (Array.from(opts.name).length > 16) name.classList.add('long');
      var close = h('button.btn.primary.xl', { type: 'button', disabled: true, onclick: closeStage }, 'ไปต่อเลย 🎉');
      stage.textContent = '';
      stage.classList.remove('giftbg');
      stage.appendChild(h('div.result',
        h('div.rays'),
        h('div.flash'),
        h('div.ribbon-gate.left'), h('div.ribbon-gate.right'),
        h('div.kicker', jackpot ? '★ JACKPOT ★ ' + opts.kicker : opts.kicker),
        name,
        opts.detail ? h('div.detail', opts.detail) : null,
        h('div.pose.' + L.pick(['bounce', 'wiggle', 'spin-in']), App.img(App.nextDog(), '', 'แฮปปี้และเล็กดีใจ')),
        h('div.cheer', L.pick(CHEERS)),
        close));
      Sound.play('thud'); Sound.play('fanfare'); Sound.play('cheer'); Sound.play('applause'); Sound.duck(3.5);
      at(900, function () { Sound.play('bark'); });
      L.pick([App.FX.cannons, App.FX.rain, function () { App.FX.burst(); }])();
      App.FX.cannons();
      for (var i = 0; i < (jackpot ? 12 : 6); i++) {
        at(250 + i * 420, function () { App.FX.firework(); if (Math.random() < 0.5) Sound.play('boom'); });
      }
      if (jackpot) at(2200, App.FX.rain);
      Sound.speak(opts.speak || [opts.kicker, opts.name, opts.detail].filter(Boolean).join(' '), 1100);
      /* short pause so a double-tap cannot skip past the winner */
      at(900, function () { close.disabled = false; close.focus(); });
    }

    function closeStage() {
      timers.forEach(clearTimeout);
      stage.hidden = true; stage.textContent = '';
      Sound.hush();
      App.busy = false;
      App.sync();
      App.state.pending = null; App.save();
      if (opts.onClose) opts.onClose();
      if (!(opts.keep && opts.keep())) App.render();
      App.say(L.pick(['happy', 'lek']), 'ใครเป็นคนต่อไปดีน้า?', 'happyj');
    }

    if (opts.instant) { finish(); return; }
    if (opts.box) { boxShow(); return; }
    stage.appendChild(show);
    Sound.play('bark');
    at(900, function () { pullBtn.focus(); });

    /* a 3D gift box: drops in, shakes harder and harder, bursts open, then the winner */
    function boxShow() {
      var line = h('div.gift-ask', opts.ask || 'ใครคือผู้โชคดี?');
      var host = h('div.gift-host');
      var flash = h('div.gift-flash');
      stage.classList.add('giftbg');
      stage.appendChild(h('div.gift-show', host, line, count, flash,
        h('button.skip', { type: 'button', onclick: finish }, 'ข้าม ▸▸')));
      var scene = App.giftScene(host);
      Sound.duck(9);
      at(550, function () { Sound.play('thud'); });
      at(900, function () { scene.shake(); Sound.play('suspense', 3.3); Sound.play('rattle', 3); });
      [3, 2, 1].forEach(function (n, i) {
        at(1200 + i * 950, function () {
          count.textContent = n; count.classList.remove('pulse'); void count.offsetWidth; count.classList.add('pulse');
          Sound.play('hit', n);
          flash.classList.remove('tick'); void flash.offsetWidth; flash.classList.add('tick');
        });
      });
      at(3600, function () { Sound.play('riser', 0.6); });
      at(4200, function () {
        count.textContent = ''; scene.open(); flash.classList.remove('tick'); flash.classList.add('go');
        line.textContent = '✨ และผู้โชคดีก็คือ... ✨';
        Sound.play('burst'); Sound.play('lidPop'); App.FX.cannons(); App.FX.firework();
      });
      at(5600, finish);
    }
  };

  /* Keep the result on record first, so a refresh mid-show replays the same winner. */
  function remember(info) {
    App.state.pending = { kicker: info.kicker, name: info.name, detail: info.detail, tier: info.tier, speak: info.speak };
    App.save();
  }
  App.commitAndReveal = function (info) {
    App.busy = true;
    remember(info);
    App.reveal(info);
  };

  /* ---------- gachapon machine ---------- */
  /* turn() decides and saves the result, returning the reveal info, or null if it cannot draw */
  function gachapon(turn, label) {
    var balls = [];
    for (var i = 0; i < 22; i++) {
      var row = i < 8 ? 0 : i < 15 ? 1 : i < 20 ? 2 : 3;
      var col = i - [0, 8, 15, 20][row], per = [8, 7, 5, 2][row];
      var ball = capsule(COLORS[i % COLORS.length], 'mini');
      ball.style.left = (50 + (col - (per - 1) / 2) * 11.5 - 7) + '%';
      ball.style.bottom = (2 + row * 14) + '%';
      ball.style.transform = 'rotate(' + (L.randInt(90) - 45) + 'deg)';
      ball.style.animationDelay = -(Math.random()) + 's';
      balls.push(ball);
    }
    var slot = h('div.slot');
    var machine = h('div.gacha',
      h('div.gacha-top', 'GACHAPON'),
      h('div.dome', balls),
      h('div.gacha-body',
        h('button.knob', { type: 'button', 'aria-label': 'หมุนกาชาปอง', onclick: spin }, h('span')),
        h('div.chute', slot)));
    var go = h('button.btn.primary.xl', { type: 'button', onclick: spin }, label || '🔮 หมุนกาชาปอง!');
    var timers = [], rolling = false;
    App.leavers.push(function () { timers.forEach(clearTimeout); if (rolling) { rolling = false; App.busy = false; } });
    function spin() {
      if (App.busy || App.modalOpen()) return;
      var info = turn();
      if (!info) return;
      App.busy = true; rolling = true;
      info.style = L.pick(COLORS);
      remember(info);
      go.disabled = true;
      go.textContent = 'ลุ้นนนน...';
      machine.classList.add('rolling');
      Sound.play('crank'); Sound.play('gachaRoll'); Sound.duck(3.5);
      App.say(L.pick(['happy', 'lek']), 'หมุน ๆๆ ลูกไหนจะออกมาน้า', 'excited');
      timers.push(setTimeout(function () {
        machine.classList.remove('rolling');
        slot.appendChild(capsule(info.style, 'drop'));
        timers.push(setTimeout(function () { Sound.play('gachaDrop'); }, 380));
        timers.push(setTimeout(function () {
          machine.classList.add('bump'); slot.appendChild(h('b.bang', 'ปึ้ง!'));
        }, 450));
        timers.push(setTimeout(function () { rolling = false; App.reveal(info); }, 1800));
      }, 1900));
    }
    return h('div.gacha-wrap', machine, go);
  }

  /* ---------- big gift box ---------- */
  function giftDraw(turn, label) {
    var host = h('span.gift-host');
    var pick = h('button.gift-pick', { type: 'button', 'aria-label': 'เปิดกล่องของขวัญ', onclick: open }, host);
    App.giftScene(host);
    var go = h('button.btn.primary.xl', { type: 'button', onclick: open }, label);
    function open() {
      if (App.busy || App.modalOpen()) return;
      var info = turn();
      if (!info) return;
      info.box = true; info.style = 'red';
      Sound.play('click');
      App.commitAndReveal(info);
    }
    return h('div.gacha-wrap', pick, go);
  }
  /* the host chooses how to draw: a real gift box or the gachapon machine */
  function drawer(turn, who) {
    var gift = App.state.settings.drawStyle !== 'gacha';
    function chip(id, text) {
      return h('button.seg', {
        type: 'button', class: (id === 'gacha') !== gift ? 'on' : '',
        onclick: function () { if (App.busy) return; App.state.settings.drawStyle = id; App.save(); Sound.play('click'); App.render(); }
      }, text);
    }
    var label = drawLabel(who);
    return h('div', h('div.chips.styles', chip('box', '🎁 กล่องของขวัญ'), chip('gacha', '🔮 กาชาปอง')),
      gift ? giftDraw(turn, label) : gachapon(turn, label));
  }
  function drawLabel(who) {
    if (App.state.settings.drawStyle === 'gacha') return who ? '🔮 ' + who + ' หมุนเลย!' : '🔮 หมุนกาชาปอง!';
    return who ? '🎁 ' + who + ' เปิดกล่องเลย!' : '🎁 เปิดกล่องของขวัญ!';
  }

  /* ---------- panels ---------- */
  function stat(label, value) { return h('div.stat', h('strong', value), h('span', label)); }
  function restartBtn(title, text, run) {
    return h('div.center', h('button.btn.ghost.restart', {
      type: 'button', onclick: function () {
        if (App.busy) return;
        App.confirm(title, text, 'เริ่มใหม่', function () { run(); App.save(); App.render(); Sound.play('pop'); });
      }
    }, '🔄 เริ่มเล่นใหม่'));
  }
  function needPeople(min) {
    return h('div.card.center', App.img('duo_sleep', 'empty-img'), h('p', 'ต้องมีคนลงทะเบียนอย่างน้อย ' + min + ' คนก่อนนะคะ'),
      h('button.btn.primary', { type: 'button', onclick: function () { App.go('people'); } }, '🎟️ ไปลงทะเบียน'));
  }

  function exchangePanel() {
    var s = App.state, x = L.exchangeSets(s);
    var total = s.people.length;
    var wrap = h('div');
    wrap.appendChild(h('div.stats', stat('ผู้เข้าร่วม', total), stat('จับแล้ว', s.pairs.length), stat('ยังไม่ได้จับ', x.givers.length)));
    function restart() {
      return restartBtn('เริ่มจับฉลากใหม่?', 'ล้างคู่แลกของขวัญทั้งหมด (รายชื่อยังอยู่)', function () {
        App.state.pairs = []; giverSel = ''; App.log('เริ่มใหม่', 'แลกของขวัญ', 'ล้างคู่ทั้งหมด');
      });
    }

    if (total < 2) { wrap.appendChild(needPeople(2)); return wrap; }
    if (L.isStuck(s)) {
      var lonely = App.nameOf(x.givers[0]);
      wrap.appendChild(h('div.card.center.warn', h('p', 'อุ๊ย! ตอนนี้ “' + lonely + '” เหลือแค่ชื่อตัวเองให้จับ'),
        s.pairs.length ? h('button.btn.primary', {
          type: 'button', onclick: function () {
            App.confirm('สลับให้ครบทุกคน', 'ระบบจะสุ่มสลับคู่ที่ประกาศไปแล้ว 1 คู่ เพื่อให้ ' + lonely + ' ได้จับและได้รับของขวัญ', 'สลับเลย', function () {
              var r = L.fixStuck(App.state);
              if (!r) return;
              r.added.forEach(function (p) { App.log('สลับคู่', App.nameOf(p.giverId), 'ให้ของขวัญ → ' + App.nameOf(p.recipientId)); });
              App.save(); App.render();
            });
          }
        }, '🔁 สลับให้ครบ') : null));
      wrap.appendChild(restart());
      return wrap;
    }
    if (L.isComplete(s)) {
      wrap.appendChild(h('div.card.center', App.img(App.nextDog(), 'empty-img'), h('h3', 'ครบทุกคนแล้ว! 🎉 ทุกคนได้ของขวัญครบ'),
        h('ul.pairs', s.pairs.map(function (p) {
          return h('li', h('b', App.nameOf(p.giverId)), h('span', ' 🎁 ➜ '), h('b', App.nameOf(p.recipientId)));
        }))));
      wrap.appendChild(restart());
      return wrap;
    }

    if (x.givers.indexOf(giverSel) < 0) giverSel = x.givers[0];
    var people = s.people.filter(function (p) { return x.givers.indexOf(p.id) >= 0; });
    var turn = h('h3.turn', 'ตาของ ', h('em', App.nameOf(giverSel)));
    wrap.appendChild(h('div.card.picker.who',
      turn,
      h('p.hint-dark', 'ไม่ใช่คนนี้? แตะชื่อตัวเองได้เลย'),
      App.namePicker(people, giverSel, function (id) {
        giverSel = id; turn.lastChild.textContent = App.nameOf(id);
        var b = wrap.querySelector('.gacha-wrap > .btn'); if (b) b.textContent = drawLabel(App.nameOf(id));
        App.say('lek', App.nameOf(id) + ' มาเลยครับ!', 'excited');
      })));
    wrap.appendChild(drawer(function () {
      var giver = giverSel, r = L.drawExchange(App.state, giver);
      if (r.error) { App.toast(r.error); return null; }
      var g = App.nameOf(giver), to = App.nameOf(r.pair.recipientId);
      App.log('แลกของขวัญ', g, 'ให้ของขวัญ → ' + to);
      giverSel = '';
      return { speak: g + ' จับได้ชื่อ ' + to, kicker: 'เฮ้ ' + g + '! คุณได้...', ask: g + ' จะได้มอบของขวัญให้ใคร?', name: to, detail: '🎁 เตรียมมอบของขวัญให้คนนี้ได้เลย' };
    }, App.nameOf(giverSel)));
    if (s.pairs.length) wrap.appendChild(restart());
    return wrap;
  }

  function luckyPanel() {
    var s = App.state, pool = L.luckyPool(s);
    var prizes = L.livePrizes(s);
    /* prizeSel: null = follow the first prize in stock, '' = the host chose "no prize" */
    var picked = prizes.filter(function (p) { return p.id === prizeSel; })[0];
    if (prizeSel && (!picked || L.remaining(s, picked) <= 0)) prizeSel = null;
    var first = L.inStock(s)[0];
    var sel = prizeSel !== null ? prizeSel : first ? first.id : prizes.length ? null : '';
    var wrap = h('div');
    wrap.appendChild(h('div.stats', stat('ลงทะเบียน', s.people.length), stat('มีสิทธิ์ลุ้น', pool.length),
      stat('รางวัลคงเหลือ', prizes.reduce(function (n, p) { return n + L.remaining(s, p); }, 0))));
    if (!s.people.length) { wrap.appendChild(needPeople(1)); return wrap; }
    function prizeChip(id, label, disabled) {
      return h('button.seg', {
        type: 'button', class: id === sel ? 'on' : '', disabled: disabled,
        onclick: function () { if (App.busy) return; prizeSel = id; Sound.play('click'); App.render(); }
      }, label);
    }
    wrap.appendChild(h('div.card.picker.who',
      h('h3.turn', 'รอบนี้ลุ้นอะไร?'),
      h('div.chips', prizes.map(function (p) {
        var left = L.remaining(s, p);
        return prizeChip(p.id, p.name + ' (เหลือ ' + left + ')', left <= 0);
      }), prizeChip('', 'ไม่ระบุรางวัล', false)),
      h('label.check', h('input', {
        type: 'checkbox', checked: s.settings.repeat,
        onchange: function (e) { if (App.busy) { e.target.checked = !e.target.checked; return; } App.state.settings.repeat = e.target.checked; App.save(); App.render(); }
      }), ' คนเดิมได้ซ้ำได้')));

    var prize = prizes.filter(function (p) { return p.id === sel; })[0];
    var block = !pool.length ? 'ทุกคนได้รางวัลครบแล้ว ติ๊ก “คนเดิมได้ซ้ำได้” หรือกดเริ่มเล่นใหม่'
      : sel === null ? 'รางวัลหมดแล้ว เพิ่มจำนวนที่ “ของรางวัล” ด้านล่างได้เลย' : '';
    wrap.appendChild(h('p.hint', block || '👇 กดได้เลย ใครจะเป็นผู้โชคดีน้า'));
    wrap.appendChild(drawer(function () {
      if (block) { Sound.play('nope'); App.toast(block); App.say('lek', block, 'shock'); return null; }
      var r = L.drawLucky(App.state, sel || '');
      if (r.error) { App.toast(r.error); return null; }
      App.log('Lucky Draw', r.person.name, prize ? prize.name : 'ของรางวัลทั่วไป', prize ? prize.tier : '');
      return {
        speak: 'ผู้โชคดีคือ ' + r.person.name + (prize ? ' ได้รับ ' + prize.name : ''),
        kicker: 'เฮ้! ผู้โชคดีคือ...', name: r.person.name,
        detail: prize ? '🏆 ได้รับ ' + prize.name : '🎁 รับของรางวัลได้เลย', tier: prize ? prize.tier : ''
      };
    }));
    if (s.awards.some(function (a) { return a.src === 'lucky'; })) {
      wrap.appendChild(restartBtn('เริ่ม Lucky Draw ใหม่?', 'ทุกคนกลับมาลุ้นได้อีกครั้ง และคืนจำนวนรางวัลที่แจกจาก Lucky Draw', function () {
        App.state.awards = App.state.awards.filter(function (a) { return a.src !== 'lucky'; });
        prizeSel = null; App.log('เริ่มใหม่', 'Lucky Draw', 'คืนรางวัลแล้ว');
      }));
    }
    wrap.appendChild(App.prizeBox());
    return wrap;
  }

  /* ---------- hidden prize boxes ---------- */
  function boxPanel() {
    var s = App.state, round = s.boxRound;
    var left = L.inStock(s).reduce(function (n, p) { return n + L.remaining(s, p); }, 0);
    var wrap = h('div');
    if (!s.people.length) { wrap.appendChild(needPeople(1)); return wrap; }

    if (!round) {
      var suggested = boxCount || Math.min(60, Math.max(12, s.people.length, left * 2));
      var input = h('input', { id: 'box-count', type: 'number', min: 2, max: 60, value: suggested, inputmode: 'numeric' });
      wrap.appendChild(h('div.card.center.box-setup',
        App.img('p_santapeek', 'empty-img', ''),
        h('h3', 'กล่องลุ้นรางวัล'),
        h('p', 'ซ่อนรางวัลไว้แค่บางกล่อง ไม่มีใครรู้ว่ากล่องไหนมีของ'),
        h('p', 'รางวัลคงเหลือตอนนี้ ', h('b', left), ' ชิ้น'),
        h('label', { for: 'box-count' }, 'จำนวนกล่อง'), input,
        left ? h('button.btn.primary.xl', {
          type: 'button', onclick: function () {
            boxCount = Number(input.value);
            var r = L.makeBoxRound(App.state, boxCount);
            if (r.error) { App.toast(r.error); return; }
            App.save(); App.render(); Sound.play('gold');
            App.say('happy', 'ซ่อนรางวัลเรียบร้อย! เลือกกันได้เลยค่ะ', 'excited');
          }
        }, '🎁 จัดกล่อง') : h('p', h('b', 'เพิ่มของรางวัลด้านล่างก่อนนะคะ 👇'))));
      wrap.appendChild(App.prizeBox());
      return wrap;
    }

    boxPlayer = alive(boxPlayer);
    var used = {};
    round.boxes.forEach(function (b) { if (b.personId) used[b.personId] = 1; });
    var waiting = s.people.filter(function (p) { return !used[p.id]; });
    if (used[boxPlayer] || !boxPlayer) boxPlayer = waiting.length ? waiting[0].id : '';
    var found = round.boxes.filter(function (b) { return b.personId && b.prizeId; }).length;
    var closed = round.boxes.filter(function (b) { return !b.personId; }).length;
    wrap.appendChild(h('div.stats', stat('รางวัลที่ยังลุ้นได้', L.livePrizes(s).reduce(function (n, p) {
      return n + Math.min(round.boxes.filter(function (b) { return !b.personId && b.prizeId === p.id; }).length, Math.max(0, L.remaining(s, p)));
    }, 0)), stat('เจอแล้ว', found), stat('กล่องที่ยังปิด', closed)));
    if (waiting.length) {
      var turn = h('h3.turn', 'ตาของ ', h('em', App.nameOf(boxPlayer)), ' เลือก 1 กล่อง');
      wrap.appendChild(h('div.card.picker.who', turn,
        App.namePicker(waiting, boxPlayer, function (id) { boxPlayer = id; turn.childNodes[1].textContent = App.nameOf(id); })));
    } else wrap.appendChild(h('p.hint', 'เลือกครบทุกคนแล้ว 🎉'));

    var timers = [];
    App.leavers.push(function () { timers.forEach(clearTimeout); });
    wrap.appendChild(h('div.prize-grid', round.boxes.map(function (b, i) {
      var prize = b.prizeId && s.prizes.filter(function (p) { return p.id === b.prizeId; })[0];
      if (b.personId) {
        return h('div.pbox.opened', { class: prize ? 'won' : '' },
          h('span.big', prize ? '🏆' : '💨'), h('b', prize ? prize.name : 'ว่างเปล่า'), h('small', App.nameOf(b.personId)));
      }
      var btn = h('button.box-btn.pbox', { type: 'button', 'aria-label': 'กล่องที่ ' + (i + 1) }, App.giftBox(COLORS[i % COLORS.length]), h('span.num', i + 1));
      btn.addEventListener('click', function () {
        if (App.busy || App.modalOpen()) return;
        if (!boxPlayer) { Sound.play('nope'); App.toast('เลือกชื่อคนเปิดกล่องก่อนค่ะ'); return; }
        var player = boxPlayer, name = App.nameOf(player);
        var r = L.openBox(App.state, i, player);
        if (r.error) { App.toast(r.error); return; }
        App.busy = true;
        boxPlayer = '';
        var info = r.prize ? { speak: name + ' ได้รับ ' + r.prize.name, kicker: 'เฮ้ ' + name + '! กล่องที่ ' + (i + 1) + ' มีรางวัล!', name: r.prize.name, detail: '🎉 ' + name + ' ได้รับไปเลย', tier: r.prize.tier, instant: true } : null;
        App.log('กล่องลุ้นรางวัล', name, r.prize ? 'ได้รับ ' + r.prize.name : 'กล่องที่ ' + (i + 1) + ' ว่าง', r.prize ? r.prize.tier : '');
        if (info) remember(info); else App.save();
        btn.firstChild.classList.add('shaking');
        Sound.play('drum', 1.4); Sound.duck(3);
        timers.push(setTimeout(function () {
          btn.firstChild.classList.remove('shaking'); btn.firstChild.classList.add('open'); Sound.play('open');
        }, 1500));
        timers.push(setTimeout(function () {
          if (info) { App.reveal(info); return; }
          App.busy = false; App.render(); Sound.play('nope');
          App.modal({
            title: name + ' กล่องนี้ว่างเปล่า 💨',
            body: h('div.center', App.img(L.pick(App.SLEEPY), 'empty-img', ''), h('p', 'ไม่เป็นไรนะ เล็กกับแฮปปี้ส่งกำลังใจให้')),
            buttons: [{ text: 'คนต่อไป 👉', kind: 'primary' }]
          });
        }, 2200));
      });
      return btn;
    })));
    wrap.appendChild(h('div.row.center-row',
      h('button.btn.ghost', {
        type: 'button', onclick: function () {
          if (App.busy) return;
          App.confirm('จัดกล่องใหม่?', 'ซ่อนรางวัลที่เหลือใหม่ ผลที่ได้ไปแล้วยังเก็บไว้', 'จัดใหม่', function () {
            L.endBoxRound(App.state, false); App.save(); App.render();
          });
        }
      }, '🔀 จัดกล่องใหม่'),
      h('button.btn.ghost', {
        type: 'button', onclick: function () {
          if (App.busy) return;
          App.confirm('เริ่มเล่นใหม่?', 'คืนรางวัลที่ได้จากกล่องรอบนี้ แล้วเริ่มใหม่ทั้งหมด', 'เริ่มใหม่', function () {
            L.endBoxRound(App.state, true); App.log('เริ่มใหม่', 'กล่องลุ้นรางวัล', 'คืนรางวัลแล้ว'); App.save(); App.render();
          });
        }
      }, '🔄 เริ่มเล่นใหม่')));
    return wrap;
  }

  App.views.draw = function () {
    var mode = App.state.settings.drawMode;
    return h('section.screen',
      App.backToPlay(),
      h('h2.title', mode === 'boxes' ? '🎁 เลือกกล่องลุ้นรางวัล' : mode === 'lucky' ? '🏆 จับผู้โชคดี' : '🔮 แลกของขวัญ'),
      mode === 'boxes' ? boxPanel() : mode === 'lucky' ? luckyPanel() : exchangePanel());
  };
})();
