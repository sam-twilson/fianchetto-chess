/* App shell: routing, the shared board, toolbar and home page. */
'use strict';
/* A move list with a cursor. Playing from the middle starts a new branch. */
class Line {
  constructor(sans = []) { this.mv = []; this.i = 0; sans.forEach(s => this.play(s)); }
  get fen() { return this.i ? this.mv[this.i - 1].after : START; }
  get last() { return this.i ? [this.mv[this.i - 1].from, this.mv[this.i - 1].to] : null; }
  get sans() { return this.mv.slice(0, this.i).map(m => m.san); }
  play(m) {
    const fen = this.fen, g = new Chess(fen), r = g.move(m); if (!r) return null;
    if (this.mv[this.i] && this.mv[this.i].san === r.san) { this.i++; return this.mv[this.i - 1]; }
    this.mv.length = this.i; this.mv.push({ ...r, fen, after: g.fen() }); this.i++; return this.mv[this.i - 1];
  }
}
const goMove = (fen, san) => { const g = new Chess(fen), m = g.move(san); return m && { ...m, after: g.fen() }; };
const arrow = (fen, san, kind, dim) => { const m = goMove(fen, san); return m && { from: m.from, to: m.to, kind, dim }; };
const say = m => m && click(m.captured ? 'cap' : 'move');
const sideName = s => s === 'w' ? 'White' : 'Black';

function movesHtml(line, bad = {}) {
  if (!line.mv.length) return '<p class="kick">No moves yet.</p>';
  return `<div class="moves" aria-label="Moves">${line.mv.map((m, i) => `<span class="nb">${m.color === 'w' || !i ? `<span class="no">${moveNo(m.fen)}</span>` : ''}<button type="button" data-act="jump" data-i="${i + 1}" class="${i + 1 === line.i ? 'on' : ''}${bad[i] ? ' miss' : ''}">${esc(m.san)}</button></span> `).join('')}</div>`;
}
function mini(fen, side = 'w') {
  const g = new Chess(fen); let h = '';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const x = side === 'w' ? c : 7 - c, y = side === 'w' ? 7 - r : r, p = g.get('abcdefgh'[x] + (y + 1)); h += `<div${(x + y) % 2 ? '' : ' class="d"'}>${p ? `<img alt="" src="${PIECES[p.color + p.type.toUpperCase()]}">` : ''}</div>`; }
  return `<div class="mini" aria-hidden="true">${h}</div>`;
}

const App = {
  mod: null, acts: {},
  start() {
    this.board = new Board($('#board')); this.board.onMove = m => this.mod && this.mod.move(m);
    if (Store.d.set.view === '3d' && !this.board.mode('3d')) Store.d.set.view = '2d';
    Look.apply();
    document.addEventListener('click', e => { const t = e.target.closest('[data-act]'); if (!t || t.disabled) return; const f = (this.mod && this.mod.acts[t.dataset.act]) || this.acts[t.dataset.act]; if (f) { e.preventDefault(); f(t.dataset, t); } });
    document.addEventListener('change', e => { const t = e.target.closest('[data-chg]'); const f = t && this.mod && this.mod.acts[t.dataset.chg]; if (f) f(t); });
    document.addEventListener('keydown', e => { if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || !this.mod) return; const d = { ArrowLeft: 'back', ArrowRight: 'fwd' }[e.key]; if (d && this.mod.acts[d]) { e.preventDefault(); this.mod.acts[d]({}); } });
    addEventListener('hashchange', () => this.route()); this.route();
  },
  route() {
    const [v, a, b] = decodeURIComponent(location.hash.slice(1) || 'home').split('/'), mods = { explore: Explore, practice: Practice, puzzles: Puzzles };
    if (this.mod && this.mod.leave) this.mod.leave(); this.bar(null); this.banner(null); $('#look').hidden = true;
    $$('nav a').forEach(x => x.getAttribute('href') === '#' + v ? x.setAttribute('aria-current', 'page') : x.removeAttribute('aria-current'));
    this.mod = mods[v] || null; $('#home').hidden = !!this.mod; $('#work').hidden = !this.mod;
    if (this.mod) { this.mod.enter(a, b); $('#panel').scrollTop = 0; if (this.board.v3 && Store.d.set.view === '3d') this.board.v3.size(); } else Home.render();
    scrollTo(0, 0);
  },
  tools(btns) {
    const s = Store.d.set;
    $('#tools').innerHTML = btns.concat([['pen', 'Draw', this.board.pen, false, 'Draw arrows. You can also right-click and drag at any time.'], ['view', s.view === '3d' ? '3D on' : '3D', s.view === '3d'], ['look', 'Look'], ['sound', 'Sound', s.sound]]).map(([a, t, p, off, l]) => `<button type="button" data-act="${a}"${l ? ` aria-label="${l}" title="${l}"` : ''}${p === undefined ? '' : ` aria-pressed="${!!p}"`}${off ? ' disabled' : ''}>${t}</button>`).join('');
  },
  /* cp from White's point of view */
  bar(cp, side = 'w') {
    const b = $('#bar'); b.hidden = cp === null; if (cp === null) return; b.classList.toggle('flip', side === 'b');
    $('i', b).style.height = (50 + 50 * (2 / (1 + Math.exp(-cp / 260)) - 1)).toFixed(1) + '%'; $('b', b).textContent = Math.abs(cp) > 9000 ? 'M' : (Math.abs(cp) / 100).toFixed(1);
  },
  banner(html) { const b = $('#banner'); b.hidden = !html; b.innerHTML = html || ''; },
  panel(html, keep) { const p = $('#panel'), y = p.scrollTop; p.innerHTML = html; p.scrollTop = keep ? y : 0; const on = $('.moves .on', p); if (on) { const m = on.closest(".moves"); m.scrollTop = on.offsetTop - m.offsetTop - 40; } }
};
App.acts = {
  view() { const s = Store.d.set, m = s.view === '3d' ? '2d' : '3d'; if (App.board.mode(m)) { s.view = m; Store.save(); Look.apply(); } else App.banner('This browser can’t draw the 3D board. <button class="btn sm" type="button" data-act="nobanner">OK</button>'); App.mod.toolbar(); },
  pen() { App.board.pen = !App.board.pen; App.mod.toolbar(); },
  sound() { Store.d.set.sound = !Store.d.set.sound; Store.save(); App.mod.toolbar(); click(); },
  nobanner() { App.banner(null); },
  pin(d) { const p = Store.d.pins, i = p.indexOf(+d.i); if (i < 0) p.push(+d.i); else p.splice(i, 1); Store.save(); Home.found(); Home.pinned(); },
  wipe(d, el) { if (el.dataset.sure) { try { localStorage.removeItem(Store.k); } catch (e) { /* nothing stored */ } location.reload(); } else { el.dataset.sure = 1; el.textContent = 'Click again to erase all progress'; } }
};

