// 아파트 단지 농구장. three.js로 그려요.
import * as T from './vendor/three.min.js';
import { RIM_Y, RIM_R, BALL_R, BOARD_Z, RELEASE_Y, FT, dist } from './rules.js';

export const COLORS = ['#ff5a4e', '#2f6bff'];
const lam = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o });
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; };
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
};
const ease = (a, b, k) => a + (b - a) * k;

function floorTexture() {
  // 가로 16m, 세로 14m. 위쪽이 베이스라인.
  return canvasTex(1280, 1120, (g, w, h) => {
    const s = 80, X = x => (x + 8) * s, Z = z => (z + 1.9) * s;
    g.fillStyle = '#2f9e8f'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#37ab9b'; g.fillRect(X(-7.5), Z(-1.575), 15 * s, 14 * s);
    g.fillStyle = '#f2784b'; g.fillRect(X(-2.45), Z(-1.575), 4.9 * s, 5.8 * s);
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'round';
    g.strokeRect(X(-7.5), Z(-1.575), 15 * s, 15 * s);
    g.strokeRect(X(-2.45), Z(-1.575), 4.9 * s, 5.8 * s);
    g.beginPath(); g.arc(X(0), Z(4.225), 1.8 * s, 0, 7); g.fillStyle = '#f2784b'; g.fill(); g.stroke();
    const a = Math.acos(6.6 / 6.75);
    g.beginPath(); g.moveTo(X(6.6), Z(-1.575)); g.lineTo(X(6.6), Z(Math.sin(a) * 6.75));
    g.arc(X(0), Z(0), 6.75 * s, a, Math.PI - a); g.lineTo(X(-6.6), Z(-1.575)); g.stroke();
    g.beginPath(); g.arc(X(0), Z(0), 1.25 * s, 0, Math.PI); g.stroke();
    // 닳은 자국
    g.globalAlpha = .06; g.fillStyle = '#fff';
    for (let i = 0; i < 260; i++) { g.beginPath(); g.ellipse((i * 397) % w, (i * 211) % h, 6 + i % 26, 2 + i % 5, i, 0, 7); g.fill(); }
  });
}

function apartment(no, w, h, x, z, tint) {
  const t = canvasTex(256, 512, (g, W, H) => {
    g.fillStyle = tint; g.fillRect(0, 0, W, H);
    g.fillStyle = '#e8836b'; g.fillRect(0, 0, W, 26); g.fillRect(W / 2 - 13, 0, 26, H);
    for (let r = 0; r < 13; r++) for (let c = 0; c < 6; c++) {
      const lit = (r * 7 + c * 5 + no) % 4 === 0;
      g.fillStyle = lit ? '#ffe08a' : '#7d86b8'; g.fillRect(12 + c * 40 + (c > 2 ? 6 : 0), 96 + r * 32, 26, 17);
    }
    g.fillStyle = '#4b3b63'; g.font = '800 44px sans-serif'; g.textAlign = 'center'; g.fillText(no, W / 4, 74);
  });
  const side = lam(tint), face = new T.MeshLambertMaterial({ map: t });
  return mesh(new T.BoxGeometry(w, h, 5), [side, side, lam('#e8836b'), side, face, side], x, h / 2 - .1, z);
}

