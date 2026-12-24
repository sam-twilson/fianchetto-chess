/* Practice: a quiz against an opponent who varies the replies, then a real game against Stockfish.
   After each of your moves it also lists the other sound moves from that spot. */
'use strict';
/* Sound moves in a position: the book moves plus whatever Stockfish rates within SOUND centipawns of its best. */
const SOUND = 45;
const Paths = {
  memo: new Map(),
  get(fen) {
    if (!this.memo.has(fen)) { const p = Engine.go(fen, { depth: 14, ms: 1600, multi: 5, tag: 'paths' }).then(r => { if (!r || !r.length) this.memo.delete(fen); return r; }, () => { this.memo.delete(fen); return null; }); this.memo.set(fen, p); if (this.memo.size > 80) this.memo.delete(this.memo.keys().next().value); }
    return this.memo.get(fen);
  },
  /* {best, list:[{san,cp,line}]} seen from the side to move; `also` are sans that must be scored too */
  async sound(fen, also = []) {
    const r = await this.get(fen); if (!r) return null;
    const list = r.map(l => { const s = pvToSan(fen, l.pv, 6); return { san: s[0].san, cp: val(l), line: s }; });
    for (const san of also) if (!list.some(l => l.san === san)) { const x = await this.score(fen, san); if (x) list.push(x); }
    list.sort((a, b) => b.cp - a.cp); return { best: list[0].cp, list };
  },
  async score(fen, san) {
    const m = goMove(fen, san); if (!m) return null; const g = new Chess(m.after);
    if (g.game_over()) return { san, cp: g.in_checkmate() ? 9999 : 0, line: [{ ...m, fen }] };
    let r; try { r = await Engine.go(m.after, { depth: 13, ms: 1500, tag: 'paths' }); } catch (e) { return null; } if (!r || !r.length) return null;
    return { san, cp: -val(r[0]), line: [{ ...m, fen }, ...pvToSan(m.after, r[0].pv, 5)] };
  }
};
/* the list of alternatives, shared with Puzzles */
function pathsHtml(p, base) {
  const others = p.list.filter(x => x.san !== p.mine); if (!others.length) return `<div><h3>Other good paths</h3><p class="kick">There was only one good move here. Everything else was clearly weaker.</p></div>`;
  const mine = p.list.find(x => x.san === p.mine), fine = mine && mine.cp >= Math.max(...p.list.map(x => x.cp)) - SOUND;
  const row = x => {
    const b = p.book.find(m => m.san === x.san), e = Explain.move(p.fen, x.san), nm = Names.at(goMove(p.fen, x.san).after), d = mine ? x.cp - mine.cp : 0, idea = b && (b.c || p.ideas && p.ideas[x.san]) || e.does.join(' ') + (e.aimText ? ` It looks at ${e.aimText}.` : '');
    const cmp = !mine || x.san === p.mine ? '' : Math.abs(d) <= 15 ? 'About as good as your move.' : d > 0 ? 'A little stronger than your move.' : 'A little less precise than your move.';
    return `<li class="path"><div class="row"><b>${esc(label(p.fen, x.san))}</b>${x.san === p.mine ? '<span class="tag you">Your move</span>' : ''}${b ? '<span class="tag bk">In the course</span>' : ''}<span class="kick">${fmtScore(x.cp * (turnOf(p.fen) === 'w' ? 1 : -1))}</span></div>${nm ? `<p class="kick">${esc(nm.name)}</p>` : ''}<p>${esc(idea)} ${cmp}</p><p class="cont">${esc(sanLine(x.line.slice(0, 5)))}</p><div class="row"><button class="btn sm" type="button" data-act="peek" data-p="${base}" data-san="${esc(x.san)}">Show on board</button><button class="btn sm" type="button" data-act="branch" data-p="${base}" data-san="${esc(x.san)}">Explore this path</button></div></li>`;
  };
  return `<div><h3>The good paths at move ${p.fen.split(' ')[5]}</h3><p class="kick">Plus scores favour White, minus scores favour Black, in pawns.</p><ul class="list">${(fine ? [mine] : []).concat(others).map(row).join('')}</ul></div>`;
}
/* plays a path on the board, then waits for "Back" */
function peek(fen, sans, side, back) {
  const g = new Line(); let f = fen, i = 0; const id = peek.id = (peek.id || 0) + 1;
  App.banner('Showing another path <button class="btn sm" type="button" data-act="unpeek">Back to your game</button>');
  const step = () => { if (id !== peek.id) return; const m = i ? goMove(f, sans[i - 1].san) : null; if (i && !m) return; if (m) { f = m.after; say(m); } App.board.set({ fen: f, side, last: m ? [m.from, m.to] : null, arrows: sans[i] ? [arrow(f, sans[i].san, i % 2 ? 'opp' : 'best')].filter(Boolean) : [], marks: {}, movable: null }); if (i++ < sans.length) setTimeout(step, 950); };
  step(); peek.back = () => { peek.id++; App.banner(null); back(); };
}