const LOOK = {
  pieces: { cburnett: 'Classic', merida: 'Merida', chessnut: 'Chessnut', mpchess: 'Bold', celtic: 'Celtic', fantasy: 'Fantasy', rhosgfx: 'Soft' },
  theme: { walnut: ['Walnut', '#ecdcb8', '#a9683f'], green: ['Tournament', '#ebecd0', '#6f9151'], blue: ['Lake', '#dee5ea', '#7896ae'], slate: ['Slate', '#d8d4cd', '#7b7672'], rose: ['Rosewood', '#f0d8c4', '#8a3f35'] },
  mat: { wood: 'Boxwood and walnut', ivory: 'Ivory and ebony', marble: 'Marble', metal: 'Brass and steel', red: 'Ivory and red' }
};
const Look = {
  apply() {
    const s = Store.d.set, t = LOOK.theme[s.theme] || LOOK.theme.walnut, r = document.documentElement.style; r.setProperty('--sl', t[1]); r.setProperty('--sd', t[2]);
    PIECES = PIECE_SETS[s.pieces] || PIECE_SETS.cburnett; const b = App.board; if (!b) return;
    b.v2.reskin(); if (b.v3) b.v3.reskin(s.mat, t[1], t[2]); if (b.g) b.view.render(b.st, b.g);
  },
  html() {
    const s = Store.d.set, on = (k, v) => `type="button" data-act="setlook" data-k="${k}" data-v="${v}" aria-pressed="${s[k] === v}"`;
    return `<div class="row sp"><h3>Pieces (2D)</h3><button class="btn sm" type="button" data-act="look">Done</button></div><div class="opts">${Object.entries(LOOK.pieces).map(([k, n]) => `<button ${on('pieces', k)}><span class="pp"><img alt="" src="${PIECE_SETS[k].wN}"><img alt="" src="${PIECE_SETS[k].bQ}"></span>${n}</button>`).join('')}</div>
    <h3>Board</h3><div class="opts">${Object.entries(LOOK.theme).map(([k, t]) => `<button ${on('theme', k)}><span class="sw" style="background:linear-gradient(90deg,${t[1]} 50%,${t[2]} 50%)"></span>${t[0]}</button>`).join('')}</div>
    <h3>Pieces (3D)</h3><div class="opts">${Object.entries(LOOK.mat).map(([k, n]) => `<button ${on('mat', k)}>${n}</button>`).join('')}</div>`;
  }
};
Object.assign(App.acts, {
  look() { const l = $('#look'); l.hidden = !l.hidden; if (!l.hidden) { l.innerHTML = Look.html(); $('button', l).focus(); } },
  setlook(d) { Store.d.set[d.k] = d.v; Store.save(); if (d.k === 'mat' && Store.d.set.view !== '3d') App.acts.view(); Look.apply(); $('#look').innerHTML = Look.html(); const b = $(`#look [data-v="${d.v}"]`); if (b) b.focus(); }
});

