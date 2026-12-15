// 옷 윤곽 계산: 상품 실측표(cm)와 지금 몸(SMPL 정점)으로, 정면에서 옷이 차지할 자리를 cm 단위로 정한다.
// Gemini는 나중에 이 윤곽 안을 옷으로 채워 그리기만 하고, 기장·어깨선·폭·소매 길이는 여기서 정한 대로 간다.
// 좌표는 몸 좌표(미터, 발바닥 y=0, 몸 가운데 x=0). 그림 좌표로는 그리는 쪽에서 바꾼다.

// 여유량(옷 둘레 - 몸 둘레, cm)으로 나누는 핏 단계. 부위마다 기준이 다르다
const FIT = {
  chest: [[0, '끼임'], [8, '딱맞음'], [20, '여유'], [Infinity, '오버']],
  belly: [[0, '끼임'], [6, '딱맞음'], [16, '여유'], [Infinity, '오버']],
  waist: [[-1, '작음'], [3, '딱맞음'], [8, '여유'], [Infinity, '큼']],
  hip: [[0, '끼임'], [6, '딱맞음'], [14, '여유'], [Infinity, '오버']],
  thigh: [[0, '끼임'], [6, '딱맞음'], [14, '여유'], [Infinity, '와이드']],
};
export const fitOf = (part, ease) => FIT[part].find(([t]) => ease < t)[1];

// 몸 재기: 정점 몇 개만 다시 훑으면 되도록, 부위별 정점 번호를 한 번 모아 둔다
export function bodyGeom(p, w, NV, hull, R, L, topAt = null, outAt = null, edgeAt = null) {
  const P = (i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  const avg = (ix) => { const c = [0, 0, 0]; for (const i of ix) for (let k = 0; k < 3; k++) c[k] += p[i * 3 + k]; return c.map((v) => v / ix.length); };
  const byReg = (rs) => { const out = []; for (let i = 0; i < NV; i++) if (rs.reduce((a, r) => a + w(i, r), 0) > 0.5) out.push(i); return out; };
  const torso = byReg([4]), pelvis = byReg([0, 1, 4]), legA = byReg([0]), legB = byReg([1]), armA = byReg([7]), armB = byReg([8]);
  // 높이 y에서 자른 단면: 좌우 끝, 가운데, 줄자 둘레(볼록 껍질)
  const slice = (ix, y, tol = 0.006) => {
    const pts = []; let lo = Infinity, hi = -Infinity;
    for (const i of ix) { const v = p[i * 3 + 1]; if (Math.abs(v - y) > tol) continue; const x = p[i * 3]; pts.push([x, p[i * 3 + 2]]); if (x < lo) lo = x; if (x > hi) hi = x; }
    if (pts.length < 6) return null;
    return { lo, hi, cx: (lo + hi) / 2, hw: (hi - lo) / 2, C: hull(pts) };
  };
  // 옆목점: 목 밑둘레에서 그 쪽으로 가장 바깥에 있는 정점들 (위 1/4)
  const hps = (s) => { const ix = R.neckBase.filter((i) => Math.sign(p[i * 3]) === s).sort((a, b) => s * (p[b * 3] - p[a * 3])); return avg(ix.slice(0, Math.max(3, ix.length >> 2))); };
  // 어깨 끝점: 어깨 관절 둘레에서 가장 높은 정점들
  const acr = (ring) => { const ix = [...ring].sort((a, b) => p[b * 3 + 1] - p[a * 3 + 1]); return avg(ix.slice(0, Math.max(3, ix.length >> 3))); };
  // 겨드랑이: 어깨 관절 둘레에서 가장 낮은 정점
  const pit = (ring) => { const ix = [...ring].sort((a, b) => p[a * 3 + 1] - p[b * 3 + 1]); return avg(ix.slice(0, 3)); };
  // SMPL 왼쪽(관절 L)이 +x
  const side = (s) => {
    const k = s > 0 ? 'L' : 'R';
    return { hps: hps(s), acr: acr(R['shoulder' + k]), pit: pit(R['shoulder' + k]), elbow: avg(R['elbow' + k]), wrist: avg(R['wrist' + k]), knee: avg(R['knee' + k]), ankle: avg(R['ankle' + k]),
      wristC: hull(R['wrist' + k].map((i) => [p[i * 3], p[i * 3 + 2]])) * 100 };
  };
  const legOf = (ix) => ix.reduce((a, i) => a + p[i * 3], 0) / ix.length > 0 ? 1 : -1;
  const legs = { [legOf(legA)]: legA, [legOf(legB)]: legB };
  const arms = { [legOf(armA)]: armA, [legOf(armB)]: armB };
  // 팔 바깥선 길이: 줄자는 어깨 끝에서 팔 바깥(어깨 둥근 곳, 팔꿈치 바깥)을 따라 손목까지 간다. 관절 중심을 이은 길이보다 길다
  const outerArm = (s) => {
    const S = side(s), ix = arms[s], pts = [];
    for (let y = S.acr[1]; y >= S.wrist[1]; y -= 0.01) { let best = -1, bx = -Infinity; for (const i of ix) { if (Math.abs(p[i * 3 + 1] - y) > 0.005) continue; const v = s * p[i * 3]; if (v > bx) { bx = v; best = i; } } if (best >= 0) pts.push(P(best)); }
    // 가장 바깥 정점은 앞뒤로 들쭉날쭉해서 정면(x,y) 윤곽만 다듬어 재고, 팔이 앞으로 기운 만큼은 관절 중심선의 3D/정면 길이 비로 늘린다
    const xs = pts.map((q, i) => { let a = 0, c = 0; for (let d = -2; d <= 2; d++) if (pts[i + d]) { a += pts[i + d][0]; c++; } return a / c; });
    let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(xs[i] - xs[i - 1], pts[i][1] - pts[i - 1][1]);
    const c3 = [[S.acr, S.elbow], [S.elbow, S.wrist]].reduce((a, [u, v]) => a + Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]), 0), c2 = [[S.acr, S.elbow], [S.elbow, S.wrist]].reduce((a, [u, v]) => a + Math.hypot(u[0] - v[0], u[1] - v[1]), 0);
    return L * c3 / c2;
  };
  const upper = byReg([4, 5, 6, 7, 8]); // 몸통, 쇄골(어깨 윗부분), 팔
  const B = { p, topAt, outAt, edgeAt, slice, torso, pelvis, legs, arms, upper, outerArm, s: { 1: side(1), '-1': side(-1) }, crotch: p[L.crotch * 3 + 1], hip: p[L.hip * 3 + 1], chest: p[L.chest * 3 + 1], belly: p[L.belly * 3 + 1] };
  // 어깨너비는 등 쪽 곡면을 따라 재므로 직선 거리보다 조금 길다
  // 실제 팔 길이(어깨 끝~손목)는 키의 약 33.6% (사이즈코리아 성인 평균 비율). SMPL 관절로 재면 5~7cm 짧게 나와서 소매가 너무 길다고 나왔다.
  // 그래서 소매가 손목보다 길고 짧은지는 이 길이로 판단하고, 그림에서는 그 비율대로 팔 위에 놓는다
  let top = 0; for (let i = 1; i < p.length; i += 3) if (p[i] > top) top = p[i];
  B.armReal = top * 100 * 0.336;
  B.shoulderW = Math.abs(B.s[1].acr[0] - B.s[-1].acr[0]) * 100 * 1.06;
  B.armC = hull(R.shoulderL.map((i) => [p[i * 3], p[i * 3 + 2]])) * 100;
  return B;
}

