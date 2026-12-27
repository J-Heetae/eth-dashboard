// 물리와 투바운드 규칙. 화면이나 네트워크를 모르는 순수 함수만 있어요.
// 좌표: 림 중심이 (0, 3.05, 0), +z가 코트 안쪽, 단위는 미터.
export const RIM_Y = 3.05, RIM_R = 0.2286, BALL_R = 0.12, BOARD_Z = -0.381;
export const FT = [0, 4.191];
export const RELEASE_Y = 2.1;
const G = 9.81, DT = 1 / 240, TUBE = 0.012;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const dist = s => Math.hypot(s[0], s[1]);

// 게이지에서 딱 맞는 지점. 멀수록 더 오래 눌러야 해요.
export const sweet = d => clamp(0.42 + 0.055 * (d - 1.2), 0.42, 0.88);
export const GAUGE_T = 0.95;                       // 0에서 끝까지 차는 시간(초)
export const gauge = t => { const p = (t / GAUGE_T) % 2; return p <= 1 ? p : 2 - p; };
export const swayAmp = d => 0.004 + 0.0028 * Math.max(0, d - 4.2);   // 조준 흔들림(라디안)

// 게이지와 조준각을 초기 속도로 바꿔요. 이 속도만 상대에게 보내요.
export function launch(spot, g, ang) {
  const d = dist(spot), dy = RIM_Y - RELEASE_Y;
  const th = Math.PI / 4 + Math.atan(dy / d) / 2 + 0.08;
  const c = Math.cos(th);
  const ideal = Math.sqrt(G * d * d / (2 * c * c * (d * Math.tan(th) - dy)));
  const v = ideal * (1.012 - 0.0025 * Math.max(0, d - 4.2) + 0.34 * (g - sweet(d)));
  const ux = -spot[0] / d, uz = -spot[1] / d, ca = Math.cos(ang), sa = Math.sin(ang);
  // ang > 0 이면 슈터가 볼 때 오른쪽
  return [v * c * (ux * ca - uz * sa), v * Math.sin(th), v * c * (uz * ca + ux * sa)];
}

// 사칙연산과 sqrt만 써서 두 폰에서 똑같이 계산돼요.
export function simulate(spot, vel) {
  let x = spot[0], y = RELEASE_Y, z = spot[1], [vx, vy, vz] = vel;
  const path = [], events = [];
  let rim = false, goal = false, floor = 0, landing = null, end = null, lastRim = -1, lastBoard = -1;
  for (let i = 0; i < 240 * 9; i++) {
    const t = i * DT;
    if (i % 4 === 0) path.push([x, y, z]);
    if (end !== null && t >= end) break;
    const py = y;
    vy -= G * DT; x += vx * DT; y += vy * DT; z += vz * DT;

    // 백보드 (1.83 x 1.05, 두께 5cm)
    const bx = clamp(x, -0.915, 0.915), by = clamp(y, 2.9, 3.95), bz = clamp(z, BOARD_Z - 0.05, BOARD_Z);
    let nx = x - bx, ny = y - by, nz = z - bz, L = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (L < BALL_R && L > 0) {
      nx /= L; ny /= L; nz /= L;
      x = bx + nx * BALL_R; y = by + ny * BALL_R; z = bz + nz * BALL_R;
      const vn = vx * nx + vy * ny + vz * nz;
      if (vn < 0) {
        vx -= 1.68 * vn * nx; vy -= 1.68 * vn * ny; vz -= 1.68 * vn * nz;
        if (t - lastBoard > 0.1) { events.push({ t, type: 'board', p: -vn }); lastBoard = t; }
      }
    }
    // 림: 공에서 가장 가까운 고리 위의 점과 부딪혀요
    const h = Math.sqrt(x * x + z * z);
    if (!goal && h > 0) {
      const rx = x / h * RIM_R, rz = z / h * RIM_R;
      let ax = x - rx, ay = y - RIM_Y, az = z - rz;
      const D = Math.sqrt(ax * ax + ay * ay + az * az);
      if (D < BALL_R + TUBE && D > 0) {
        ax /= D; ay /= D; az /= D;
        x = rx + ax * (BALL_R + TUBE); y = RIM_Y + ay * (BALL_R + TUBE); z = rz + az * (BALL_R + TUBE);
        const vn = vx * ax + vy * ay + vz * az;
        if (vn < 0) {
          vx -= 1.5 * vn * ax; vy -= 1.5 * vn * ay; vz -= 1.5 * vn * az;
          rim = true;
          if (t - lastRim > 0.06) events.push({ t, type: 'rim', p: -vn });
          lastRim = t;
        }
      }
    }
    // 골: 림 높이를 위에서 아래로, 고리 안쪽으로 통과
    if (!goal && floor === 0 && py >= RIM_Y && y < RIM_Y && x * x + z * z < RIM_R * RIM_R) {
      goal = true; events.push({ t, type: 'goal', p: 1 });
      vx *= 0.25; vz *= 0.25; vy *= 0.55; end = t + 1.5;
    }
    // 바닥
    if (y < BALL_R && vy < 0) {
      y = BALL_R; const p = -vy; vy = -0.7 * vy; vx *= 0.8; vz *= 0.8; floor++;
      events.push({ t, type: 'floor', p, n: floor, x, z });
      if (!goal && rim && floor === 2) { landing = [x, z]; end = t + 0.9; }
      if (!goal && !rim && floor === 1) end = t + 0.9;
    }
  }
  const type = goal ? 'goal' : rim ? 'rim' : 'air';
  return { type, path, events, spot: type === 'rim' ? toSpot(landing || [x, z]) : FT.slice() };
}

