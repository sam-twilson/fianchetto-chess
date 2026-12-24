/* Puzzles: key ideas taken from the courses, and tactics from real games in the same openings. */
'use strict';
const Puzzles = {
  id: 'kid', kind: 'all', lvl: 'all', cur: null, run: 0,
  enter(a) { Engine.init().catch(() => {}); if (a && a !== this.id && (a === 'any' || Books.course(a))) { this.id = a; this.cur = null; } if (this.cur) this.show(); else this.nextOne(); },
  leave() { this.run++; Engine.cancel('paths'); peek.id = (peek.id || 0) + 1; if (this.cur && this.cur.busy) this.cur = null; },
  toolbar() { const c = this.cur; App.tools([['flip', 'Flip'], ['hint', 'Hint', undefined, !c || c.done], ['solve', 'Show solution', undefined, !c || c.done]]); },
  pool() {
    const ids = this.id === 'any' ? COURSES.map(c => c.id) : [this.id], out = [];
    if (this.kind !== 'tac') ids.forEach(id => { const b = Books.get(id); b.pos.forEach((p, k) => p.moves.forEach(m => { if (m.q) out.push({ key: 'i:' + id + ':' + k, id, idea: m, fen: p.fen, line: b.lines[m.lines[0]] }); })); });
    if (this.kind !== 'idea') PUZZLES.forEach(p => { if (ids.includes(p[1]) && (this.lvl === 'all' || (this.lvl === 'e' ? p[4] < 1200 : this.lvl === 'm' ? p[4] >= 1200 && p[4] < 1600 : p[4] >= 1600))) out.push({ key: p[0], id: p[1], fen: p[2], uci: p[3].split(' '), rating: p[4], themes: p[5].split(' ') }); });
    return out;
  },
  nextOne() {
    const all = this.pool(), D = Store.d.puz, fresh = all.filter(p => D[p.key] === undefined), failed = all.filter(p => D[p.key] === 0); this.all = all.length; this.solved = all.filter(p => D[p.key] === 1).length;
    let from = fresh; if (failed.length && (!fresh.length || Math.random() < .2)) from = failed; if (!from.length) from = all;
    const ideas = from.filter(p => p.idea), tac = from.filter(p => !p.idea); if (this.kind === 'all' && ideas.length && tac.length) from = Math.random() < .4 ? ideas : tac;
    const last = this.cur && this.cur.p.key; if (from.length > 1) from = from.filter(p => p.key !== last); this.set(pick(from));
  },
  set(p) {
    const run = ++this.run; App.banner(null); App.bar(null); const c = this.cur = { p, i: 0, fen: p.fen, last: null, miss: false, done: false, h: 0, log: [] }; this.fb = null; this.paths = null;
    if (p.idea) { c.side = turnOf(p.fen); const l = p.line, i = l.keys.indexOf(keyOf(p.fen)); if (i > 0) { const m = goMove(new Line(l.sans.slice(0, i - 1)).fen, l.sans[i - 1]); if (m) c.last = [m.from, m.to]; c.sans = l.sans.slice(0, i); } this.show(); Paths.get(p.fen); }
    else { c.side = turnOf(p.fen) === 'w' ? 'b' : 'w'; c.busy = true; this.show(); setTimeout(() => { if (run === this.run) { this.push(p.uci[0]); c.busy = false; this.show(); } }, 750); }
  },
  push(u) { const c = this.cur, m = goMove(c.fen, typeof u === 'string' && /^[a-h][1-8][a-h][1-8]/.test(u) ? { from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] } : u); c.log.push({ ...m, fen: c.fen }); c.fen = m.after; c.last = [m.from, m.to]; c.i++; say(m); return m; },
  move(mv) {
    const c = this.cur, p = c.p; if (c.done || c.busy) return; const m = goMove(c.fen, mv); if (!m) return;
    if (p.idea) {
      if (m.san === p.idea.san) { this.push(m.san); this.finish(true); return; }
      this.wrong(m, `${m.san} isn’t the idea here. Look at what the last move changed.`); return;
    }
    const want = p.uci[c.i], u = m.from + m.to + (m.promotion || '');
    if (u !== want && !new Chess(m.after).in_checkmate()) { this.wrong(m, 'There is something stronger. Look for checks, captures and threats.'); return; }
    this.push(u); c.h = 0; if (u !== want || c.i >= p.uci.length) { this.finish(true); return; }
    this.fb = { k: 'ok', t: `${m.san} is right`, p: 'Keep going.' }; c.busy = true; this.show(); const run = this.run; setTimeout(() => { if (run === this.run) { this.push(p.uci[c.i]); c.busy = false; this.show(); } }, 600);
  },
  wrong(m, text) { const c = this.cur; if (!c.miss) { c.miss = true; Store.d.puz[c.p.key] = 0; Store.d.streak = 0; Store.save(); } click('bad'); this.fb = { k: 'no', t: 'Not quite', p: text }; this.show(); App.board.set({ marks: { [m.to]: 'bad' } }); },
  finish(ok) {
    const c = this.cur, D = Store.d; c.done = true; if (!c.miss && ok) { if (D.puz[c.p.key] !== 1) this.solved++; D.puz[c.p.key] = 1; D.streak++; D.best = Math.max(D.best, D.streak); } Store.save(); this.fb = null; this.show();
    if (c.p.idea) { const run = this.run, bk = Books.moves(Books.get(c.p.id), c.p.fen), f = this.paths = { fen: c.p.fen, mine: c.p.idea.san, book: bk, ideas: Books.course(c.p.id).ideas }; Paths.sound(c.p.fen, bk.map(m => m.san)).then(s => { if (!s) f.fail = true; else f.list = s.list.filter(x => bk.some(m => m.san === x.san) || x.cp >= s.best - SOUND).slice(0, 5); if (run === this.run) this.show(true); }).catch(() => {}); }
  },
  show(keep) {
    const c = this.cur, p = c.p, arrows = [], marks = {}; this.toolbar();
    if (!c.done && !c.busy && c.h) { const s = p.idea ? arrow(c.fen, p.idea.san, 'best') : { from: p.uci[c.i].slice(0, 2), to: p.uci[c.i].slice(2, 4), kind: 'best' }; if (c.h > 1) arrows.push(s); else marks[s.from] = 'hint'; }
    if (!keep) App.board.set({ fen: c.fen, side: this.view || c.side, last: c.last, arrows, marks, movable: c.done || c.busy ? null : c.side });
    const f = this.fb, name = Books.course(p.id).name, chip = (k, v, t) => `<button class="chip" type="button" data-act="set" data-k="${k}" data-v="${v}" aria-pressed="${this[k] === v}">${t}</button>`, T = (p.themes || []).filter(t => THEMES[t]), D = Store.d;
    App.panel(`<label class="f" for="zc">Puzzles from<select id="zc" data-chg="course">${courseOptions(this.id)}<option value="any"${this.id === 'any' ? ' selected' : ''}>All openings</option></select></label>
    <div class="chips">${chip('kind', 'all', 'Mixed')}${chip('kind', 'idea', 'Key ideas')}${chip('kind', 'tac', 'Tactics')}</div>${this.kind === 'idea' ? '' : `<div class="chips">${chip('lvl', 'all', 'Any level')}${chip('lvl', 'e', 'Easy')}${chip('lvl', 'm', 'Medium')}${chip('lvl', 'h', 'Hard')}</div>`}
    <div><p class="kick">${p.idea ? 'Key idea' : `Tactic, rated ${p.rating}`}, ${esc(name)}</p><h2>${c.done ? (c.miss ? 'Here is the answer' : 'Solved') : `${sideName(c.side)} to play`}</h2>${c.done ? '' : `<p style="margin-top:8px">${p.idea ? esc(p.idea.q) : 'Find the best move. The position comes from a real game in this opening.'}</p>`}</div>
    ${f ? `<div class="say ${f.k}" role="status"><b class="t">${esc(f.t)}</b><p>${esc(f.p)}</p></div>` : ''}
    ${c.done ? `<div class="idea">${p.idea ? `<div class="mv">${esc(label(p.fen, p.idea.san))}</div><dl><div><dt>Why it works</dt><dd>${esc(p.idea.c || '')}</dd></div>${Books.course(p.id).ideas[p.idea.san] ? `<div><dt>The bigger idea</dt><dd>${esc(Books.course(p.id).ideas[p.idea.san])}</dd></div>` : ''}<div><dt>Where it comes from</dt><dd>${esc(p.line.name)}</dd></div></dl>` : `<p><b>${esc(sanLine(c.log.slice(1)))}</b></p><dl>${T.map(t => `<div><dt>${THEMES[t][0]}</dt><dd>${THEMES[t][1]}</dd></div>`).join('')}</dl>`}</div>
    <div class="row"><button class="btn pri" type="button" data-act="next">Next puzzle</button><button class="btn" type="button" data-act="redo">Try it again</button>${p.idea ? '<button class="btn" type="button" data-act="toexplore">Explore this line</button>' : ''}</div>${this.paths && this.paths.list ? pathsHtml(this.paths, 0) : ''}` : ''}
    <div class="nums"><div><b>${D.streak}</b><span>in a row</span></div><div><b>${D.best}</b><span>best run</span></div><div><b>${this.solved}/${this.all}</b><span>solved here</span></div></div>`, keep);
  }
};
Puzzles.acts = {
  set(d) { Puzzles[d.k] = d.v; Puzzles.nextOne(); }, course(el) { location.hash = '#puzzles/' + el.value; }, next() { Puzzles.view = null; Puzzles.nextOne(); }, redo() { Puzzles.set(Puzzles.cur.p); },
  flip() { const Z = Puzzles; Z.view = (Z.view || Z.cur.side) === 'w' ? 'b' : 'w'; App.board.set({ side: Z.view }); },
  hint() { const c = Puzzles.cur; c.h = Math.min(2, c.h + 1); if (!c.miss && c.h > 1) { c.miss = true; Store.d.puz[c.p.key] = 0; Store.d.streak = 0; Store.save(); } Puzzles.show(); },
  solve() { const Z = Puzzles, c = Z.cur, run = Z.run; if (c.busy) return; c.miss = true; Store.d.puz[c.p.key] = 0; Store.d.streak = 0; if (c.p.idea) { Z.push(c.p.idea.san); Z.finish(false); return; } c.busy = true; const step = () => { if (run !== Z.run) return; if (c.i < c.p.uci.length) { Z.push(c.p.uci[c.i]); Z.show(); setTimeout(step, 800); } else { c.busy = false; Z.finish(false); } }; step(); },
  peek(d) { const Z = Puzzles, x = Z.paths.list.find(l => l.san === d.san); peek(Z.paths.fen, x.line.slice(0, 5), Z.view || Z.cur.side, () => Z.show()); }, unpeek() { peek.back(); },
  branch(d) { const c = Puzzles.cur; Explore.open(c.p.id, (c.sans || []).concat(d.san), c.side); }, toexplore() { const c = Puzzles.cur; Explore.open(c.p.id, (c.sans || []).concat(c.p.idea.san), c.side); }
};
