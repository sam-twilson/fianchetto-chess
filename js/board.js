/* One board, two views (2D and 3D). Set state with board.set({...}); moves come back through onMove. */
'use strict';
const PNAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
class Board {
  constructor(host) {
    this.host = host; this.st = { fen: START, side: 'w', last: null, arrows: [], marks: {}, movable: null };
    this.sel = null; this.onMove = () => {}; this.promo = $('#promo');
    this.v2 = new View2D(this); this.v3 = null; this.view = this.v2; this.v2.show(true); this.cursor = null;
    host.addEventListener('keydown', e => this.keys(e));
    this.shapes = []; this.pen = false;
    host.addEventListener('contextmenu', e => e.preventDefault());
    host.addEventListener('pointerdown', e => this.penDown(e), true);
  }
  set(o) {
    if (o.fen && o.fen !== this.st.fen) this.shapes = [];
    Object.assign(this.st, o); this.g = new Chess(this.st.fen); this.sel = null; this.view.render(this.st, this.g); this.view.user(this.shapes);
  }
  /* Your own arrows and circles: right-drag, or left-drag while the Draw button is on. A plain click clears them. */
  penDown(e) {
    if (!this.promo.hidden) return;
    if (e.button !== 2 && !(this.pen && e.button === 0)) { if (e.button === 0) this.wipe(); return; }
    e.preventDefault(); e.stopPropagation(); const from = this.view.sq(e); if (!from) return;
    const kind = e.ctrlKey ? 'u-red' : e.shiftKey ? 'u-green' : e.altKey ? 'u-blue' : 'u-gold', h = this.host; let to = from;
    try { h.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    const show = () => this.view.user(this.shapes.concat({ from, to, kind }));
    const mv = e => { const s = this.view.sq(e); if (s !== to) { to = s; if (to) show(); else this.view.user(this.shapes); } };
    const up = e => {
      ['pointermove', 'pointerup', 'pointercancel'].forEach(t => h.removeEventListener(t, t === 'pointermove' ? mv : up));
      if (e.type === 'pointerup' && to) {
        const i = this.shapes.findIndex(a => a.from === from && a.to === to), old = i < 0 ? null : this.shapes.splice(i, 1)[0];
        if (!old || old.kind !== kind) this.shapes.push({ from, to, kind });
      }
      this.view.user(this.shapes);
    };
    h.addEventListener('pointermove', mv); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up); show();
  }
  wipe() { if (this.shapes.length) { this.shapes = []; this.view.user(this.shapes); } }
  mode(m) {
    if (m === '3d' && !this.v3) {
      if (!window.THREE) return false;
      try { this.v3 = new View3D(this); } catch (e) { console.warn(e); this.v3 = null; return false; }
    }
    this.view.show(false); this.view = m === '3d' ? this.v3 : this.v2; this.view.show(true); this.host.dataset.view = m; if (this.g) { this.view.render(this.st, this.g); this.view.user(this.shapes); } return true;
  }
  can(s) { const p = this.g.get(s); return p && p.color === this.g.turn() && (this.st.movable === 'both' || this.st.movable === p.color); }
  targets(s) { return this.can(s) ? this.g.moves({ square: s, verbose: true }) : []; }
  tap(s) {
    if (this.sel && this.sel !== s && this.targets(this.sel).some(m => m.to === s)) { const f = this.sel; this.pickSel(null); this.tryMove(f, s); return; }
    this.pickSel(this.sel === s ? null : this.can(s) ? s : null);
  }
  pickSel(s) { this.sel = s; this.view.select(s, s ? this.targets(s) : []); }
  async tryMove(from, to) {
    const ms = this.targets(from).filter(m => m.to === to); if (!ms.length) { this.pickSel(null); return false; }
    let promotion; if (ms[0].promotion) { promotion = await this.askPromo(ms[0].color); if (!promotion) { this.set({}); return false; } }
    this.pickSel(null); this.onMove({ from, to, promotion }); return true;
  }
  askPromo(c) {
    return new Promise(res => {
      this.promo.innerHTML = 'qrbn'.split('').map(p => `<button type="button" data-p="${p}" aria-label="Promote to ${PNAME[p]}"><img alt="" src="${PIECES[c + p.toUpperCase()]}"></button>`).join('');
      this.promo.hidden = false; $('button', this.promo).focus();
      const done = v => { this.promo.hidden = true; this.promo.onclick = this.promo.onkeydown = null; res(v); };
      this.promo.onclick = e => { const b = e.target.closest('button'); done(b ? b.dataset.p : null); };
      this.promo.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    });
  }
  keys(e) {
    const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d && e.shiftKey) {
      e.preventDefault(); e.stopPropagation(); const f = this.st.side === 'w' ? 1 : -1; let [x, y] = this.cursor || (f > 0 ? [4, 1] : [4, 6]);
      if (this.cursor) { x = Math.max(0, Math.min(7, x + d[0] * f)); y = Math.max(0, Math.min(7, y + d[1] * f)); }
      this.cursor = [x, y]; const s = 'abcdefgh'[x] + (y + 1), p = this.g.get(s); this.view.focus(s);
      $('#live').textContent = s + (p ? `, ${p.color === 'w' ? 'white' : 'black'} ${PNAME[p.type]}` : ', empty');
    } else if ((e.key === 'Enter' || e.key === ' ') && this.cursor && e.target === this.host) { e.preventDefault(); this.tap('abcdefgh'[this.cursor[0]] + (this.cursor[1] + 1)); }
    else if (e.key === 'Escape') { this.pickSel(null); this.wipe(); }
  }
}

