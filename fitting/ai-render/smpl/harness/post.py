# 2단계: 렌더 결과 검사 + 사이즈별로 맞춰 합성 (Gemini를 부르지 않는다)
#   python post.py check <run-id> <raw.png>   → 옷 오려내기 + 점수(JSON 출력, check-*.json 저장)
#   python post.py fit <run-id> <raw.png>     → 사이즈마다 윤곽에 맞춰 늘리고 줄여 AI 마네킹에 합성 (fit-<사이즈>.png, sheet.png)
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import *

# 합격 기준 (cm는 그림 위 길이)
# 밑단·소매끝은 맞추기 단계에서 실제 옷 가장자리를 SNAP_CM 안에서 찾아 계산한 위치로 되돌린다. 그래서 기준은 그보다 조금 작게
SNAP_CM = 5.0
LIMITS = {'outside_pct': 1.5, 'fill_min': 0.90, 'spill_max': 0.10, 'hem_cm': 4.5, 'cuff_cm': 4.5}

def cut_garment(raw, gin, body, mask, ppc, reach=4, bg_green=False):
    """초록 마네킹 위에 그린 결과에서 옷만 0~1로. 초록이 아니고, (원래 몸이었거나 배경이 바뀐) 곳 = 옷.
    배경까지 초록으로 보냈으면(bg_green) 윤곽 근처에서 초록이 아닌 곳은 모두 옷이다"""
    R, G, B = raw[..., 0], raw[..., 1], raw[..., 2]
    # 초록 배경이면 흰 천 가장자리에 초록빛이 5~11 정도 비쳐서(반사) 그걸 초록으로 보고 얼룩처럼 지웠다.
    # 진짜 초록(마네킹·배경)은 130 정도라 25 넘는 것만 초록으로 본다. 비친 초록은 garment_layer에서 색만 뺀다
    greenish = np.clip((G - np.maximum(R, B) - 25) / 30, 0, 1) if bg_green else np.clip((G - np.maximum(R, B) - 4) / 12, 0, 1)
    changed = np.clip((np.abs(raw - gin).sum(2) - 30) / 30, 0, 1)
    region = grow(mask, reach * ppc)   # 6cm로 넓혔더니 손 옆 배경 그림자까지 옷으로 잡혀 천 조각처럼 보였다
    g = (1 - greenish) * (1.0 if bg_green else np.maximum(body, changed)) * region
    g = grow(grow(g, 1), -1)          # 작은 구멍 메우기
    g = grow(grow(g, -1), 1)          # 작은 티끌 지우기
    rim = grow(greenish, 1)   # 초록과 맞닿은 1픽셀 테두리는 초록이 섞여 있어 뺀다 (목둘레·소매끝이 지저분했다)
    return np.minimum(g, 1 - np.maximum(greenish, rim))

def lowest_row(m, cols):
    rows = []
    for c in cols:
        r = np.where(m[:, int(c)] > 0.5)[0]
        if len(r): rows.append(r.max())
    return np.array(rows, dtype=np.float32)

