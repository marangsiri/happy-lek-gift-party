/* Home, participants, prizes, history, top bar and start-up. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;

  App.views.home = function () {
    var s = App.state;
    function big(cls, icon, title, sub, run) {
      return h('button.hero-btn.' + cls, { type: 'button', onclick: function () { Sound.play('pop'); run(); } },
        h('span.ic', icon), h('b', title), h('small', sub));
    }
    function mode(m) { return function () { App.state.settings.drawMode = m; App.save(); App.go('draw'); }; }
    var photo = App.img('duo_peek', '', 'แฮปปี้และเล็ก');
    var timer = setInterval(function () {
      photo.src = 'assets/' + App.nextDog() + '.webp';
      photo.classList.remove('swap'); void photo.offsetWidth; photo.classList.add('swap');
    }, 3500);
    App.leavers.push(function () { clearInterval(timer); });
    var album = App.DOGS.concat(App.SLEEPY).filter(function (n) { return n !== 'happy' && n !== 'lek'; });
    return h('section.screen.home',
      h('div.hero',
        App.img('balloons', 'deco d-left'), App.img('stars', 'deco d-right'),
        h('h1.logo', h('span.l1', 'Happy & Lek'), h('span.l2', 'Gift Party')),
        h('p.tag', 'จับฉลาก แลกของขวัญ ลุ้นรางวัล กับพิธีกรชิสุสุดน่ารัก'),
        h('button.hero-dogs', {
          type: 'button', 'aria-label': 'ทักทายแฮปปี้และเล็ก',
          onclick: function () {
            Sound.play('bark'); App.FX.burst(); photo.src = 'assets/' + App.nextDog() + '.webp';
            App.say(L.pick(['happy', 'lek']), L.pick(['โฮ่ง! ยินดีต้อนรับสู่ปาร์ตี้!', 'ลงทะเบียนกับพวกเราได้เลย!', 'วันนี้ใครจะโชคดีน้า', 'ลูบหัวหนูได้นะ']), 'excited');
          }
        }, photo)),
      h('div.hero-actions',
        big('b-pink.wide', '🎟️', 'ลงทะเบียนเข้างาน', 'แฮปปี้กับเล็กรอต้อนรับอยู่', function () { App.go('people'); }),
        big('b-red', '🔮', 'กาชาปองแลกของขวัญ', 'หมุนลุ้นว่าได้ของใคร', mode('exchange')),
        big('b-gold', '🏆', 'กาชาปองผู้โชคดี', 'สุ่มคนรับรางวัล', mode('lucky')),
        big('b-red', '🎁', 'กล่องลุ้นรางวัล', 'บางกล่องเท่านั้นที่มีของ', mode('boxes')),
        big('b-green', '🎮', 'มินิเกม', 'วงล้อ · ตามหาน้อง · รับของขวัญ', function () { App.openGameMenu(); App.go('games'); })),
      h('div.stats',
        h('button.stat', { type: 'button', onclick: function () { App.go('people'); } }, h('strong', s.people.length), h('span', 'ลงทะเบียนแล้ว')),
        h('button.stat', { type: 'button', onclick: function () { App.go('prizes'); } },
          h('strong', L.livePrizes(s).reduce(function (n, p) { return n + L.remaining(s, p); }, 0)), h('span', 'รางวัลคงเหลือ')),
        h('button.stat', { type: 'button', onclick: function () { App.go('history'); } }, h('strong', s.history.length), h('span', 'ประวัติ'))),
      h('div.album', { 'aria-label': 'อัลบั้มแฮปปี้กับเล็ก' },
        h('div.strip', album.concat(album).map(function (n) { return App.img(n, '', 'แฮปปี้และเล็ก'); }))));
  };

  /* ---------- participants ---------- */
  function addNames(names, keepBulk) {
    var s = App.state, have = {}, dup = 0, added = 0, over = 0;
    s.people.forEach(function (p) { have[p.name.toLowerCase()] = 1; });
    names.forEach(function (n) {
      if (s.people.length >= 300) { over++; return; }
      if (have[n.toLowerCase()]) { dup++; return; }
      have[n.toLowerCase()] = 1;
      s.people.push({ id: L.uid(), name: n, dog: App.nextDog() }); added++;
    });
    if (added) {
      var box = App.$('#bulk-names'), typed = box && keepBulk ? box.value : '';
      App.save(); App.render();
      if (typed) App.$('#bulk-names').value = typed;
    }
    if (added) { Sound.play('pop'); App.say(L.pick(['happy', 'lek']), added === 1 ? 'ยินดีต้อนรับ ' + s.people[s.people.length - 1].name + '!' : 'เพื่อนใหม่มา ' + added + ' คน!', 'excited'); }
    if (over) App.toast('เต็ม 300 คนแล้ว ไม่ได้เพิ่ม ' + over + ' ชื่อ');
    else if (dup) App.toast('ข้ามชื่อซ้ำ ' + dup + ' รายการ (ถ้าเป็นคนละคน ใส่นามสกุลหรือเลขต่อท้าย)');
    else if (!added) App.toast('ยังไม่ได้พิมพ์ชื่อ');
  }
  function editPerson(p) {
    var input = h('input', { type: 'text', maxlength: 40, value: p.name, onkeydown: function (e) { if (e.key === 'Enter' && !e.isComposing) { if (save() !== false) App.closeModal(); } } });
    function save() {
      var n = L.cleanName(input.value);
      if (!n) { App.toast('ชื่อห้ามว่าง'); return false; }
      if (App.state.people.some(function (x) { return x.id !== p.id && x.name.toLowerCase() === n.toLowerCase(); })) { App.toast('มีชื่อนี้แล้ว'); return false; }
      var cur = App.state.people.filter(function (x) { return x.id === p.id; })[0];
      if (cur) cur.name = n;
      App.save(); App.render();
    }
    App.modal({ title: 'แก้ไขชื่อ', body: input, buttons: [{ text: 'ยกเลิก' }, { text: 'บันทึก', kind: 'primary', run: save }] });
  }
  function deletePerson(p) {
    var pairs = App.state.pairs.filter(function (x) { return x.giverId === p.id || x.recipientId === p.id; });
    var warn = pairs.map(function (x) {
      return x.giverId === p.id ? App.nameOf(x.recipientId) + ' จะกลับมารอผู้ให้คนใหม่' : App.nameOf(x.giverId) + ' จะต้องจับใหม่';
    });
    App.confirm('ลบ “' + p.name + '”?', warn.length ? 'คนนี้อยู่ในคู่แลกของขวัญแล้ว: ' + warn.join(' และ ') : 'ลบออกจากรายชื่อผู้เข้าร่วม', 'ลบ', function () {
      App.state.awards.forEach(function (a) { if (a.personId === p.id) a.personName = p.name; });
      L.removePerson(App.state, p.id).forEach(function (x) {
        var g = x.giverId === p.id ? p.name : App.nameOf(x.giverId), r = x.recipientId === p.id ? p.name : App.nameOf(x.recipientId);
        App.log('ยกเลิกคู่', g, 'เดิมให้ → ' + r);
      });
      App.save(); App.render(); Sound.play('nope');
    });
  }
  var bulkOpen = false;
  function badge(p, number) {
    Sound.play('stamp'); setTimeout(function () { Sound.play('bark'); }, 350);
    App.FX.burst(innerWidth / 2, innerHeight / 3);
    App.modal({
      title: '🎟️ บัตรเข้างาน',
      body: h('div.badge-card',
        App.img(App.dogFor(p), 'badge-dog', 'แฮปปี้และเล็ก'),
        h('div.badge-no', 'หมายเลข ' + number),
        h('div.badge-name', p.name),
        h('div.stamp', 'ลงทะเบียนแล้ว ✓')),
      buttons: [{ text: 'คนต่อไป 👉', kind: 'primary', run: function () { setTimeout(function () { var i = App.$('#one-name'); if (i) i.focus(); }, 0); } }]
    });
  }
  function register() {
    var input = App.$('#one-name'), n = L.cleanName(input.value), s = App.state;
    if (App.busy || App.modalOpen()) return;
    if (!n) { Sound.play('nope'); App.say('happy', 'พิมพ์ชื่อก่อนนะคะ', 'shock'); input.focus(); return; }
    if (s.people.some(function (p) { return p.name.toLowerCase() === n.toLowerCase(); })) {
      Sound.play('nope'); App.say('lek', 'ชื่อ ' + n + ' ลงแล้วครับ ลองเติมนามสกุลหรือเลขต่อท้าย', 'shock'); input.select(); return;
    }
    if (s.people.length >= 300) { App.toast('เต็ม 300 คนแล้ว'); return; }
    var p = { id: L.uid(), name: n, dog: App.nextDog() };
    s.people.push(p); App.save(); App.render();
    App.say(L.pick(['happy', 'lek']), 'ยินดีต้อนรับ ' + n + '!', 'excited');
    badge(p, s.people.length);
  }
  App.views.people = function () {
    var s = App.state;
    var one = h('input', {
      id: 'one-name', type: 'text', maxlength: 40, placeholder: 'พิมพ์ชื่อของคุณ', 'aria-label': 'ชื่อของคุณ', autocomplete: 'off',
      /* preventDefault: otherwise the same Enter would press the badge's button */
      onkeydown: function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); register(); } }
    });
    var bulk = h('textarea', { id: 'bulk-names', rows: 4, placeholder: 'บรรทัดละ 1 ชื่อ หรือคั่นด้วย ,', 'aria-label': 'วางหลายชื่อ' });
    var organizer = h('details.card.organizer', { open: bulkOpen, ontoggle: function (e) { bulkOpen = e.target.open; } },
      h('summary', 'สำหรับผู้จัดงาน: เพิ่มหลายชื่อพร้อมกัน'),
      h('div.form', bulk, h('button.btn.green', { type: 'button', onclick: function () { addNames(L.parseNames(bulk.value)); } }, '📋 เพิ่มทั้งหมด')));
    return h('section.screen', h('h2.title', '🎟️ ลงทะเบียนเข้างาน'),
      h('div.desk-scene',
        App.img('happy', 'staff s-left', 'แฮปปี้ เจ้าหน้าที่ลงทะเบียน'),
        h('div.desk',
          h('div.desk-sign', 'จุดลงทะเบียน'),
          h('p', 'สวัสดีค่ะ/ครับ เชิญลงชื่อกับพวกเราได้เลย'),
          one,
          h('button.btn.primary.xl', { type: 'button', onclick: register }, '✍️ ลงทะเบียน')),
        App.img('lek', 'staff s-right', 'เล็ก เจ้าหน้าที่ลงทะเบียน')),
      h('div.stats', h('div.stat', h('strong', s.people.length), h('span', 'ลงทะเบียนแล้ว'))),
      s.people.length ? h('div.guests', s.people.map(function (p, i) {
        return h('div.guest',
          App.img(App.dogFor(p), '', ''),
          h('span.idx', i + 1), h('b.name', p.name),
          h('div',
            h('button.icon', { type: 'button', 'aria-label': 'แก้ไข ' + p.name, onclick: function () { editPerson(p); } }, '✏️'),
            h('button.icon', { type: 'button', 'aria-label': 'ลบ ' + p.name, onclick: function () { deletePerson(p); } }, '🗑️')));
      })) : h('div.card.center', App.img('duo_sleep', 'empty-img'), h('p', 'ยังไม่มีแขกเลย พวกเรารออยู่นะ')),
      organizer);
  };

  /* ---------- prizes ---------- */
  function readPrize(name, qty, tier, minQty) {
    var n = L.cleanName(name), q = Number(qty);
    if (!n) { App.toast('ใส่ชื่อรางวัลก่อนนะคะ'); return null; }
    if (!(q >= 1 && q <= 999 && Math.floor(q) === q)) { App.toast('จำนวนต้องเป็นเลข 1–999'); return null; }
    if (q < (minQty || 0)) { App.toast('แจกไปแล้ว ' + minQty + ' ชิ้น ตั้งจำนวนน้อยกว่านี้ไม่ได้'); return null; }
    return { name: n, qty: q, tier: App.TIERS[tier] ? tier : 'normal' };
  }
  function tierSelect(value) {
    var sel = h('select', { 'aria-label': 'ประเภทรางวัล' }, Object.keys(App.TIERS).map(function (k) { return h('option', { value: k, selected: k === value }, App.TIERS[k]); }));
    return sel;
  }
  function editPrize(p) {
    var name = h('input', { type: 'text', maxlength: 40, value: p.name }), qty = h('input', { type: 'number', min: 1, max: 999, value: p.qty }), tier = tierSelect(p.tier);
    App.modal({
      title: 'แก้ไขรางวัล', body: h('div.form', h('label', 'ชื่อรางวัล'), name, h('label', 'จำนวนทั้งหมด'), qty, h('label', 'ประเภท'), tier),
      buttons: [{ text: 'ยกเลิก' }, {
        text: 'บันทึก', kind: 'primary', run: function () {
          var v = readPrize(name.value, qty.value, tier.value, L.given(App.state, p.id));
          if (!v) return false;
          var cur = App.state.prizes.filter(function (x) { return x.id === p.id; })[0];
          if (cur) { cur.name = v.name; cur.qty = v.qty; cur.tier = v.tier; }
          App.save(); App.render();
        }
      }]
    });
  }
  App.views.prizes = function () {
    var s = App.state, live = L.livePrizes(s);
    var name = h('input', { type: 'text', maxlength: 40, placeholder: 'เช่น ตุ๊กตาชิสุ', 'aria-label': 'ชื่อรางวัล' });
    var qty = h('input', { type: 'number', min: 1, max: 999, value: 1, 'aria-label': 'จำนวน', inputmode: 'numeric' });
    var tier = tierSelect('normal');
    var winners = s.awards.filter(function (a) { return a.prizeId; }).slice().reverse();
    return h('section.screen', h('h2.title', '🏆 รางวัล'),
      h('div.cols',
        h('div.card.form',
          h('label', 'ชื่อรางวัล'), name, h('label', 'จำนวน'), qty, h('label', 'ประเภท'), tier,
          h('button.btn.primary', {
            type: 'button', onclick: function () {
              var v = readPrize(name.value, qty.value, tier.value);
              if (!v) return;
              v.id = L.uid(); App.state.prizes.push(v); App.save(); App.render(); Sound.play('pop');
              App.say('lek', 'รางวัลใหม่มาแล้ว: ' + v.name, 'excited');
              if (v.tier === 'jackpot') App.scheduleGold();
            }
          }, '➕ เพิ่มรางวัล')),
        h('div.card',
          live.length ? h('ul.list.prizes', live.map(function (p) {
            var left = L.remaining(s, p);
            return h('li', { class: left ? '' : 'out' },
              h('span.tier.t-' + p.tier, App.TIERS[p.tier]), h('span.name', p.name),
              h('span.tagx', { class: left ? 'ok' : '' }, 'เหลือ ' + left + '/' + p.qty),
              h('button.icon', { type: 'button', 'aria-label': 'แก้ไข ' + p.name, onclick: function () { editPrize(p); } }, '✏️'),
              h('button.icon', {
                type: 'button', 'aria-label': 'ลบ ' + p.name, onclick: function () {
                  App.confirm('ลบรางวัล “' + p.name + '”?', 'ประวัติผู้ที่ได้รับไปแล้วยังอยู่', 'ลบ', function () {
                    var cur = App.state.prizes.filter(function (x) { return x.id === p.id; })[0];
                    if (cur) cur.archived = true;
                    App.save(); App.render();
                  });
                }
              }, '🗑️'));
          })) : h('div.center', App.img('sack', 'empty-img'), h('p', 'ยังไม่มีรางวัล')))),
      winners.length ? h('div.card', h('h3', 'ผู้ได้รับรางวัล'), h('ul.list', winners.map(function (a) {
        var p = s.prizes.filter(function (z) { return z.id === a.prizeId; })[0] || { name: '(รางวัลที่ลบแล้ว)', tier: 'normal' };
        return h('li', h('span.tier.t-' + p.tier, App.TIERS[p.tier]), h('span.name', a.personName || App.nameOf(a.personId)), h('span', p.name));
      }))) : null);
  };

  /* ---------- history ---------- */
  function when(ts) {
    var d = new Date(ts);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return d.getDate() + '/' + (d.getMonth() + 1) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  App.views.history = function () {
    var list = App.state.history;
    return h('section.screen', h('h2.title', '📜 ประวัติผลการจับฉลาก'),
      list.length ? h('div.card',
        h('div.row.end', h('button.btn.ghost.sm', {
          type: 'button', onclick: function () {
            var text = list.map(function (r) { return [when(r.ts), r.type, r.who, r.detail].join(' | '); }).join('\n');
            function manual() {
              App.modal({ title: 'คัดลอกประวัติ', body: h('textarea', { rows: 10, value: text, readonly: true }) });
            }
            if (navigator.clipboard) navigator.clipboard.writeText(text).then(function () { App.toast('คัดลอกแล้ว'); }, manual);
            else manual();
          }
        }, '📋 คัดลอกทั้งหมด')),
        h('ul.list.history', list.map(function (r) {
          return h('li', { class: r.tier === 'jackpot' ? 'jp' : '' },
            h('span.time', when(r.ts)), h('span.tagx', r.type), h('span.name', r.who), h('span.det', r.detail));
        })))
        : h('div.card.center', App.img(App.nextDog(), 'empty-img'), h('p', 'ยังไม่มีประวัติ ไปจับฉลากกันเลย!')));
  };

  /* ---------- reset ---------- */
  function resetDialog() {
    if (App.busy) return;
    var all = h('input', { type: 'checkbox' });
    App.modal({
      title: '♻️ Reset',
      body: h('div.form', h('p', 'ล้างผลจับฉลาก ประวัติ คะแนนเกม และคืนจำนวนรางวัลทั้งหมด (เก็บรายชื่อและรางวัลไว้)'),
        h('label.check', all, ' ลบรายชื่อและรางวัลทั้งหมดด้วย'), h('p.warn-text', 'กู้คืนไม่ได้')),
      buttons: [{ text: 'ยกเลิก' }, {
        text: 'ยืนยัน Reset', kind: 'primary', run: function () {
          var old = App.state, s = L.freshState();
          s.settings = old.settings;
          if (!all.checked) {
            s.people = old.people;
            s.prizes = L.livePrizes(old);
          } else s.settings.golden = false;
          App.state = s; App.save(); App.scheduleGold(); App.$('#golden').hidden = true;
          App.render(); App.toast('เริ่มปาร์ตี้รอบใหม่แล้ว 🎉');
        }
      }]
    });
  }

  /* ---------- sound & fullscreen ---------- */
  function syncSound() {
    var s = App.state.settings;
    var m = App.$('#mute');
    m.textContent = s.sound ? '🔊' : '🔇'; m.setAttribute('aria-pressed', String(!s.sound));
    App.$('#music').classList.toggle('off', !s.music);
    App.$('#music').setAttribute('aria-pressed', String(s.music));
    App.$('#volume').value = Math.round(s.volume * 100);
    Sound.set(s);
  }
  function toggleFull() {
    var d = document, el = d.documentElement;
    var on = d.fullscreenElement || d.webkitFullscreenElement;
    if (on) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    var req = el.requestFullscreen || el.webkitRequestFullscreen;
    function fallback() { d.body.classList.toggle('bigscreen'); }
    if (!req) return fallback();
    var p = req.call(el);
    if (p && p.catch) p.catch(fallback);
  }

  function start() {
    App.initFx();
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      b.addEventListener('click', function () {
        if (App.busy) return;
        Sound.play('click');
        var to = b.getAttribute('data-go');
        if (to === 'games') App.openGameMenu();
        App.go(to);
      });
    });
    App.$('#mute').addEventListener('click', function () { App.state.settings.sound = !App.state.settings.sound; App.save(); syncSound(); });
    App.$('#music').addEventListener('click', function () {
      var s = App.state.settings; s.music = !s.music; if (s.music) s.sound = true; App.save(); syncSound();
    });
    App.$('#volume').addEventListener('input', function (e) {
      var s = App.state.settings; s.volume = e.target.value / 100; if (s.volume > 0) s.sound = true; App.save(); syncSound();
    });
    App.$('#full').addEventListener('click', toggleFull);
    App.$('#reset').addEventListener('click', resetDialog);
    App.$('#golden').addEventListener('click', App.openGold);
    Array.prototype.forEach.call(document.querySelectorAll('#host .h-dog'), function (b) {
      b.addEventListener('click', function () {
        var who = b.getAttribute('data-who');
        Sound.play('bark');
        App.say(who, L.pick(who === 'happy' ? ['โฮ่ง ๆ!', 'ขอขนมหน่อยค่ะ', 'สนุกจังเลย!'] : ['บ๊อก!', 'ผมพร้อมแล้วครับ', 'ลุ้น ๆๆ']), L.pick(['happyj', 'excited', 'run', 'shock']));
      });
    });
    /* browsers only allow audio after a user gesture */
    ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(function (ev) {
      document.addEventListener(ev, function () { Sound.unlock(); }, true);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !App.$('#modal').hidden) App.closeModal();
    });
    /* another tab changed the data: pick it up so stock is never double-spent */
    addEventListener('storage', function (e) {
      if (e.key !== App.KEY) return;
      if (App.busy) { App.stale = true; return; }
      App.reload(); syncSound(); App.render();
    });
    syncSound();
    App.render();
    App.scheduleGold();
    var pend = App.state.pending;
    if (pend && pend.name) App.reveal({ kicker: pend.kicker, name: pend.name, detail: pend.detail, tier: pend.tier, instant: true });
    else setTimeout(function () { App.say('happy', 'สวัสดีค่ะ หนูแฮปปี้ กับพี่เล็ก พร้อมเป็นพิธีกรแล้ว!', 'excited'); }, 600);
  }
  start();
})();
