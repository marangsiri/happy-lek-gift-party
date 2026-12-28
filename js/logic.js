/* Pure game rules: no DOM here, so it can be tested on its own. */
(function (root) {
  'use strict';

  function randInt(n) {
    var c = root.crypto;
    if (c && c.getRandomValues) {
      var a = new Uint32Array(1), limit = Math.floor(4294967296 / n) * n;
      do { c.getRandomValues(a); } while (a[0] >= limit);
      return a[0] % n;
    }
    return Math.floor(Math.random() * n);
  }
  function pick(list) { return list[randInt(list.length)]; }
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function uid() { return Date.now().toString(36) + randInt(1e9).toString(36); }

  function freshState() {
    return {
      v: 1, people: [], pairs: [], prizes: [], awards: [], history: [], scores: [], pending: null,
      boxRound: null,
      settings: {
        repeat: false, golden: false, sound: true, music: true, volume: 0.7, drawMode: 'exchange', drawStyle: 'box',
        dares: ['เต้นท่าน้องหมา 10 วินาที', 'ร้องเพลง 1 ท่อน', 'เห่าให้น่ารักที่สุด', 'ชมคนข้าง ๆ 1 อย่าง', 'โพสท่าคู่กับของขวัญ']
      }
    };
  }

  /* Accept only well-formed saved data; anything broken falls back to defaults. */
  function normalizeState(raw) {
    var s = freshState();
    if (!raw || typeof raw !== 'object') return s;
    ['people', 'pairs', 'prizes', 'awards', 'history', 'scores'].forEach(function (k) {
      if (Array.isArray(raw[k])) s[k] = raw[k].filter(function (x) { return x && typeof x === 'object'; });
    });
    s.people = s.people.filter(function (p) { return p.id && typeof p.name === 'string'; });
    if (raw.settings && typeof raw.settings === 'object') {
      Object.keys(s.settings).forEach(function (k) {
        if (typeof raw.settings[k] === typeof s.settings[k]) s.settings[k] = raw.settings[k];
      });
      if (!Array.isArray(s.settings.dares)) s.settings.dares = freshState().settings.dares;
    }
    var b = raw.boxRound;
    if (b && typeof b === 'object' && Array.isArray(b.boxes) && b.boxes.every(function (x) { return x && typeof x === 'object'; })) s.boxRound = b;
    if (raw.pending && typeof raw.pending === 'object') s.pending = raw.pending;
    return s;
  }

  function cleanName(line) {
    var t = String(line);
    if (t.normalize) t = t.normalize('NFC');
    return t.replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/^\s*(\d+\s*[.)](?!\d)\s*|[-•*]\s+)/, '')
      .replace(/\s+/g, ' ').trim().slice(0, 40);
  }
  function parseNames(text) {
    return String(text).split(/[\n,;\t]+/).map(cleanName).filter(Boolean);
  }

  /* ---------- Gift exchange ---------- */
  function exchangeSets(s) {
    var gave = {}, got = {};
    s.pairs.forEach(function (p) { gave[p.giverId] = 1; got[p.recipientId] = 1; });
    var ids = s.people.map(function (p) { return p.id; });
    return {
      givers: ids.filter(function (id) { return !gave[id]; }),
      receivers: ids.filter(function (id) { return !got[id]; })
    };
  }
  /* The only impossible case: the one person left to draw is also the one left to receive. */
  function isStuck(s) {
    var x = exchangeSets(s);
    return x.givers.length === 1 && x.receivers.length === 1 && x.givers[0] === x.receivers[0];
  }
  function isComplete(s) {
    var x = exchangeSets(s);
    return s.people.length >= 2 && !x.givers.length && !x.receivers.length;
  }
  function drawExchange(s, giverId) {
    if (s.people.length < 2) return { error: 'ต้องมีผู้เข้าร่วมอย่างน้อย 2 คน' };
    var x = exchangeSets(s), i = x.givers.indexOf(giverId);
    if (i < 0) return { error: 'คนนี้จับฉลากไปแล้ว' };
    if (isStuck(s)) return { error: 'เหลือแค่ชื่อตัวเอง กดปุ่ม “สลับให้ครบ” ก่อน' };
    var perm;
    /* sample a whole valid completion, keep only this giver's result: never dead-ends, stays fair */
    do { perm = shuffle(x.receivers); } while (x.givers.some(function (g, k) { return g === perm[k]; }));
    var pair = { giverId: giverId, recipientId: perm[i], ts: Date.now() };
    s.pairs.push(pair);
    return { pair: pair };
  }
  function fixStuck(s) {
    if (!isStuck(s) || !s.pairs.length) return null;
    var x = exchangeSets(s).givers[0];
    var k = randInt(s.pairs.length), old = s.pairs[k];
    var a = { giverId: old.giverId, recipientId: x, ts: Date.now() };
    var b = { giverId: x, recipientId: old.recipientId, ts: Date.now() };
    s.pairs.splice(k, 1, a, b);
    return { old: old, added: [a, b] };
  }
  function removePerson(s, id) {
    s.people = s.people.filter(function (p) { return p.id !== id; });
    var dropped = s.pairs.filter(function (p) { return p.giverId === id || p.recipientId === id; });
    s.pairs = s.pairs.filter(function (p) { return dropped.indexOf(p) < 0; });
    return dropped;
  }

  /* ---------- Prizes ---------- */
  function given(s, prizeId) {
    return s.awards.filter(function (a) { return a.prizeId === prizeId; }).length;
  }
  function remaining(s, prize) { return Math.max(0, prize.qty - given(s, prize.id)); }
  function livePrizes(s) { return s.prizes.filter(function (p) { return !p.archived; }); }
  function inStock(s, tiers) {
    return livePrizes(s).filter(function (p) {
      return remaining(s, p) > 0 && (!tiers || tiers.indexOf(p.tier) >= 0);
    });
  }
  /* Every prize handed out anywhere goes through here, so stock can never be exceeded. */
  function awardPrize(s, prizeId, personId, src) {
    if (!s.people.some(function (p) { return p.id === personId; })) return { error: 'ไม่พบผู้เข้าร่วมคนนี้' };
    if (prizeId) {
      var prize = livePrizes(s).filter(function (p) { return p.id === prizeId; })[0];
      if (!prize || remaining(s, prize) <= 0) return { error: 'รางวัลนี้หมดแล้ว' };
    }
    var award = { id: uid(), prizeId: prizeId || null, personId: personId, src: src, ts: Date.now() };
    s.awards.push(award);
    return { award: award };
  }
  function luckyPool(s) {
    if (s.settings.repeat) return s.people.slice();
    var won = {};
    s.awards.forEach(function (a) { if (a.src === 'lucky') won[a.personId] = 1; });
    return s.people.filter(function (p) { return !won[p.id]; });
  }
  function drawLucky(s, prizeId) {
    var pool = luckyPool(s);
    if (!s.people.length) return { error: 'ยังไม่มีรายชื่อผู้เข้าร่วม' };
    if (!pool.length) return { error: 'ทุกคนได้รางวัลครบแล้ว (เปิด “รับซ้ำได้” หากต้องการจับต่อ)' };
    var person = pick(pool);
    var r = awardPrize(s, prizeId, person.id, 'lucky');
    if (r.error) return r;
    return { person: person, award: r.award };
  }

  /* ---------- hidden prize boxes: only some boxes hold a prize ---------- */
  function makeBoxRound(s, count) {
    var ids = [];
    inStock(s).forEach(function (p) { for (var i = remaining(s, p); i > 0; i--) ids.push(p.id); });
    if (!ids.length) return { error: 'ยังไม่มีรางวัลคงเหลือ เพิ่มที่หน้า “รางวัล” ก่อนนะคะ' };
    count = Math.max(2, Math.min(60, Math.floor(count) || 12));
    ids = shuffle(ids).slice(0, count);
    var hidden = ids.length;
    while (ids.length < count) ids.push(null);
    s.boxRound = { id: uid(), hidden: hidden, boxes: shuffle(ids).map(function (p) { return { prizeId: p, personId: null }; }) };
    return { round: s.boxRound };
  }
  function openBox(s, index, personId) {
    var r = s.boxRound, box = r && r.boxes[index];
    if (!box) return { error: 'ยังไม่ได้จัดกล่อง' };
    if (box.personId) return { error: 'กล่องนี้ถูกเปิดแล้ว' };
    if (!s.people.some(function (p) { return p.id === personId; })) return { error: 'เลือกชื่อคนเปิดกล่องก่อนนะคะ' };
    if (r.boxes.some(function (b) { return b.personId === personId; })) return { error: 'คนนี้เลือกกล่องไปแล้ว (คนละ 1 กล่อง)' };
    var prize = null;
    if (box.prizeId) {
      var a = awardPrize(s, box.prizeId, personId, 'box');
      if (a.error) box.prizeId = null;
      else {
        a.award.round = r.id;
        prize = s.prizes.filter(function (p) { return p.id === box.prizeId; })[0];
      }
    }
    box.personId = personId;
    return { prize: prize };
  }
  function endBoxRound(s, giveBack) {
    var r = s.boxRound;
    if (r && giveBack) s.awards = s.awards.filter(function (a) { return a.round !== r.id; });
    s.boxRound = null;
  }

  root.Logic = {
    makeBoxRound: makeBoxRound, openBox: openBox, endBoxRound: endBoxRound,
    randInt: randInt, pick: pick, shuffle: shuffle, uid: uid,
    freshState: freshState, normalizeState: normalizeState, cleanName: cleanName, parseNames: parseNames,
    exchangeSets: exchangeSets, isStuck: isStuck, isComplete: isComplete, drawExchange: drawExchange,
    fixStuck: fixStuck, removePerson: removePerson,
    given: given, remaining: remaining, livePrizes: livePrizes, inStock: inStock,
    awardPrize: awardPrize, luckyPool: luckyPool, drawLucky: drawLucky
  };
})(typeof window !== 'undefined' ? window : this);