def check(run, raw_p):
    job = jload(os.path.join(run, 'job.json')); O = jload(os.path.join(run, 'outline.json')); ppc = job['pxPerCm']
    raw, gin = load_rgb(raw_p), load_rgb(os.path.join(run, 'in-green.png'))
    body = np.asarray(Image.open(os.path.join(run, 'body.png')), dtype=np.float32) / 255
    polys = O['sizes'][job['base']]['polys']; mask = poly_mask(polys)
    ex = os.path.join(run, 'in-extra.png')   # 후드처럼 윤곽 밖에 더 그려도 되는 자리
    if os.path.exists(ex): mask = np.maximum(mask, np.asarray(Image.open(ex), dtype=np.float32) / 255)
    ar = os.path.join(run, 'in-area.png')   # 실루엣을 AI에 맡긴 입력: 넉넉한 자리 안이면 어디든 옷일 수 있다
    loose = os.path.exists(ar); fitm = mask
    if loose: mask = np.asarray(Image.open(ar), dtype=np.float32) / 255
    if loose and polys[0]['kind'] == 'pants':
        # AI가 허리 밴드를 옷 자리보다 위에 그리면 밴드가 일자로 잘렸다: 허리 폭(양옆 2cm 여유) 그대로 위로 8cm까지 옷으로 받는다
        top = int(np.where((fitm > 0.5).any(1))[0][0]); xs = np.where(fitm[top + 2] > 0.5)[0]
        mask = mask.copy(); mask[max(0, top - int(8 * ppc)):top + 3, max(0, xs[0] - int(2 * ppc)):xs[-1] + int(2 * ppc)] = 1
    fj = os.path.join(run, 'in-fill.json'); bgg = os.path.exists(fj) and jload(fj).get('bgGreen', False)
    g = cut_garment(raw, gin, body, mask, ppc, 1 if loose else 4, bgg)
    mk = os.path.join(run, 'in-marks.png')   # 빨간 선을 그려 보낸 입력(v4)이면, 몸 위에 남은 선은 옷이 아니다
    if os.path.exists(os.path.join(run, 'in-fill.png')): mk = ''   # 칠한 입력(v5)에는 선이 없다
    if mk and os.path.exists(mk): g = g * (1 - grow((np.asarray(Image.open(mk)) > 128).astype(np.float32), 1))
    far = 1 - grow(mask, 3 * ppc)
    diff = np.abs(raw - gin).sum(2) > 45
    if bgg:   # 배경이 초록이면 AI가 초록 톤을 조금 바꾼 건 상관없다. 멀리 초록이 아닌 게 생겼는지만 본다
        diff = (raw[..., 1] - np.maximum(raw[..., 0], raw[..., 2])) < 20
    M, Gm = mask > 0.5, g > 0.5
    s = {}
    s['outside_pct'] = float(diff[far > 0.5].mean() * 100)
    F_ = fitm > 0.5   # 채움은 몸에 붙는 윤곽 기준으로 (넉넉한 자리를 다 채울 필요는 없다)
    s['fill'] = float((Gm & F_).sum() / F_.sum())
    s['spill'] = float((Gm & ~M).sum() / F_.sum())
    bp = next((p for p in polys if p['kind'] == 'body'), None)
    if bp:
        A = bp['anchors']; P = np.array(bp['pts'])
        x0, x1 = sorted([P[A[3]][0], P[A[4]][0]])
        cols = np.linspace(x0 + 0.2 * (x1 - x0), x1 - 0.2 * (x1 - x0), 9)
        s['hem_cm'] = float(np.median(lowest_row(Gm, cols) - lowest_row(M, cols)) / ppc)
    else:
        # 바지: 두 다리 밑단(밑단 바깥 ↔ 안쪽 점 사이 가운데 절반)을 따로 재서 더 많이 어긋난 쪽
        pp = polys[0]; A = pp['anchors']; P = np.array(pp['pts']); hems = []
        for i, j in ((3, 4), (6, 7)):
            x0, x1 = sorted([P[A[i]][0], P[A[j]][0]]); cols = np.linspace(x0 + 0.25 * (x1 - x0), x1 - 0.25 * (x1 - x0), 5)
            hems.append(float(np.median(lowest_row(Gm, cols) - lowest_row(M, cols)) / ppc))
        s['hem_legs_cm'] = hems; s['hem_cm'] = max(hems, key=abs)
    cuffs = []
    for sp in [p for p in polys if p['kind'] == 'sleeve']:
        Q = np.array(sp['pts']); a = sp['anchors']; xa, xb = sorted([Q[a[1]][0], Q[a[2]][0]])
        cc = np.linspace(xa + 0.25 * (xb - xa), xb - 0.25 * (xb - xa), 5)
        # 넉넉한 자리(loose)는 옆으로 넓혀서 소매 칸 아래에 몸판이 걸린다. 소매 끝은 실측 윤곽과 비교한다
        cuffs.append(float(np.median(lowest_row(Gm, cc) - lowest_row(fitm > 0.5, cc)) / ppc))
    s['cuff_cm'] = cuffs
    rj = os.path.join(run, 'in-rows.json')
    if loose and os.path.exists(rj):
        # 표시한 높이와 AI가 그린 높이 비교. 허리 밴드가 흰 자리보다 위로 올라가면 오려내기에서 잘리니, 위로 넉넉히 다시 찾는다
        rows = jload(rj); gw = cut_garment(raw, gin, body, mask, ppc, 10, bgg) > 0.5
        if mk and os.path.exists(mk): gw &= ~(np.asarray(Image.open(mk)) > 128)
        fx = np.where(fitm[min(rows['hem'], fitm.shape[0] - 1)] > 0.5)[0]   # 밑단 줄의 몸판 가운데 70%만 본다 (긴소매 끝이 밑단보다 낮을 수 있다)
        if 'waist' not in rows:
            bp_ = poly_mask([p for p in polys if p['kind'] == 'body']) > 0.5; fx = np.where(bp_[rows['hem'] - 2])[0]
        x0 = int(fx[0] + 0.15 * (fx[-1] - fx[0])); x1 = int(fx[-1] - 0.15 * (fx[-1] - fx[0]))
        cnt = gw[:, x0:x1].sum(1); big = np.where(cnt > min(6 * ppc, 0.3 * (x1 - x0)))[0]   # 옷이 넉넉히 있는 줄만 (그림자·티끌 빼기)
        if len(big):
            if 'waist' in rows: s['waist_cm'] = float((rows['waist'] - big[0]) / ppc)   # +면 표시보다 위로 올라감
            s['hem_cm'] = float((big[-1] - rows['hem']) / ppc)   # -면 표시보다 짧음
    col = raw[Gm & M].reshape(-1, 3); s['color_rgb'] = [round(float(v)) for v in np.median(col, 0)]
    fails = []
    if s['outside_pct'] > LIMITS['outside_pct']: fails.append(f"옷 자리 밖이 {s['outside_pct']:.1f}% 바뀜")
    if not loose and s['fill'] < LIMITS['fill_min']: fails.append(f"옷 자리를 {s['fill']*100:.0f}%만 채움")
    if s['spill'] > LIMITS['spill_max']: fails.append(f"옷 자리 밖으로 {s['spill']*100:.0f}% 넘침")
    # 발목·바닥까지 오는 바지는 발을 뚫고 내려갈 수 없어 발등에서 멈추거나 발목 시보리로 모인다. 이런 바지는 짧은 쪽으로 5cm까지 받는다
    floor = loose and 'waist_cm' in s and os.path.exists(rj) and (1290 - jload(rj)['hem']) / ppc < 15
    lim = 2.5 if loose else LIMITS['hem_cm']
    if s['hem_cm'] > lim or s['hem_cm'] < -(5.0 if floor else lim): fails.append(f"밑단 {s['hem_cm']:+.1f}cm")
    # 칠한 입력에서도 밴드를 2~3cm 올려 그리는 편이라 3cm까지 받는다
    if abs(s.get('waist_cm', 0)) > 3.0: fails.append(f"허리선 {s['waist_cm']:+.1f}cm (+는 위로)")
    for i, c in enumerate(cuffs):
        if abs(c) > LIMITS['cuff_cm']: fails.append(f"소매끝{i+1} {c:+.1f}cm")
    s['pass'] = not fails; s['fails'] = fails
    tag = os.path.splitext(os.path.basename(raw_p))[0]
    save_gray(g, os.path.join(run, f'cut-{tag}.png')); jdump(s, os.path.join(run, f'check-{tag}.json'))
    return s, g

