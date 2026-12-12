// 우리 마네킹: Anny가 계산한 사람 몸을 매장 마네킹 형태로 다시 깎는다
//
// 1. 몸통·팔·다리·목을 따로, 높이 1cm마다 가로로 자른다 (단면 = 점들의 고리)
// 2. 단면을 볼록하고 매끈한 모양으로 바꾼다 (오목한 곳을 메우고 둥글게) → 배꼽·척추 골·주름이 사라진다
// 3. 높이 방향으로도 부드럽게 이어서 접힌 뱃살·무릎뼈 같은 굴곡을 없앤다
// 4. 원래 정점을 새 단면 위치로 옮긴다. 정점 연결은 Anny 그대로라 겨드랑이·사타구니가 끊어지지 않는다
// 둘레는 단면 바깥쪽을 따라가므로 키·몸무게에 맞춘 치수가 거의 그대로 남는다
// 좌표는 Anny 그대로: z가 위, -y가 앞, x가 옆

const NB = 72; // 단면 한 바퀴를 몇 방향으로 나눌지
const DZ = 0.01; // 단면 간격 1cm
const CH = { head: 0, hand: 1, foot: 2, torso: 3, arm: 4, leg: 5, neck: 6 }, NCH = 7;

export function makeMannequin(FACES, NV, REG) {
  const NF = FACES.length / 3;
  // 부위 조각: 몸통, 목은 하나, 팔·다리는 왼쪽/오른쪽 (x 부호)
  // sz: 높이 방향으로 부드럽게 하는 폭(cm), cv: 오목한 곳을 메우는 정도 (1이면 완전히 볼록)
  // 몸통은 가슴·쇄골·배 굴곡을 조금 남기고, 손·발은 단면을 완전히 볼록하게 해서 손가락·발가락을 한 덩어리로 붙인다
  const PARTS = [
    { ch: CH.torso, side: 0, sz: 1.5, cv: 0.5 }, { ch: CH.neck, side: 0, sz: 2.0, cv: 1 },
    { ch: CH.arm, side: 1, sz: 2.0, cv: 1 }, { ch: CH.arm, side: -1, sz: 2.0, cv: 1 },
    { ch: CH.leg, side: 1, sz: 2.0, cv: 1 }, { ch: CH.leg, side: -1, sz: 2.0, cv: 1 },
    { ch: CH.hand, side: 1, sz: 0.6, cv: 1 }, { ch: CH.hand, side: -1, sz: 0.6, cv: 1 },
    { ch: CH.foot, side: 1, sz: 1.5, cv: 1 }, { ch: CH.foot, side: -1, sz: 1.5, cv: 1 },
  ];
  const w = (v, ch) => REG[v * NCH + ch] / 255;
  let ready = false;

  function setup(pos) {
    for (const P of PARTS) {
      const tris = [];
      for (let f = 0; f < NF; f++) {
        const a = FACES[f * 3], b = FACES[f * 3 + 1], c = FACES[f * 3 + 2];
        if ((w(a, P.ch) + w(b, P.ch) + w(c, P.ch)) / 3 < 0.5) continue;
        const sx = pos[a * 3] + pos[b * 3] + pos[c * 3];
        if (P.side && Math.sign(sx) !== P.side) continue;
        tris.push(f);
      }
      P.tris = Int32Array.from(tris);
    }
    ready = true;
  }

  // 한 조각의 단면 표 만들기: 높이별 중심(cx, cy)과 방향별 반지름 R
  function profile(pos, P, o) {
    let z0 = Infinity, z1 = -Infinity;
    for (const f of P.tris) for (let k = 0; k < 3; k++) { const z = pos[FACES[f * 3 + k] * 3 + 2]; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const ns = Math.max(2, Math.ceil((z1 - z0) / DZ) + 1);
    const pts = Array.from({ length: ns }, () => []);
    for (const f of P.tris) {
      const v = [FACES[f * 3], FACES[f * 3 + 1], FACES[f * 3 + 2]].map((i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]]);
      const lo = Math.min(v[0][2], v[1][2], v[2][2]), hi = Math.max(v[0][2], v[1][2], v[2][2]);
      for (let s = Math.ceil((lo - z0) / DZ); s <= Math.floor((hi - z0) / DZ); s++) {
        const zs = z0 + s * DZ;
        for (const [p, q] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]) {
          if ((p[2] - zs) * (q[2] - zs) > 0 || p[2] === q[2]) continue;
          const t = (zs - p[2]) / (q[2] - p[2]); pts[s].push(p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]));
        }
      }
    }
    const cx = new Float32Array(ns), cy = new Float32Array(ns), R = new Float32Array(ns * NB), ok = new Uint8Array(ns);
    for (let s = 0; s < ns; s++) {
      const p = pts[s]; if (p.length < 6) continue;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
      cx[s] = (x0 + x1) / 2; cy[s] = (y0 + y1) / 2; ok[s] = 1;
      for (let i = 0; i < p.length; i += 2) {
        const dx = p[i] - cx[s], dy = p[i + 1] - cy[s], b = Math.round(((Math.atan2(dy, dx) / (2 * Math.PI)) + 1) * NB) % NB, r = Math.hypot(dx, dy);
        if (r > R[s * NB + b]) R[s * NB + b] = r; // 바깥쪽 껍데기만 남긴다
      }
      fillRing(R, s * NB); convexRing(R, s * NB, o.convex * P.cv);
    }
    // 빈 단면은 가까운 단면으로 채운다
    for (let s = 0; s < ns; s++) if (!ok[s]) {
      let a = s, b = s; while (a >= 0 && !ok[a]) a--; while (b < ns && !ok[b]) b++;
      const src = a >= 0 && (b >= ns || s - a <= b - s) ? a : b; if (src < 0 || src >= ns) continue;
      cx[s] = cx[src]; cy[s] = cy[src]; R.copyWithin(s * NB, src * NB, src * NB + NB);
    }
    // 방향으로 한 번, 높이로 한 번 부드럽게
    for (let s = 0; s < ns; s++) smoothRing(R, s * NB, o.ringSmooth);
    const sig = P.sz * o.zSmooth / (DZ * 100); // cm → 단면 수
    smoothZ(R, ns, NB, sig); smoothZ(cx, ns, 1, sig); smoothZ(cy, ns, 1, sig);
    return { z0, ns, cx, cy, R };
  }

  return function apply(pos, opt = {}) {
    const o = { convex: 1, ringSmooth: 3, zSmooth: 1, ...opt };
    if (!ready) setup(pos);
    const prof = PARTS.map((P) => profile(pos, P, o));
    const out = new Float32Array(pos);
    for (let v = 0; v < NV; v++) {
      const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
      let dx = 0, dy = 0;
      PARTS.forEach((P, k) => {
        const wt = w(v, P.ch); if (wt < 0.01) return;
        if (P.side && Math.sign(x) !== P.side) return;
        const T = prof[k], fs = (z - T.z0) / DZ; if (fs < 0 || fs > T.ns - 1) return;
        const s = Math.min(T.ns - 2, Math.floor(fs)), a = fs - s;
        const cx = T.cx[s] * (1 - a) + T.cx[s + 1] * a, cy = T.cy[s] * (1 - a) + T.cy[s + 1] * a;
        const ex = x - cx, ey = y - cy, r = Math.hypot(ex, ey); if (r < 1e-4) return;
        const fb = ((Math.atan2(ey, ex) / (2 * Math.PI)) + 1) * NB, b0 = Math.floor(fb) % NB, b1 = (b0 + 1) % NB, c = fb - Math.floor(fb);
        const Rt = (T.R[s * NB + b0] * (1 - c) + T.R[s * NB + b1] * c) * (1 - a) + (T.R[(s + 1) * NB + b0] * (1 - c) + T.R[(s + 1) * NB + b1] * c) * a;
        const k2 = Math.min(1.8, Math.max(0.7, Rt / r)) - 1;
        dx += wt * ex * k2; dy += wt * ey * k2;
      });
      out[v * 3] = x + dx; out[v * 3 + 1] = y + dy;
    }
    pos.set(out);
  };
}