function person(color, no) {
  const g = new T.Group(), skin = lam('#ffd0ad'), kit = lam(color), dark = lam('#3a2a44');
  const back = canvasTex(128, 128, (c, w) => {
    c.fillStyle = color; c.fillRect(0, 0, w, w); c.fillStyle = '#fff'; c.font = '900 92px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(no, 64, 70);
  });
  g.add(mesh(new T.CapsuleGeometry(.23, .42, 4, 16), kit, 0, 1.05, 0));
  const badge = mesh(new T.PlaneGeometry(.26, .26), new T.MeshLambertMaterial({ map: back }), 0, 1.13, .236); g.add(badge);
  g.add(mesh(new T.CylinderGeometry(.24, .27, .3, 16), lam('#fff4e6'), 0, .72, 0));
  g.add(mesh(new T.SphereGeometry(.21, 20, 16), skin, 0, 1.68, 0));
  const hair = mesh(new T.SphereGeometry(.232, 20, 16, 0, 6.3, 0, 1.9), dark, 0, 1.71, .02); hair.rotation.x = .35; g.add(hair);
  if (no === 2) g.add(mesh(new T.SphereGeometry(.12, 14, 12), dark, 0, 1.93, .12));
  for (const s of [-1, 1]) {
    g.add(mesh(new T.CylinderGeometry(.075, .07, .6, 10), skin, s * .12, .35, 0));
    g.add(mesh(new T.BoxGeometry(.15, .11, .3), lam('#fff'), s * .12, .06, -.04));
    const arm = new T.Group(); arm.position.set(s * .27, 1.32, 0);
    arm.add(mesh(new T.CapsuleGeometry(.06, .45, 4, 10), skin, 0, -.27, 0)); arm.name = 'arm'; arm.userData.s = s; g.add(arm);
  }
  g.arms = g.children.filter(c => c.name === 'arm');
  return g;
}

