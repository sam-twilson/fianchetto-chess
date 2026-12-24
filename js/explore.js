/* Explore: walk through lines, see the best move and the bigger idea behind it, and wander off anywhere. */
'use strict';
const Explore = {
  id: 'kid', line: null, g: new Line(), side: 'b', eng: false, seq: 0, t: {},
  enter(a) {
    if (a === 'here') { this.show(); return; }
    if (a && a !== this.id || !this.t.id) this.load(a || this.id); else this.show();
  },
  leave() { Engine.cancel('explore'); this.seq++; },
  load(id) {
    this.t = id === 'free' ? { id: 'free', name: 'Free exploration', side: 'w' } : resolve(id) || resolve('kid');
    this.id = this.t.id; this.line = null; this.side = this.t.side; this.g = new Line(this.t.sans || []); this.show();
  },
  /* open a given game here, for example from Practice */
  open(id, sans, side) { this.t = resolve(id) || { id: 'free', name: 'Free exploration', side }; this.id = this.t.id; this.line = null; this.side = side; this.g = new Line(sans); location.hash = '#explore/here'; if (App.mod === this) this.show(); },
  move(m) { const r = this.g.play(m); if (r) { say(r); this.show(); } },
  toolbar() { App.tools([['first', '⏮', undefined, !this.g.i, 'Back to the start'], ['back', '◀', undefined, !this.g.i, 'Back one move'], ['fwd', '▶', undefined, false, 'Forward one move'], ['flip', 'Flip'], ['eng', 'Engine', this.eng]]); },
  /* the course line we are inside, if any */
  inLine() { const b = this.t.book; if (!b || this.line == null) return null; const l = b.lines[this.line], k = keyOf(this.g.fen); const i = l.keys.indexOf(k); return i < 0 ? null : { l, i }; },
  bookNext() { const mv = this.t.book ? Books.moves(this.t.book, this.g.fen) : [], c = this.inLine(); if (c) mv.sort((a, b) => (b.san === c.l.sans[c.i]) - (a.san === c.l.sans[c.i])); return mv; },
  /* which line to follow after a book move, to describe what comes next */
  follow(san) { const b = this.t.book, k = keyOf(this.g.fen), e = this.bookNext().find(m => m.san === san); if (!e) return []; const c = this.inLine(), li = c && e.lines.includes(c.l.li) ? c.l.li : e.lines[0], l = b.lines[li], i = l.keys.indexOf(k); return l.sans.slice(i + 1, i + 5).map((s, j) => ({ san: s, note: l.m[i + 1 + j].c, no: i + 1 + j })); },
  show() {
    const g = this.g, fen = g.fen, turn = turnOf(fen), mine = turn === this.t.side, book = this.bookNext(), named = Names.next(fen).filter(n => !book.some(b => b.san === n.san)), over = new Chess(fen).game_over();
    const arrows = book.map((m, i) => arrow(fen, m.san, mine ? (i ? 'alt' : 'best') : 'opp', i > 0)).filter(Boolean).reverse();
    if (!book.length) named.slice(0, 4).forEach(n => { const a = arrow(fen, n.san, 'alt', true); if (a) arrows.push(a); });
    this.arrows = arrows; App.board.set({ fen, side: this.side, last: g.last, arrows, marks: {}, movable: 'both' }); this.toolbar();
    let nm = null; for (let i = g.i; i >= 0 && !nm; i--) nm = Names.at(i ? g.mv[i - 1].after : START); const c = this.t.course, last = g.i ? g.mv[g.i - 1] : null, lastNote = this.noteFor(last);
    const L = c && this.line != null ? this.t.book.lines[this.line] : null;
    App.panel(`<div class="row"><label class="sr" for="ex">Opening</label><select id="ex" data-chg="course">${courseOptions(this.id)}<option value="free"${this.id === 'free' ? ' selected' : ''}>Free exploration</option>${this.t.named ? `<option selected value="${this.id}">${esc(this.t.name)}</option>` : ''}</select></div>
    <div><p class="kick">${nm ? nm.eco + ', you are in' : 'You are at'}</p><h2>${nm ? esc(nm.name) : 'The starting position'}</h2>${L ? `<p style="margin-top:8px"><b>${esc(L.name)}.</b> ${esc(L.sum)}</p>` : ''}</div>
    ${movesHtml(g)}
    ${lastNote ? `<div class="say"><p><b>${esc(label(last.fen, last.san))}</b> ${esc(lastNote)}</p></div>` : ''}
    ${!g.i && c ? this.picture(c) : ''}
    ${over ? `<div class="say"><b class="t">${new Chess(fen).in_checkmate() ? 'Checkmate' : 'Draw'}</b></div>` : mine ? (book.length ? this.ideaCard(fen, book[0]) : '<div id="auto"></div>') : book.length ? this.replies(fen, book) : '<div id="auto"></div>'}
    ${mine && book.length > 1 ? `<div><h3>You can also play</h3><ul class="list">${book.slice(1).map(m => this.road(fen, m.san, m.c || (c.ideas[m.san] || ''))).join('')}</ul></div>` : ''}
    <div id="engine">${this.eng ? '<p class="kick">Stockfish is thinking…</p>' : ''}</div>
    ${named.length ? `<details${book.length ? '' : ' open'}><summary>Other named moves here (${named.length})</summary><ul class="list">${named.slice(0, 14).map(n => { const m = goMove(fen, n.san), x = m && Names.at(m.after); return this.road(fen, n.san, x ? x.name : `Leads to ${n.n} named line${n.n > 1 ? 's' : ''}`); }).join('')}</ul></details>` : ''}
    ${c ? `<details${g.i ? '' : ' open'} id="lines"><summary>Lines in this course (${this.t.book.lines.length})</summary><ul class="list">${this.t.book.lines.map(l => `<li><button class="road${this.line === l.li ? ' on' : ''}" style="grid-template-columns:minmax(0,1fr)" type="button" data-act="line" data-i="${l.li}"><span>${esc(l.name)}<small>${esc(l.sum)}</small></span></button></li>`).join('')}</ul></details>` : ''}
    <div class="row"><button class="btn pri" type="button" data-act="drill">${L ? 'Practise this line' : 'Practise this opening'}</button>${c && g.i > 3 && !this.known() ? '<button class="btn" type="button" data-act="save">Save this line to the course</button>' : ''}${L && L.own ? '<button class="btn" type="button" data-act="unsave">Remove this saved line</button>' : ''}</div>`);
    Engine.cancel('explore'); const q = ++this.seq; if (!over && (this.eng || $('#auto'))) this.think(fen, q);
  },
  known() { return this.g.i && (this.bookNext().length > 0 || this.t.book.lines.some(l => keyOf(l.end) === keyOf(this.g.fen))); },
  noteFor(m) { if (!m || !this.t.book) return ''; const e = Books.moves(this.t.book, m.fen).find(x => x.san === m.san); return e && e.c || ''; },
  picture(c) { return `<div class="idea"><h3>The big picture</h3><p>${esc(c.about)}</p><dl>${c.plans.map(p => `<div><dt>${esc(p[0])}</dt><dd>${esc(p[1])}</dd></div>`).join('')}</dl></div>`; },
  road(fen, san, text) { return `<li><button class="road" type="button" data-act="go" data-san="${esc(san)}"><b>${esc(san)}</b><span>${esc(text)}</span></button></li>`; },
  replies(fen, book) {
    const who = sideName(turnOf(fen));
    return `<div><h3>What ${who} may play, and your answer</h3><ul class="list">${book.map(m => { const a = goMove(fen, m.san), r = Books.moves(this.t.book, a.after)[0], ls = m.lines.map(i => this.t.book.lines[i].name); return `<li><button class="road" type="button" data-act="go" data-san="${esc(m.san)}"><b>${esc(m.san)}</b><span>${esc(m.c || (ls.length === 1 ? ls[0] : `Leads to ${ls.length} lines`))}${r ? `<small>You answer ${esc(label(a.after, r.san))}</small>` : ''}</span></button></li>`; }).join('')}</ul></div>`;
  },
  ideaCard(fen, m) {
    const x = Explain.move(fen, m.san), big = this.t.course.ideas[m.san], f = this.follow(m.san), next = f.filter((_, i) => i % 2 === 1);
    return this.card(m.san, 'Best move for you', [['Why this move', m.c || x.does.join(' ')], ['The bigger idea', big || (m.c ? x.does.join(' ') : '')], ['What it targets', x.aimText && x.aimText[0].toUpperCase() + x.aimText.slice(1) + '.'],
      ['What comes next', next.length ? `If ${sideName(this.t.side === 'w' ? 'b' : 'w')} plays ${f[0].san}, you continue ${next.map(n => n.san + (n.note ? ` (${n.note.replace(/^(.*?[.!?])(\s.*)?$/, '$1').replace(/[.]$/, '')})` : '')).join(', then ')}.` : '']]);
  },
  card(san, kick, rows) { return `<div class="idea"><div class="row sp"><div><p class="kick">${kick}</p><div class="mv">${esc(san)}</div></div><button class="btn pri" type="button" data-act="go" data-san="${esc(san)}">Play it</button></div><dl>${rows.filter(r => r[1]).map(r => `<div><dt>${r[0]}</dt><dd>${esc(r[1])}</dd></div>`).join('')}</dl></div>`; },
  async think(fen, q) {
    const sg = turnOf(fen) === 'w' ? 1 : -1, need = !!$('#auto');
    if (need) $('#auto').innerHTML = '<p class="kick">You are past the prepared lines. Stockfish is looking for the best move…</p>';
    const draw = (r, done) => {
      if (q !== this.seq || !r || !r.length) return;
      if (this.eng) { App.bar(val(r[0]) * sg, this.side); $('#engine').innerHTML = `<h3>Engine, depth ${r[0].depth}</h3><ul class="list">${r.map(l => { const s = pvToSan(fen, l.pv, 7); return `<li><button class="road" type="button" data-act="go" data-san="${esc(s[0].san)}"><b>${fmtScore(val(l) * sg)}</b><span>${esc(sanLine(s))}</span></button></li>`; }).join('')}</ul>`; }
      if (need && done) {
        const s = pvToSan(fen, r[0].pv, 7), x = Explain.move(fen, s[0].san), then = s.slice(2).filter((_, i) => i % 2 === 0).map(m => m.san).slice(0, 2), v = val(r[0]) * sg;
        $('#auto').innerHTML = this.card(s[0].san, `Stockfish suggests for ${sideName(turnOf(fen))}`, [['Why this move', x.does.join(' ')], ['What it targets', x.aimText && x.aimText[0].toUpperCase() + x.aimText.slice(1) + '.'], ['The plan behind it', then.length ? `After ${s[1].san}, the idea is to follow with ${then.join(' and then ')}.` : ''], ['Who is better', Math.abs(v) < 35 ? 'The position is about equal.' : `${v > 0 ? 'White' : 'Black'} is ${Math.abs(v) < 90 ? 'slightly better' : Math.abs(v) < 250 ? 'clearly better' : 'winning'} (${fmtScore(v)}).`]]);
        const a = arrow(fen, s[0].san, 'eng'); App.board.set({ arrows: this.arrows.concat(a) });
      }
    };
    try { const r = await Engine.go(fen, { depth: 16, ms: 4000, multi: this.eng ? 3 : 1, tag: 'explore', onInfo: r => this.eng && r[0].depth > 7 && draw(r) }); draw(r, true); }
    catch (e) { if (need && $('#auto')) $('#auto').innerHTML = '<p>The engine could not start in this browser. The prepared lines still work.</p>'; }
  }
};
Explore.acts = {
  go(d) { Explore.move(d.san); }, jump(d) { Explore.g.i = +d.i; Explore.show(); }, first() { Explore.g.i = 0; Explore.show(); }, back() { if (Explore.g.i) { Explore.g.i--; click(); Explore.show(); } },
  fwd() { const E = Explore, g = E.g; if (g.i < g.mv.length) { g.i++; say(g.mv[g.i - 1]); E.show(); } else { const b = E.bookNext()[0]; if (b) E.move(b.san); } },
  flip() { Explore.side = Explore.side === 'w' ? 'b' : 'w'; Explore.show(); }, eng() { Explore.eng = !Explore.eng; if (!Explore.eng) App.bar(null); Explore.show(); },
  course(el) { location.hash = '#explore/' + el.value; },
  line(d) { const E = Explore, l = E.t.book.lines[+d.i]; E.line = +d.i; E.g = new Line(l.sans); /* start where this line leaves the others */ let i = l.keys.findIndex((k, j) => E.t.book.pos.get(k).moves.get(l.sans[j]).lines.length === 1); E.g.i = +d.i === 0 ? 0 : Math.max(0, i); E.show(); },
  drill() { const E = Explore; location.hash = '#practice/' + (E.id === 'free' ? 'kid' : E.id) + (E.line != null ? '/' + E.line : ''); },
  save() { const E = Explore, x = Store.d.extra; const nm = Names.at(E.g.fen); (x[E.id] = x[E.id] || []).push({ name: 'My line: ' + (nm ? nm.name + ', ' : '') + E.g.sans.slice(-4).join(' '), m: E.g.sans.map(s => ({ s })) }); Store.save(); Books.forget(E.id); E.t = resolve(E.id); E.line = E.t.book.lines.length - 1; E.show(); },
  unsave() { const E = Explore, base = E.t.course.lines.length; Store.d.extra[E.id].splice(E.line - base, 1); Store.save(); Books.forget(E.id); E.t = resolve(E.id); E.line = null; E.show(); }
};
