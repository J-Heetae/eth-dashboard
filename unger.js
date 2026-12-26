/* Andrea Unger가 공개한 매매 규칙을 ETHUSDT 무기한에 옮긴 엔진. 화면(index.html)과 검증(node)이 같은 코드를 쓴다.
   입력은 15분봉뿐이고 저장하는 상태가 없다. 같은 봉을 넣으면 항상 같은 거래가 나온다.
   원문에 손절이 없는 규칙은 하루 안에 끝나면 5%, 더 들고 가면 10%를 붙였다(own:0). */
(function (G) {
'use strict';
const Q = 9e5, DAY = 864e5, FEE = 0.0005, SLIP = 0.0002;
const CN = 'https://en.cryptonomist.ch/', BZ = 'https://www.benzinga.com/';

/* ---------- 봉 묶기와 지표 ---------- */
function agg(b, ms) { // ms 단위 봉. end[k] = 그 봉이 끝난 직후의 15분봉 번호
  const r = { t: [], o: [], h: [], l: [], c: [], v: [], end: [], of: new Int32Array(b.t.length) }; let k = -1;
  for (let i = 0; i < b.t.length; i++) { const s = Math.floor((b.t[i] - (ms === 7 * DAY ? 4 * DAY : 0)) / ms);
    if (k < 0 || r.t[k] !== s) { k++; r.t.push(s); r.o.push(b.o[i]); r.h.push(b.h[i]); r.l.push(b.l[i]); r.c.push(b.c[i]); r.v.push(b.v[i]); r.end.push(i + 1); }
    else { if (b.h[i] > r.h[k]) r.h[k] = b.h[i]; if (b.l[i] < r.l[k]) r.l[k] = b.l[i]; r.c[k] = b.c[i]; r.v[k] += b.v[i]; r.end[k] = i + 1; }
    r.of[i] = k; }
  return r; }
const nan = n => new Float64Array(n).fill(NaN);
function sma(x, n) { const o = nan(x.length); let s = 0; for (let i = 0; i < x.length; i++) { s += x[i]; if (i >= n) s -= x[i - n]; if (i >= n - 1) o[i] = s / n; } return o; }
function sd(x, n) { const o = nan(x.length), m = sma(x, n); for (let i = n - 1; i < x.length; i++) { let s = 0; for (let j = i - n + 1; j <= i; j++) s += (x[j] - m[i]) ** 2; o[i] = Math.sqrt(s / n); } return o; }
function ext(x, n, f) { const o = nan(x.length); for (let i = n - 1; i < x.length; i++) { let m = x[i]; for (let j = i - n + 1; j < i; j++) m = f(m, x[j]); o[i] = m; } return o; }
const hh = (x, n) => ext(x, n, Math.max), ll = (x, n) => ext(x, n, Math.min);
const tr = a => a.h.map((h, i) => i ? Math.max(h - a.l[i], Math.abs(h - a.c[i - 1]), Math.abs(a.l[i] - a.c[i - 1])) : h - a.l[i]);
const atr = (a, n) => sma(tr(a), n);
function wild(x, n) { const o = nan(x.length); let s = 0; for (let i = 0; i < x.length; i++) { if (i < n) { s += x[i]; if (i === n - 1) o[i] = s / n; } else o[i] = (o[i - 1] * (n - 1) + x[i]) / n; } return o; }
function rsi(c, n) { const u = c.map((x, i) => i ? Math.max(x - c[i - 1], 0) : 0), d = c.map((x, i) => i ? Math.max(c[i - 1] - x, 0) : 0), a = wild(u, n), b = wild(d, n); return a.map((x, i) => 100 * x / (x + b[i] || 1)); }
function adx(a, n) { const p = a.h.map((h, i) => { if (!i) return 0; const u = h - a.h[i - 1], d = a.l[i - 1] - a.l[i]; return u > d && u > 0 ? u : 0; }),
  m = a.h.map((h, i) => { if (!i) return 0; const u = h - a.h[i - 1], d = a.l[i - 1] - a.l[i]; return d > u && d > 0 ? d : 0; }), P = wild(p, n), M = wild(m, n);
  const dx = Array.from(P, (x, i) => i < n - 1 ? 0 : 100 * Math.abs(x - M[i]) / (x + M[i] || 1)); return wild(dx, n); }

/* ---------- 규칙이 채우는 주문표 ----------
   각 배열의 i번 값은 i번 15분봉이 시작되기 전에 이미 아는 것만으로 정한다.
   bl/bs 역지정가 진입 가격, ml/ms 시가 진입, xl/xs 청산 가격(이탈), cl/cs 시가 청산 */
function book(n) { return { bl: nan(n), bs: nan(n), ml: new Uint8Array(n), ms: new Uint8Array(n), xl: nan(n), xs: nan(n), cl: new Uint8Array(n), cs: new Uint8Array(n) }; }
function ctx(b) { const n = b.t.length, c = { b, n, d: agg(b, DAY), m: new Int16Array(n), sH: nan(n), sL: nan(n) }, memo = {};
  c.tf = min => memo[min] || (memo[min] = agg(b, min * 6e4)); c.w = agg(b, 7 * DAY);
  let H = 0, L = 0, p = -1; for (let i = 0; i < n; i++) { c.m[i] = (b.t[i] % DAY) / 6e4; if (c.d.of[i] !== p) { p = c.d.of[i]; H = b.h[i]; L = b.l[i]; } else { c.sH[i] = H; c.sL[i] = L; H = Math.max(H, b.h[i]); L = Math.min(L, b.l[i]); } }
  c.body = c.d.o.map((o, i) => Math.abs(c.d.c[i] - o) / (c.d.h[i] - c.d.l[i] || 1));
  return c; }
const each = (c, f) => { const o = book(c.n); for (let i = 0; i < c.n; i++) { const y = c.d.of[i] - 1; if (y >= 8) f(o, i, y, c.m[i]); } return o; };
const onClose = (c, a, f, o = book(c.n)) => { for (let k = 1; k < a.t.length; k++) { const i = a.end[k]; if (i < c.n) f(o, i, k, c.d.of[i] - 1); } return o; };
const hold = (c, a, o, f) => { for (let i = 0; i < c.n; i++) { const k = a.of[i] - 1; if (k > 0) f(o, i, k, c.d.of[i] - 1); } return o; };
const bands = (a, n, k) => { const m = sma(a.c, n), s = sd(a.c, n); return { u: m.map((x, i) => x + k * s[i]), d: m.map((x, i) => x - k * s[i]) }; };

/* sl 손절, tp 목표, eod 하루 끝 정리, max 최대 보유일, rev 반대 신호면 뒤집기, own 손절이 원문 값인지 */
const R = [
 { id: 'c01', nm: '전날 고가·저가 돌파', k: '돌파', pub: '2022-02-05', src: CN + '2022/02/05/bitcoin-following-trends-has-never-been-easier/', mk: 'BTC', sl: .10, own: 0, rev: 1,
   how: '전날 고가를 넘으면 롱, 전날 저가를 깨면 숏. 반대 신호에서 뒤집음', f: c => each(c, (o, i, y) => { o.bl[i] = c.d.h[y]; o.bs[i] = c.d.l[y]; }) },
 { id: 'c02', nm: '망설인 날 다음 돌파', k: '돌파', pub: '2022-03-06', src: CN + '2022/03/06/trend-following-on-altcoins/', mk: '알트 19종', sl: .04, own: 1, rev: 1,
   how: '전날 몸통이 전체 폭의 50% 미만일 때만 전날 고가·저가 돌파를 따라감', f: c => each(c, (o, i, y) => { if (c.body[y] < .5) { o.bl[i] = c.d.h[y]; o.bs[i] = c.d.l[y]; } }) },
 { id: 'c03', nm: '볼린저 되돌림 + 강한 주', k: '되돌림', pub: '2022-06-18', src: CN + '2022/06/18/mean-reverting-work-bitcoin/', mk: 'BTC', sl: 'atr', own: 1, rev: 1, note: '밴드 길이는 원문에 없어 20으로 둠',
   how: '지난주 몸통이 폭의 75%를 넘은 다음 주에만, 1시간봉 볼린저 하단 롱·상단 숏. 손절 5×ATR(10)',
   f: c => { const a = c.tf(60), q = bands(a, 20, 2), A = atr(a, 10), w = c.w, o = book(c.n); o.sd = nan(c.n);
     return onClose(c, a, (o, i, k) => { const z = w.of[i] - 1; if (z < 0 || !(Math.abs(w.c[z] - w.o[z]) > .75 * (w.h[z] - w.l[z]))) return; o.sd[i] = 5 * A[k] / a.c[k]; if (a.c[k] <= q.d[k]) o.ml[i] = 1; else if (a.c[k] >= q.u[k]) o.ms[i] = 1; }, o); } },
 { id: 'c04', nm: '월말 매수 (25일~3일)', k: '시간', pub: '2022-07-16', src: CN + '2022/07/16/trading-on-bitcoins-monthly-bias/', mk: 'BTC·ETH', sl: .10, own: 0,
   how: '매달 25일 0시(UTC)에 롱, 다음 달 3일 0시에 정리', f: c => each(c, (o, i, y, m) => { if (m) return; const d = new Date(c.b.t[i]).getUTCDate(); if (d === 25) o.ml[i] = 1; if (d === 3) o.cl[i] = 1; }) },
 { id: 'c06', nm: '75시간 채널 돌파', k: '돌파', pub: '2022-09-25', src: CN + '2022/09/25/donchian-channel-bitcoin-2/', mk: 'BTC', sl: .05, tp: .20, own: 1,
   how: '최근 75시간 고가를 넘으면 롱, 75시간 저가를 깨면 정리. 전날 고가가 5일 전 고가보다 높을 때만',
   f: c => { const a = c.tf(60), H = hh(a.h, 75), L = ll(a.l, 75); return hold(c, a, book(c.n), (o, i, k, y) => { if (y > 5 && c.d.h[y] > c.d.h[y - 4]) o.bl[i] = H[k]; o.xl[i] = L[k]; }); } },
 { id: 'c07', nm: '8시간봉 볼린저 돌파', k: '추세', pub: '2022-10-23', src: CN + '2022/10/23/how-bollinger-bands-buy-bitcoin/', mk: 'BTC', sl: .07, tp: 1, own: 1, rev: 1, note: '밴드 설정은 원문에 없어 20, 2로 둠',
   how: '8시간봉이 상단 밖에서 마감하면 롱, 하단 밖이면 숏', f: c => { const a = c.tf(480), q = bands(a, 20, 2); return onClose(c, a, (o, i, k) => { if (a.c[k] > q.u[k]) o.ml[i] = 1; else if (a.c[k] < q.d[k]) o.ms[i] = 1; }); } },
 { id: 'c08', nm: '시가 +4.5% 돌파', k: '돌파', pub: '2022-11-19', src: CN + '2022/11/19/opening-range-breakout-ethereum-2/', mk: 'ETH', sl: .04, tp: .15, own: 1, eod: 1,
   how: '그날 시가보다 4.5% 오르면 롱. 전날 저가를 깨거나 하루가 끝나면 정리', f: c => each(c, (o, i, y) => { o.bl[i] = c.d.o[y + 1] * 1.045; o.xl[i] = c.d.l[y]; }) },
 { id: 'c09', nm: '11시 강세 매수', k: '시간', pub: '2023-03-18', src: CN + '2023/03/18/intraday-bias-trading-system-ethereum/', mk: 'ETH', sl: .05, own: 0, eod: 1,
   how: '11시(UTC)에 당일 고가가 전날 고가보다 0.75% 이상 높으면 롱, 23:45에 정리', f: c => each(c, (o, i, y, m) => { if (m === 660 && c.sH[i] >= c.d.h[y] * 1.0075) o.ml[i] = 1; if (m === 1425) o.cl[i] = 1; }) },
 { id: 'c10', nm: '200봉 돌파 + ADX 50 미만', k: '돌파', pub: '2023-04-23', src: CN + '2023/04/23/trading-system-ethereum-adx-2/', mk: 'ETH', sl: .05, own: 1,
   how: '15분봉 200개 고가를 넘으면 롱, 200개 저가를 깨면 정리. ADX(5일)가 50 미만일 때만', f: c => { const a = c.tf(15), H = hh(a.h, 200), L = ll(a.l, 200), X = adx(c.d, 5); return hold(c, a, book(c.n), (o, i, k, y) => { if (y > 0 && X[y] < 50) o.bl[i] = H[k]; o.xl[i] = L[k]; }); } },
 { id: 'c12', nm: '미국장 시간 1시간봉 돌파', k: '돌파', pub: '2023-07-29', src: CN + '2023/07/29/optimal-times-trading-bitcoin/', mk: 'BTC', sl: .02, own: 1,
   how: '14시(UTC) 한 시간 동안 직전 1시간봉 고가를 넘으면 롱, 다음 날 같은 시각 정리. 당일 저가가 전날 저가보다 0.5% 이상 높을 때만',
   f: c => { const a = c.tf(60); return hold(c, a, book(c.n), (o, i, k, y) => { const m = c.m[i]; if (m >= 840 && m < 900 && y > 0 && c.sL[i] >= c.d.l[y] * 1.005) o.bl[i] = a.h[k]; if (m === 840) o.cl[i] = 1; }); } },
 { id: 'c13', nm: '30분봉 볼린저 돌파', k: '추세', pub: '2023-09-30', src: CN + '2023/09/30/trading-ethereum-eth-bollinger-bands-strategy/', mk: 'ETH', sl: .03, own: 1, eod: 1,
   how: '30분봉이 상단 위에서 마감하면 롱, 하단 아래 마감이나 하루 끝에 정리. 전날 몸통이 75% 이하일 때만',
   f: c => { const a = c.tf(30), q = bands(a, 20, 2); return onClose(c, a, (o, i, k, y) => { if (a.c[k] > q.u[k] && y > 0 && c.body[y] <= .75) o.ml[i] = 1; if (a.c[k] < q.d[k]) o.cl[i] = 1; }); } },
 { id: 'c14', nm: '전날 저가 거짓 이탈', k: '되돌림', pub: '2023-10-28', src: CN + '2023/10/28/implement-false-breakout-strategy-bitcoin/', mk: 'BTC', sl: .035, own: 1, note: '원문의 5일 필터는 정의가 모호해 뺌',
   how: '15분봉이 전날 저가 아래서 마감했다가 다시 위에서 마감하면 롱. 전날 고가에서 거짓 돌파가 나오면 정리',
   f: c => { const o = book(c.n), b = c.b; for (let i = 1; i < c.n; i++) { const y = c.d.of[i - 1] - 1; if (y < 1) continue; const p = i - 2 >= 0 && c.d.of[i - 2] === y + 1; if (!p) continue; if (b.c[i - 2] < c.d.l[y] && b.c[i - 1] > c.d.l[y]) o.ml[i] = 1; if (b.c[i - 2] > c.d.h[y] && b.c[i - 1] < c.d.h[y]) o.cl[i] = 1; } return o; } },
 { id: 'c15', nm: '전날 종가 + ATR 돌파', k: '돌파', pub: '2023-12-30', src: CN + '2023/12/30/how-to-analyze-an-intraday-breakout-strategy-on-bitcoin-btc-volatility/', mk: 'BTC', sl: .08, own: 1, eod: 1,
   how: '전날 종가에 최근 2일 평균 변동폭(ATR)을 더한 값을 넘으면 롱, 하루 끝에 정리', f: c => { const A = atr(c.d, 2); return each(c, (o, i, y) => { o.bl[i] = c.d.c[y] + A[y]; }); } },
 { id: 'c16', nm: '저녁 시간 당일 고저 돌파', k: '돌파', pub: '2024-03-18', src: CN + '2024/03/18/development-of-a-simple-but-effective-strategy-on-the-crypto-solana-sol/', mk: 'SOL', sl: .21, tp: .20, own: 1, rev: 1,
   how: '18시~24시(UTC)에 당일 고가를 넘으면 롱, 저가를 깨면 숏. 숏은 5일 몸통이 폭의 50% 미만이고 전날이 음봉일 때만',
   f: c => each(c, (o, i, y, m) => { if (m < 1080) return; o.bl[i] = c.sH[i]; let H = -1, L = 1e9; for (let j = y - 4; j <= y; j++) { H = Math.max(H, c.d.h[j]); L = Math.min(L, c.d.l[j]); } if (Math.abs(c.d.o[y - 4] - c.d.c[y]) < .5 * (H - L) && c.d.c[y] <= c.d.o[y]) o.bs[i] = c.sL[i]; }) },
 { id: 'c17', nm: '15분봉 볼린저 되돌림', k: '되돌림', pub: '2024-04-20', src: CN + '2024/04/20/reversal-strategy-on-bnb-development-and-optimization-of-a-trading-system-on-bollinger-bands/', mk: 'BNB', sl: .10, tp: .60, own: 1, rev: 1,
   how: '0시~15시(UTC)에 하단에 닿으면 롱, 상단에 닿으면 숏. 전날이 0.5% 넘게 올랐으면 롱 금지, 전날 고가·저가가 모두 낮아졌으면 숏 금지',
   f: c => { const a = c.tf(15), q = bands(a, 20, 2); return onClose(c, a, (o, i, k, y) => { if (c.m[i] >= 900 || y < 2) return; if (a.c[k] <= q.d[k] && !(c.d.c[y] > c.d.c[y - 1] * 1.005)) o.ml[i] = 1; if (a.c[k] >= q.u[k] && !(c.d.h[y] < c.d.h[y - 1] && c.d.l[y] < c.d.l[y - 1])) o.ms[i] = 1; }); } },
 { id: 'c18', nm: '거짓 이탈 뒤 장기 보유', k: '되돌림', pub: '2024-06-17', src: CN + '2024/06/17/mean-reverting-trading-system-on-cryptocurrencies-a-strategy-to-exploit-the-false-breakouts-of-ethereum-eth/', mk: 'ETH', sl: .30, own: 1, max: 55,
   how: '전날 저가를 깼다가 그 가격으로 돌아오면 롱, 최대 55일 보유. 전날 몸통이 75% 이하일 때만', f: c => each(c, (o, i, y) => { if (c.body[y] <= .75 && c.sL[i] < c.d.l[y] && c.b.c[i - 1] < c.d.l[y]) o.bl[i] = c.d.l[y]; }) },
 { id: 'c19', nm: 'ETH 변동성 돌파', k: '돌파', pub: '2024-08-24', src: CN + '2024/08/24/development-and-optimization-of-an-automated-strategy-to-exploit-the-price-movements-of-the-crypto-ethereum/', mk: 'ETH', sl: .05, tp: .18, own: 1, eod: 1,
   how: '전날 종가 + 0.7×ATR(2일)을 0:15~19:00(UTC)에 넘으면 롱, 하루 끝에 정리. 전날 몸통이 75% 이하일 때만', f: c => { const A = atr(c.d, 2); return each(c, (o, i, y, m) => { if (m >= 15 && m < 1140 && c.body[y] <= .75) o.bl[i] = c.d.c[y] + .7 * A[y]; }); } },
 { id: 'c22', nm: '새벽 볼린저 롱', k: '되돌림', pub: '2025-07-19', src: CN + '2025/07/19/how-to-create-a-reversal-trading-system-on-xrp-ripple-with-bollinger-bands-practical-guide/', mk: 'XRP', sl: .15, tp: .85, own: 1,
   how: '0시~7시(UTC)에 15분봉 하단에 닿으면 롱, 상단에 닿으면 정리. 전날 종가가 그 전날보다 낮고, 전날 폭의 하위 20%에서 끝나지 않았을 때만',
   f: c => { const a = c.tf(15), q = bands(a, 20, 2); return onClose(c, a, (o, i, k, y) => { if (c.m[i] >= 420 || y < 2) return; if (a.c[k] <= q.d[k] && c.d.c[y] < c.d.c[y - 1] && (c.d.c[y] - c.d.l[y]) >= .2 * (c.d.h[y] - c.d.l[y])) o.ml[i] = 1; if (a.c[k] >= q.u[k]) o.cl[i] = 1; }); } },
 { id: 'c23', nm: '전날 폭만큼 돌파', k: '돌파', pub: '2026-05-22', src: CN + '2026/05/22/trading-system-on-bitcoin-building-an-intraday-strategy-using-volatility-and-daily-range/', mk: 'BTC', sl: .03, tp: .15, own: 1, eod: 1,
   how: '전날 몸통이 폭의 75% 미만이면, 전날 종가에 전날 폭을 더한 값을 넘을 때 롱. 하루 끝에 정리', f: c => each(c, (o, i, y) => { if (c.body[y] < .75) o.bl[i] = c.d.c[y] + c.d.h[y] - c.d.l[y]; }) },
 { id: 'f25', nm: '164시간 채널 돌파', k: '돌파', pub: '2023-07-21', src: BZ + '23/07/33326083/heating-oil-futures-trading-strategy-riding-trends-with-the-donchian-channel', mk: '난방유', sl: .10, own: 0, rev: 1, max: 6,
   how: '1시간봉 164개 고가를 넘으면 롱, 저가를 깨면 숏. 최대 6일 보유', f: c => { const a = c.tf(60), H = hh(a.h, 164), L = ll(a.l, 164); return hold(c, a, book(c.n), (o, i, k) => { o.bl[i] = H[k]; o.bs[i] = L[k]; }); } },
 { id: 'f26', nm: '전날 고저 돌파 + ADX 60 미만', k: '돌파', pub: '2024-09-23', src: BZ + 'markets/futures/24/09/40985005/using-the-adx-indicator-in-trading-practical-gold-futures-example', mk: '금', sl: .05, tp: .25, own: 0, rev: 1, note: '원문 손절 1,000달러·목표 5,000달러의 1:5 비율을 옮김. ADX는 일봉으로 계산',
   how: 'ADX(7)가 60 미만일 때 전날 고가 돌파 롱, 저가 이탈 숏. 목표는 손절폭의 5배', f: c => { const X = adx(c.d, 7); return each(c, (o, i, y) => { if (X[y] < 60) { o.bl[i] = c.d.h[y]; o.bs[i] = c.d.l[y]; } }); } },
 { id: 'f27', nm: '첫 1시간 폭 돌파', k: '돌파', pub: '2025-01-09', src: BZ + 'markets/eurozone/25/01/42902291/dax-trading-exploring-an-opening-range-breakout-strategy-code-and-optimizations', mk: 'DAX', sl: .05, own: 0, eod: 1, rev: 1, note: '장 시작을 0시(UTC)로 옮김',
   how: '첫 1시간 폭의 0.4배 위로 가면 롱, 0.9배 아래로 가면 숏. 하루 끝에 정리',
   f: c => { let p = -1, u = 0, d = 0; return each(c, (o, i, y, m) => { if (m === 60) { const g = c.sH[i] - c.sL[i]; p = y; u = c.b.o[i] + .4 * g; d = c.b.o[i] - .9 * g; } if (p === y && m >= 75 && m <= 1305) { o.bl[i] = u; o.bs[i] = d; } }); } },
 { id: 'f28', nm: '거래량 적은 돌파 되받기', k: '되돌림', pub: '2025-05-05', src: BZ + 'trading-ideas/technicals/25/05/45202553/is-the-false-breakout-strategy-worth-using-on-crude-oil-futures', mk: '원유', sl: .05, tp: .064, own: 0, eod: 1, rev: 1, note: '원문 손절 1,400·목표 1,800달러의 비율을 옮김',
   how: '30분봉이 전날 고가를 넘었다가 다음 봉에 내려오면 숏, 저가는 반대. 돌파 봉 거래량이 15봉 평균보다 적을 때만',
   f: c => { const a = c.tf(30), V = sma(a.v, 15); return onClose(c, a, (o, i, k) => { const y = c.d.of[i - 1] - 1; if (y < 1 || k < 2 || c.d.of[a.end[k - 1] - 1] !== y + 1 || !(a.v[k - 1] < V[k - 1])) return; if (a.h[k - 1] > c.d.h[y] && a.c[k - 1] > c.d.h[y] && a.c[k] < c.d.h[y]) o.ms[i] = 1; if (a.l[k - 1] < c.d.l[y] && a.c[k - 1] < c.d.l[y] && a.c[k] > c.d.l[y]) o.ml[i] = 1; }); } },
 { id: 'f29', nm: '이틀 고저 돌파', k: '돌파', pub: '2025-06-11', src: BZ + 'markets/commodities/25/06/45885665/how-to-build-and-optimize-a-trend-following-strategy-for-coffee-futures-trading', mk: '커피', sl: .05, tp: .05, own: 0, eod: 1, rev: 1, note: '커피장에만 맞춘 요일·시간 제한은 뺌. 손절:목표 1:1 비율을 옮김',
   how: '최근 2일 고가를 넘으면 롱, 저가를 깨면 숏. 전날 몸통이 80% 미만일 때만. 하루 끝에 정리', f: c => each(c, (o, i, y) => { if (c.body[y] < .8) { o.bl[i] = Math.max(c.d.h[y], c.d.h[y - 1]); o.bs[i] = Math.min(c.d.l[y], c.d.l[y - 1]); } }) },
 { id: 'f30', nm: '20시간 채널 + ADX 30 미만', k: '추세', pub: '2025-07-07', src: BZ + 'general/education/25/07/46280812/price-channel-strategy-for-trend-following-energy-futures-backtest-and-optimization', mk: '에너지 4종', sl: .10, own: 0, rev: 1, note: '필터에 걸려도 반대 채널에서는 정리',
   how: '1시간봉 20개 고가 돌파 롱, 저가 이탈 숏. ADX(5일)가 30 미만일 때만 새로 진입', f: c => { const a = c.tf(60), H = hh(a.h, 20), L = ll(a.l, 20), X = adx(c.d, 5); return hold(c, a, book(c.n), (o, i, k, y) => { if (y > 0 && X[y] < 30) { o.bl[i] = H[k]; o.bs[i] = L[k]; } o.xl[i] = L[k]; o.xs[i] = H[k]; }); } },
 { id: 'f31', nm: 'RSI(5) 눌림 매수', k: '되돌림', pub: '2025-08-05', src: BZ + 'general/education/25/08/46864009/rsi-vs-stochastic-which-is-the-best-oscillator-for-trading-big-tech-stocks', mk: '미국 대형 기술주', sl: .10, own: 0, max: 10,
   how: '일봉 RSI(5)가 40 아래면 롱, 60 위거나 10일이 지나면 정리', f: c => { const r = rsi(c.d.c, 5); return onClose(c, c.d, (o, i, k) => { if (r[k] < 40) o.ml[i] = 1; if (r[k] > 60) o.cl[i] = 1; }); } },
 { id: 'f32', nm: '스토캐스틱(5) 눌림 매수', k: '되돌림', pub: '2025-08-05', src: BZ + 'general/education/25/08/46864009/rsi-vs-stochastic-which-is-the-best-oscillator-for-trading-big-tech-stocks', mk: '미국 대형 기술주', sl: .10, own: 0, max: 10,
   how: '일봉 %K가 40 아래에서 %D를 올라타면 롱, 60 위에서 내려가거나 10일이 지나면 정리',
   f: c => { const H = hh(c.d.h, 5), L = ll(c.d.l, 5), K = c.d.c.map((x, i) => i < 4 ? 50 : 100 * (x - L[i]) / (H[i] - L[i] || 1)), D = sma(K, 3); return onClose(c, c.d, (o, i, k) => { if (K[k] > D[k] && K[k - 1] <= D[k - 1] && K[k] < 40) o.ml[i] = 1; if (K[k] < D[k] && K[k - 1] >= D[k - 1] && K[k] > 60) o.cl[i] = 1; }); } },
 { id: 'f33', nm: '15시간 채널 롱', k: '추세', pub: '2025-09-04', src: BZ + 'trading-ideas/technicals/25/09/47495813/why-tesla-is-ideal-for-trend-following-strategies-and-how-to-build-one-for-this-iconic-s', mk: '테슬라', sl: .10, own: 0, note: '원문도 고정 손절 없이 채널 하단만 씀',
   how: '1시간봉 15개 고가를 넘으면 롱, 15개 저가를 깨면 정리', f: c => { const a = c.tf(60), H = hh(a.h, 15), L = ll(a.l, 15); return hold(c, a, book(c.n), (o, i, k) => { o.bl[i] = H[k]; o.xl[i] = L[k]; }); } },
 { id: 'f34', nm: '이틀 하락 뒤 매수', k: '되돌림', pub: '2026-01-12', src: BZ + 'Opinion/26/01/49852074/is-buying-nasdaq-and-sp500-after-a-crash-really-worth-it-here-is-what-history-tells-us', mk: '나스닥·S&P 선물', sl: .10, own: 0, max: 10,
   how: '이틀 연속 하락, 10일 평균 아래, 8일 전보다는 높을 때 롱. 10일 뒤 정리', f: c => { const M = sma(c.d.c, 10), C = c.d.c; return onClose(c, c.d, (o, i, k) => { if (k > 8 && C[k] < C[k - 1] && C[k - 1] < C[k - 2] && C[k] < M[k] && C[k] > C[k - 8]) o.ml[i] = 1; }); } },
 { id: 'f35', nm: '저가 마감 매수 (IBS)', k: '되돌림', pub: '2026-03-11', src: BZ + 'Opinion/26/03/51191518/how-to-exploit-nasdaq-pullbacks-with-internal-bar-strength-ibs-indicator-a-short-term-quantitative-strategy', mk: '나스닥 100종목', sl: .10, own: 1, max: 10,
   how: '하루 폭의 하위 10%에서 마감하면 롱, 상위 10%에서 마감하거나 10일이 지나면 정리', f: c => onClose(c, c.d, (o, i, k) => { const s = (c.d.c[k] - c.d.l[k]) / (c.d.h[k] - c.d.l[k] || 1); if (s < .1) o.ml[i] = 1; if (s > .9) o.cl[i] = 1; }) },
 { id: 'f36', nm: 'VWAP 밴드 돌파', k: '추세', pub: '2026-12-21', src: BZ + 'opinion/26/12/64354851/an-intraday-trading-strategy-for-the-sp-500-using-vwap-and-moving-averages', mk: 'S&P 선물', sl: .05, own: 0, eod: 1, rev: 1, note: '5분봉을 15분봉으로, 장 시작을 0시(UTC)로 옮김',
   how: '당일 VWAP ±1표준편차 밖에서 마감하면 그 방향으로 진입, VWAP을 되건너면 정리. 가격이 5일 평균 아래일 때만',
   f: c => { const o = book(c.n), b = c.b, M = sma(c.d.c, 5); let p = -1, V = 0, S = 0, Z = 0, was = 0; for (let i = 0; i < c.n - 1; i++) { if (c.d.of[i] !== p) { p = c.d.of[i]; V = S = Z = 0; was = 0; } const x = (b.h[i] + b.l[i] + b.c[i]) / 3; V += b.v[i]; S += x * b.v[i]; Z += x * x * b.v[i]; if (!V || p < 6) continue;
     const w = S / V, s = Math.sqrt(Math.max(Z / V - w * w, 0)), now = b.c[i] > w + s ? 1 : b.c[i] < w - s ? -1 : 0, j = i + 1; if (c.d.of[j] !== p) continue; if (c.m[j] >= 60 && b.c[i] < M[p - 1]) { if (now > 0 && was <= 0) o.ml[j] = 1; if (now < 0 && was >= 0) o.ms[j] = 1; } was = now; if (b.c[i] < w) o.cl[j] = 1; if (b.c[i] > w) o.cs[j] = 1; } return o; } },
 { id: 'a37', nm: '30분봉 볼린저 재진입', k: '되돌림', pub: '', src: 'https://ungeracademy.com/blog/trading-indicators-do-they-really-work-which-ones-to-use-and-how', mk: '일반', sl: .05, own: 0, rev: 1, nd: 1, max: 10, note: '본인 영상 설명. 청산 규칙이 없어 반대 신호나 10일로 정함',
   how: '30분봉이 상단 위에서 마감한 다음 봉이 안으로 돌아오면 숏, 하단은 반대로 롱', f: c => { const a = c.tf(30), q = bands(a, 20, 2); return onClose(c, a, (o, i, k) => { if (a.c[k - 1] > q.u[k - 1] && a.c[k] < q.u[k]) o.ms[i] = 1; if (a.c[k - 1] < q.d[k - 1] && a.c[k] > q.d[k]) o.ml[i] = 1; }); } },
];

/* ---------- 모의 체결 ----------
   같은 15분봉에서 손절과 목표가 모두 닿으면 손절로 본다. 가격 진입은 하루에 방향마다 한 번. */
function run(c, r, opt = {}) { const b = c.b, n = c.n, o = r.f(c), T = [], fund = opt.fund, from = opt.from || 0; let p = null, usedL = -1, usedS = -1;
  const up = i => i >= 288 && b.o[i] > b.o[i - 288];
  const close = (i, x, why) => { x *= 1 - p.s * SLIP; const g = p.s * (x / p.e - 1), f = fund ? p.s * (fund(b.t[i]) - fund(p.t)) : 0; T.push({ s: p.s, t: p.t, x: b.t[i], e: p.e, q: x, sl: p.d, net: g - FEE * (1 + x / p.e) - f, why }); p = null; };
  const open = (i, s, e) => { if (opt.r6 && s > 0 && !up(i)) return; e *= 1 + s * SLIP; const d = r.sl === 'atr' ? o.sd[i] : r.sl; if (!(d > 0)) return; p = { s, e, d, t: b.t[i], i, st: e * (1 - s * d), tp: r.tp ? e * (1 + s * r.tp) : 0 }; };
  for (let i = 1; i < n; i++) { const O = b.o[i], H = b.h[i], L = b.l[i], day = c.d.of[i];
    if (p) { if (r.eod && c.d.of[p.i] !== day) close(i, O, '하루 끝'); else if (r.max && b.t[i] - p.t >= r.max * DAY) close(i, O, '기간 끝'); else if (p.s > 0 ? o.cl[i] : o.cs[i]) close(i, O, '청산 신호'); else if (r.rev && (p.s > 0 ? o.ms[i] : o.ml[i])) close(i, O, '반대 신호'); }
    if (!p && b.t[i] >= from) { if (o.ml[i]) open(i, 1, O); else if (o.ms[i]) open(i, -1, O); }
    if (p) { const s = p.s, st = s > 0 ? L <= p.st : H >= p.st, xl = p.i !== i && (s > 0 ? L <= o.xl[i] : H >= o.xs[i]), rv = r.rev && p.i !== i && (s > 0 ? L <= o.bs[i] : H >= o.bl[i]);
      const lv = s > 0 ? Math.max(st ? p.st : 0, xl ? o.xl[i] : 0, rv ? o.bs[i] : 0) : Math.min(st ? p.st : 1e12, xl ? o.xs[i] : 1e12, rv ? o.bl[i] : 1e12);
      if (st || xl || rv) close(i, s > 0 ? Math.min(lv, O) : Math.max(lv, O), lv === p.st ? '손절' : xl && !rv ? '채널 이탈' : '반대 신호'); else if (p.tp && (s > 0 ? H >= p.tp : L <= p.tp)) close(i, s > 0 ? Math.max(p.tp, O) : Math.min(p.tp, O), '목표'); }
    if (!p && b.t[i] >= from) { const l = H >= o.bl[i] && usedL !== day, s = L <= o.bs[i] && usedS !== day;
      if (l || s) { const long = l && (!s || Math.abs(o.bl[i] - O) <= Math.abs(o.bs[i] - O)); if (long) usedL = day; else usedS = day; open(i, long ? 1 : -1, long ? Math.max(o.bl[i], O) : Math.min(o.bs[i], O)); if (p && (p.s > 0 ? L <= p.st : H >= p.st)) close(i, p.st, '손절'); } } }
  const i = n - 1; return { trades: T, pos: p, bl: usedL === c.d.of[i] ? NaN : o.bl[i], bs: usedS === c.d.of[i] ? NaN : o.bs[i] }; }
/* 룰 3: 손절 시 지갑의 2%, 명목 최대 5배 */
const lev = d => Math.min(.02 / (d + .001), 5);
/* 검증 결과(2020-01-01~2026-12-24, 룰 6 적용, 수수료 0.05%·슬리피지 0.02% 편도, 펀딩비 포함)
   [ETH 거래 수, 승률 %, 거래당 순수익 %, t값, 글 공개 뒤 거래 수, 공개 뒤 거래당 %, BTC 거래당 %, 관찰 후보] */
const BT = {
 c01: [971, 32, 0.1, 0.51, 686, 0.09, 0.07, 1],
 c02: [751, 31, 0.18, 0.79, 531, 0.19, 0.09, 1],
 c03: [203, 52, -0.13, -0.78, 108, -0.62, -0.08, 0],
 c04: [44, 48, 1.05, 0.62, 21, -0.92, 0.91, 0],
 c06: [217, 35, 1.01, 1.75, 115, 0.63, 1.02, 1],
 c07: [190, 34, 1.67, 1.64, 109, 1.35, 0.87, 0],
 c08: [375, 51, 0.42, 2.31, 163, 0.29, 0.17, 1],
 c09: [417, 49, 0.28, 1.72, 196, -0.06, 0.18, 0],
 c10: [271, 38, 0.72, 1.59, 136, 0.27, 0.7, 1],
 c12: [482, 35, -0.02, -0.16, 220, -0.12, -0.09, 0],
 c13: [1347, 42, 0.12, 1.53, 606, 0, -0.04, 0],
 c14: [241, 49, 0.06, 0.23, 109, -0.29, -0.17, 0],
 c15: [323, 51, 0.47, 2.53, 142, 0.24, 0.32, 1],
 c16: [333, 39, 0.26, 0.48, 131, -0.25, 0.12, 0],
 c17: [1360, 61, -0.44, -3.83, 509, -0.37, -0.19, 0],
 c18: [42, 48, 6.05, 1.21, 16, -1.75, 3.85, 0],
 c19: [386, 52, 0.58, 3.12, 139, 0.11, 0.41, 1],
 c22: [146, 56, -0.58, -1.28, 30, -0.45, -0.13, 0],
 c23: [331, 51, 0.51, 2.89, 27, 0.37, 0.29, 0],
 f25: [360, 47, 1.06, 2.06, 179, 0.49, 0.67, 1],
 f26: [939, 32, 0.34, 1.68, 302, 0.54, 0.2, 1],
 f27: [2989, 32, -0.04, -0.71, 841, -0.06, -0.09, 0],
 f28: [610, 47, -0.17, -1.65, 144, -0.21, -0.28, 0],
 f29: [1418, 47, 0.1, 1.27, 306, 0.11, -0.08, 0],
 f30: [412, 36, 0.54, 2.34, 90, 0.5, 0.07, 0],
 f31: [61, 57, 0.52, 0.51, 12, -2.6, -0.36, 0],
 f32: [9, 67, 1.75, 0.58, 3, 10.07, -3.25, 0],
 f33: [759, 33, 0.16, 1.07, 126, -0.2, 0.04, 0],
 f34: [3, 67, 8.45, 0.59, 0, null, 0.35, 0],
 f35: [22, 45, -0.31, -0.15, 2, 2.23, 0.11, 0],
 f36: [3492, 26, -0.03, -1.02, 11, -0.61, -0.11, 0],
 a37: [2642, 59, -0.21, -3.6, 0, null, -0.19, 0] };
/* 출처는 확인했지만 ETHUSDT 한 종목으로는 돌릴 수 없는 규칙 */
const NO = [
 ['BTC·ETH 스프레드', 'ETH/BTC 비율이 40일 평균을 넘으면 ETH 매수·BTC 매도, 밑돌면 반대', '두 코인을 동시에 거래해야 함', CN + '2022/09/04/trading-strategy-based-on-the-btc-eth-spread/'],
 ['ETH/BTC 요일 규칙', '월요일 0시(UTC) 매도, 수요일 16시 매수. 손절 1.9%, 목표 7.5%', 'ETH/BTC 종목 전용', CN + '2025/01/18/a-bias-strategy-to-exploit-the-correlation-between-bitcoin-and-ethereum-the-altcoin-par-excellence/'],
 ['금 시간대 규칙', '오전 10시 롱, 새벽 2시 숏으로 번갈아 뒤집음', '금 선물의 하루 습관', BZ + '22/12/30206562/uncovering-hidden-biases-in-gold-futures-market'],
 ['천연가스 목요일 숏', '목요일 6~12시에 직전 1시간 저가를 깨면 숏', '가스 재고 발표에 맞춘 규칙', BZ + '24/04/38189377/trading-on-natural-gas-analysis-of-weekly-bias-and-its-persistence-over-time-in-the-commodity-market'],
 ['VIX 볼린저 숏', '30분봉 볼린저(15, 2) 상단을 내려오면 숏, 최대 5일', 'VIX 선물이 꾸준히 깎이는 성질을 이용', BZ + 'trading-ideas/technicals/25/02/44012425/trading-the-vix-the-fear-index-development-and-optimization-of-a-trading-system'],
 ['금 계절 규칙', '1월 초 롱, 4월 8일 뒤 숏, 7~8월 롱, 9월부터 쉼', '금의 계절성', BZ + 'Opinion/25/12/49338891/how-to-trade-gold-seasonality-a-profitable-strategy-based-on-20-years-of-historical-data'],
 ['MSFT·GOOGL 스프레드', '두 주식의 차이가 볼린저(10, 1) 하단을 깨면 싼 쪽 매수, 평균에서 정리', '두 주식의 차이를 이용', BZ + 'Opinion/25/11/48691283/long-only-spread-trading-strategy-using-microsoft-alphabet-stocks'],
 ['S&P 하룻밤 보유', '월·화·수 장 마감에 사서 다음 날 개장에 매도', '24시간 시장에는 개장과 마감이 없음', BZ + 'opinion/26/11/62875511/overnight-trading-on-sp500-returns-drawdowns-in-spy'],
 ['금 CCI ±300', 'CCI가 +300을 넘으면 롱, −300을 깨면 숏, 0 근처에서 정리', 'CCI 기간을 공개하지 않음', 'https://ungeracademy.com/blog/trend-following-strategies-gold-future-2025'] ];
G.Unger = { R, BT, NO, ctx, run, lev, DAY, Q };
})(typeof globalThis !== 'undefined' ? globalThis : window);
