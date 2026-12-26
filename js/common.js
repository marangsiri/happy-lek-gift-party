/* Shared easy-to-use pieces: activity hub, big name buttons and the prize box. */
(function () {
  'use strict';
  var App = window.App, L = window.Logic, h = App.h;

  /* big tappable names instead of a small drop-down */
  App.namePicker = function (people, selected, onPick, extra) {
    var box = h('div.names', { role: 'group', 'aria-label': 'เลือกชื่อ' });
    function chip(id, label, pic) {
      var b = h('button.name-chip', { type: 'button', class: id === selected ? 'on' : '', 'aria-pressed': String(id === selected) },
        pic, h('b', label));
      b.addEventListener('click', function () {
        if (App.busy) return;
        Array.prototype.forEach.call(box.children, function (c) { c.classList.remove('on'); c.setAttribute('aria-pressed', 'false'); });
        b.classList.add('on'); b.setAttribute('aria-pressed', 'true');
        selected = id; Sound.play('click');
        onPick(id);
      });
      box.appendChild(b);
    }
    if (extra) chip('', extra, h('span.dice', '🎲'));
    people.forEach(function (p) { chip(p.id, p.name, App.img(App.dogFor(p), '', '')); });
    return box;
  };

  App.backToPlay = function () {
    return h('button.btn.ghost.back', { type: 'button', onclick: function () { if (App.busy) return; Sound.play('click'); App.go('play'); } }, '◀ เลือกกิจกรรมอื่น');
  };

  /* prizes can be set up right where they are drawn; the name is optional */
  App.prizeName = function () {
    var n = App.state.prizes.length;
    function taken(name) { return App.state.prizes.some(function (p) { return !p.archived && p.name === name; }); }
    do { n++; } while (taken('รางวัลที่ ' + n));
    return 'รางวัลที่ ' + n;
  };
  var draft = { name: '', qty: 1, tier: 'normal' }, open = null;
  App.prizeBox = function () {
    var s = App.state, live = L.livePrizes(s);
    function save() { App.save(); App.render(); }
    function find(id) { return App.state.prizes.filter(function (x) { return x.id === id; })[0]; }
    function clampQty(v) { v = Math.floor(Number(v)) || 1; return Math.max(1, Math.min(999, v)); }
    var name = h('input', { type: 'text', maxlength: 40, value: draft.name, placeholder: 'ชื่อรางวัล (เว้นว่างได้)', 'aria-label': 'ชื่อรางวัล' });
    name.addEventListener('input', function () { draft.name = name.value; });
    var qty = h('input.qty', { type: 'number', min: 1, max: 999, value: draft.qty, inputmode: 'numeric', 'aria-label': 'จำนวนชิ้น' });
    qty.addEventListener('input', function () { draft.qty = qty.value; });
    function bump(d) { draft.qty = clampQty(clampQty(qty.value) + d); qty.value = draft.qty; Sound.play('click'); }
    var tiers = h('div.segs.sm', Object.keys(App.TIERS).map(function (k) {
      var b = h('button.seg', { type: 'button', class: draft.tier === k ? 'on' : '' }, App.TIERS[k]);
      b.addEventListener('click', function () {
        draft.tier = k;
        Array.prototype.forEach.call(b.parentNode.children, function (c) { c.classList.remove('on'); });
        b.classList.add('on'); Sound.play('click');
      });
      return b;
    }));
    function add() {
      if (App.busy) return;
      var p = { id: L.uid(), name: L.cleanName(name.value) || App.prizeName(), qty: clampQty(qty.value), tier: draft.tier };
      App.state.prizes.push(p); draft.name = ''; draft.qty = 1; open = true;
      Sound.play('pop'); App.say('lek', 'เพิ่ม ' + p.name + ' ' + p.qty + ' ชิ้นแล้วครับ', 'excited');
      save();
      if (p.tier === 'jackpot') App.scheduleGold();
    }
    function step(p, d) {
      var cur = find(p.id);
      if (App.busy || !cur) return;
      var v = cur.qty + d;
      if (v < Math.max(1, L.given(App.state, p.id)) || v > 999) { Sound.play('nope'); return; }
      cur.qty = v; Sound.play('click'); save();
    }
    var left = live.reduce(function (n, p) { return n + L.remaining(s, p); }, 0);
    var el = h('details.card.prize-box', { open: open === null ? !live.length : open, ontoggle: function (e) { open = e.target.open; } },
      h('summary', '🏆 ของรางวัล · เหลือ ' + left + ' ชิ้น (แตะเพื่อเพิ่มหรือแก้)'),
      h('p.hint-dark', 'ใส่แค่จำนวนก็ได้ ระบบจะตั้งชื่อ “รางวัลที่ 1, 2, 3” ให้เอง'),
      name,
      h('div.stepper',
        h('span', 'จำนวน'),
        h('button.round', { type: 'button', 'aria-label': 'ลดจำนวน', onclick: function () { bump(-1); } }, '−'), qty,
        h('button.round', { type: 'button', 'aria-label': 'เพิ่มจำนวน', onclick: function () { bump(1); } }, '+'),
        h('span', 'ชิ้น')),
      tiers,
      h('button.btn.green.xl', { type: 'button', onclick: add }, '➕ เพิ่มรางวัล'),
      live.length ? h('ul.list.prizes', live.map(function (p) {
        return h('li', { class: L.remaining(s, p) ? '' : 'out' },
          h('span.tier.t-' + p.tier, App.TIERS[p.tier]), h('span.name', p.name),
          h('span.tagx', 'เหลือ ' + L.remaining(s, p) + '/' + p.qty),
          h('button.round', { type: 'button', 'aria-label': 'ลดจำนวน ' + p.name, onclick: function () { step(p, -1); } }, '−'),
          h('button.round', { type: 'button', 'aria-label': 'เพิ่มจำนวน ' + p.name, onclick: function () { step(p, 1); } }, '+'),
          h('button.icon', {
            type: 'button', 'aria-label': 'ลบ ' + p.name, onclick: function () {
              if (App.busy) return;
              App.confirm('ลบ “' + p.name + '”?', 'ประวัติผู้ที่ได้รับไปแล้วยังอยู่', 'ลบ', function () {
                var cur = find(p.id);
                if (cur) cur.archived = true;
                save();
              });
            }
          }, '🗑️'));
      })) : null,
      s.awards.length ? h('button.btn.ghost.sm.dark', { type: 'button', onclick: function () { App.go('prizes'); } }, '📋 ดูรายชื่อคนที่ได้รางวัล') : null);
    return el;
  };

  /* ---------- "what shall we play?" ---------- */
  App.views.play = function () {
    var s = App.state;
    function card(icon, title, text, run) {
      return h('button.play-card', { type: 'button', onclick: function () { Sound.play('pop'); run(); } },
        h('span.ic', icon), h('span.txt', h('b', title), h('small', text)), h('span.go', '➜'));
    }
    function draw(mode) { return function () { App.state.settings.drawMode = mode; App.save(); App.go('draw'); }; }
    function game(id) { return function () { App.openGame(id); }; }
    return h('section.screen',
      h('h2.title', 'อยากเล่นอะไร?'),
      h('p.hint', s.people.length ? 'ลงทะเบียนแล้ว ' + s.people.length + ' คน · แตะเลือก 1 อย่าง' : 'ยังไม่มีคนลงทะเบียน ลงชื่อก่อนนะคะ'),
      s.people.length ? null : h('div.center', h('button.btn.primary.xl', { type: 'button', onclick: function () { App.go('people'); } }, '🎟️ ไปลงทะเบียน')),
      h('div.play-list',
        card('🔮', 'แลกของขวัญ', 'หมุนกาชาปอง ลุ้นว่าได้ของใคร', draw('exchange')),
        card('🏆', 'จับผู้โชคดี', 'หมุนกาชาปอง ใครได้รางวัล', draw('lucky')),
        card('🎡', 'วงล้อนำโชค', 'หมุนแล้วได้รางวัล หรือต้องทำภารกิจ', game('wheel')),
        card('🎁', 'เลือกกล่องลุ้นรางวัล', 'คนละ 1 กล่อง บางกล่องเท่านั้นที่มีของ', draw('boxes')),
        card('🎮', 'เกมอื่น ๆ', 'ตามหาน้อง · ดาบฟันของขวัญ AR · กล่องทอง', game('menu'))));
  };
})();