# ---- 사이즈별 맞추기: 기준 사이즈 윤곽 → 각 사이즈 윤곽으로 얇은 판 스플라인(TPS) 변형
def resample(poly, k=8):
    """anchors 사이 구간마다 길이 비율로 k점씩. 사이즈가 달라도 같은 번호끼리 대응한다"""
    P = np.array(poly['pts'], dtype=np.float64); A = poly['anchors'] + [len(P)]
    out = []
    for i in range(len(A) - 1):
        seg = P[A[i]:A[i + 1] + 1] if A[i + 1] < len(P) else np.vstack([P[A[i]:], P[:1]])
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(seg, axis=0).T))]
        for t in np.linspace(0, d[-1], k, endpoint=False):
            out.append([np.interp(t, d, seg[:, 0]), np.interp(t, d, seg[:, 1])])
    return np.array(out)

def normals(Q):
    t = np.roll(Q, -1, 0) - np.roll(Q, 1, 0); n = np.stack([t[:, 1], -t[:, 0]], 1)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)

def snap(Q, g, union, ppc, allow=None):
    # allow[i]: 0 옮기지 않음, 1 윤곽의 수직 방향, 2 위아래로만(밑단·소매끝), 3 좌우로만(옆선)
    """기준 윤곽 점을 실제로 그려진 옷 가장자리로 옮긴다 (바깥 테두리 점만). 그래야 Gemini가 조금 길게/짧게 그린 것까지 사이즈 윤곽에 정확히 맞춰진다"""
    n = normals(Q); out = Q.copy(); moved = 0
    def at(m, p):
        x, y = int(round(p[0])), int(round(p[1]))
        return 0 <= x < W and 0 <= y < H and m[y, x] > 0.5
    rngL = np.arange(-SNAP_CM * ppc, SNAP_CM * ppc + 1); rngS = np.arange(-2.5 * ppc, 2.5 * ppc + 1)
    for i, (p, v) in enumerate(zip(Q, n)):
        o1, o2 = at(union, p + v * ppc), at(union, p - v * ppc)
        if allow is not None and not allow[i]: continue
        if allow is not None and allow[i] == 2: v = np.array([0.0, 1.0])
        if allow is not None and allow[i] == 3: v = np.array([1.0, 0.0])
        if o1 and o2: continue                      # 안쪽 경계(소매와 몸판이 겹치는 곳)는 그대로
        if o1: v = -v                                # v가 바깥을 향하게
        # 멀리(5cm)까지 찾는 건 밑단·소매끝만. 옆선·소매 안쪽까지 멀리 찾으면 옆 옷 가장자리에 붙어 천 조각이 튀어나왔다
        rng = rngL if (allow is not None and allow[i] == 2) else rngS
        inside = [at(g, p + v * t) for t in rng]
        best = None
        for j in range(len(rng) - 1):
            if inside[j] and not inside[j + 1] and (best is None or abs(rng[j]) < abs(best)): best = rng[j]
        if best is not None: out[i] = p + v * best; moved += 1
    return out, moved

