/* 3D view, drawn with three.js. Pieces are lathe-turned; the knight is an extruded profile. */
'use strict';
class View3D {
  constructor(b) {
    this.b = b; this.el = document.createElement('div'); this.el.className = 'b3'; b.host.append(this.el);
    const T = THREE, r = this.r = new T.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap; r.outputEncoding = T.sRGBEncoding;
    this.el.append(r.domElement); const s = this.s = new T.Scene(); this.cam = new T.PerspectiveCamera(33, 1, .1, 100);
    s.add(new T.HemisphereLight(0xfff1dc, 0x3a2216, .42)); const key = new T.DirectionalLight(0xffe9cb, .82); key.position.set(-5, 11, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 }); key.shadow.bias = -.0006; key.shadow.radius = 4; s.add(key);
    const rim = new T.DirectionalLight(0xc9d6ff, .22); rim.position.set(6, 5, -6); s.add(rim);
    const mat = (c, o = {}) => new T.MeshStandardMaterial({ color: new T.Color(c).convertSRGBToLinear(), roughness: .45, metalness: .04, ...o });
    this.m = { w: mat(0xf0e2c4), b: mat(0x3b2419, { roughness: .38 }), l: mat(0xe9d7b3, { roughness: .6 }), d: mat(0x9a5a35, { roughness: .6 }) };
    const frame = new T.Mesh(new T.BoxGeometry(9, .5, 9), mat(0x4a291a, { roughness: .5 })); frame.position.y = -.31; frame.receiveShadow = true; s.add(frame);
    this.tiles = {}; const g = new T.BoxGeometry(1, .1, 1);
    for (let x = 0; x < 8; x++) for (let y = 0; y < 8; y++) { const t = new T.Mesh(g, ((x + y) % 2 ? this.m.l : this.m.d).clone()); t.position.set(x - 3.5, -.05, 3.5 - y); t.receiveShadow = true; t.userData.s = 'abcdefgh'[x] + (y + 1); s.add(t); this.tiles[t.userData.s] = t; }
    this.labels(); this.geo = {}; this.live = {}; this.fx = new T.Group(); this.ar = new T.Group(); this.mine = new T.Group(); s.add(this.fx, this.ar, this.mine);
    this.yaw = 0; this.pitch = .98; this.dist = 1; this.side = null; this.anim = []; this.ray = new T.Raycaster();
    new ResizeObserver(() => this.size()).observe(this.el); this.input();
  }
  reskin(mat, light, dark) {
    const M = { wood: [[0xf0e2c4, .45, .04], [0x3b2419, .38, .04]], ivory: [[0xfbf6ea, .3, .02], [0x17130f, .28, .05]], marble: [[0xf4f3f0, .16, .05], [0x3d4643, .16, .08]], metal: [[0xd9a94e, .3, .55], [0x59636e, .32, .55]], red: [[0xf7efdc, .32, .02], [0x8e1f17, .32, .04]] }[mat] || [];
    ['w', 'b'].forEach((k, i) => { if (!M[i]) return; this.m[k].color.setHex(M[i][0]).convertSRGBToLinear(); this.m[k].roughness = M[i][1]; this.m[k].metalness = M[i][2]; });
    for (const s in this.tiles) this.tiles[s].material.color.set((s.charCodeAt(0) - 97 + +s[1] - 1) % 2 ? light : dark).convertSRGBToLinear();
    this.draw();
  }
  labels() {
    const T = THREE, mk = (t, x, z) => { const c = document.createElement('canvas'); c.width = c.height = 64; const k = c.getContext('2d'); k.fillStyle = '#e8cf9f'; k.font = '500 42px Newsreader,Georgia,serif'; k.textAlign = 'center'; k.textBaseline = 'middle'; k.fillText(t, 32, 34); const m = new T.Mesh(new T.PlaneGeometry(.42, .42), new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true })); m.rotation.x = -Math.PI / 2; m.position.set(x, -.05, z); this.s.add(m); (this.lab = this.lab || []).push(m); };
    for (let i = 0; i < 8; i++) { mk('abcdefgh'[i], i - 3.5, 4.25); mk('abcdefgh'[i], i - 3.5, -4.25); mk(String(i + 1), -4.25, 3.5 - i); mk(String(i + 1), 4.25, 3.5 - i); }
  }
  piece(code) {
    const T = THREE, t = code[1], P = {
      P: [[.3, 0], [.31, .06], [.25, .12], [.15, .2], [.1, .38], [.17, .42], [.1, .45]], R: [[.34, 0], [.35, .08], [.28, .15], [.2, .24], [.17, .55], [.25, .62], [.25, .8], [.16, .8], [.16, .74], [0, .74]],
      N: [[.34, 0], [.35, .08], [.28, .15], [.24, .22], [0, .23]], B: [[.34, 0], [.35, .08], [.27, .15], [.15, .26], [.11, .56], [.2, .61], [.12, .65], [.17, .76], [.14, .88], [.05, .98], [0, 1]],
      Q: [[.37, 0], [.38, .09], [.29, .17], [.17, .3], [.12, .74], [.22, .8], [.13, .85], [.22, 1.1], [.16, 1.07], [.06, 1.12], [0, 1.12]], K: [[.38, 0], [.39, .09], [.3, .17], [.18, .3], [.14, .78], [.24, .84], [.14, .89], [.21, 1.13], [.08, 1.18], [0, 1.18]]
    };
    if (!this.geo[t]) {
      const g = this.geo[t] = [new T.LatheGeometry(P[t].map(p => new T.Vector2(...p)), 36)], ball = (r, y, x = 0, z = 0) => { const b = new T.SphereGeometry(r, 18, 14); b.translate(x, y, z); g.push(b); }, box = (w, h, d, x, y, z, ry = 0) => { const b = new T.BoxGeometry(w, h, d); b.rotateY(ry); b.translate(x, y, z); g.push(b); };
      if (t === 'P') ball(.155, .57); if (t === 'B') ball(.05, 1.03);
      if (t === 'R') for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; box(.12, .1, .08, Math.sin(a) * .2, .84, Math.cos(a) * .2, a); }
      if (t === 'Q') { ball(.065, 1.17); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ball(.04, 1.12, Math.sin(a) * .19, Math.cos(a) * .19); } }
      if (t === 'K') { box(.06, .22, .06, 0, 1.28, 0); box(.18, .06, .06, 0, 1.3, 0); }
      if (t === 'N') {
        const h = new T.Shape(); h.moveTo(-.2, 0); h.bezierCurveTo(-.27, .22, -.25, .5, -.08, .66); h.lineTo(-.06, .8); h.lineTo(.03, .69); h.bezierCurveTo(.16, .66, .2, .56, .3, .42); h.quadraticCurveTo(.35, .34, .27, .29); h.quadraticCurveTo(.21, .27, .16, .33); h.quadraticCurveTo(.09, .37, .04, .34); h.bezierCurveTo(.1, .24, .2, .16, .2, 0); h.closePath();
        const e = new T.ExtrudeGeometry(h, { depth: .15, bevelEnabled: true, bevelSize: .035, bevelThickness: .045, bevelSegments: 4, curveSegments: 14 }); e.translate(0, .2, -.075); e.rotateY(Math.PI / 2); g.push(e);
      }
    }
    const o = new T.Group(); this.geo[t].forEach(g => { const m = new T.Mesh(g, this.m[code[0]]); m.castShadow = true; m.receiveShadow = true; o.add(m); }); o.rotation.y = (code[0] === 'w' ? Math.PI : 0) + (t === 'N' ? .95 : 0); o.scale.setScalar(1.16); return o;
  }
  pos(s) { return [s.charCodeAt(0) - 97 - 3.5, 3.5 - (s[1] - 1)]; }
  show(v) { this.el.hidden = !v; if (v) { Object.values(this.live).forEach(p => this.s.remove(p.o)); this.live = {}; this.size(); } }
  size() { const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.look(); }
  look() {
    const yaw = this.yaw + (this.side === 'b' ? Math.PI : 0), d = 15.6 * this.dist * Math.max(1, 1.22 / this.cam.aspect), y = Math.sin(this.pitch) * d, f = Math.cos(this.pitch) * d;
    this.cam.position.set(Math.sin(yaw) * f, y, Math.cos(yaw) * f); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix(); this.lab.forEach(l => { l.rotation.set(-Math.PI / 2, 0, this.side === 'b' ? Math.PI : 0); }); this.draw();
  }
  draw() {
    if (this.raf) return; this.raf = requestAnimationFrame(t => {
      this.raf = 0; this.anim = this.anim.filter(a => { const k = Math.min(1, (t - (a.t0 = a.t0 || t)) / a.ms), e = 1 - (1 - k) ** 3; a.o.position.set(a.a[0] + (a.b[0] - a.a[0]) * e, a.hop * Math.sin(Math.PI * e), a.a[1] + (a.b[1] - a.a[1]) * e); return k < 1; });
      this.r.render(this.s, this.cam); if (this.anim.length) this.draw();
    });
  }
  render(st, g) {
    if (this.side !== st.side) { this.side = st.side; this.yaw = 0; this.look(); }
    const d = diffPieces(this.live, g, st.last), nl = {}, moved = new Set(d.mv.map(m => m[0])), quick = matchMedia('(prefers-reduced-motion: reduce)').matches;
    d.gone.forEach(s => this.s.remove(this.live[s].o)); for (const s in this.live) if (!moved.has(s) && !d.gone.includes(s)) nl[s] = this.live[s];
    d.mv.forEach(([a, t]) => { const p = nl[t] = this.live[a]; this.anim = this.anim.filter(x => x.o !== p.o); const from = [p.o.position.x, p.o.position.z]; this.anim.push({ o: p.o, a: from, b: this.pos(t), ms: quick ? 1 : 320, hop: p.code[1] === 'N' ? .8 : .12 }); });
    d.add.forEach(([t, code]) => { const o = this.piece(code), [x, z] = this.pos(t); o.position.set(x, 0, z); this.s.add(o); nl[t] = { o, code }; });
    this.live = nl; this.st = st; const ck = g.in_check() ? Object.keys(nl).find(s => nl[s].code === g.turn() + 'K') : null, col = { good: 0x3f8f5a, bad: 0xc0392b, hint: 0xf2b134 };
    for (const s in this.tiles) { const m = this.tiles[s].material, c = st.marks[s] ? col[st.marks[s]] : s === ck ? 0xc0392b : st.last && st.last.includes(s) ? 0xd9a441 : 0; m.emissive.setHex(c); m.emissiveIntensity = c ? .42 : 0; }
    this.clear(this.fx); this.arrows(st.arrows); this.draw();
  }
  clear(g) { g.children.slice().forEach(c => { g.remove(c); c.geometry.dispose(); }); }
  sq(e) { return this.sqAt(e); }
  user(list) { this.arrows(list, this.mine); this.draw(); }
  arrows(as, group = this.ar) {
    this.clear(group); const T = THREE, C = { 'u-gold': 0xffa500, 'u-green': 0x4caf50, 'u-red': 0xe53935, 'u-blue': 0x3d9be9, best: 0xe4512f, alt: 0xf0c674, opp: 0x7fa6c9, eng: 0x6fbf8b };
    as.forEach(a => {
      const [x1, z1] = this.pos(a.from), [x2, z2] = this.pos(a.to), A = new T.Vector3(x1, .12, z1), B = new T.Vector3(x2, .12, z2), mid = A.clone().add(B).multiplyScalar(.5); mid.y = .7 + A.distanceTo(B) * .16;
      const m = new T.MeshBasicMaterial({ color: new T.Color(C[a.kind] || C.alt).convertSRGBToLinear(), transparent: true, opacity: a.dim ? .5 : .92 }), c = new T.QuadraticBezierCurve3(A, mid, B);
      if (a.from !== a.to) group.add(new T.Mesh(new T.TubeGeometry(c, 24, a.dim ? .03 : .05, 8), m)); const r = new T.Mesh(new T.TorusGeometry(.33, a.dim ? .025 : .045, 8, 32), m); r.rotation.x = Math.PI / 2; r.position.set(x2, .04, z2); group.add(r);
    });
  }
  select(s, ms) {
    this.clear(this.fx); const T = THREE, ring = (q, r, c) => { const m = new T.Mesh(r > .2 ? new T.TorusGeometry(r, .035, 8, 32) : new T.CylinderGeometry(r, r, .03, 24), new T.MeshBasicMaterial({ color: c })); if (r > .2) m.rotation.x = Math.PI / 2; const [x, z] = this.pos(q); m.position.set(x, .03, z); this.fx.add(m); };
    if (s) ring(s, .44, 0xf2b134); ms.forEach(m => ring(m.to, m.captured ? .42 : .12, 0x5d9c6c)); this.draw();
  }
  focus(s) { this.select(s, []); }
  sqAt(e) {
    const r = this.el.getBoundingClientRect(); this.ray.setFromCamera({ x: (e.clientX - r.left) / r.width * 2 - 1, y: 1 - (e.clientY - r.top) / r.height * 2 }, this.cam);
    const ob = [...Object.values(this.tiles), ...Object.values(this.live).map(p => p.o)], h = this.ray.intersectObjects(ob, true)[0]; if (!h) return null;
    let o = h.object; if (o.userData.s) return o.userData.s; return Object.keys(this.live).find(s => this.live[s].o === o.parent);
  }
  input() {
    let d = null; const c = this.el, pts = new Map(); let pinch = 0;
    c.addEventListener('pointerdown', e => { pts.set(e.pointerId, e); d = { x: e.clientX, y: e.clientY, m: false }; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
      if (pts.size === 2) { const [a, b] = [...pts.values()], q = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) this.zoom(pinch / q); pinch = q; d.m = true; return; }
      const dx = e.clientX - d.x, dy = e.clientY - d.y; if (!d.m && Math.hypot(dx, dy) < 6) return; d.m = true; d.x = e.clientX; d.y = e.clientY; this.yaw -= dx * .007; this.pitch = Math.max(.35, Math.min(1.5, this.pitch + dy * .006)); this.look();
    });
    const up = e => { pts.delete(e.pointerId); pinch = 0; if (d && !d.m && e.type === 'pointerup' && !e.button) { const s = this.sqAt(e); if (s) this.b.tap(s); } if (!pts.size) d = null; };
    c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY > 0 ? 1.06 : .94); }, { passive: false });
  }
  zoom(k) { this.dist = Math.max(.6, Math.min(1.5, this.dist * k)); this.look(); }
}
