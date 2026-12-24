/* Shared helpers: saved progress, opening names, and the course "book" (positions -> moves). */
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const keyOf = fen => fen.split(' ', 3).join(' ');
const turnOf = fen => fen.split(' ')[1];
const pick = a => a[Math.floor(Math.random() * a.length)];
function weighted(items, w) {
  let t = items.reduce((s, x) => s + w(x), 0) * Math.random();
  for (const x of items) if ((t -= w(x)) <= 0) return x;
  return items[items.length - 1];
}
/* "3...Nc6" style label for the move played from `fen` */
const moveNo = fen => { const p = fen.split(' '); return p[5] + (p[1] === 'w' ? '.' : '...'); };
const label = (fen, san) => moveNo(fen) + san;

const Store = {
  k: 'fianchetto-v1',
  d: { mastery: {}, puz: {}, streak: 0, best: 0, seen: {}, pins: [], extra: {}, set: { pieces: 'cburnett', theme: 'walnut', mat: 'wood', view: '2d', elo: 1500, playOn: true, surprise: false, sound: true } },
  load() {
    try { const x = JSON.parse(localStorage.getItem(this.k)); if (x) this.d = { ...this.d, ...x, set: { ...this.d.set, ...x.set } }; } catch (e) { /* start fresh */ }
  },
  save() { try { localStorage.setItem(this.k, JSON.stringify(this.d)); } catch (e) { /* private mode: progress is not kept */ } },
  /* spaced repetition, one card per position where it is your move */
  card(id, key) { return (this.d.mastery[id] || {})[key]; },
  grade(id, key, ok) {
    const m = this.d.mastery[id] = this.d.mastery[id] || {}, c = m[key] || { s: 0, n: 0, x: 0 };
    c.n++; if (ok) c.s = Math.min(6, c.s + 1); else { c.s = 0; c.x++; }
    c.due = Date.now() + [0, .5, 2, 5, 12, 25, 45][c.s] * 864e5;
    m[key] = c; this.save();
  }
};
Store.load();
let PIECES = PIECE_SETS[Store.d.set.pieces] || PIECE_SETS.cburnett;

const Names = {
  at(fen) { const n = NODES[keyOf(fen)]; if (!n) return null; const i = n.split('|')[0]; return i === '' ? null : { i: +i, eco: NAMES[i][0], name: NAMES[i][1] }; },
  next(fen) { const n = NODES[keyOf(fen)]; if (!n) return []; const s = n.split('|')[1]; return s ? s.split(' ').map(x => { const [san, c] = x.split(':'); return { san, n: +c }; }) : []; },
  search(q) {
    const w = q.toLowerCase().replace(/['’]/g, '').split(/\s+/).filter(Boolean);
    if (!w.length) return [];
    const r = [];
    NAMES.forEach((n, i) => { const t = (n[0] + ' ' + n[1]).toLowerCase().replace(/defence/g, 'defense').replace(/['’]/g, ''); if (w.every(x => t.includes(x.replace('defence', 'defense')))) r.push(i); });
    return r.sort((a, b) => NAMES[a][1].length - NAMES[b][1].length || NAMES[a][2].length - NAMES[b][2].length).slice(0, 40);
  }
};

/* A book is a graph keyed by position, so transpositions are recognized. */
const Books = {
  cache: {},
  course(id) { return COURSES.find(c => c.id === id); },
  forget(id) { delete this.cache[id]; },
  get(id) {
    if (this.cache[id]) return this.cache[id];
    const c = this.course(id), pos = new Map(), lines = [];
    const all = c.lines.concat((Store.d.extra[id] || []).map(l => ({ ...l, w: 3, own: true, sum: 'A line you saved.' })));
    all.forEach((l, li) => {
      const g = new Chess(), keys = [], sans = [];
      for (const m of l.m) {
        const fen = g.fen(), k = keyOf(fen); keys.push(k); sans.push(m.s);
        if (!pos.has(k)) pos.set(k, { fen, moves: new Map() });
        const mv = pos.get(k).moves;
        if (!mv.has(m.s)) mv.set(m.s, { san: m.s, w: 0, lines: [], ord: mv.size });
        const e = mv.get(m.s);
        if (!g.move(m.s)) break;
        e.w += l.w; if (!e.lines.includes(li)) e.lines.push(li);
        if (m.c && !e.c) e.c = m.c;
        if (m.q && !e.q) e.q = m.q;
      }
      lines.push({ ...l, li, keys, sans, end: g.fen() });
    });
    const mine = [];
    pos.forEach((p, k) => { if (turnOf(p.fen) === c.side) mine.push(k); });
    return this.cache[id] = { id, course: c, side: c.side, pos, lines, mine };
  },
  moves(book, fen) { const p = book && book.pos.get(keyOf(fen)); return p ? [...p.moves.values()].sort((a, b) => a.ord - b.ord) : []; },
  /* how much of a course you know: two clean recalls in a row counts as known */
  stats(id) {
    const b = this.get(id); let known = 0, due = 0, tried = 0; const now = Date.now();
    for (const k of b.mine) { const c = Store.card(id, k); if (c) { tried++; if (c.s >= 2) known++; if (c.due <= now) due++; } }
    return { total: b.mine.length, known, due, tried };
  },
  lineNeed(b, l) { return l.keys.filter(k => k.split(' ')[1] === b.side && !((Store.card(b.id, k) || {}).s >= 2)).length; }
};

let audio;
function click(kind) {
  if (!Store.d.set.sound) return;
  try {
    audio = audio || new AudioContext(); const t = audio.currentTime, n = audio.createBufferSource(), len = audio.sampleRate * .05;
    const buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * .13));
    n.buffer = buf; const f = audio.createBiquadFilter(), g = audio.createGain();
    f.type = 'bandpass'; f.frequency.value = kind === 'cap' ? 1500 : kind === 'bad' ? 260 : 850; f.Q.value = 1.2; g.gain.value = kind === 'cap' ? .9 : .6;
    n.connect(f).connect(g).connect(audio.destination); n.start(t);
  } catch (e) { /* no audio available */ }
}