export class Court {
  constructor(canvas) {
    this.r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(devicePixelRatio, 2));
    const s = this.s = new T.Scene(); s.fog = new T.Fog('#ffb59a', 30, 90);
    this.cam = new T.PerspectiveCamera(60, 1, .1, 200);
    const sky = canvasTex(8, 512, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#5a63c9'); q.addColorStop(.28, '#a978cf'); q.addColorStop(.42, '#ff9d92'); q.addColorStop(.5, '#ffd9a0'); q.addColorStop(1, '#ffd9a0');
      g.fillStyle = q; g.fillRect(0, 0, w, h);
    });
    s.add(mesh(new T.SphereGeometry(110, 24, 24), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false })));
    s.add(mesh(new T.CircleGeometry(4.5, 32), new T.MeshBasicMaterial({ color: '#fff0c2', fog: false }), 15, 15, -95));
    s.add(new T.HemisphereLight('#ffe9f2', '#6d8f86', 2.1));
    const sun = new T.DirectionalLight('#ffd9b0', 2); sun.position.set(7, 12, 9); s.add(sun);

    const ground = mesh(new T.PlaneGeometry(160, 160), lam('#7fb56b'), 0, -.03, 0); ground.rotation.x = -Math.PI / 2; s.add(ground);
    const fl = mesh(new T.PlaneGeometry(16, 14), new T.MeshLambertMaterial({ map: floorTexture() }), 0, 0, 5.1); fl.rotation.x = -Math.PI / 2; s.add(fl);
    [[101, 13, 24, -19, -32, '#fff0dd'], [102, 13, 30, -2, -40, '#ffe6d6'], [103, 13, 22, 16, -31, '#fff0dd'], [104, 13, 27, -36, -24, '#ffe6d6'], [105, 13, 28, 35, -25, '#ffe6d6']]
      .forEach(a => s.add(apartment(...a)));
    // 나무, 울타리, 벤치
    for (let i = 0; i < 13; i++) {
      const x = -18 + i * 3, z = -7.5 - (i * 5 % 3), k = 1 + (i * 3 % 4) * .16;
      s.add(mesh(new T.CylinderGeometry(.13, .17, 1.6, 7), lam('#8a5a48'), x, .8, z));
      s.add(mesh(new T.SphereGeometry(1.15 * k, 12, 10), lam(i % 3 ? '#4f9a5b' : '#f0906a'), x, 2.2 * k, z));
    }
    const pts = [], fence = (x1, z1, x2, z2) => {
      const L = Math.hypot(x2 - x1, z2 - z1), n = Math.round(L / .5), H = 2.6;
      for (let i = 0; i <= n; i++) { const k = i / n, x = x1 + (x2 - x1) * k, z = z1 + (z2 - z1) * k; pts.push(x, 0, z, x, H, z); }
      for (let y = .4; y <= H; y += .55) pts.push(x1, y, z1, x2, y, z2);
    };
    fence(-8.6, -4, 8.6, -4); fence(-8.6, -4, -8.6, 13); fence(8.6, -4, 8.6, 13);
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    s.add(new T.LineSegments(fg, new T.LineBasicMaterial({ color: '#e9fff4', transparent: true, opacity: .5 })));
    s.add(mesh(new T.BoxGeometry(2.6, .12, .6), lam('#ffcf5c'), -6, .5, -3.2), mesh(new T.BoxGeometry(2.6, .5, .1), lam('#ffcf5c'), -6, .9, -3.5));

    // 골대
    const pole = lam('#3d4aa8');
    s.add(mesh(new T.CylinderGeometry(.12, .14, 3.5, 14), pole, 0, 1.75, -2.1));
    const armBar = mesh(new T.BoxGeometry(.14, .14, 1.6), pole, 0, 3.35, -1.26); s.add(armBar);
    const board = canvasTex(512, 294, (g, w, h) => {
      g.fillStyle = '#fffdf7'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ff5a4e'; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
      g.lineWidth = 12; g.strokeRect(w / 2 - 83, h - 42 - 126, 166, 126);
    });
    const plain = lam('#e7e2f2');
    s.add(mesh(new T.BoxGeometry(1.83, 1.05, .05), [plain, plain, plain, plain, new T.MeshLambertMaterial({ map: board, emissive: '#5a4a50' }), plain], 0, 3.425, BOARD_Z - .025));
    const rim = mesh(new T.TorusGeometry(RIM_R, .014, 10, 40), lam('#ff4a1f', { emissive: '#8a1c00' }), 0, RIM_Y, 0); rim.rotation.x = Math.PI / 2; s.add(rim);
    s.add(mesh(new T.BoxGeometry(.12, .04, .16), lam('#ff4a1f'), 0, RIM_Y, -.3));
    // 그물
    const np = [], ring = [[RIM_R, 0], [.19, -.14], [.155, -.28], [.14, -.42]], K = 12;
    for (let l = 0; l < 3; l++) for (let i = 0; i < K; i++) for (const d of [-.5, .5]) {
      const A = (i + l * .5) / K * 6.2832, B = (i + l * .5 + d) / K * 6.2832, [r1, y1] = ring[l], [r2, y2] = ring[l + 1];
      np.push(Math.cos(A) * r1, y1, Math.sin(A) * r1, Math.cos(B) * r2, y2, Math.sin(B) * r2);
    }
    const ng = new T.BufferGeometry(); ng.setAttribute('position', new T.Float32BufferAttribute(np, 3));
    this.net = new T.LineSegments(ng, new T.LineBasicMaterial({ color: '#fff' })); this.net.position.y = RIM_Y; s.add(this.net); this.netKick = 0;

    // 공
    const bt = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#f58231'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4a2413'; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, 64); g.lineTo(w, 64); for (const x of [0, 64, 128, 192, 256]) { g.moveTo(x, 0); g.lineTo(x, h); } g.stroke();
    });
    this.ball = mesh(new T.SphereGeometry(BALL_R, 24, 18), new T.MeshLambertMaterial({ map: bt, emissive: '#3a1500' })); s.add(this.ball);
    const blob = (r, o) => { const m = mesh(new T.CircleGeometry(r, 24), new T.MeshBasicMaterial({ color: '#12332f', transparent: true, opacity: o, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .012; s.add(m); return m; };
    this.shadow = blob(.17, .45);
    this.people = COLORS.map((c, i) => { const p = person(c, i + 1); p.shadow = blob(.36, .28); s.add(p); return p; });

    // 바운드 표시와 던질 자리
    const label = n => canvasTex(128, 128, g => {
      g.beginPath(); g.arc(64, 64, 58, 0, 7); g.fillStyle = n === 1 ? '#ffffff' : '#ffd23e'; g.fill(); g.lineWidth = 8; g.strokeStyle = '#33264a'; g.stroke();
      g.fillStyle = '#33264a'; g.font = '900 78px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 69);
    });
    this.marks = [1, 2].map(n => { const m = mesh(new T.PlaneGeometry(.75, .75), new T.MeshBasicMaterial({ map: label(n), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; s.add(m); return m; });
    this.here = mesh(new T.RingGeometry(.5, .6, 40), new T.MeshBasicMaterial({ color: '#ffd23e', transparent: true, depthWrite: false, side: T.DoubleSide })); this.here.rotation.x = -Math.PI / 2; s.add(this.here);
    // 조준
    this.aim = new T.Group(); this.aim.visible = false; s.add(this.aim);
    this.chev = []; for (let i = 0; i < 6; i++) { const c = mesh(new T.CircleGeometry(.13, 3), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .9, depthWrite: false })); c.rotation.set(-Math.PI / 2, 0, Math.PI / 2); this.aim.add(c); this.chev.push(c); }
    this.pin = mesh(new T.ConeGeometry(.09, .22, 4), new T.MeshBasicMaterial({ color: '#ffd23e', fog: false })); this.pin.rotation.x = Math.PI; this.aim.add(this.pin);

    this.spot = FT.slice(); this.who = 0; this.mode = 'menu'; this.hold = 0; this.players = 2; this.t = 0; this.play = null;
    this.eye = new T.Vector3(8, 5, 12); this.look = new T.Vector3(0, 2, 0);
    this.resize(); addEventListener('resize', () => this.resize());
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.fov = w < h ? 64 : 46; this.cam.updateProjectionMatrix();
  }
  setSpot(spot, who, players = 2) { this.spot = spot; this.who = who; this.players = players; this.mode = 'ready'; this.play = null; }
  setAim(on, ang = 0) {
    this.aim.visible = on; this.hold = on ? 1 : 0; if (!on) return;
    const d = dist(this.spot), ux = -this.spot[0] / d, uz = -this.spot[1] / d, c = Math.cos(ang), s = Math.sin(ang), x = ux * c - uz * s, z = uz * c + ux * s;
    this.chev.forEach((m, i) => { const k = .8 + i * Math.max(.3, (d - 1.2) / 6); m.position.set(this.spot[0] + x * k, .02, this.spot[1] + z * k); m.rotation.z = Math.atan2(-z, x); });
    this.pin.position.set(this.spot[0] + x * d, RIM_Y + .75, this.spot[1] + z * d);
  }
  // 슛을 재생하고 끝나면 알려줘요
  shoot(sim, onEvent) {
    this.setAim(false); this.mode = 'fly'; this.marks.forEach(m => m.visible = false);
    return new Promise(done => { this.play = { sim, t: 0, e: 0, onEvent, done, loose: false }; });
  }
  frame(dt) {
    this.t += dt; const { spot } = this, d = dist(spot) || 1, bx = spot[0] / d, bz = spot[1] / d; // 골대 반대 방향
    let eye, look, k = 1 - Math.exp(-dt * 4);
    const p = this.play;
    if (p) {
      p.t += dt; const f = p.t * 60, i = Math.min(Math.floor(f), p.sim.path.length - 1), j = Math.min(i + 1, p.sim.path.length - 1), q = Math.min(f - i, 1), a = p.sim.path[i], b = p.sim.path[j];
      this.ball.position.set(ease(a[0], b[0], q), ease(a[1], b[1], q), ease(a[2], b[2], q)); this.ball.rotation.x -= dt * 9;
      while (p.e < p.sim.events.length && p.sim.events[p.e].t <= p.t) {
        const e = p.sim.events[p.e++];
        if (e.type === 'rim' || e.type === 'board') p.loose = true;
        if (e.type === 'goal') this.netKick = 1;
        if (e.type === 'floor' && p.sim.type === 'rim' && e.n <= 2) { const m = this.marks[e.n - 1]; m.position.set(e.x, .02 + e.n * .004, e.z); m.visible = true; m.scale.setScalar(2); m.rotation.z = Math.atan2(bx, bz); }
        p.onEvent(e);
      }
      if (i >= p.sim.path.length - 1) { this.play = null; p.done(); }
    }
    const B = this.ball.position;
    if (this.mode === 'menu') {
      const a = this.t * .12 + .5; eye = [Math.sin(a) * 6.5, 3.3, 5.5 + Math.cos(a) * 2.4]; look = [0, 1.6, 0];
    } else if (this.mode === 'fly' && p && p.loose && p.sim.type === 'rim') {
      eye = [spot[0] + bx * 3.6, 5, spot[1] + bz * 3.6]; look = [B.x * .7, Math.min(B.y, 2.4) * .6, B.z * .7]; k *= .7;
    } else {
      const side = .75, q = 3.5; eye = [spot[0] + bx * q + bz * side, 2.75, spot[1] + bz * q - bx * side]; look = [0, d < 2.6 ? 2.1 : 1.75, 0];
    }
    this.eye.lerp(new T.Vector3(...eye), k); this.look.lerp(new T.Vector3(...look), k);
    this.cam.position.copy(this.eye); this.cam.lookAt(this.look);

    // 사람: 던지는 사람은 자리에, 기다리는 사람은 옆에
    this.people.forEach((g, i) => {
      g.visible = g.shadow.visible = i < this.players;
      const me = i === this.who; let x = spot[0], z = spot[1];
      if (!me) { const o = spot[0] > 0 ? 1 : -1; x = spot[0] - bz * o * 1.6 - bx * 1.2; z = spot[1] + bx * o * 1.6 - bz * 1.2; if (Math.hypot(x, z) < 1.2) { x = -o * 2.2; z = 1.2; } }
      else { x += bx * .28; z += bz * .28; }
      const kk = this.mode === 'fly' ? 0 : 1 - Math.exp(-dt * 7);
      g.position.x = ease(g.position.x, x, kk); g.position.z = ease(g.position.z, z, kk);
      const fly = me && this.mode === 'fly' && p, hop = fly && p.t < .5 ? Math.sin(p.t / .5 * Math.PI) * .3 : 0;
      g.position.y = hop - (me && this.hold ? .1 : 0); g.rotation.y = Math.atan2(g.position.x, g.position.z);
      g.shadow.position.set(g.position.x, .011, g.position.z);
      const up = me ? (this.mode === 'fly' ? (p && p.t < .9 ? 2.9 : .3) : this.mode === 'ready' ? 2.05 + this.hold * .35 : 1.2) : .15 + Math.sin(this.t * 2) * .05;
      g.arms.forEach(a => { a.rotation.x = ease(a.rotation.x, up, 1 - Math.exp(-dt * 14)); a.rotation.z = me ? a.userData.s * -.32 : a.userData.s * .12; });
    });
    if (!p && this.mode !== 'fly') {
      const g = this.people[this.who]; B.set(g.position.x - bx * .3, RELEASE_Y - .32 + g.position.y - this.hold * .08, g.position.z - bz * .3);
    }
    this.shadow.position.set(B.x, .014, B.z); this.shadow.scale.setScalar(Math.max(.5, 1.25 - B.y * .13));
    this.marks.forEach(m => { if (m.visible) m.scale.setScalar(ease(m.scale.x, 1, 1 - Math.exp(-dt * 9))); });
    this.here.visible = this.mode === 'ready'; this.here.position.set(spot[0], .018, spot[1]); this.here.scale.setScalar(1 + Math.sin(this.t * 4) * .07);
    this.netKick *= Math.exp(-dt * 4); this.net.scale.set(1 + Math.sin(this.t * 24) * .14 * this.netKick, 1 + this.netKick * .35, 1 + Math.cos(this.t * 24) * .14 * this.netKick);
    this.r.render(this.s, this.cam);
  }
}
