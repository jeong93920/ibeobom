// 마네킹 껍데기: Anny가 계산한 사람 몸 위에 매장 마네킹 생김새를 씌운다
// - 몸 전체: 잔주름·근육 굴곡을 지워 팽팽한 표면으로
// - 몸통: 젖꼭지·배꼽·뱃살 접힘을 더 세게 지운다
// - 손·발: 손톱·마디·발가락 굴곡을 더 세게 지운다
// - 머리: 얼굴·귀를 없앤 달걀 모양 머리
// 몸의 길이·둘레는 거의 그대로 두어서, 키·몸무게에 맞춘 치수가 유지된다
// 좌표는 Anny 그대로: z가 위, -y가 앞, x가 옆

export function makeShell(FACES, NV, REG) {
  // 이웃 정점 목록 (CSR)
  const sets = Array.from({ length: NV }, () => new Set());
  for (let f = 0; f < FACES.length; f += 3) {
    const a = FACES[f], b = FACES[f + 1], c = FACES[f + 2];
    sets[a].add(b).add(c); sets[b].add(a).add(c); sets[c].add(a).add(b);
  }
  const start = new Int32Array(NV + 1); sets.forEach((s, v) => { start[v + 1] = start[v] + s.size; });
  const nbr = new Int32Array(start[NV]); sets.forEach((s, v) => { let k = start[v]; for (const u of s) nbr[k++] = u; });
  const reg = (k) => Float32Array.from({ length: NV }, (_, v) => REG[v * 7 + k] / 255); // 0 머리, 1 손, 2 발, 3 몸통
  const head = reg(0), hand = reg(1), foot = reg(2), torso = reg(3);
  const tmp = new Float32Array(NV * 3);
  let egg = null; // 마지막으로 만든 달걀 머리의 중심

  // Taubin 스무딩: 줄었다(+) 늘었다(-)를 번갈아서 부피는 유지하고 굴곡만 지운다. amt[v]는 정점별 세기(0~1)
  // 부위를 줄 때는 그 부위 정점만 돈다 (빠르게)
  const ALL = Int32Array.from({ length: NV }, (_, v) => v), only = new Map();
  function taubin(pos, amt, iters) {
    let list = ALL;
    if (amt) { if (!only.has(amt)) only.set(amt, Int32Array.from(ALL.filter((v) => amt[v] > 0.01))); list = only.get(amt); }
    for (let it = 0; it < iters; it++) {
      const lam = it % 2 ? -0.53 : 0.5;
      for (let k = 0; k < list.length; k++) {
        const v = list[k], o = v * 3, l = lam * (amt ? amt[v] : 1);
        let x = 0, y = 0, z = 0; const s = start[v], e = start[v + 1], n = e - s;
        for (let j = s; j < e; j++) { const u = nbr[j] * 3; x += pos[u]; y += pos[u + 1]; z += pos[u + 2]; }
        tmp[o] = pos[o] + l * (x / n - pos[o]); tmp[o + 1] = pos[o + 1] + l * (y / n - pos[o + 1]); tmp[o + 2] = pos[o + 2] + l * (z / n - pos[o + 2]);
      }
      for (let k = 0; k < list.length; k++) { const o = list[k] * 3; pos[o] = tmp[o]; pos[o + 1] = tmp[o + 1]; pos[o + 2] = tmp[o + 2]; }
    }
  }

  // 달걀 머리: 머리 크기(정수리~턱)를 재서 타원체를 만들고, 머리 정점을 그 표면으로 옮긴다
  function eggHead(pos, o) {
    let top = -Infinity, cx = 0, cy = 0, n = 0; const zs = [];
    for (let v = 0; v < NV; v++) if (head[v] > 0.95) { const i = v * 3; top = Math.max(top, pos[i + 2]); cx += pos[i]; cy += pos[i + 1]; n++; zs.push(pos[i + 2]); }
    cx /= n; cy /= n; zs.sort((a, b) => a - b);
    const chin = zs[Math.floor(zs.length * 0.04)], rz = (top - chin) / 2 * o.eggH, cz = top - rz;
    const rx = rz * o.eggW, ry = rz * o.eggD, cyy = cy + rz * o.eggFwd; egg = [cx, cyy, cz];
    for (let v = 0; v < NV; v++) {
      const w = head[v]; if (w < 0.02) continue;
      const i = v * 3, dx = (pos[i] - cx) / rx, dy = (pos[i + 1] - cyy) / ry, dz = (pos[i + 2] - cz) / rz;
      const len = Math.hypot(dx, dy, dz) || 1, uz = dz / len;
      const taper = 1 - o.chinTaper * Math.max(0, -uz); // 아래(턱 쪽)로 갈수록 좁은 달걀
      const tx = cx + (dx / len) * rx * taper, ty = cyy + (dy / len) * ry * taper, tz = cz + uz * rz;
      const t = Math.min(1, w * 1.3) ** 2; // 머리는 완전히, 목 쪽은 조금만 움직여 자연스럽게 이어지게
      pos[i] += (tx - pos[i]) * t; pos[i + 1] += (ty - pos[i + 1]) * t; pos[i + 2] += (tz - pos[i + 2]) * t;
    }
  }

  // 그리지 않을 면 고르기 (마네킹 모양을 한 번 만든 뒤에 부른다)
  // 1) 몸과 떨어진 작은 덩어리: 눈알, 치아·혀
  // 2) 달걀로 바꾼 뒤 안쪽을 보고 있는 머리 면: 입 안 벽 (겉에 자국이 생기는 원인)
  function innerFaces(pos) {
    const p = Int32Array.from({ length: NV }, (_, i) => i), find = (x) => { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; };
    for (let f = 0; f < FACES.length; f += 3) { const r = find(FACES[f]); p[find(FACES[f + 1])] = r; p[find(FACES[f + 2])] = r; }
    const size = new Int32Array(NV); for (let v = 0; v < NV; v++) size[find(v)]++;
    const keep = []; let small = 0, flipped = 0;
    for (let f = 0; f < FACES.length; f += 3) {
      const a = FACES[f], b = FACES[f + 1], c = FACES[f + 2];
      if (size[find(a)] < 1000) { small++; continue; }
      if (egg && head[a] > 0.3 && head[b] > 0.3 && head[c] > 0.3) {
        const A = [pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2]], u = [0, 1, 2].map((k) => pos[b * 3 + k] - A[k]), w = [0, 1, 2].map((k) => pos[c * 3 + k] - A[k]);
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
        const m = [0, 1, 2].map((k) => (pos[a * 3 + k] + pos[b * 3 + k] + pos[c * 3 + k]) / 3 - egg[k]);
        if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) { flipped++; continue; }
      }
      keep.push(a, b, c);
    }
    return { faces: Uint16Array.from(keep), small, flipped };
  }

  const DEF = { body: 60, torso: 120, hand: 40, foot: 160, head: 30, egg: true, eggH: 1.1, eggW: 0.74, eggD: 0.88, eggFwd: 0.05, chinTaper: 0.18 };
  apply.innerFaces = innerFaces;
  return apply;
  function apply(pos, opt = {}) {
    const o = { ...DEF, ...opt };
    if (o.body) taubin(pos, null, o.body);
    if (o.torso) taubin(pos, torso, o.torso);
    if (o.hand) taubin(pos, hand, o.hand);
    if (o.foot) taubin(pos, foot, o.foot);
    if (o.egg) { eggHead(pos, o); taubin(pos, head, o.head); }
  }
}