def tps(src, dst, lam=1.0):
    """dst 점 → src 점으로 가는 TPS 함수 (그림의 각 점이 원본 어디서 왔는지)"""
    s = 1000.0; c = dst / s
    def U(r2): return np.where(r2 > 0, r2 * np.log(r2 + 1e-12), 0)
    n = len(c); K = U(((c[:, None] - c[None]) ** 2).sum(2)) + lam * 1e-4 * np.eye(n)
    P = np.c_[np.ones(n), c]; L = np.zeros((n + 3, n + 3)); L[:n, :n] = K; L[:n, n:] = P; L[n:, :n] = P.T
    sol = np.linalg.solve(L, np.r_[src / s, np.zeros((3, 2))])
    def f(pts):
        q = pts / s; out = np.empty_like(q)
        for i in range(0, len(q), 20000):
            b = q[i:i + 20000]; Ub = U(((b[:, None] - c[None]) ** 2).sum(2))
            out[i:i + 20000] = Ub @ sol[:n] + np.c_[np.ones(len(b)), b] @ sol[n:]
        return out * s
    return f

def bilinear(img, xs, ys):
    x0 = np.clip(np.floor(xs).astype(int), 0, W - 2); y0 = np.clip(np.floor(ys).astype(int), 0, H - 2)
    fx = np.clip(xs - x0, 0, 1)[..., None]; fy = np.clip(ys - y0, 0, 1)[..., None]
    im = img if img.ndim == 3 else img[..., None]
    v = (im[y0, x0] * (1 - fx) * (1 - fy) + im[y0, x0 + 1] * fx * (1 - fy) + im[y0 + 1, x0] * (1 - fx) * fy + im[y0 + 1, x0 + 1] * fx * fy)
    return v if img.ndim == 3 else v[..., 0]