const Home = {
  tab: id => { const b = Books.get(id), l = b.lines[0], g = new Chess(); l.sans.slice(0, { kid: 10, scotch: 7 }[id] || 8).forEach(s => g.move(s)); return mini(g.fen(), b.side); },
  meter(id) { const s = Books.stats(id); return `<div class="meter" role="img" aria-label="${s.known} of ${s.total} moves known"><i style="width:${s.known / s.total * 100}%"></i></div><p class="kick">${s.known} of ${s.total} moves known${s.due ? `, ${s.due} due for review` : ''}</p>`; },
  render() {
    const [a, b, ...rest] = COURSES, tried = Object.keys(Store.d.mastery).length;
    const f = c => `<article class="fc">${this.tab(c.id)}<div class="tx"><p class="kick">You play ${sideName(c.side)}</p><h2>${esc(c.name)}</h2><p>${esc(c.tag)}</p>${this.meter(c.id)}<div class="row"><a class="btn pri" href="#practice/${c.id}">Practice</a><a class="btn" href="#explore/${c.id}">Explore</a><a class="btn" href="#puzzles/${c.id}">Puzzles</a></div></div></article>`;
    $('#home').innerHTML = `<section class="intro"><div><h1>${tried ? 'Welcome back to the board' : 'Learn your openings by playing them'}</h1><p>Explore a line and the ideas behind it. Then practice against an opponent who varies the replies, and solve puzzles from the same positions.</p></div></section>
    <section class="feat">${f(a)}${f(b)}</section>
    <section><h2>More openings to learn</h2><div class="lib" style="margin-top:18px">${rest.map(c => { const s = Books.stats(c.id); return `<article>${this.tab(c.id)}<div><h3>${esc(c.name)}</h3><p>As ${sideName(c.side)}. ${s.tried ? `${s.known} of ${s.total} moves known.` : esc(c.tag)}</p><div class="row"><a class="ghost" href="#explore/${c.id}">Explore</a><a class="ghost" href="#practice/${c.id}">Practice</a></div></div></article>`; }).join('')}</div></section>
    <section class="find"><h2>Find any opening</h2><label for="q" style="color:#e6d5b8">Search ${NAMES.length.toLocaleString('en')} named openings and variations. You can explore or practice each one.</label><input id="q" type="search" placeholder="Try Vienna, Dutch, B90 or Smith-Morra" autocomplete="off"><ul id="found"></ul><div id="pinned"></div></section>
    <section class="foot"><span>Progress is saved in this browser.</span><button class="ghost" type="button" data-act="wipe">Erase progress</button><span>Opening names and puzzles: Lichess (CC0). Engine: Stockfish (GPL). Piece artists and licences are in the README.</span></section>`;
    $('#q').addEventListener('input', () => this.found()); this.pinned();
  },
  item(i) { const n = NAMES[i], on = Store.d.pins.includes(i); return `<li><div>${esc(n[1])}<small>${n[0]}: ${esc(this.nums(n[2]))}</small></div><div class="row" style="flex-wrap:nowrap;gap:6px"><a class="ghost" href="#explore/n${i}">Explore</a><a class="ghost" href="#practice/n${i}">Practice</a><button class="ghost" type="button" data-act="pin" data-i="${i}" aria-pressed="${on}">${on ? 'Saved' : 'Save'}</button></div></li>`; },
  nums: s => s.split(' ').map((m, i) => (i % 2 ? '' : i / 2 + 1 + '.') + m).join(' '),
  found() { const q = $('#q'); if (!q) return; const r = Names.search(q.value.trim()); $('#found').innerHTML = q.value.trim() ? r.map(i => this.item(i)).join('') || '<li>No opening matches. Try fewer letters.</li>' : ''; },
  pinned() { const p = $('#pinned'); if (p) p.innerHTML = Store.d.pins.length ? `<h3 style="margin:10px 0">Saved openings</h3><ul>${Store.d.pins.map(i => this.item(i)).join('')}</ul>` : ''; }
};
/* "kid" is a course; "n123" is a named opening from the Lichess list, trained from its own move order. */
function resolve(id) {
  if (Books.course(id)) return { id, course: Books.course(id), book: Books.get(id), name: Books.course(id).name, side: Books.course(id).side };
  if (/^n\d+$/.test(id || '') && NAMES[+id.slice(1)]) { const n = NAMES[+id.slice(1)], sans = n[2].split(' '); return { id, named: true, sans, name: n[1], eco: n[0], side: sans.length % 2 ? 'w' : 'b' }; }
  return null;
}
const courseOptions = sel => COURSES.map(c => `<option value="${c.id}"${c.id === sel ? ' selected' : ''}>${esc(c.name)} (${sideName(c.side)})</option>`).join('');