// 두 번째 바운드 위치를 던질 수 있는 자리로. 코트 밖, 골대 뒤, 골대 바로 밑만 옮겨요.
export function toSpot([x, z]) {
  x = clamp(x, -7.2, 7.2); z = clamp(z, 0.2, 10);
  const d = Math.sqrt(x * x + z * z);
  if (d < 1.3) { const k = 1.3 / d; x *= k; z *= k; }
  return [Math.round(x * 1000) / 1000, Math.round(z * 1000) / 1000];
}

export const newGame = (players, opts, first, v = 1, game = 1) =>
  ({ v, game, players, opts, first, turn: first, score: players.map(() => 0), spot: FT.slice(), ft: true, streak: 0, winner: -1, shot: null });

export function applyShot(s, vel) {
  const r = simulate(s.spot, vel), n = s.players.length, me = s.turn;
  const next = { ...s, v: s.v + 1, score: s.score.slice(), spot: r.spot, shot: { from: s.spot, vel, by: me, type: r.type, pts: 0 } };
  if (r.type === 'goal') {
    next.shot.pts = s.ft ? 1 : s.opts.reb;
    next.score[me] += next.shot.pts; next.ft = true; next.streak = s.streak + 1;
    if (next.score[me] >= s.opts.target) next.winner = me;
  } else {
    next.turn = (me + 1) % n; next.streak = 0; next.ft = r.type === 'air';
  }
  return next;
}
// 진 사람이 먼저. 둘이 동시에 눌러도 같은 결과가 나와요.
export const rematch = s => newGame(s.players, s.opts, (s.winner + 1) % s.players.length, s.v + 1, s.game + 1);

// 네트워크로 온 상태는 모양을 확인하고 받아요.
export function cleanState(s) {
  const num = (v, a, b) => { if (typeof v !== 'number' || !(v >= a && v <= b)) throw 0; return v; };
  const pt = p => [num(p[0], -20, 20), num(p[1], -20, 20)];
  try {
    if (s.players.length !== 2) throw 0;
    const o = {
      v: num(s.v, 1, 1e6), game: num(s.game, 1, 1e5), first: num(s.first, 0, 1), turn: num(s.turn, 0, 1),
      players: s.players.map(p => ({ id: String(p.id).slice(0, 24), name: String(p.name).slice(0, 8) })),
      opts: { target: num(s.opts.target, 1, 99), reb: num(s.opts.reb, 1, 3) },
      score: [num(s.score[0], 0, 200), num(s.score[1], 0, 200)], spot: pt(s.spot), ft: !!s.ft,
      streak: num(s.streak, 0, 200), winner: num(s.winner, -1, 1), shot: null,
    };
    if (s.shot) o.shot = {
      from: pt(s.shot.from), vel: [0, 1, 2].map(i => num(s.shot.vel[i], -40, 40)), by: num(s.shot.by, 0, 1),
      type: ['goal', 'rim', 'air'].includes(s.shot.type) ? s.shot.type : 'air', pts: num(s.shot.pts, 0, 3),
    };
    return o;
  } catch { return null; }
}