def mirror_fill(rgb, own, hole):
    """줄마다 hole 픽셀을 가장 가까운 own 가장자리를 기준으로 거울처럼 비춘 own 픽셀로 채운다"""
    out = rgb.copy()
    for y in np.where((hole > 0.5).any(1))[0]:
        oc = np.where(own[y] > 0.5)[0]; hc = np.where(hole[y] > 0.5)[0]
        if len(oc) < 4 or not len(hc): continue
        i = np.clip(np.searchsorted(oc, hc), 1, len(oc) - 1)
        e = np.where(np.abs(oc[i] - hc) < np.abs(oc[i - 1] - hc), oc[i], oc[i - 1])
        m = np.clip(2 * e - hc, oc[0], oc[-1])
        out[y, hc] = rgb[y, m]
    return out

def fill_holes(rgb, own, hole, rounds=6):
    """hole 자리를 own(멀쩡한 옷) 색으로 번져 채운다: 흐리게 한 색 / 흐리게 한 무게"""
    out = rgb.copy(); w = own.copy(); col = rgb * own[..., None]
    for r in [2, 4, 8, 16, 32, 64][:rounds]:
        bw = blur(w, r); bc = np.stack([blur(col[..., i] / 255, r) for i in range(3)], -1) * 255
        est = bc / np.maximum(bw, 1e-4)[..., None]
        need = (hole > 0.5) & (w < 0.5) & (bw > 0.02)
        out[need] = est[need]; w = np.maximum(w, need.astype(np.float32)); col = out * w[..., None]
    return out

