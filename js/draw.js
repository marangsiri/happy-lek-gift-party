/* Main draw screen and the full-screen reveal show. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;
  var giverSel = '', prizeSel = null;

  var BOX_STYLES = ['red', 'pink', 'gold', 'green', 'cream', 'red'];
  App.giftBox = function (style, extra) {
    return h('span.gift.g-' + style, { class: extra || '' }, h('span.lid', h('span.knot')), h('span.base'), h('span.glow'));
  };

  /* ---------- reveal show ---------- */
  var ENTRANCES = ['from-left', 'from-right', 'drop', 'pop'];
  var COUNT_LINES = {
    happy: ['ใครน้าาา ใครจะเป็นผู้โชคดี', 'หนูคาบของขวัญมาแล้วค่ะ!', 'ใจเต้นตุ้บ ๆ เลยค่ะ', 'อย่ากะพริบตานะคะ'],
    lek: ['ลุ้นสุดตัวเลยครับ!', 'กล่องนี้หนักมาก มีอะไรน้า', 'ผมวิ่งมาส่งแล้วครับ!', 'กลั้นหายใจไว้ครับ']
  };
  var CHEERS = ['ยินดีด้วยยย!', 'ปังมากกก!', 'โชคดีสุด ๆ!', 'เฮงมาก ๆ เลย!', 'ว้าววว!'];
  var END_POSE = ['duo_party', 'duo_gift', 'duo_santa', 'duo_peek', 'duo_goldbox'];

  /*
   * opts: { kicker, name, detail, tier, onClose }
   * The result is already decided and saved before this runs; this is only the show.
   */
  App.reveal = function (opts) {
    var stage = App.$('#stage');
    var timers = [], who = L.pick(['happy', 'lek']), entrance = L.pick(ENTRANCES);
    var jackpot = opts.tier === 'jackpot';
    var fast = !!opts.instant;
    App.busy = true;
    stage.textContent = '';
    stage.className = 'stage' + (jackpot ? ' jackpot' : '');
    stage.hidden = false;
    function at(ms, fn) { timers.push(setTimeout(fn, ms)); }

    var count = h('div.count', { 'aria-live': 'polite' });
    var talk = h('div.stage-talk', App.WHO[who] + ': ' + L.pick(COUNT_LINES[who]));
    var box = App.giftBox(jackpot ? 'gold' : (opts.style || L.pick(BOX_STYLES)), 'big');
    var runner = h('div.runner.' + entrance, App.img(who, 'runner-dog', App.WHO[who]), box);
    var show = h('div.show', talk, runner, count, h('button.skip', { type: 'button', onclick: finish }, 'ข้าม ▸▸'));
    stage.appendChild(show);

    var done = false;
    function finish() {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout); timers = [];
      var name = h('div.winner', opts.name);
      var len = Array.from(opts.name).length;
      if (len > 16) name.classList.add('long');
      var close = h('button.btn.primary.xl', { type: 'button', disabled: true, onclick: closeStage }, 'ไปต่อเลย 🎉');
      stage.textContent = '';
      stage.appendChild(h('div.result',
        h('div.rays'),
        h('div.kicker', jackpot ? '★ JACKPOT ★ ' + opts.kicker : opts.kicker),
        name,
        opts.detail ? h('div.detail', opts.detail) : null,
        h('div.pose.' + L.pick(['bounce', 'wiggle', 'spin-in']), App.img(L.pick(END_POSE), '', 'แฮปปี้และเล็กดีใจ')),
        h('div.cheer', L.pick(CHEERS)),
        close));
      Sound.play('open'); Sound.play('fanfare'); Sound.play('applause'); Sound.duck(3.5);
      timers.push(setTimeout(function () { Sound.play('bark'); }, 900));
      var styles = [App.FX.cannons, App.FX.rain, function () { App.FX.burst(); }];
      L.pick(styles)();
      for (var i = 0; i < (jackpot ? 12 : 6); i++) {
        at(250 + i * 420, function () { App.FX.firework(); if (Math.random() < 0.5) Sound.play('boom'); });
      }
      if (jackpot) { at(900, App.FX.cannons); at(2200, App.FX.rain); }
      /* short pause so a double-tap cannot skip past the winner */
      at(900, function () { close.disabled = false; close.focus(); });
    }
    function closeStage() {
      timers.forEach(clearTimeout);
      stage.hidden = true; stage.textContent = '';
      App.busy = false;
      App.sync();
      App.state.pending = null; App.save();
      if (opts.onClose) opts.onClose();
      if (!(opts.keep && opts.keep())) App.render();
      App.say(L.pick(['happy', 'lek']), 'ใครเป็นคนต่อไปดีน้า?', 'happyj');
    }

    if (fast) { finish(); return; }
    Sound.play('bark'); Sound.duck(6);
    at(1300, function () { box.classList.add('shaking'); Sound.play('drum', 3); talk.textContent = 'กล่องกำลังจะเปิดแล้ว...'; });
    [3, 2, 1].forEach(function (n, i) {
      at(1700 + i * 800, function () {
        count.textContent = n; count.classList.remove('pulse'); void count.offsetWidth; count.classList.add('pulse');
        Sound.play('beep');
      });
    });
    at(4200, function () { count.textContent = ''; box.classList.remove('shaking'); box.classList.add('open'); Sound.play('open'); });
    at(4700, finish);
  };

  /* Keep the result on record first, so a refresh mid-show replays the same winner. */
  App.commitAndReveal = function (info) {
    App.busy = true;
    App.state.pending = { kicker: info.kicker, name: info.name, detail: info.detail, tier: info.tier };
    App.save();
    App.reveal(info);
  };

  /* ---------- draw screen ---------- */
  function stat(label, value) { return h('div.stat', h('strong', value), h('span', label)); }

  function boxWall(onPick) {
    var styles = L.shuffle(['red', 'pink', 'gold', 'green', 'cream', 'red', 'gold', 'pink']);
    return h('div.wall', styles.map(function (s, i) {
      return h('button.box-btn', {
        type: 'button', 'aria-label': 'กล่องของขวัญใบที่ ' + (i + 1),
        onclick: function () {
          if (App.busy || App.modalOpen()) return;
          Sound.play('pop');
          onPick(s);
        }
      }, App.giftBox(s), h('span.num', i + 1));
    }));
  }

  function exchangePanel() {
    var s = App.state, x = L.exchangeSets(s);
    var done = s.pairs.length, total = s.people.length;
    var wrap = h('div');
    wrap.appendChild(h('div.stats', stat('ผู้เข้าร่วม', total), stat('จับแล้ว', done), stat('ยังไม่ได้จับ', x.givers.length)));

    if (total < 2) {
      wrap.appendChild(h('div.card.center', App.img('duo_sleep', 'empty-img'), h('p', 'ต้องมีรายชื่ออย่างน้อย 2 คนก่อนนะคะ'),
        h('button.btn.primary', { type: 'button', onclick: function () { App.go('people'); } }, '➕ เพิ่มรายชื่อ')));
      return wrap;
    }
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
      return wrap;
    }
    if (L.isComplete(s)) {
      wrap.appendChild(h('div.card.center', App.img('duo_party', 'empty-img'), h('h3', 'ครบทุกคนแล้ว! 🎉 ทุกคนได้ของขวัญครบ'),
        h('ul.pairs', s.pairs.map(function (p) {
          return h('li', h('b', App.nameOf(p.giverId)), h('span', ' 🎁 ➜ '), h('b', App.nameOf(p.recipientId)));
        }))));
      return wrap;
    }

    if (x.givers.indexOf(giverSel) < 0) giverSel = '';
    var wall = h('div.wall-wrap');
    var hint = h('p.hint');
    function refresh() {
      wall.textContent = '';
      wall.classList.toggle('locked', !giverSel);
      hint.textContent = giverSel ? '👉 ' + App.nameOf(giverSel) + ' เลือกกล่องของขวัญได้เลย!' : 'เลือกชื่อคนจับก่อน แล้วค่อยเลือกกล่องนะคะ';
      wall.appendChild(boxWall(function (style) {
        if (!giverSel) { Sound.play('nope'); App.toast('เลือกชื่อผู้จับฉลากก่อนค่ะ'); App.say('happy', 'บอกหนูก่อนว่าใครจะจับคะ', 'shock'); return; }
        var giver = giverSel, r = L.drawExchange(App.state, giver);
        if (r.error) { App.toast(r.error); return; }
        var g = App.nameOf(giver), to = App.nameOf(r.pair.recipientId);
        App.log('แลกของขวัญ', g, 'ให้ของขวัญ → ' + to);
        giverSel = '';
        App.commitAndReveal({ style: style, kicker: g + ' จับได้...', name: to, detail: '🎁 เตรียมมอบของขวัญให้คนนี้ได้เลย' });
      }));
    }
    var people = s.people.filter(function (p) { return x.givers.indexOf(p.id) >= 0; });
    wrap.appendChild(h('div.card.picker',
      h('label', { for: 'giver' }, '🙋 ใครเป็นคนจับ?'),
      h('select', { id: 'giver', onchange: function (e) { giverSel = e.target.value; Sound.play('click'); refresh(); if (giverSel) App.say('lek', App.nameOf(giverSel) + ' มาเลยครับ!', 'excited'); } },
        App.options(people, giverSel, null, '— เลือกชื่อ —'))));
    wrap.appendChild(hint);
    wrap.appendChild(wall);
    refresh();
    return wrap;
  }

  function luckyPanel() {
    var s = App.state, pool = L.luckyPool(s);
    var prizes = L.livePrizes(s);
    if (prizeSel === null || (prizeSel && !prizes.some(function (p) { return p.id === prizeSel; }))) {
      var first = L.inStock(s)[0];
      prizeSel = first ? first.id : null;
    }
    var wrap = h('div');
    wrap.appendChild(h('div.stats', stat('ผู้เข้าร่วม', s.people.length), stat('มีสิทธิ์ลุ้น', pool.length),
      stat('รางวัลคงเหลือ', prizes.reduce(function (n, p) { return n + L.remaining(s, p); }, 0))));
    wrap.appendChild(h('div.card.picker',
      h('label', { for: 'prize' }, '🏆 รางวัลรอบนี้'),
      h('select', {
        id: 'prize', onchange: function (e) { prizeSel = e.target.value; App.render(); }
      },
        h('option', { value: '' }, 'ของรางวัลทั่วไป (ไม่ตัดสต็อก)'),
        prizes.map(function (p) {
          var left = L.remaining(s, p);
          return h('option', { value: p.id, selected: p.id === prizeSel, disabled: left <= 0 },
            (p.tier === 'jackpot' ? '💎 ' : p.tier === 'special' ? '⭐ ' : '🎁 ') + p.name + ' — เหลือ ' + left);
        })),
      h('label.check', h('input', {
        type: 'checkbox', checked: s.settings.repeat,
        onchange: function (e) { App.state.settings.repeat = e.target.checked; App.save(); App.render(); }
      }), ' ให้คนเดิมรับรางวัลซ้ำได้ (นับเฉพาะ Lucky Draw)')));

    var prize = prizes.filter(function (p) { return p.id === prizeSel; })[0];
    var block = !s.people.length ? 'เพิ่มรายชื่อผู้เข้าร่วมก่อนนะคะ'
      : !pool.length ? 'ทุกคนได้รางวัลครบแล้ว เปิด “รับซ้ำได้” หากต้องการจับต่อ'
        : prize && L.remaining(s, prize) <= 0 ? 'รางวัล “' + prize.name + '” หมดแล้ว เลือกรางวัลอื่นนะคะ' : '';
    wrap.appendChild(h('p.hint', block || '👉 เลือกกล่องของขวัญเพื่อเปิดหาผู้โชคดี!'));
    if (!s.people.length) wrap.appendChild(h('div.center', h('button.btn.primary', { type: 'button', onclick: function () { App.go('people'); } }, '➕ เพิ่มรายชื่อ')));
    var wall = h('div.wall-wrap', boxWall(function (style) {
      if (block) { Sound.play('nope'); App.toast(block); App.say('lek', block, 'shock'); return; }
      var r = L.drawLucky(App.state, prizeSel || '');
      if (r.error) { App.toast(r.error); return; }
      var p = prizes.filter(function (z) { return z.id === prizeSel; })[0];
      App.log('Lucky Draw', r.person.name, p ? p.name : 'ของรางวัลทั่วไป', p ? p.tier : '');
      App.commitAndReveal({
        style: style, kicker: 'ผู้โชคดีคือ...', name: r.person.name,
        detail: p ? '🏆 ได้รับ ' + p.name : '🎁 รับของรางวัลได้เลย', tier: p ? p.tier : ''
      });
    }));
    if (block) wall.classList.add('locked');
    wrap.appendChild(wall);
    return wrap;
  }

  App.views.draw = function () {
    var mode = App.state.settings.drawMode;
    function tab(id, text) {
      return h('button.seg', {
        type: 'button', class: mode === id ? 'on' : '', 'aria-pressed': String(mode === id),
        onclick: function () { if (App.busy) return; App.state.settings.drawMode = id; App.save(); Sound.play('click'); App.render(); }
      }, text);
    }
    return h('section.screen',
      h('h2.title', '🎁 จับฉลาก'),
      h('div.segs', tab('exchange', 'แลกของขวัญ'), tab('lucky', 'Lucky Draw')),
      mode === 'lucky' ? luckyPanel() : exchangePanel());
  };
})();