const Practice = {
  id: 'kid', phase: 'setup', opt: 'mix', only: null, run: 0,
  enter(a, b) {
    Engine.init().catch(() => {});
    if (a === this.id && b === undefined && this.phase !== 'setup' && this.g) { this.show(); return; }
    this.setId(a || this.id); this.only = b !== undefined && this.t.book && this.t.book.lines[+b] ? +b : null; this.opt = this.only != null ? 'one' : 'mix'; this.phase = 'setup'; this.show();
    if (b !== undefined && this.only != null) this.begin();
  },
  leave() { this.run++; peek.id = (peek.id || 0) + 1; Engine.cancel('paths'); Engine.cancel('opp'); if (this.phase !== 'setup') this.wait = false; this.left = true; },
  setId(id) { this.t = resolve(id) || resolve('kid'); this.id = this.t.id; this.side = this.t.side; },
  toolbar() { const p = this.phase === 'setup'; App.tools([['flip', 'Flip'], ['hint', 'Hint', undefined, p || this.phase === 'done' || !this.myTurn()], ['takeback', 'Take back', undefined, p || !this.g || !this.g.mv.some(m => m.color === this.side)], ['again', 'Restart', undefined, p]]); },
  myTurn() { return this.g && turnOf(this.g.fen) === this.side; },
  book() { const f = this.g.fen; if (this.t.book) return Books.moves(this.t.book, f); if (!this.t.named) return []; const i = this.g.i, s = this.t.sans; if (i < s.length) return this.g.sans.every((x, j) => x === s[j]) ? [{ san: s[i], lines: [], ord: 0 }] : []; return Names.next(f).map((n, j) => ({ san: n.san, lines: [], w: n.n, ord: j })); },

  begin() {
    const id = ++this.run; this.left = false; this.g = new Line(); this.phase = 'book'; this.log = []; this.view = this.side; this.fb = null; this.paths = null; this.tries = 0; this.hinted = 0; this.after = null; this.wait = false; App.bar(null);
    const b = this.t.book; this.goal = null;
    if (b) this.goal = this.only != null ? b.lines[this.only] : this.opt === 'weak' ? weighted(b.lines, l => (Books.lineNeed(b, l) + .05) ** 2) : weighted(b.lines, l => l.w * (1 + Books.lineNeed(b, l) * .5) / (1 + (Store.d.seen[this.id + l.li] || 0)));
    this.next(id);
  },
  async next(id = this.run) {
    if (id !== this.run) return; const fen = this.g.fen, over = new Chess(fen).game_over(), bk = this.book();
    if (over) { this.phase = 'done'; this.finish(); return; }
    if (this.phase === 'book' && !bk.length) { this.finish(); return; }
    if (this.myTurn()) { this.tries = 0; this.hinted = 0; this.wait = false; this.show(); Paths.get(fen); return; }
    this.wait = true; this.show();
    let san, out = false; const t0 = Date.now();
    if (this.phase === 'book') {
      if (Store.d.set.surprise && this.g.i >= 5 && Math.random() < .16) { san = await this.surprise(fen, bk); out = !!san; }
      if (!san) { const k = this.goal ? this.goal.keys.indexOf(keyOf(fen)) : -1; san = k >= 0 && bk.some(m => m.san === this.goal.sans[k]) ? this.goal.sans[k] : weighted(bk, m => m.w || 1).san; }
    } else { const r = await Engine.go(fen, { ms: 600, elo: Store.d.set.elo >= 2600 ? 0 : Store.d.set.elo, tag: 'opp' }).catch(() => null); if (id !== this.run) return; if (!r || !r.best) { this.fb = { k: 'no', t: 'The engine stopped', p: 'Restart to try again.' }; this.show(); return; } san = pvToSan(fen, [r.best], 1)[0].san; }
    await new Promise(r => setTimeout(r, Math.max(0, 650 - (Date.now() - t0)))); if (id !== this.run) return;
    const m = this.g.play(san); say(m); const e = bk.find(x => x.san === san);
    this.opp = { san, fen, c: e && e.c };
    if (out) { this.phase = 'engine'; this.left_ = true; this.opp.c = 'This is outside the prepared lines. Use the ideas you know and find a good answer.'; }
    this.next(id);
  },
  async surprise(fen, bk) { const r = await Engine.go(fen, { depth: 11, ms: 1000, multi: 6, tag: 'opp' }).catch(() => null); if (!r || !r.length) return null; const top = val(r[0]), c = r.filter(l => val(l) > top - 90).map(l => pvToSan(fen, l.pv, 1)[0].san).filter(s => !bk.some(m => m.san === s)); return c.length ? pick(c) : null; },

  async move(mv) {
    if (this.wait || !this.myTurn()) return; const id = this.run, fen = this.g.fen, r = goMove(fen, mv); if (!r) return; const bk = this.book();
    if (this.phase === 'engine') return this.free(id, fen, r);
    const e = bk.find(m => m.san === r.san), key = keyOf(fen);
    if (e) {
      const clean = !this.tries && !this.hinted; if (this.t.book) Store.grade(this.id, key, clean); this.record(fen, r.san, clean);
      this.g.play(r.san); say(r); const x = Explain.move(fen, r.san), big = this.t.course && this.t.course.ideas[r.san];
      this.fb = { k: 'ok', t: `${label(fen, r.san)} is right`, p: e.c || x.does.join(' '), p2: big }; this.wait = true; this.show(); this.findPaths(id, fen, r.san, bk); this.next(id); return;
    }
    /* not in the lines: is it a real mistake, or just another good move? */
    this.wait = true; App.board.set({ fen: r.after, last: [r.from, r.to], movable: null, arrows: [], marks: {} }); this.fb = { k: '', t: `Checking ${r.san}…`, p: '' }; this.show(true);
    const s = await Paths.sound(fen, [r.san, ...bk.map(m => m.san)]); if (id !== this.run) return; this.wait = false;
    const you = s && s.list.find(l => l.san === r.san), loss = you ? s.best - you.cp : null;
    if (you && loss <= SOUND) { this.alt = r.san; this.fb = { k: 'ok', t: `${r.san} is a good move too`, p: `The course teaches ${bk[0].san} here, but yours holds up. ${Explain.move(fen, r.san).does.join(' ')}`, act: `<button class="btn pri" type="button" data-act="mine">Play on with ${esc(r.san)}</button><button class="btn" type="button" data-act="retry">Find the course move</button>` }; this.show(); return; }
    this.tries++; if (this.tries === 1 && this.t.book) Store.grade(this.id, key, false); click('bad');
    const why = you && you.line[1] ? `${sideName(this.side === 'w' ? 'b' : 'w')} can answer ${sanLine(you.line.slice(1, 4))}${loss > 9000 ? ', which leads to mate' : loss >= 90 ? `, and you lose about ${(loss / 100).toFixed(1)} pawns of value` : ', and your position gets worse'}.` : 'It isn’t part of this opening.';
    this.fb = { k: 'no', t: `${r.san} isn’t the move`, p: why, p2: this.tries > 1 ? 'The arrow shows the course move.' : 'Try again, or press Hint.' }; if (this.tries > 1) this.hinted = 2; this.show(); App.board.set({ marks: { [r.to]: 'bad' } });
  },
  record(fen, san, clean, extra) { this.log.push({ fen, san, clean, ply: this.g.i, ...extra }); },
  async findPaths(id, fen, san, bk, s) {
    const p = this.paths = { fen, mine: san, book: bk, ideas: this.t.course && this.t.course.ideas, list: null }, entry = this.log[this.log.length - 1]; if (!s) s = await Paths.sound(fen, [san, ...bk.map(m => m.san)]).catch(() => null); if (!s) { p.fail = true; } else p.list = s.list.filter(x => x.san === san || bk.some(m => m.san === x.san) || x.cp >= s.best - SOUND).slice(0, 5);
    if (entry) entry.paths = p; if (id === this.run && this.paths === p) { const el = $('#paths'); if (el) el.innerHTML = this.pathsBox(); if (this.phase === 'end' || this.phase === 'done') this.show(true); }
  },
  pathsBox() { const p = this.paths; if (!p) return ''; if (p.fail) return ''; return p.list ? pathsHtml(p, this.log.findIndex(l => l.paths === p)) : '<p class="kick">Looking for other good moves from that spot…</p>'; },

  /* past the book: every move is judged by the engine */
  async free(id, fen, r) {
    this.record(fen, r.san, true, { eng: true }); this.g.play(r.san); say(r); this.wait = true; this.fb = { k: '', t: `Checking ${r.san}…`, p: '' }; const entry = this.log[this.log.length - 1]; this.show();
    const s = await Paths.sound(fen, [r.san]); if (id !== this.run) return;
    if (s) {
      const you = s.list.find(l => l.san === r.san), loss = you ? s.best - you.cp : 0, b = s.list[0], sg = this.side === 'w' ? 1 : -1; if (you) App.bar(you.cp * sg, this.view); entry.clean = loss < 90; const x = Explain.move(fen, r.san);
      this.fb = loss <= 12 ? { k: 'ok', t: `${r.san}: excellent`, p: x.does.join(' ') } : loss <= SOUND ? { k: 'ok', t: `${r.san}: good`, p: x.does.join(' ') } : { k: loss < 90 ? '' : 'no', t: `${r.san}: ${loss < 90 ? 'slightly inaccurate' : loss < 220 ? 'a mistake' : 'a blunder'}`, p: `${b.san} was better. ${Explain.move(fen, b.san).does.join(' ')}`, p2: you && you.line[1] ? `The danger is ${sanLine(you.line.slice(1, 4))}.` : '', act: loss >= 90 ? '<button class="btn sm" type="button" data-act="takeback">Take it back</button>' : '' };
      this.findPaths(id, fen, r.san, [], s);
    } else this.fb = null;
    this.show(); this.next(id);
  },
  finish() {
    if (this.phase === 'book') { this.phase = 'end'; if (this.goal) { const k = this.id + this.goal.li; Store.d.seen[k] = (Store.d.seen[k] || 0) + 1; Store.save(); } }
    this.wait = false; this.show();
  },

  show(keepBoard) {
    this.toolbar(); if (this.phase === 'setup') return this.setup();
    const g = this.g, fen = g.fen, my = this.myTurn() && !this.wait && this.phase !== 'end' && this.phase !== 'done', bk = this.phase === 'book' ? this.book() : [], arrows = [], marks = {};
    if (my && this.hinted && bk[0]) { const a = arrow(fen, bk[0].san, 'best'); if (this.hinted > 1) arrows.push(a); else marks[a.from] = 'hint'; }
    if (my && this.phase === 'engine' && this.hint) { if (this.hint.fen === fen) { if (this.hinted > 1) arrows.push(arrow(fen, this.hint.san, 'eng')); else if (this.hinted) marks[arrow(fen, this.hint.san).from] = 'hint'; } }
    if (!keepBoard) App.board.set({ fen, side: this.view, last: g.last, arrows, marks, movable: my ? this.side : null });
    const nm = [...g.mv.slice(0, g.i)].reverse().map(m => Names.at(m.after)).find(Boolean), bad = {}; this.log.forEach(l => { if (!l.clean) bad[l.ply] = 1; });
    const q = my && bk[0] && bk[0].q, opp = this.opp && my && g.i && g.mv[g.i - 1].san === this.opp.san, f = this.fb, end = this.phase === 'end' || this.phase === 'done';
    App.panel(`<div><p class="kick">${this.phase === 'engine' ? `Playing Stockfish at about ${this.eloName()}` : end ? 'Line finished' : `${esc(this.t.name)}, you play ${sideName(this.side)}`}</p><h2>${nm ? esc(nm.name) : esc(this.t.name)}</h2></div>
    ${movesHtml(g, bad)}
    ${end ? this.summary() : `<div class="say"><b class="t">${my ? 'Your move' : `${sideName(this.side === 'w' ? 'b' : 'w')} is thinking…`}</b>${opp ? `<p>${sideName(this.side === 'w' ? 'b' : 'w')} played <b>${esc(label(this.opp.fen, this.opp.san))}</b>. ${esc(this.opp.c || '')}</p>` : ''}${q ? `<p>${esc(q)}</p>` : ''}</div>`}
    ${f ? `<div class="say ${f.k}" role="status"><b class="t">${esc(f.t)}</b>${f.p ? `<p>${esc(f.p)}</p>` : ''}${f.p2 ? `<p>${esc(f.p2)}</p>` : ''}${f.act ? `<div class="row">${f.act}</div>` : ''}</div>` : ''}
    ${end ? '' : `<div id="paths">${this.pathsBox()}</div>`}
    <div class="row"><button class="btn" type="button" data-act="again">New line</button><button class="btn" type="button" data-act="config">Change settings</button><button class="btn" type="button" data-act="toexplore">Explore from here</button></div>`);
  },
  eloName: () => Store.d.set.elo >= 2600 ? 'full strength' : Store.d.set.elo + ' strength',
  summary() {
    const quiz = this.log.filter(l => !l.eng), ok = quiz.filter(l => l.clean).length, forks = this.log.map((l, i) => ({ l, i })).filter(({ l }) => l.paths && l.paths.list && l.paths.list.length > 1), g = new Chess(this.g.fen), miss = this.log.filter(l => !l.clean);
    return `<div class="idea"><h3>${this.phase === 'done' ? (g.in_checkmate() ? (this.myTurn() ? 'Checkmate. Stockfish won this one.' : 'Checkmate. You won!') : 'The game is a draw.') : this.goal && this.goal.end === this.g.fen ? esc(this.goal.name) : 'You reached the end of the prepared line'}</h3><div class="nums"><div><b>${ok}/${quiz.length}</b><span>right first time</span></div><div><b>${forks.length}</b><span>spots with other good paths</span></div></div>${miss.length ? `<p>To review: ${miss.map(l => esc(label(l.fen, l.san))).join(', ')}.</p>` : quiz.length ? '<p>No mistakes. Try another reply next.</p>' : ''}
    <div class="row">${this.phase === 'end' ? '<button class="btn pri" type="button" data-act="playon">Play on against Stockfish</button>' : ''}<button class="btn" type="button" data-act="again">Next line</button></div></div>
    ${forks.length ? `<div><h3>Where you could have gone another way</h3>${forks.map(({ l, i }) => `<details><summary>${esc(label(l.fen, l.san))}: ${l.paths.list.length - 1} other good ${l.paths.list.length > 2 ? 'moves' : 'move'}</summary>${pathsHtml(l.paths, i)}</details>`).join('')}</div>` : ''}`;
  },
  setup() {
    const b = this.t.book, s = b && Books.stats(this.id), g = new Line(this.t.sans || b.lines[0].sans.slice(0, 8)); App.bar(null);
    App.board.set({ fen: g.fen, side: this.side, last: null, arrows: [], marks: {}, movable: null });
    const o = (v, t, d) => `<label class="c"><input type="radio" name="opt" value="${v}" data-chg="opt"${this.opt === v ? ' checked' : ''}><span>${t}<small>${d}</small></span></label>`;
    App.panel(`<div><p class="kick">Practice</p><h2>${esc(this.t.name)}</h2></div>
    <p>You play ${sideName(this.side)}. The opponent picks from different replies and you find the right answer. When the prepared moves end, you can play on against Stockfish.</p>
    <label class="f" for="pc">Opening<select id="pc" data-chg="course">${this.t.named ? `<option selected value="${this.id}">${esc(this.t.name)}</option>` : ''}${courseOptions(this.id)}</select></label>
    ${b ? `<div><div class="meter"><i style="width:${s.known / s.total * 100}%"></i></div><p class="kick" style="margin-top:6px">${s.known} of ${s.total} moves known${s.due ? `, ${s.due} due for review` : ''}. A move counts as known after two clean answers in a row.</p></div>
    <h3>What should the opponent play?</h3>${o('mix', 'Varied replies', 'Common lines more often, and lines you haven’t met yet.')}${o('weak', 'My weak spots', 'Lines with moves you missed or haven’t learned.')}${o('one', 'One line', 'Repeat a single line until it sticks.')}
    ${this.opt === 'one' ? `<label class="f" for="pl">Line<select id="pl" data-chg="line">${b.lines.map(l => `<option value="${l.li}"${l.li === this.only ? ' selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label>` : ''}` : `<label class="f" for="sd">You play<select id="sd" data-chg="side"><option value="w"${this.side === 'w' ? ' selected' : ''}>White</option><option value="b"${this.side === 'b' ? ' selected' : ''}>Black</option></select></label><p class="kick">This opening has named lines but no written notes. Any sound move counts, and Stockfish explains the rest.</p>`}
    <label class="c"><input type="checkbox" data-chg="surprise"${Store.d.set.surprise ? ' checked' : ''}><span>Surprise me<small>Now and then the opponent leaves the prepared lines and you have to work it out.</small></span></label>
    <label class="f" for="el">Stockfish strength<select id="el" data-chg="elo">${[[1320, 'Beginner, about 1320'], [1500, 'Club player, about 1500'], [1750, 'Strong club player, about 1750'], [2000, 'Expert, about 2000'], [2300, 'Master, about 2300'], [2600, 'Full strength']].map(([v, n]) => `<option value="${v}"${Store.d.set.elo === v ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <button class="btn pri" type="button" data-act="begin" style="min-height:52px;font-size:18px">Start practicing</button>`);
  }
};
Practice.acts = {
  begin() { Practice.begin(); }, again() { if (Practice.phase !== 'setup') { App.banner(null); peek.id = (peek.id || 0) + 1; Practice.opp = null; Practice.begin(); } }, config() { Practice.run++; App.banner(null); App.bar(null); Practice.phase = 'setup'; Practice.show(); },
  flip() { const P = Practice; if (P.phase === 'setup') return; P.view = P.view === 'w' ? 'b' : 'w'; App.board.set({ side: P.view }); },
  course(el) { location.hash = '#practice/' + el.value; }, opt(el) { Practice.opt = el.value; Practice.only = el.value === 'one' ? 0 : null; Practice.show(); }, line(el) { Practice.only = +el.value; }, side(el) { Practice.side = el.value; Practice.show(); },
  surprise(el) { Store.d.set.surprise = el.checked; Store.save(); }, elo(el) { Store.d.set.elo = +el.value; Store.save(); },
  async hint() { const P = Practice; if (P.wait || !P.myTurn()) return; if (P.phase === 'engine') { const fen = P.g.fen, r = await Paths.get(fen); if (!r || P.g.fen !== fen) return; P.hint = { fen, san: pvToSan(fen, r[0].pv, 1)[0].san }; } P.hinted = Math.min(2, P.hinted + 1); P.show(); },
  retry() { const P = Practice; P.fb = null; P.show(); },
  mine() { const P = Practice, fen = P.g.fen, bk = P.book(), r = goMove(fen, P.alt); P.phase = 'engine'; P.record(fen, P.alt, true, { eng: true }); P.g.play(P.alt); say(r); P.fb = { k: 'ok', t: `${label(fen, P.alt)}: your own path`, p: 'You have left the prepared lines. Stockfish plays from here and checks each of your moves.' }; P.wait = true; P.findPaths(P.run, fen, P.alt, bk); P.next(); },
  playon() { const P = Practice; P.phase = 'engine'; P.fb = null; P.next(); },
  takeback() { const P = Practice, g = P.g; let i = g.i; if (!g.mv.slice(0, i).some(m => m.color === P.side)) return; P.run++; Engine.cancel('opp'); do i--; while (g.mv[i].color !== P.side); g.i = i; g.mv.length = i; P.log = P.log.filter(l => l.ply < i); P.fb = null; P.paths = null; P.opp = null; App.banner(null); if (P.phase !== 'book') P.phase = P.book().length ? 'book' : 'engine'; P.next(); },
  jump(d) { const P = Practice, f = +d.i, m = P.g.mv[f - 1]; if (f === P.g.i) { P.show(); return; } App.banner('Looking at an earlier position <button class="btn sm" type="button" data-act="unpeek">Back to your game</button>'); peek.back = () => { App.banner(null); P.show(); }; App.board.set({ fen: m.after, last: [m.from, m.to], arrows: [], marks: {}, movable: null }); },
  peek(d) { const P = Practice, p = P.log[+d.p].paths, x = p.list.find(l => l.san === d.san); peek(p.fen, x.line.slice(0, 5), P.view, () => P.show()); if (innerWidth < 860) $('#stage').scrollIntoView(); }, unpeek() { peek.back(); },
  branch(d) { const P = Practice, p = P.log[+d.p], i = p.ply; Explore.open(P.id, P.g.sans.slice(0, i).concat(d.san), P.side); }, toexplore() { const P = Practice; Explore.open(P.id, P.g.sans, P.side); }
};