def fit(run, raw_p):
    job = jload(os.path.join(run, 'job.json')); O = jload(os.path.join(run, 'outline.json')); ppc = job['pxPerCm']
    s, g = check(run, raw_p)
    raw, man = load_rgb(raw_p), load_rgb(os.path.join(run, 'mannequin.png'))
    # 초록 물 빼기: 옷 가장자리에 초록이 비치면 G를 R·B 중 큰 값까지만
    rgb = raw.copy(); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]))
    # 몸판과 소매를 따로 변형한다. 한꺼번에 하면 소매 안쪽 선과 몸판 옆선이 가까이 붙어 다르게 움직이면서 옷이 찢어졌다
    base = O['sizes'][job['base']]['polys']; union = grow(poly_mask(base), 1)
    def allow(p):
        # 옮길 점: 몸판은 어깨선·옆선·밑단만, 옆목점 근처 2점과 목둘레는 빼고 (목 쪽 점이 깃 안쪽으로 잘못 붙어 목이 일그러졌다)
        # 모서리 점(구간 첫 점)은 방향이 애매해서 옮기지 않는다 (여자 몸에서 밑단 모서리가 대각선으로 엉뚱한 데 붙어 밑단이 휘었다)
        a = np.zeros(len(p['anchors']) * 8, int)
        if p['kind'] == 'body':
            a[0:8] = 1; a[6 * 8:7 * 8] = 1; a[0:2] = 0; a[6 * 8 + 6:7 * 8] = 0
            a[2 * 8:3 * 8] = 3; a[4 * 8:5 * 8] = 3; a[3 * 8:4 * 8] = 2
            for sgm in (2, 3, 4): a[sgm * 8] = 0
        else:
            a[0:8] = 1; a[8:16] = 2; a[16:24] = 1; a[8] = 0; a[16] = 0
        return a
    srcs = [snap(resample(p), g, union, ppc, allow(p))[0] for p in base]
    part = [poly_mask([{'pts': q.tolist()}]) for q in srcs]
    sl = np.zeros_like(g)
    for k, p in enumerate(base):
        if p['kind'] == 'sleeve': part[k] = grow(part[k], 0.3 * ppc) * g; sl = np.maximum(sl, part[k])
    # 몸판 층에서 소매가 가리던 곳은 비어 있다. 사이즈가 바뀌어 소매가 옮겨 가면 그 빈 곳이 틈으로 보였다 → 둘레 옷 색으로 채운다
    rgbs = {}
    for k, p in enumerate(base):
        if p['kind'] != 'sleeve':
            # 목 구멍도 몸판 영역에 넣는다. Gemini는 깃을 안내선보다 3~4cm 높게 그려서, 빼면 깃이 잘려 들쭉날쭉했다
            neck = poly_mask([{'pts': srcs[k][7 * 8:11 * 8].tolist()}])
            reg = g * grow(np.maximum(part[k], neck), 3 * ppc)
            # 소매가 가리던 곳: 큰 사이즈에서 소매가 바깥으로 옮겨 가면 드러난다. 소매 천을 두면 소매 솔기가 주머니처럼 보였고,
            # 단색으로 메우면 네모난 얼룩이 보였다 → 바로 옆 몸판 천을 거울처럼 비춰 채운다 (결과 주름이 이어진다)
            # 소매가 가리던 곳: 사이즈가 바뀌어 소매가 옮겨 가면 드러난다. 소매 천을 그대로 두면 소매 가장자리 그늘이 천 조각·솔기처럼 보였고,
            # 단색으로 메우면 얼룩, 거울로 비추면 흰 틈이 생겼다 → 큰 색·음영은 둘레 몸판에서 번져 오고, 잔결(천 짜임)만 원래 픽셀에서 가져온다
            own = reg * (1 - sl); hole = np.clip(reg - own, 0, 1)
            smooth = fill_holes(rgb, own, hole)
            grain = rgb - np.stack([blur(rgb[..., i] / 255, 1.2) for i in range(3)], -1) * 255
            rgbs[k] = np.where(hole[..., None] > 0.5, smooth + grain, rgb); part[k] = reg
    gy, gx = np.mgrid[0:H:4, 0:W:4]; grid = np.c_[gx.ravel(), gy.ravel()].astype(np.float64)
    tag = os.path.splitext(os.path.basename(raw_p))[0]; outs = []
    for sz, S in O['sizes'].items():
        comp = man.copy()
        order = sorted(range(len(base)), key=lambda k: base[k]['kind'] == 'sleeve')   # 몸판 먼저, 소매를 위에
        for k in order:
            dst = resample(S['polys'][k]); src = srcs[k]; clip = poly_mask([S['polys'][k]])
            if base[k]['kind'] == 'body':
                # 목둘레는 사이즈와 상관없이 같은 자리다. Gemini가 그린 깃 그대로 두고(안내선보다 목에 붙게 그린다), 잘라내지도 않는다
                NK = slice(7 * 8, 11 * 8); dst = dst.copy(); dst[NK] = src[NK]
                clip = np.maximum(clip, grow(poly_mask([{'pts': src[NK].tolist()}]), 0.5 * ppc))
            keep = np.r_[True, np.hypot(*np.diff(dst, axis=0).T) > 1.0]
            f = tps(src[keep], dst[keep])
            m = f(grid).reshape(gy.shape + (2,))
            mx = np.asarray(Image.fromarray(m[..., 0].astype(np.float32)).resize((W, H), Image.BILINEAR)); my = np.asarray(Image.fromarray(m[..., 1].astype(np.float32)).resize((W, H), Image.BILINEAR))
            ga = bilinear(part[k], mx, my) * grow(clip, 1.5 * ppc)   # 윤곽에서 1.5cm 넘게 나간 건 버린다
            ga = blur(ga, 0.6)[..., None]; gc = bilinear(rgbs.get(k, rgb), mx, my)
            comp = comp * (1 - ga) + gc * ga
        p = os.path.join(run, f'fit-{tag}-{sz}.png'); save_rgb(comp, p); outs.append((sz, comp, S))
    # 한 장으로
    F = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', 20)
    z = Image.new('RGB', (len(outs) * 300, 2 * 520 + 40), 'white'); d = ImageDraw.Draw(z)
    for i, (sz, comp, S) in enumerate(outs):
        im = Image.fromarray(comp.astype(np.uint8)); x = i * 300
        d.text((x + 4, 6), f"{sz}  가슴 {S['fit']['chest']['ease']:+.0f}cm", fill='black', font=F)
        z.paste(im.crop((134, 150, 634, 1017)).resize((300, 520)), (x, 36))
        e = Image.fromarray((poly_mask(S['polys']) * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(3))
        im2 = im.copy(); im2.paste((255, 0, 255), (0, 0), e); z.paste(im2.crop((134, 150, 634, 1017)).resize((300, 520)), (x, 36 + 530))
    z.save(os.path.join(run, f'sheet-{tag}.png'))
    return s

if __name__ == '__main__':
    cmd, rid, raw = sys.argv[1:4]; run = os.path.join(RUNS, rid)
    s = check(run, raw)[0] if cmd == 'check' else fit(run, raw)
    print(json.dumps(s, ensure_ascii=False))