/* Works out which pieces slid where between two positions, so both views can animate. */
function diffPieces(live, g, last) {
  const want = {}; for (const r of '12345678') for (const f of 'abcdefgh') { const p = g.get(f + r); if (p) want[f + r] = p.color + p.type.toUpperCase(); }
  const free = [], need = [];
  for (const s in live) if (live[s].code !== want[s]) free.push(s);
  for (const s in want) if (!live[s] || live[s].code !== want[s]) need.push(s);
  const mv = [], add = [];
  need.sort((a, b) => (last && b === last[1]) - (last && a === last[1]));
  for (const t of need) {
    let i = free.findIndex(s => live[s].code === want[t] && last && s === last[0]);
    if (i < 0) i = free.findIndex(s => live[s].code === want[t]);
    if (i >= 0) mv.push([free.splice(i, 1)[0], t]); else add.push([t, want[t]]);
  }
  return { mv, add, gone: free };
}

class View2D {
  constructor(b) {
    this.b = b; this.el = document.createElement('div'); this.el.className = 'b2';
    this.el.innerHTML = '<div class="sqs"></div><div class="pcs"></div><svg class="arr" viewBox="0 0 8 8" aria-hidden="true"></svg><svg class="arr" viewBox="0 0 8 8" aria-hidden="true"></svg>';
    b.host.append(this.el); this.live = {}; this.side = null; [this.sqs, this.pcs, this.svg, this.mine] = this.el.children;
    this.el.addEventListener('pointerdown', e => this.down(e));
  }
  show(v) { this.el.hidden = !v; if (v) { Object.values(this.live).forEach(p => p.el.remove()); this.live = {}; } }
  at(s) { const x = s.charCodeAt(0) - 97, y = s[1] - 1; return this.side === 'w' ? [x, 7 - y] : [7 - x, y]; }
  squares() {
    let h = ''; for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const x = this.side === 'w' ? c : 7 - c, y = this.side === 'w' ? 7 - r : r, s = 'abcdefgh'[x] + (y + 1);
      h += `<div data-s="${s}" class="${(x + y) % 2 ? 'l' : 'd'}">${c === 0 ? `<i class="r">${y + 1}</i>` : ''}${r === 7 ? `<i class="f">${s[0]}</i>` : ''}</div>`;
    } this.sqs.innerHTML = h;
  }
  reskin() { for (const s in this.live) this.live[s].el.src = PIECES[this.live[s].code]; }
  place(el, s) { const [x, y] = this.at(s); el.style.transform = `translate(${x * 100}%,${y * 100}%)`; }
  render(st, g) {
    if (this.side !== st.side) { this.side = st.side; this.squares(); this.pcs.classList.add('snap'); for (const s in this.live) this.place(this.live[s].el, s); this.pcs.offsetWidth; this.pcs.classList.remove('snap'); }
    const d = diffPieces(this.live, g, st.last), nl = {};
    d.gone.forEach(s => { this.live[s].el.remove(); });
    const moved = new Set(d.mv.map(m => m[0])), gone = new Set(d.gone);
    for (const s in this.live) if (!moved.has(s) && !gone.has(s)) { nl[s] = this.live[s]; this.place(nl[s].el, s); }
    d.mv.forEach(([a, t]) => { nl[t] = this.live[a]; this.place(nl[t].el, t); });
    d.add.forEach(([t, code]) => { const el = document.createElement('img'); el.src = PIECES[code]; el.alt = ''; el.draggable = false; this.pcs.append(el); this.place(el, t); nl[t] = { el, code }; });
    this.live = nl;
    const ck = g.in_check() ? Object.keys(nl).find(s => nl[s].code === g.turn() + 'K') : null;
    for (const q of this.sqs.children) { const s = q.dataset.s; q.classList.toggle('last', !!st.last && st.last.includes(s)); q.classList.toggle('chk', s === ck); q.classList.remove('sel', 'dot', 'ring', 'cur'); ['good', 'bad', 'hint'].forEach(k => q.classList.toggle(k, st.marks[s] === k)); }
    this.arrows(st.arrows);
  }
  arrows(as) {
    const c = s => this.at(s).map(v => v + .5);
    this.svg.innerHTML = as.map(a => {
      const [x1, y1] = c(a.from), [x2, y2] = c(a.to), L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L, w = a.dim ? .06 : .085, h = a.dim ? .24 : .32, ex = x2 - ux * .12, ey = y2 - uy * .12, bx = ex - ux * h, by = ey - uy * h, sx = x1 + ux * .3, sy = y1 + uy * .3, nx = -uy, ny = ux, p = (x, y, k) => `${(x + nx * k).toFixed(3)} ${(y + ny * k).toFixed(3)}`;
      return `<path class="${a.kind || ''}${a.dim ? ' dim' : ''}" d="M${p(sx, sy, w)}L${p(bx, by, w)}L${p(bx, by, h * .62)}L${p(ex, ey, 0)}L${p(bx, by, -h * .62)}L${p(bx, by, -w)}L${p(sx, sy, -w)}Z"/>`;
    }).join('');
  }
  /* arrows you draw: knight moves bend, like the piece does */
  user(list) {
    const c = s => this.at(s).map(v => v + .5);
    this.mine.innerHTML = list.map(a => {
      const [x1, y1] = c(a.from), [x2, y2] = c(a.to); if (a.from === a.to) return `<circle class="${a.kind}" cx="${x1}" cy="${y1}" r=".45"/>`;
      const dx = x2 - x1, dy = y2 - y1, kn = Math.abs(dx * dy) === 2, [mx, my] = kn ? (Math.abs(dx) > Math.abs(dy) ? [x2, y1] : [x1, y2]) : [x1, y1];
      const L = Math.hypot(x2 - mx, y2 - my), ux = (x2 - mx) / L, uy = (y2 - my) / L, bx = x2 - ux * .36, by = y2 - uy * .36, sL = Math.hypot(mx - x1, my - y1), [sx, sy] = kn ? [x1 + (mx - x1) / sL * .3, y1 + (my - y1) / sL * .3] : [x1 + ux * .3, y1 + uy * .3];
      return `<g class="${a.kind}"><path class="ln" d="M${sx} ${sy}${kn ? `L${mx} ${my}` : ''}L${bx} ${by}"/><path class="hd" d="M${x2} ${y2}L${bx - uy * .25} ${by + ux * .25}L${bx + uy * .25} ${by - ux * .25}Z"/></g>`;
    }).join('');
  }
  select(s, ms) { for (const q of this.sqs.children) { const t = q.dataset.s, m = ms.find(m => m.to === t); q.classList.toggle('sel', t === s); q.classList.toggle('dot', !!m && !m.captured); q.classList.toggle('ring', !!m && !!m.captured); } }
  focus(s) { for (const q of this.sqs.children) q.classList.toggle('cur', q.dataset.s === s); }
  sq(e) { const r = this.el.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return null; return this.side === 'w' ? 'abcdefgh'[x] + (8 - y) : 'abcdefgh'[7 - x] + (y + 1); }
  down(e) {
    if (e.button) return; const s = this.sq(e), b = this.b; if (!s) return;
    if (!b.can(s)) { b.tap(s); return; }
    e.preventDefault(); b.host.focus({ preventScroll: true });
    const was = b.sel === s, p = this.live[s], x0 = e.clientX, y0 = e.clientY; let drag = false;
    b.pickSel(s); try { this.el.setPointerCapture(e.pointerId); } catch (_) { /* synthetic pointer */ }
    const mv = e => {
      if (!drag && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return; drag = true; const r = this.el.getBoundingClientRect(), u = r.width / 8;
      p.el.classList.add('drag'); p.el.style.transform = `translate(${e.clientX - r.left - u / 2}px,${e.clientY - r.top - u / 2}px) scale(1.12)`;
    };
    const up = e => {
      this.el.removeEventListener('pointermove', mv); this.el.removeEventListener('pointerup', up); this.el.removeEventListener('pointercancel', up); p.el.classList.remove('drag');
      if (drag) { const t = e.type === 'pointerup' && this.sq(e); if (t && t !== s && b.targets(s).some(m => m.to === t)) { this.pcs.classList.add('snap'); this.place(p.el, t); this.pcs.offsetWidth; this.pcs.classList.remove('snap'); b.tryMove(s, t); } else { this.place(p.el, s); b.pickSel(null); } }
      else if (was) b.pickSel(null);
    };
    this.el.addEventListener('pointermove', mv); this.el.addEventListener('pointerup', up); this.el.addEventListener('pointercancel', up);
  }
}