const lerp = (a, b, t) => a + (b - a) * t;
// 꺾은선(3D)을 따라 d만큼 간 점(정면 x,y)과 정면에서 본 방향. 길이는 3D로 잰다: 팔이 앞으로 기울어 있으면 정면 길이는 실제보다 짧다
const along = (path, d) => {
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= L || i === path.length - 2) { const t = d / L, n = Math.hypot(b[0] - a[0], b[1] - a[1]); return { pt: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], u: [(b[0] - a[0]) / n, (b[1] - a[1]) / n] }; }
    d -= L;
  }
};
const plen = (path) => path.slice(1).reduce((a, b, i) => a + Math.hypot(b[0] - path[i][0], b[1] - path[i][1], b[2] - path[i][2]), 0);

// 상의: { length 총장, shoulder 어깨너비, chest 가슴단면, sleeve 소매길이 } (cm)
// 어깨선 → 소매 바깥선 위쪽 10cm를 한 곡선으로 다듬는다.
// 몸 윤곽을 줄마다 따라가면 어깨선 끝에서 아래로 꺾였다가 삼각근 쪽으로 다시 튀어나와 ㄱ자 턱이 생겼다(큰 몸에서 심함).
// 천은 오목한 곳을 건너 팽팽하게 걸치므로 바깥 볼록 껍질을 따라가게 하고, 모서리는 둥글린다. 점 개수와 순서(anchors)는 그대로 둔다.
function smoothShoulder(out, s) {
  const body = out.polys[0], A = body.anchors, sv = out.polys.find((p) => p.kind === 'sleeve' && p.side === s); if (!sv) return;
  const bAll = s > 0 ? Array.from({ length: A[1] + 1 }, (_, i) => i) : Array.from({ length: A[7] - A[6] + 1 }, (_, i) => A[7] - i); // 옆목점 → 어깨선점
  // 어깨선 앞쪽 절반(목~승모근)은 천이 몸 위에 얹혀 오목한 대로 따라간다. 껍질로 덮으면 어깨가 잘렸다 → 어깨 끝 쪽 절반부터만 다듬는다
  const bIdx = bAll.slice(Math.floor((bAll.length - 1) * 0.5));
  // 넉넉한 소매는 팔꿈치 근처(소매 길이의 45%)까지 다듬는다: 천이 삼각근에서 곧게 떨어진다 (10cm까지만 하니 삼각근 아래가 오목하게 들어갔다 나왔다).
  // 끼는 소매는 팔에 붙어야 하니 어깨 끝 6cm만 (전부 다듬으면 꽉 끼는 옷인데 위팔이 헐렁해 보였다). 그 사이는 여유에 따라
  const ease = out.sleeveEase ?? 10, f = Math.min(1, Math.max(0, ease / 8));
  const yS = sv.pts[0][1], yC = sv.pts[sv.anchors[1]][1], span = 0.06 + (Math.max(0.10, (yS - yC) * 0.45) - 0.06) * f;
  let k = 0; while (k + 1 < sv.anchors[1] && sv.pts[k + 1][1] >= yS - span) k++;
  const chain = [...bIdx.map((i) => body.pts[i]), ...sv.pts.slice(1, k + 1)]; if (chain.length < 4) return;
  // (u, y) 평면에서 볼록 껍질. u = 바깥쪽 거리
  const P = chain.map(([x, y], i) => [s * x, y, i]).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const p of P) { while (lo.length > 1 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (hi.length > 1 && cr(hi.at(-2), hi.at(-1), p) <= 0) hi.pop(); hi.push(p); }
  const H = [...lo.slice(0, -1), ...hi.slice(0, -1)], n = H.length; // 반시계
  const i0 = H.findIndex((p) => p[2] === 0), i1 = H.findIndex((p) => p[2] === chain.length - 1); if (i0 < 0 || i1 < 0) return;
  const walk = (d) => { const r = []; for (let i = i0; ; i = (i + d + n) % n) { r.push(H[i]); if (i === i1) break; } return r; };
  // 두 갈래 중 바깥(위·바깥쪽) 갈래: 옆목점→끝 직선보다 위·바깥에 있는 쪽 (팔이 아래로 갈수록 벌어지면 가장 바깥 점이 끝점이라 그걸로는 못 고른다)
  const pa = walk(1), pb = walk(-1), S0 = H[i0], E0 = H[i1], side = (q) => q.reduce((t, p) => t + (E0[0] - S0[0]) * (p[1] - S0[1]) - (E0[1] - S0[1]) * (p[0] - S0[0]), 0);
  let path = (side(pa) >= side(pb) ? pa : pb).map(([u, y]) => [u, y]);
  // 촘촘히 나눈 뒤 모서리 둥글리기 (끝점 고정)
  const dense = []; for (let i = 0; i + 1 < path.length; i++) { const [a, b] = [path[i], path[i + 1]], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.004)); for (let j = 0; j < m; j++) dense.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); }
  dense.push(path.at(-1)); path = dense;
  for (let it = 0; it < 12; it++) path = path.map((p, i) => (i === 0 || i === path.length - 1 ? p : [(path[i - 1][0] + 2 * p[0] + path[i + 1][0]) / 4, (path[i - 1][1] + 2 * p[1] + path[i + 1][1]) / 4]));
  const L = [0]; for (let i = 1; i < path.length; i++) L.push(L[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const at = (t) => { let i = 1; while (i < L.length - 1 && L[i] < t) i++; const f = (t - L[i - 1]) / Math.max(1e-9, L[i] - L[i - 1]); return [s * (path[i - 1][0] + (path[i][0] - path[i - 1][0]) * f), path[i - 1][1] + (path[i][1] - path[i - 1][1]) * f]; };
  // 어깨선점: 원래 자리에서 가장 가까운 곡선 위 점
  const sm = body.pts[bIdx.at(-1)]; let tS = 0, best = Infinity; path.forEach(([u, y], i) => { const d = Math.hypot(s * u - sm[0], y - sm[1]); if (d < best) { best = d; tS = L[i]; } });
  const nb = bIdx.length; bIdx.forEach((bi, j) => { if (j) body.pts[bi] = at(tS * j / (nb - 1)); });
  for (let j = 0; j <= k; j++) sv.pts[j] = at(tS + (L.at(-1) - tS) * j / k);
}

export function topOutline(B, m) {
  const out = { polys: [], notes: [], fit: {} }, G = m.chest * 2, fab = 0.004;
  const sL = B.s[1], sR = B.s[-1], yH = (sL.hps[1] + sR.hps[1]) / 2;
  // 어깨선: 옷 어깨가 몸보다 넓으면 남는 길이의 반만큼 팔을 따라 내려가고(드롭), 좁으면 어깨 안쪽에 걸린다
  const drop = (m.shoulder - B.shoulderW) / 2;
  const seam = (s) => {
    const S = B.s[s];
    const u = drop >= 0 ? [0, 1, 2].map((k) => S.elbow[k] - S.acr[k]) : [0, 1, 2].map((k) => S.acr[k] - S.hps[k]), n = Math.hypot(...u);
    return [0, 1, 2].map((k) => S.acr[k] + u[k] / n * drop / 100);
  };
  const seamL = seam(1), seamR = seam(-1);
  // 어깨선 점이 팔로 내려갔으면 정면에서 보이는 팔 바깥 윤곽 위에 놓는다 (팔 속에 있으면 소매와 몸판 사이가 파였다)
  for (const [s, sm] of [[1, seamL], [-1, seamR]]) if (drop > 0) { const o = B.outAt?.(sm[1], s); if (o != null) sm[0] = o + s * fab; else { const so = B.slice(B.arms[s], sm[1], 0.008); if (so) sm[0] = s > 0 ? so.hi + fab : so.lo - fab; } }
  // 어깨 윗선: 옆목점에서 어깨 끝까지 몸 위쪽 윤곽(+천 두께)을 따라간다. 직선으로 이으면 어깨 둥근 곳이 옷 밖으로 드러났다
  // (정점으로 고르면 목 정점이 섞여 솟거나, 어깨 둥근 곳 정점이 듬성해서 톱니처럼 됐다. 그림이 있으면 그림 속 몸 윤곽에서 바로 읽는다: B.topAt)
  const shoulderLine = (s) => {
    const S = B.s[s], sm = s > 0 ? seamL : seamR, xEnd = drop > 0 ? (B.topAt ? sm[0] - s * (fab + 0.002) : S.acr[0]) : sm[0], raw = [];
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const xi = lerp(S.hps[0], xEnd, t); let top = B.topAt ? B.topAt(xi, S.hps[1] + 0.004) : null;
      if (top == null) { top = -Infinity; for (const i of B.upper) { const x = B.p[i * 3], y = B.p[i * 3 + 1]; if (Math.abs(x - xi) < 0.006 && y > S.pit[1] && y < S.hps[1] + 0.004) top = Math.max(top, y); } }
      if (top > -Infinity) raw.push([xi, top + fab]);
    }
    const pts = raw.map((q, i) => { let a = 0, n = 0; for (let d = -1; d <= 1; d++) if (raw[i + d]) { a += raw[i + d][1]; n++; } return [q[0], a / n]; });
    if (drop > 0) { while (pts.length && pts.at(-1)[1] < sm[1]) pts.pop(); pts.push(sm.slice(0, 2)); } // 어깨선 점보다 아래로 내려간 점은 버린다
    return pts; // 옆목점 → 어깨선 점
  };
  out.notes.push(drop > 0.5 ? `어깨선이 팔 쪽으로 ${drop.toFixed(1)}cm 내려감` : drop < -0.5 ? `어깨선이 어깨 끝보다 ${(-drop).toFixed(1)}cm 안쪽` : '어깨선이 어깨 끝에 맞음');
  // 기장: 옆목점에서 총장만큼 아래
  // 총장은 옷을 펴 놓고 옆목점에서 잰 길이다. 입으면 어깨 경사와 가슴 위를 지나며 세로로는 약 4cm 덜 내려온다
  const yHem = yH - (m.length - 4) / 100;
  // 겨드랑이: 몸 겨드랑이에서 어깨가 내려간 만큼, 품이 넉넉한 만큼 더 내려간다
  const yPit = (sL.pit[1] + sR.pit[1]) / 2 - Math.max(0, drop) * 0.6 / 100 - 0.015;
  // 몸판: 높이마다 몸통 단면 폭 × (옷 둘레 / 몸 둘레). 넉넉하면 가슴에서 그대로 떨어지고(아래가 몸보다 좁아지지 않음), 끼면 몸에 붙는다
  const ch = B.slice(B.torso, B.chest);
  const Wh = ch.hw * Math.max(1, G / (ch.C * 100));
  out.fit.chest = { ease: G - ch.C * 100, body: ch.C * 100 }; out.fit.chest.label = fitOf('chest', out.fit.chest.ease);
  const rows = []; let worst = null;
  for (let y = yPit; y >= Math.max(yHem, 0.02); y -= 0.01) {
    const sl = B.slice(B.torso, y) || B.slice(B.pelvis, y); if (!sl) continue;
    const e = G - sl.C * 100; if (!worst || e < worst.e) worst = { e, y };
    rows.push([y, sl.cx, Math.max(Wh, sl.hw * Math.max(1, G / (sl.C * 100))) + fab]);
  }
  if (worst && worst.y < B.chest - 0.03) out.fit.belly = { ease: worst.e, label: fitOf('belly', worst.e) };
  // 폭이 줄마다 튀지 않게 위아래로 다듬는다
  const hw = rows.map((_, i) => { let a = 0, c = 0; for (let d = -10; d <= 10; d++) if (rows[i + d]) { a += rows[i + d][2]; c++; } return a / c; });
  const cx = rows.map((_, i) => { let a = 0, c = 0; for (let d = -8; d <= 8; d++) if (rows[i + d]) { a += rows[i + d][1]; c++; } return a / c; });
  const right = rows.map((r, i) => [cx[i] + hw[i], r[0]]), left = rows.map((r, i) => [cx[i] - hw[i], r[0]]).reverse();
  // 목둘레: 옆목점에서 앞 목점까지 둥글게 (크루넥은 앞이 약 7cm 내려간다)
  const neck = []; for (let t = 0; t <= 1.0001; t += 0.05) { const q = 2 * t - 1; neck.push([lerp(sR.hps[0], sL.hps[0], t) * 1.03, yH - Math.sqrt(Math.max(0, 1 - q * q)) ** 0.7 * 0.075]); }
  // anchors: 사이즈가 달라도 서로 대응하는 점 번호 (하네스가 렌더한 옷을 다른 사이즈 윤곽으로 늘리고 줄일 때 쓴다)
  // 옆목점+ → 어깨선점+ → 겨드랑이+ → 밑단+ → 밑단- → 겨드랑이- → 어깨선점- → 옆목점- → 목 앞 가운데 → 끝
  const SL1 = shoulderLine(1), SL2 = shoulderLine(-1).reverse(), a = [0, SL1.length - 1];
  a.push(a[1] + 1, a[1] + right.length, a[1] + right.length + 1, a[1] + right.length + left.length, a[1] + right.length + left.length + 1);
  a.push(a[6] + SL2.length - 1, a[6] + SL2.length + Math.floor(neck.length / 2), a[6] + SL2.length + neck.length - 1);
  out.polys.push({ kind: 'body', pts: [...SL1, ...right, ...left, ...SL2, ...neck], anchors: [0, a[1], a[2], a[3], a[4], a[5], a[6], a[7], a[7] + 1, a[8], a[9]] });
  out.yHem = yHem; out.yH = yH;
  // 소매: 어깨선에서 팔을 따라 소매길이만큼. 손목을 넘으면 손등을 5cm까지 덮고 나머지는 손목에 주름으로 쌓인다
  for (const s of [1, -1]) {
    const S = B.s[s], st = s > 0 ? seamL : seamR, path = [st, S.elbow, S.wrist];
    const Lv = plen(path) * 100, real = B.armReal - drop, k = Lv / real, extra = m.sleeve - real; // real: 어깨선에서 손목까지 실제 길이
    const vis = (extra <= 0 ? m.sleeve : real + Math.min(extra, 5)) * k; // 그림 위 길이
    if (s > 0) out.notes.push(extra > 0.5 ? `소매가 손목보다 ${extra.toFixed(1)}cm 김${extra > 5 ? ` (손등 5cm 덮고 ${(extra - 5).toFixed(1)}cm는 주름)` : ''}` : extra < -0.5 ? `소매가 손목보다 ${(-extra).toFixed(1)}cm 짧음` : '소매가 손목에 맞음');
    // 소매는 정면에서 보이는 실제 팔 윤곽(높이마다 팔 정점의 좌우 끝)을 따라간다. 관절 중심선 양쪽으로 똑같이 벌렸더니 어깨 끝에서 소매가 팔 밖으로 튀어나왔다.
    // 폭은 팔보다 좁아지지 않게 하고, 넉넉하면 원통 둘레/π 만큼까지 벌어진다. 소매 둘레: 위는 팔뚝 둘레의 1.25배(품이 크면 더), 끝은 손목 둘레의 1.2배
    // 사진에서 잰 소매 폭(펼친 단면 cm, bicep·cuff)이 있으면 그 둘레를 쓴다. 팔보다 작으면 늘어나서 팔에 붙는다 (아래 Math.max)
    const kOver = Math.max(1, G / (ch.C * 100) / 1.12), c0 = m.bicep ? m.bicep * 2 : B.armC * 1.25 * kOver, c1 = m.cuff ? m.cuff * 2 : Math.max(S.wristC * 1.2, B.armC * 0.7);
    out.sleeveEase = c0 - B.armC; // 소매 위팔 여유(cm). 어깨~소매 다듬기 범위를 정할 때 쓴다
    if (s > 0 && m.bicep) { const e = c0 - B.armC; out.notes.push(e < -0.5 ? `위팔이 ${(-e).toFixed(1)}cm 작아 팔에 붙음` : `위팔 여유 +${e.toFixed(1)}cm`); }
    const yS = st[1], yE = along(path, vis / 100).pt[1], pitPt = s > 0 ? right[0] : left.at(-1), rs = [];
    // 0.5cm 간격. 어깨 바로 아래는 팔 정점이 듬성해서 팔 단면이 비는 줄이 있다: 그런 줄도 그림 윤곽으로 바깥선을 잇는다 (전에는 10cm를 직선으로 건너뛰었다)
    for (let y = yS - 0.005; y >= yE - 1e-6; y -= 0.005) {
      const sl = B.slice(B.arms[s], y, 0.006), o = B.outAt?.(y, s) ?? (sl ? (s > 0 ? sl.hi : sl.lo) : null); if (o == null) continue;
      const t = (yS - y) / Math.max(0.01, yS - yE), hwS = sl ? Math.max(sl.hw + fab, lerp(c0, c1, Math.min(1, t * 1.1)) / Math.PI / 200) : 0;
      rs.push([y, o + s * fab, sl ? sl.cx + s * hwS : null, sl ? sl.cx - s * hwS : null]);
    }
    const smv = (k, R) => rs.map((_, i) => { let a = 0, n = 0; for (let d = -R; d <= R; d++) if (rs[i + d] && rs[i + d][k] != null) { a += rs[i + d][k]; n++; } return n ? a / n : null; });
    const sil = smv(1, 4), wide = smv(2, 8), inn = smv(3, 8);
    const outer = [st.slice(0, 2)], inner = [];
    // 바깥선 = 팔 윤곽. 품이 넉넉해 소매가 팔보다 넓으면 어깨선에서 8cm에 걸쳐 서서히 벌어진다 (바로 벌리면 ㄴ자 턱이 생겼다)
    // 남는 폭도 위아래 5cm씩 다듬는다 (팔 단면이 생기는 줄에서 폭이 갑자기 붙어 혹처럼 튀었다)
    const more0 = rs.map((r, i) => { const e = Math.min(1, (yS - r[0]) / 0.08), ramp = e * e * (3 - 2 * e); return wide[i] == null ? 0 : Math.max(0, s * (wide[i] - sil[i])) * ramp; });
    const more = more0.map((_, i) => { let a = 0, n = 0; for (let d = -10; d <= 10; d++) if (more0[i + d] != null) { a += more0[i + d]; n++; } return a / n * Math.min(1, (yS - rs[i][0]) / 0.03); });
    rs.forEach((r, i) => {
      outer.push([sil[i] + s * more[i], r[0]]);
      if (inn[i] != null && r[0] < pitPt[1]) inner.push([inn[i], r[0]]);
    });
    // anchors: 어깨선점 → 소매끝 바깥 → 소매끝 안쪽 → 안쪽 맨 위 → 겨드랑이
    const nO = outer.length, nI = inner.length;
    out.polys.push({ kind: 'sleeve', side: s, pts: [...outer, ...inner.reverse(), pitPt], anchors: [0, nO - 1, nO, nO + nI - 1, nO + nI] });
  }
  for (const s of [1, -1]) smoothShoulder(out, s);
  return out;
}