// 빈 방향을 양옆 값으로 채운다
function fillRing(R, o) {
  const idx = []; for (let b = 0; b < NB; b++) if (R[o + b] > 0) idx.push(b);
  if (!idx.length) return;
  for (let b = 0; b < NB; b++) {
    if (R[o + b] > 0) continue;
    let p = idx[idx.length - 1], n = idx[0];
    for (const i of idx) { if (i < b) p = i; if (i > b) { n = i; break; } }
    const dp = (b - p + NB) % NB, dn = (n - b + NB) % NB;
    R[o + b] = (R[o + p] * dn + R[o + n] * dp) / (dp + dn || 1);
  }
}
// 오목한 곳 메우기: 이웃 두 점을 잇는 선보다 안쪽이면 그 선까지 밀어낸다 (볼록 껍질에 가깝게)
function convexRing(R, o, amt) {
  if (!amt) return;
  const cd = Math.cos((2 * Math.PI) / NB);
  for (let it = 0; it < 30; it++) for (let b = 0; b < NB; b++) {
    const r1 = R[o + (b + NB - 1) % NB], r2 = R[o + (b + 1) % NB], chord = (2 * r1 * r2 * cd) / (r1 + r2);
    if (R[o + b] < chord) R[o + b] += (chord - R[o + b]) * amt;
  }
}
function smoothRing(R, o, n) {
  const t = new Float32Array(NB);
  for (let it = 0; it < n; it++) {
    for (let b = 0; b < NB; b++) t[b] = (R[o + (b + NB - 1) % NB] + 2 * R[o + b] + R[o + (b + 1) % NB]) / 4;
    R.set(t, o);
  }
}
// 높이 방향 가우시안 (끝은 늘려서 처리)
function smoothZ(A, ns, nb, sig) {
  if (sig < 0.3) return;
  const rad = Math.ceil(sig * 2.5), K = []; let sum = 0;
  for (let i = -rad; i <= rad; i++) { const g = Math.exp(-(i * i) / (2 * sig * sig)); K.push(g); sum += g; }
  const src = new Float32Array(A);
  for (let s = 0; s < ns; s++) for (let b = 0; b < nb; b++) {
    let acc = 0; for (let i = -rad; i <= rad; i++) acc += K[i + rad] * src[Math.min(ns - 1, Math.max(0, s + i)) * nb + b];
    A[s * nb + b] = acc / sum;
  }
}
