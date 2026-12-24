/* Explains any legal move in words, by looking at the board before and after it. */
'use strict';
const Explain = (() => {
  const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }, VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
  const xy = s => [s.charCodeAt(0) - 97, +s[1] - 1], sq = (x, y) => x < 0 || x > 7 || y < 0 || y > 7 ? null : String.fromCharCode(97 + x) + (y + 1);
  const RAYS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] }; RAYS.q = RAYS.b.concat(RAYS.r);
  const KN = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  function attacks(g, s) {
    const p = g.get(s); if (!p) return []; const [x, y] = xy(s), out = [];
    if (p.type === 'p') { const d = p.color === 'w' ? 1 : -1; out.push(sq(x - 1, y + d), sq(x + 1, y + d)); }
    else if (p.type === 'n') KN.forEach(([a, b]) => out.push(sq(x + a, y + b)));
    else if (p.type === 'k') RAYS.q.forEach(([a, b]) => out.push(sq(x + a, y + b)));
    else for (const [a, b] of RAYS[p.type]) for (let i = 1; i < 8; i++) { const t = sq(x + a * i, y + b * i); if (!t) break; out.push(t); if (g.get(t)) break; }
    return out.filter(Boolean);
  }
  const all = []; for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) all.push(sq(x, y));
  const guards = (g, t, color) => all.filter(s => { const p = g.get(s); return p && p.color === color && s !== t && attacks(g, s).includes(t); });
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  /* what the side to move can win by capturing on t, playing out all recaptures */
  function see(g, t) {
    const v = VAL[g.get(t).type], ms = g.moves({ verbose: true }).filter(m => m.to === t && m.captured).sort((a, b) => VAL[a.piece] - VAL[b.piece]); if (!ms.length) return 0;
    g.move(ms[0]); const r = Math.max(0, v - see(g, t)); g.undo(); return r;
  }
  function move(fen, san) {
    const g = new Chess(fen), m = g.move(san); if (!m) return null;
    const me = m.color, op = me === 'w' ? 'b' : 'w', home = me === 'w' ? '1' : '8', does = [], aims = [];
    if (g.in_checkmate()) return { m, does: ['It is checkmate.'], aims };
    if (m.flags.includes('k')) does.push('Castles short, so the king is safe and the rook joins the game.');
    else if (m.flags.includes('q')) does.push('Castles long, which puts the rook on the d-file at once.');
    else if (m.captured) {
      const net = VAL[m.captured] - see(g, m.to), safe = !g.moves({ verbose: true }).some(x => x.to === m.to);
      does.push(`Takes the ${NAME[m.captured]} on ${m.to}` + (safe ? ', and nothing can recapture.' : net < 0 ? '. It gives up material on purpose, so look for the follow-up.' : net === 0 ? ', offering a trade.' : '.'));
    } else if (m.piece === 'p') {
      if (/^[de][45]$/.test(m.to)) does.push('Claims space in the center.');
      else if ('bg'.includes(m.to[0]) && (me === 'w' ? '3' : '6') === m.to[1] && ['n', 'b'].includes((g.get(m.to[0] + (me === 'w' ? '2' : '7')) || g.get((m.to[0] === 'g' ? 'f' : 'c') + home) || {}).type)) does.push('Makes room for a bishop on the long diagonal.');
      else if (attacks(g, m.to).some(t => /^[de][45]$/.test(t))) does.push(`Fights for the center by controlling ${list(attacks(g, m.to).filter(t => /^[c-f][45]$/.test(t)))}.`);
      else does.push('Gains space and takes squares away from the other side.');
    } else if ('nb'.includes(m.piece) && m.from[1] === home) does.push(`Develops the ${NAME[m.piece]} from the back rank.`);
    else if (m.piece === 'r' && !all.some(s => s[0] === m.to[0] && (g.get(s) || {}).type === 'p' && g.get(s).color === me)) does.push('Puts the rook on an open file.');
    else {
      const ctr = attacks(g, m.to).filter(t => /^[c-f][3-6]$/.test(t) && !(g.get(t) && g.get(t).color === me)).slice(0, 3);
      does.push(m.piece === 'k' ? `Steps the king to ${m.to}, out of the way of trouble.` : ctr.length ? `Repositions the ${NAME[m.piece]} to ${m.to}, where it covers ${list(ctr)}.` : `Repositions the ${NAME[m.piece]} to ${m.to}.`);
    }
    if (g.in_check()) does.push('It comes with check, so the reply is limited.');
    for (const t of attacks(g, m.to)) {
      const p = g.get(t); if (!p || p.color !== op || p.type === 'k') continue;
      if (!guards(g, t, op).length) aims.push(`the undefended ${NAME[p.type]} on ${t}`);
      else if (VAL[p.type] > VAL[m.piece]) aims.push(`the ${NAME[p.type]} on ${t}`);
      else if (p.type === 'p' && 'cdef'.includes(t[0])) aims.push(`the ${t} pawn`);
    }
    /* pieces uncovered by the move */
    const b = new Chess(fen);
    for (const s of all) {
      const p = g.get(s); if (!p || p.color !== me || s === m.to || !'brq'.includes(p.type)) continue;
      const was = attacks(b, s), now = attacks(g, s).filter(t => !was.includes(t));
      if (now.length >= 3 && was.length < 5) does.push(`Opens a path for the ${NAME[p.type]} on ${s}.`);
      for (const t of now) { const q = g.get(t); if (q && q.color === op && q.type !== 'k' && (!guards(g, t, op).length || VAL[q.type] > VAL[p.type])) aims.push(`the ${NAME[q.type]} on ${t}, now exposed to the ${NAME[p.type]} on ${s}`); }
    }
    return { m, does: [...new Set(does)].slice(0, 3), aims: [...new Set(aims)].slice(0, 3), aimText: list([...new Set(aims)].slice(0, 3)) };
  }
  return { move, list, NAME };
})();
const THEMES = {
  fork: ['Fork', 'One piece attacks two targets at once.'], pin: ['Pin', 'A piece can’t move because something more valuable stands behind it.'], skewer: ['Skewer', 'The valuable piece in front must move and exposes the one behind.'],
  discoveredAttack: ['Discovered attack', 'Moving one piece uncovers an attack from another.'], discoveredCheck: ['Discovered check', 'The moving piece is free to do damage, because the king must answer the check.'], doubleCheck: ['Double check', 'Two pieces give check, so the king has to move.'],
  sacrifice: ['Sacrifice', 'Material is given up for something bigger.'], attraction: ['Attraction', 'An enemy piece is pulled onto a bad square.'], deflection: ['Deflection', 'A defender is dragged away from its job.'], hangingPiece: ['Hanging piece', 'Something is not defended well enough.'],
  trappedPiece: ['Trapped piece', 'A piece has no safe square left.'], intermezzo: ['In-between move', 'A stronger move comes before the expected recapture.'], capturingDefender: ['Remove the defender', 'Take the piece that holds everything together.'], attackingF2F7: ['Attack on f2 or f7', 'The weakest square near an uncastled king.'],
  kingsideAttack: ['Kingside attack', 'Pieces gather around the castled king.'], queensideAttack: ['Queenside attack', 'The target is a king on the queenside.'], exposedKing: ['Exposed king', 'The king lacks cover and can be chased.'], smotheredMate: ['Smothered mate', 'The king is boxed in by its own pieces.'], mate: ['Checkmate', 'The line ends in mate.'],
  clearance: ['Clearance', 'A square or line is vacated for another piece.'], advancedPawn: ['Advanced pawn', 'A far-advanced pawn does the work.'], backRankMate: ['Back-rank mate', 'The king has no escape from the last rank.'], defensiveMove: ['Defensive move', 'A precise move that holds everything.'], quietMove: ['Quiet move', 'No check or capture, but a big threat.'], promotion: ['Promotion', 'A pawn reaches the last rank.'],
  mateIn1: ['Mate in 1', 'One move ends it.'], mateIn2: ['Mate in 2', 'Two moves end it.'], mateIn3: ['Mate in 3', 'Three moves end it.'], mateIn4: ['Mate in 4', 'Four moves end it.'], crushing: ['Winning advantage', 'You end up clearly winning.'], advantage: ['Advantage', 'You come out with a solid edge.']
};
