/* Stockfish 18 lite in a worker. The wasm is embedded so the app also runs from a double-clicked file. */
'use strict';
const Engine = {
  w: null, ready: null, job: null, queue: [], failed: false,
  init() {
    if (this.ready) return this.ready;
    return this.ready = new Promise((ok, bad) => {
      const s = document.createElement('script'); s.src = 'vendor/stockfish.embedded.js';
      s.onerror = () => bad(new Error('engine file missing'));
      s.onload = () => {
        /* the worker carries its own wasm: from file:// it may not fetch anything, not even a blob */
        const boot = ["{const b=Uint8Array.from(atob('", SF_WASM, "'),c=>c.charCodeAt(0));self.fetch=()=>Promise.resolve(new Response(b,{headers:{'Content-Type':'application/wasm','Content-Length':String(b.length)}}))}\n", SF_JS];
        const js = URL.createObjectURL(new Blob(boot, { type: 'text/javascript' }));
        window.SF_WASM = window.SF_JS = null;
        const w = this.w = new Worker(js + '#engine.wasm');
        setTimeout(() => bad(new Error('engine did not start')), 30000);
        w.onerror = e => { this.failed = true; bad(new Error(e.message || 'engine failed')); };
        w.onmessage = e => {
          const l = typeof e.data === 'string' ? e.data : '';
          if (l === 'uciok') { w.postMessage('setoption name Hash value 32'); w.postMessage('isready'); }
          else if (l === 'readyok') { ok(); }
          else this.line(l);
        };
        w.postMessage('uci');
      };
      document.head.append(s);
    }).catch(e => { this.failed = true; throw e; });
  },
  /* opts: depth, ms, multi, elo, onInfo, tag. Resolves to [{cp, mate, pv}] from the side to move, or null if cancelled. */
  async go(fen, opts = {}) {
    await this.init();
    return new Promise(res => { this.queue.push({ fen, opts, res, out: [] }); this.pump(); });
  },
  cancel(tag) {
    this.queue = this.queue.filter(j => j.opts.tag !== tag || (j.res(null), false));
    if (this.job && this.job.opts.tag === tag && !this.job.dead) { this.job.dead = true; this.w.postMessage('stop'); }
  },
  pump() {
    if (this.job || !this.queue.length) return;
    const j = this.job = this.queue.shift(), o = j.opts, p = s => this.w.postMessage(s);
    p('setoption name MultiPV value ' + (o.multi || 1));
    p('setoption name UCI_LimitStrength value ' + (o.elo ? 'true' : 'false'));
    if (o.elo) p('setoption name UCI_Elo value ' + o.elo);
    p('position fen ' + j.fen);
    p('go' + (o.depth ? ' depth ' + o.depth : '') + (o.ms ? ' movetime ' + o.ms : ''));
  },
  line(l) {
    const j = this.job; if (!j) return;
    if (l.startsWith('info ') && l.includes(' pv ') && !/ (upper|lower)bound /.test(l)) {
      const m = l.match(/ depth (\d+).* score (cp|mate) (-?\d+).* pv (.+)/); if (!m) return;
      const i = +(l.match(/ multipv (\d+)/) || [0, 1])[1] - 1;
      j.out[i] = { depth: +m[1], cp: m[2] === 'cp' ? +m[3] : null, mate: m[2] === 'mate' ? +m[3] : null, pv: m[4].trim().split(' ') };
      if (j.opts.onInfo && !j.dead) j.opts.onInfo(j.out.filter(Boolean));
    } else if (l.startsWith('bestmove')) {
      const best = l.split(' ')[1]; this.job = null;
      const out = j.out.filter(Boolean); out.best = best === '(none)' ? null : best;
      j.res(j.dead ? null : out); this.pump();
    }
  }
};
/* score helpers: everything below is centipawns, mate folded in */
const val = r => r.mate != null ? (r.mate > 0 ? 10000 - r.mate : -10000 - r.mate) : r.cp;
const fmtScore = cp => Math.abs(cp) > 9000 ? (cp > 0 ? '#' : '-#') + (10000 - Math.abs(cp)) : (cp > 0 ? '+' : cp < 0 ? '−' : '') + (Math.abs(cp) / 100).toFixed(1);
function pvToSan(fen, pv, n = 6) {
  const g = new Chess(fen), out = [];
  for (const u of pv.slice(0, n)) { const f = g.fen(), m = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!m) break; out.push({ ...m, fen: f }); }
  return out;
}
const sanLine = ms => ms.map((m, i) => (m.color === 'w' || !i ? moveNo(m.fen) : '') + m.san).join(' ');
