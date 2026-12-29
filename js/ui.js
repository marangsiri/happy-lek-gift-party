/* Shared app object: state, storage, DOM helpers, modals, mascots, confetti. */
(function () {
  'use strict';
  var KEY = 'happylek.giftparty.v1';
  var L = window.Logic;

  var App = window.App = { busy: false, screen: 'home', views: {}, leavers: [] };

  function load() {
    try { return L.normalizeState(JSON.parse(localStorage.getItem(KEY))); }
    catch (e) { return L.freshState(); }
  }
  App.state = load();
  App.save = function () {
    try { localStorage.setItem(KEY, JSON.stringify(App.state)); }
    catch (e) { App.toast('บันทึกข้อมูลไม่ได้ (พื้นที่เต็มหรือเปิดโหมดส่วนตัว)'); }
  };
  /* pick up changes another tab made while this one was mid-show */
  App.sync = function () { if (App.stale) { App.stale = false; App.reload(); } };
  App.KEY = KEY;
  App.reload = function () { App.state = load(); };

  /* h('div.cls', {attrs}, children...) : text is always set as text, never HTML */
  var h = App.h = function (sel, attrs) {
    var parts = sel.split('.'), el = document.createElement(parts[0] || 'div');
    if (parts.length > 1) el.className = parts.slice(1).join(' ');
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs !== null && attrs !== undefined && (typeof attrs !== 'object' || attrs.nodeType || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) {
      list.forEach(function (c) {
        if (Array.isArray(c)) add(c);
        else if (c !== null && c !== undefined && c !== false) el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
      });
    })(kids);
    return el;
  };
  App.img = function (name, cls, alt) {
    return h('img', { src: 'assets/' + name + '.webp', class: cls || '', alt: alt || '', draggable: 'false' });
  };
  App.$ = function (s) { return document.querySelector(s); };
  App.nameOf = function (id) {
    var p = App.state.people.filter(function (x) { return x.id === id; })[0];
    return p ? p.name : '(ออกจากรายชื่อแล้ว)';
  };
  App.TIERS = { normal: 'รางวัลปกติ', special: 'รางวัลพิเศษ', jackpot: 'แจ็กพอต' };

  App.log = function (type, who, detail, tier) {
    App.state.history.unshift({ id: L.uid(), ts: Date.now(), type: type, who: who, detail: detail || '', tier: tier || '' });
    if (App.state.history.length > 500) App.state.history.length = 500;
  };

  var toastTimer;
  App.toast = function (msg) {
    var t = App.$('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3200);
  };

  /* ---------- modal ---------- */
  App.modal = function (opts) {
    var root = App.$('#modal');
    root.textContent = '';
    var box = h('div.modal-card', { role: 'dialog', 'aria-modal': 'true' },
      h('h3', opts.title),
      opts.body || null,
      h('div.row.end', (opts.buttons || [{ text: 'ปิด' }]).map(function (b) {
        return h('button.btn', {
          type: 'button', class: b.kind || 'ghost',
          onclick: function () {
            if (b.run && b.run() === false) return;
            if (root.firstChild === box) App.closeModal();
          }
        }, b.text);
      })));
    root.appendChild(box);
    root.hidden = false;
    var f = (opts.focusPrimary && box.querySelector('.btn.primary')) || box.querySelector('input,select,textarea,button');
    if (f) f.focus();
  };
  App.closeModal = function () { if (window.Sound) window.Sound.hush(); var r = App.$('#modal'); r.hidden = true; r.textContent = ''; };
  App.modalOpen = function () { return !App.$('#modal').hidden || !App.$('#stage').hidden; };
  App.confirm = function (title, text, okText, run) {
    App.modal({ title: title, body: h('p', text), buttons: [{ text: 'ยกเลิก' }, { text: okText, kind: 'primary', run: run }] });
  };

  /* every Happy & Lek photo, dealt like a deck so they all get seen */
  App.DOGS = ['duo_party', 'duo', 'duo_gift', 'duo_peek', 'duo_santa', 'duo_goldbox', 'p_reindeer', 'p_sled', 'p_santapeek',
    'p_scarf', 'p_bowtie', 'p_wreath', 'p_snowglobe', 'p_santapeek2', 'p_hats', 'p_sign', 'happy', 'lek'];
  App.SLEEPY = ['duo_sleep', 'p_nap', 'p_blanket'];
  var deck = [];
  App.nextDog = function () {
    if (!deck.length) deck = L.shuffle(App.DOGS);
    return deck.pop();
  };
  App.dogFor = function (p) {
    if (p.dog && App.DOGS.indexOf(p.dog) >= 0) return p.dog;
    var n = 0, id = String(p.id);
    for (var i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 9973;
    return App.DOGS[n % App.DOGS.length];
  };

  /* ---------- host mascots ---------- */
  var sayTimer;
  var WHO = { happy: 'แฮปปี้', lek: 'เล็ก' };
  App.WHO = WHO;
  App.say = function (who, text, mood) {
    var host = App.$('#host');
    var other = who === 'happy' ? 'lek' : 'happy';
    var el = host.querySelector('.h-' + who), o = host.querySelector('.h-' + other);
    var bubble = host.querySelector('.bubble');
    bubble.textContent = '';
    bubble.appendChild(h('b', WHO[who] + ': '));
    bubble.appendChild(document.createTextNode(text));
    host.classList.add('talk');
    [el, o].forEach(function (x) { x.classList.remove('excited', 'happyj', 'shock', 'run', 'talking'); });
    void el.offsetWidth;
    el.classList.add('talking', mood || 'happyj');
    if (mood === 'excited') o.classList.add('excited');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(function () { host.classList.remove('talk'); }, 4200);
  };

  /* ---------- confetti & fireworks ---------- */
  var cv, cx, bits = [], raf = 0, last = 0;
  var COLORS = ['#e01e37', '#ff7aa2', '#ffc53d', '#fff3d6', '#1f9d63', '#ffffff'];
  var calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size() {
    var d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = innerWidth * d; cv.height = innerHeight * d; cx.setTransform(d, 0, 0, d, 0, 0);
  }
  function frame(now) {
    var dt = Math.min((now - last) / 1000, 0.05); last = now;
    cx.clearRect(0, 0, innerWidth, innerHeight);
    bits = bits.filter(function (b) { b.life -= dt; return b.life > 0 && b.y < innerHeight + 30; });
    bits.forEach(function (b) {
      b.vy += b.g * dt; b.vx *= 1 - 0.8 * dt; b.vy *= 1 - 0.6 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt;
      cx.save(); cx.globalAlpha = Math.min(1, b.life); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c;
      if (b.dot) { cx.beginPath(); cx.arc(0, 0, b.s / 2.4, 0, 7); cx.fill(); }
      else cx.fillRect(-b.s / 2, -b.s / 4, b.s, b.s / 2 * Math.abs(Math.cos(b.r * 2)) + 1);
      cx.restore();
    });
    raf = bits.length ? requestAnimationFrame(frame) : 0;
    if (!raf) cx.clearRect(0, 0, innerWidth, innerHeight);
  }
  function kick() { if (!raf && bits.length) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function add(x, y, n, spread, up, g, dot, life) {
    if (calm) n = Math.ceil(n / 5);
    var color = L.pick(COLORS);
    for (var i = 0; i < n && bits.length < 900; i++) {
      var a = Math.random() * Math.PI * 2, sp = Math.random() * spread;
      bits.push({
        x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - up, g: g, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
        s: 7 + Math.random() * 9, c: dot ? color : L.pick(COLORS), dot: dot, life: life + Math.random()
      });
    }
  }
  App.FX = {
    burst: function (x, y) { add(x === undefined ? innerWidth / 2 : x, y === undefined ? innerHeight / 2 : y, 90, 600, 250, 700, false, 2); kick(); },
    cannons: function () {
      add(0, innerHeight, 110, 700, 900, 650, false, 2.6); add(innerWidth, innerHeight, 110, 700, 900, 650, false, 2.6); kick();
    },
    firework: function () {
      add(innerWidth * (0.15 + Math.random() * 0.7), innerHeight * (0.12 + Math.random() * 0.35), 70, 420, 0, 180, true, 0.9); kick();
    },
    rain: function () {
      for (var i = 0; i < 16; i++) add(Math.random() * innerWidth, -20, 8, 90, 0, 240, false, 4);
      kick();
    }
  };
  App.initFx = function () {
    cv = App.$('#fx'); cx = cv.getContext('2d'); size();
    window.addEventListener('resize', size);
  };

  /* ---------- navigation ---------- */
  App.go = function (name) {
    if (App.busy) return;
    if (!App.views[name]) name = 'home';
    App.leavers.splice(0).forEach(function (fn) { fn(); });
    App.screen = name;
    App.$('#host').classList.remove('talk');
    App.render();
    window.scrollTo(0, 0);
  };
  App.render = function () {
    App.leavers.splice(0).forEach(function (fn) { fn(); });
    var main = App.$('#main');
    main.textContent = '';
    main.appendChild(App.views[App.screen]());
    Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
      var go = b.getAttribute('data-go');
      b.classList.toggle('on', go === App.screen || (go === 'play' && /^(draw|games|prizes)$/.test(App.screen)));
    });
  };
  App.options = function (list, value, label, placeholder) {
    var out = placeholder ? [h('option', { value: '' }, placeholder)] : [];
    list.forEach(function (x) {
      out.push(h('option', { value: x.id, selected: x.id === value }, label ? label(x) : x.name));
    });
    return out;
  };
})();