// 둘레 P, 반두께 b인 타원의 반폭 a (라마누잔 근사로 이분법)
function ellipseHalfWidth(P, b) {
  const per = (a) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
  if (per(b) >= P) return P / (2 * Math.PI);
  let lo = b, hi = P / 4;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (per(mid) < P) lo = mid; else hi = mid; }
  return lo;
}

// 하의: { length 총장, waist 허리단면, hip 엉덩이단면, rise 밑위, thigh 허벅지단면, hem 밑단단면 } (cm)
export function bottomOutline(B, m) {
  const out = { polys: [], notes: [], fit: {} }, fab = 0.004;
  // 밑위는 가랑이 아래로 휘어 들어가는 앞 솔기를 따라 잰 길이라, 세로 높이는 그보다 7.5cm 짧다. 옷 가랑이는 몸 가랑이보다 1.5cm 아래.
  // (3cm만 뺐더니 허리선이 배꼽 높이(키의 약 60%)에 와서 배를 덮었다. 지금은 32 청바지가 175cm 몸 배꼽 3~4cm 아래)
  // 여자 몸은 같은 밑위로 올리면 허리선이 배까지 올라가서, 팀원이 그어 준 높이(4.5cm 아래)에 맞춘다
  // 총장은 허리선부터 재니, 허리선이 내려가면 밑단도 같이 내려간다
  const yCr = B.crotch - 0.015, yTop = yCr + (m.rise - 7.5 - (B.sex === 'f' ? 4.5 : 0)) / 100, yHem0 = yTop - m.length / 100;
  const yHem = Math.max(0.01, yHem0);
  const ank = (B.s[1].ankle[1] + B.s[-1].ankle[1]) / 2;
  if (m.length < 70) out.notes.push(`반바지: 밑단이 바닥에서 ${(yHem0 * 100).toFixed(0)}cm 높이`);
  else out.notes.push(yHem0 < 0.01 ? `밑단이 바닥에 ${((0.01 - yHem0) * 100).toFixed(1)}cm 쌓임 (접거나 줄여야 함)` : yHem0 > ank + 0.02 ? `복사뼈 위 ${((yHem0 - ank) * 100).toFixed(1)}cm (크롭 기장)` : '밑단이 발등~복사뼈 근처');
  // 허리: 옷 허리선 높이의 몸 둘레와 비교. 작으면 못 잠그니 몸 폭에 그리고 경고
  // 허리 밴드는 살을 조금 눌러서, 몸 둘레의 96%면 잠긴다고 본다 (175cm 70kg 몸 허리선 둘레 85cm → 32인치 바지가 맞는 정도)
  // 밴딩 허리(band)는 실측이 늘어나지 않은 길이라, 30%까지 늘어난다고 보고 잠기는지 본다. 남으면 밴드가 줄여 주니 벨트 안내는 없다
  const sw = B.slice(B.pelvis, yTop) || B.slice(B.torso, yTop), Gw = m.waist * 2, ew = Gw * (m.band ? 1.3 : 1) - sw.C * 100 * 0.96;
  out.fit.waist = { ease: ew, label: fitOf('waist', ew) };
  if (ew < -1) out.notes.push(`허리가 ${(-ew).toFixed(1)}cm 작아 ${m.band ? '밴드가 다 늘어나도 ' : ''}잠기지 않음`);
  else if (ew > 8 && !m.band) out.notes.push(`허리가 ${ew.toFixed(1)}cm 커서 벨트가 필요함`);
  else if (m.band) out.notes.push('밴딩 허리 (늘어나서 맞음)');
  const hwTop = sw.hw * Math.min(1.06, Math.max(1, Gw / (sw.C * 100))) + fab; // 허리는 벨트로 조이니 몸에서 많이 뜨지 않는다
  const sh = B.slice(B.pelvis, B.hip), Gh = (m.hip || m.waist * 1.25) * 2, eh = Gh - sh.C * 100;
  out.fit.hip = { ease: eh, label: fitOf('hip', eh) };
  const hwHip = Math.max(hwTop, sh.hw * Math.max(1, Gh / (sh.C * 100)) + fab);
  // 다리: 허벅지(가랑이 바로 아래)에서 밑단까지 원통으로 보고, 둘레를 허벅지단면 → 밑단단면으로 줄인다. 몸보다 좁으면 몸에 붙는다
  const legPoly = (s) => {
    const ix = B.legs[s], S = B.s[s]; let top = null; for (let d = 0.03; !top && d < 0.15; d += 0.01) top = B.slice(ix, yCr - d, 0.01); // 가랑이 바로 아래는 정점이 듬성해서 비면 조금씩 내려가며 찾는다
    const Gt = m.thigh * 2, et = Gt - top.C * 100; if (s > 0) out.fit.thigh = { ease: et, label: fitOf('thigh', et) };
    const L = [];
    for (let y = yCr; y >= yHem - 1e-6; y -= 0.01) {
      const t = (yCr - y) / Math.max(0.01, yCr - yHem), G = lerp(Gt, m.hem * 2, Math.min(1, t * 1.1)) / 100;
      const sl = B.slice(ix, Math.max(y, 0.03), 0.01);
      const ty = Math.min(1, Math.max(0, (yCr - y) / (yCr - S.ankle[1]))), c = sl ? sl.cx : lerp(top.cx, S.ankle[0], ty);
      // 바지통: 남는 천은 앞뒤로 눌려 납작하게 늘어진다. 앞뒤 두께는 다리 두께, 둘레는 실측(단면×2)인 타원으로 보고 정면 폭을 구한다.
      // 다리에 꼭 맞으면 다리 폭, 넉넉할수록 실측 단면에 가까워진다 (청바지 밑단 22cm → 정면 약 19.5cm).
      // 전에는 늘 원통(둘레/π)으로 봐서 와이드 팬츠도 스트레이트처럼 좁게 그려졌다
      const hw = Math.max(sl ? sl.hw + fab : 0, ellipseHalfWidth(G, sl ? sl.C / (2 * Math.PI) : G / (2 * Math.PI)));
      L.push([c, y, hw]);
    }
    // 단면 폭은 1cm마다 들쭉날쭉해서 위아래 9cm로 다듬는다
    const sm = (k) => L.map((_, i) => { let a = 0, n = 0; for (let d = -4; d <= 4; d++) if (L[i + d]) { a += L[i + d][k]; n++; } return a / n; });
    const cs = sm(0), hs = sm(2);
    return { L: L.map((q, i) => [cs[i] - hs[i], q[1]]), R: L.map((q, i) => [cs[i] + hs[i], q[1]]) };
  };
  const lp = legPoly(1), rp = legPoly(-1);
  // 골반 부분: 허리선 → 엉덩이 → 가랑이(두 다리 바깥 끝). 1cm마다 점을 둬서 아래에서 그림 속 몸에 맞춰 밀 수 있게 한다
  const cxT = sw.cx, cxH = sh.cx;
  const outerL = lp.R[0][0], outerR = rp.L[0][0];
  const yHip = Math.min(B.hip, yTop - 0.01);
  const side = (s) => {
    const k = [[s > 0 ? cxT + hwTop : cxT - hwTop, yTop], [s > 0 ? cxH + hwHip : cxH - hwHip, yHip], [s > 0 ? Math.max(outerL, cxH + hwHip * 0.98) : Math.min(outerR, cxH - hwHip * 0.98), yCr]];
    const pts = []; let hipAt = 0;
    for (let j = 0; j < 2; j++) {
      const [a, b] = [k[j], k[j + 1]], n = Math.max(1, Math.round((a[1] - b[1]) / 0.01));
      if (j === 1) hipAt = pts.length;
      for (let i = 0; i < n; i++) pts.push([lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]);
    }
    pts.push(k[2]); return { pts, hipAt };
  };
  const SL = side(1), SR = side(-1), xMid = (lp.L[0][0] + rp.R[0][0]) / 2;
  // 보이는 마네킹은 3D 몸과 따로 만든 그림이라 골반·허벅지 안쪽이 조금 더 통통하다 (여 160/52 골반이 1~2cm 튀어나왔다).
  // 그림에서 그 높이의 몸 가장자리를 찾아, 윤곽이 몸 안쪽에 있으면 가장자리 + 3mm까지 민다.
  // 바깥선은 바깥으로 3cm까지만(손을 몸으로 잡지 않게), 다리 안쪽선은 두 다리 가운데선을 넘지 않게, 발목 4cm 위부터는 그대로 둔다
  if (B.edgeAt) {
    const yAnk = Math.max(B.s[1].ankle[1], B.s[-1].ankle[1]) + 0.04, M = 0.003;
    const push = (pt, dir, max, lim) => {
      if (pt[1] < yAnk) return;
      const e = B.edgeAt(pt[1], pt[0] - dir * M, dir, max); if (e == null) return;
      let x = e + dir * M; if (lim != null) x = dir > 0 ? Math.min(x, lim) : Math.max(x, lim);
      if ((x - pt[0]) * dir > 0) pt[0] = x;
    };
    for (const p of SL.pts) push(p, 1, 0.03); for (const p of SR.pts) push(p, -1, 0.03);
    for (const p of lp.R) push(p, 1, 0.03); for (const p of rp.L) push(p, -1, 0.03);
    for (const p of lp.L) push(p, -1, 0.06, xMid); for (const p of rp.R) push(p, 1, 0.06, xMid);
  }
  // anchors (하네스가 사이즈끼리 대응시킬 점): 허리+ → 엉덩이+ → 가랑이 높이 바깥+ → 밑단 바깥+ → 밑단 안쪽+ → 가랑이 → 밑단 안쪽− → 밑단 바깥− → 가랑이 높이 바깥− → 엉덩이− → 허리−
  const nS = SL.pts.length, nS2 = SR.pts.length, nR = lp.R.length, nL = lp.L.length, nR2 = rp.R.length, nL2 = rp.L.length;
  const a3 = nS - 1 + nR - 1, a4 = a3 + 1, a5 = a4 + nL, a6 = a5 + nR2, a7 = a6 + 1, a8 = a7 + nL2 - 1;
  const crotch = [(lp.L[0][0] + rp.R[0][0]) / 2, yCr];
  out.polys.push({ kind: 'pants', pts: [...SL.pts, ...lp.R.slice(1), ...[...lp.L].reverse(), crotch, ...rp.R, ...[...rp.L].reverse().slice(0, -1), ...[...SR.pts].reverse()],
    anchors: [0, SL.hipAt, nS - 1, a3, a4, a5, a6, a7, a8, a8 + (nS2 - 1 - SR.hipAt), a8 + nS2 - 1] });
  out.yTop = yTop; out.yHem = yHem;
  return out;
}
