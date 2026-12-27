// 같은 방 코드를 쓰는 두 폰을 공개 MQTT 중계 서버로 이어요.
// 중계 서버 두 곳에 동시에 붙어서 한쪽이 멈춰도 게임이 이어져요.
const local = ['localhost', '127.0.0.1'].includes(location.hostname);
const test = local && new URLSearchParams(location.search).get('broker');
const BROKERS = test ? [test] : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

export class Room {
  constructor(code, me, onMessage, onStatus) {
    this.topic = `twobound-v1/${code}`; this.me = me; this.seen = new Set(); this.n = 0; this.closed = false;
    this.clients = BROKERS.map(url => {
      const c = window.mqtt.connect(url, {
        clientId: 'tb' + Math.random().toString(36).slice(2, 14), clean: true, keepalive: 25, reconnectPeriod: 2000, connectTimeout: 8000, queueQoSZero: false,
      });
      c.on('connect', () => c.subscribe(this.topic, err => { if (!err && !this.closed) { c.ready = true; onStatus(true); } }));
      c.on('close', () => { c.ready = false; if (!this.closed) onStatus(this.online); });
      c.on('error', () => {});
      c.on('message', (_, buf) => {
        if (this.closed || buf.length > 4000) return;
        let m; try { m = JSON.parse(buf.toString()); } catch { return; }
        if (!m || typeof m.from !== 'string' || typeof m.mid !== 'string' || m.from === me || this.seen.has(m.mid)) return;
        this.seen.add(m.mid); if (this.seen.size > 300) this.seen.delete(this.seen.values().next().value);
        onMessage(m);
      });
      return c;
    });
  }
  get online() { return this.clients.some(c => c.ready); }
  send(m) {
    const s = JSON.stringify({ ...m, from: this.me, mid: this.me + Date.now().toString(36) + this.n++ });
    for (const c of this.clients) if (c.ready) c.publish(this.topic, s);
  }
  close() { this.closed = true; for (const c of this.clients) c.end(); }
}
