"""AI가 기준 사이즈로 입힌 그림 한 장에서 옷만 오려, 다른 사이즈는 실측 비율대로 통째로 늘이거나 줄인다.
가로 = 가슴단면 비율, 세로 = 총장 비율. 기준점은 목 가운데(옆목점 높이)라서 목둘레 자리는 그대로 있고 아래·옆으로만 커진다.

python scale.py <run 폴더> <raw 그림> [기준 사이즈]
→ <run>/scale-<raw 이름>-<사이즈>.png, <run>/scale-sheet-<raw 이름>.png"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from common import jload, load_rgb, save_rgb, blur, poly_mask, grow
from post import fill_holes, resample, tps, snap
from measure import measure


def fill_small_holes(cut, max_px=400):
    """옷에 완전히 둘러싸인 작은 구멍(검은 천을 옷이 아니라고 본 자리)은 옷으로. 늘이면 구멍도 커져 마네킹 살이 비쳤다"""
    from PIL import ImageDraw
    m = Image.fromarray(((cut > 0.5) * 255).astype(np.uint8)).copy(); ImageDraw.floodfill(m, (0, 0), 128)
    holes = np.asarray(m) == 0; out = cut.copy(); seen = Image.fromarray((holes * 255).astype(np.uint8)).copy()
    for y, x in zip(*np.where(holes)):
        if seen.getpixel((int(x), int(y))) != 255: continue
        ImageDraw.floodfill(seen, (int(x), int(y)), 100); comp = np.asarray(seen) == 100
        if comp.sum() <= max_px: out[comp] = 1.0
        seen = Image.fromarray(np.where(comp, 50, np.asarray(seen)).astype(np.uint8)).copy()   # copy 안 하면 읽기 전용이라 다음 칠하기가 안 됐다
    return out


def garment_layer(raw, cut):
    """옷 색과 투명도. 가장자리에 비친 초록은 뺀다"""
    cut = fill_small_holes(cut)
    rgb = raw.copy(); rgb[..., 1] = np.minimum(rgb[..., 1], np.maximum(rgb[..., 0], rgb[..., 2]))
    a = blur(cut, 0.7)
    return rgb, a


def scale_about(img, a, cx, cy, sx, sy):
    """(cx, cy)를 고정하고 가로 sx, 세로 sy배. 역변환으로 다시 뽑는다"""
    h, w = a.shape
    # PIL affine: 출력 (x, y) ← 입력 (x/sx + cx(1-1/sx), y/sy + cy(1-1/sy))
    coef = (1 / sx, 0, cx * (1 - 1 / sx), 0, 1 / sy, cy * (1 - 1 / sy))
    out = np.stack([np.asarray(Image.fromarray(img[..., i].astype(np.float32)).transform((w, h), Image.AFFINE, coef, Image.BILINEAR)) for i in range(3)], -1)
    aa = np.asarray(Image.fromarray(a.astype(np.float32)).transform((w, h), Image.AFFINE, coef, Image.BILINEAR))
    return out, aa


def bilin(img, xs, ys):
    h, w = img.shape[:2]; x0 = np.clip(np.floor(xs).astype(int), 0, w - 2); y0 = np.clip(np.floor(ys).astype(int), 0, h - 2)
    fx = np.clip(xs - x0, 0, 1); fy = np.clip(ys - y0, 0, 1); im = img if img.ndim == 3 else img[..., None]
    v = (im[y0, x0] * ((1 - fx) * (1 - fy))[..., None] + im[y0, x0 + 1] * (fx * (1 - fy))[..., None]
         + im[y0 + 1, x0] * ((1 - fx) * fy)[..., None] + im[y0 + 1, x0 + 1] * (fx * fy)[..., None])
    out = v if img.ndim == 3 else v[..., 0]
    inside = (xs >= 0) & (xs <= w - 1) & (ys >= 0) & (ys <= h - 1)
    return out, inside


def sleeve_frame(p):
    """소매 윤곽의 어깨선점과 소매끝 가운데 → (원점, 팔 방향, 길이)"""
    P, A = np.asarray(p['pts'], float), p['anchors']
    o = P[A[0]]; c = (P[A[1]] + P[A[2]]) / 2; d = c - o; L = np.linalg.norm(d)
    return o, d / L, L


def fit_size(rgb, a, sl_masks, Ob, Os, cx, cy, sx, sy, body_rgb=None, body_a=None):
    """몸판: 목 가운데 기준 비율 늘이기. 어깨 위쪽은 가로 비율을 그 사이즈 어깨선점에 맞춘다(어깨가 팔 밖으로 삐져나오지 않게).
    소매: 기준 사이즈 소매를 떼어 그 사이즈의 실측 소매 자리(팔 위, 어깨선점→소매끝)에 옮겨 붙인다. 길이는 소매 자리 길이, 굵기는 가슴 비율"""
    h, w = a.shape; yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    bb, bs = Ob['polys'][0], Os['polys'][0]; Ab = bb['anchors']
    seam_b = [np.asarray(bb['pts'][Ab[i]]) for i in (1, 6)]; seam_s = [np.asarray(bs['pts'][Ab[i]]) for i in (1, 6)]
    pit_y = np.mean([bb['pts'][Ab[i]][1] for i in (2, 5)]); seam_y = np.mean([q[1] for q in seam_b])
    kS = np.mean([(seam_s[i][0] - cx) / (seam_b[i][0] - cx) for i in (0, 1)])
    ys = cy + (yy - cy) / sy
    t = np.clip((ys - seam_y) / max(1, pit_y - seam_y), 0, 1); k = kS + (sx - kS) * t
    xs = cx + (xx - cx) / k
    c, ins = bilin(body_rgb, xs, ys); ab, _ = bilin(body_a, xs, ys); ab = ab * ins
    layers = [(c, ab)]
    for pb, ps, m in zip(Ob['polys'][1:], Os['polys'][1:], sl_masks):
        ob, ub, Lb = sleeve_frame(pb); os_, us, Ls = sleeve_frame(ps)
        nb, ns = np.array([-ub[1], ub[0]]), np.array([-us[1], us[0]])
        qx, qy = xx - os_[0], yy - os_[1]
        al = (qx * us[0] + qy * us[1]) * Lb / Ls; ac = (qx * ns[0] + qy * ns[1]) / sx
        px = ob[0] + al * ub[0] + ac * nb[0]; py = ob[1] + al * ub[1] + ac * nb[1]
        c2, ins2 = bilin(rgb, px, py); a2, _ = bilin(a * m, px, py)
        layers.append((c2, a2 * ins2))
    return layers


def snapped_base(Ob, g, union, ppc):
    """기준 사이즈 윤곽 점을 AI가 실제로 그린 옷 가장자리로 옮긴다 (8점/구간). AI는 매번 몇 cm씩 길게·짧게 그리므로,
    대응점의 출발점을 '계획한 자리'가 아니라 '실제로 그린 자리'로 해야 변형 뒤 사이즈가 실측과 맞는다.
    밑단·소매끝은 위아래로만(5cm까지), 어깨·소매 바깥은 수직 방향으로만(2.5cm까지), 목둘레·겨드랑이는 그대로.
    밑단·소매끝 모서리는 같은 구간 점들이 움직인 만큼(가운데값) 위아래로 같이 옮긴다 (안 그러면 밑단이 휘었다)"""
    out = []
    for p in Ob['polys']:
        al = np.zeros(len(p['anchors']) * 8, int)
        if p['kind'] == 'body':
            al[2:8] = 1; al[6 * 8:6 * 8 + 6] = 1; al[3 * 8 + 1:4 * 8] = 2
        else:
            al[1:8] = 1; al[9:16] = 2
        Q = resample(p, 8); r = snap(Q, g, union, ppc, al); S = r[0] if isinstance(r, tuple) else r
        seg, corners = ((3, (3, 4)) if p['kind'] == 'body' else (1, (1, 2)))
        # 밑단·소매끝은 점마다 따로 붙이지 않고 구간 전체를 같은 만큼(가운데값) 위아래로 (점마다 붙이니 밑단이 톱니처럼 들쭉날쭉했다)
        i0, i1 = seg * 8, (seg + 1) * 8
        dy = np.median(S[i0 + 1:i1, 1] - Q[i0 + 1:i1, 1])
        S[i0:i1] = Q[i0:i1]; S[i0:i1, 1] += dy
        for c in corners: S[c * 8 % len(S)] = Q[c * 8 % len(S)] + np.array([0.0, dy])
        out.append(S)
    return out


def warp_size(rgb, a, Ob, Os, lam=8.0, k=4, src_pts=None):
    """옷 전체를 하나의 매끈한 변형(TPS)으로 기준 사이즈 → 그 사이즈 윤곽에 맞춘다. 자르거나 떼지 않는다.
    대응점: 몸판·소매 윤곽의 같은 번호 점들(실측으로 계산한 윤곽이라 사진을 분석하지 않는다). 겹치는 점(어깨선점·겨드랑이)은 한 번만"""
    # 몸판 옆선·진동선 중간점과 소매 안쪽선 중간점은 뺀다: 팔과 몸통 사이에서 서로 반대로 당겨 옆선이 물결쳤다.
    # 남기는 것 = 바깥 실루엣(어깨·소매 바깥·소매끝·밑단·목) + 기준점(어깨선점·겨드랑이·밑단 모서리)
    DROP = {'body': {1, 2, 4, 5}, 'sleeve': {2, 3, 4}}
    src, dst = [], []
    for pi, (pb, ps) in enumerate(zip(Ob['polys'], Os['polys'])):
        rs = resample(ps, k); nseg = len(pb['anchors'])
        rb = resample(pb, k) if src_pts is None else src_pts[pi][::8 // k]   # 8점/구간 → k점/구간
        for j in range(nseg):
            idx = [j * k] if j in DROP[pb['kind']] else range(j * k, (j + 1) * k)
            src += [rb[i] for i in idx]; dst += [rs[i] for i in idx]
    src, dst = np.array(src), np.array(dst)
    keep = []; 
    for i, q in enumerate(src):
        if all(np.hypot(*(q - src[j])) > 4 for j in keep): keep.append(i)
    src, dst = src[keep], dst[keep]
    h, w = a.shape; gy, gx = np.mgrid[0:h:4, 0:w:4]; grid = np.c_[gx.ravel(), gy.ravel()].astype(np.float64)
    f = tps(src, dst, lam=lam)   # 결과 그림의 점 → 기준 그림의 어디서 왔나
    mm = f(grid).reshape(gy.shape + (2,))
    mx = np.asarray(Image.fromarray(mm[..., 0].astype(np.float32)).resize((w, h), Image.BILINEAR))
    my = np.asarray(Image.fromarray(mm[..., 1].astype(np.float32)).resize((w, h), Image.BILINEAR))
    c, ins = bilin(rgb, mx, my); aa, _ = bilin(a, mx, my)
    return [(c, aa * ins)]


def scale_sleeve(rgb, a, Ob, Os, cx, cy, sx, sy, ppc=6.72):
    """기본: 옷 전체를 목 가운데 기준 비율(가로 가슴, 세로 총장)로만 키운다. 밑단·옆선은 AI가 그린 모양 그대로 커진다.
    소매만 팔 위로 오도록 가로 위치를 고친다: 어깨선점·소매끝에서 '그 사이즈 윤곽의 소매 자리 - 비율로 키운 소매'의 가로 차이를 재서
    소매 길이를 따라 선형으로 나눠 준다. 이 보정은 소매 위에서만 1이고 소매 가장자리 밖으로 1.5cm에 걸쳐 0으로 부드럽게 줄어든다.
    (옷 전체 하나의 TPS로 했더니 소매를 팔 쪽으로 당길 때 옆 몸판 옆선까지 끌려가 밑단 위가 안쪽으로 휘었다)
    자르거나 떼지 않는다: 그림 한 장을 한 번 뽑아 오는 변형이다"""
    h, w = a.shape; yy, xx = np.mgrid[0:h, 0:w].astype(np.float64)
    # 결과 점 q → 비율 늘이기 전 자리
    bx = cx + (xx - cx) / sx; by = cy + (yy - cy) / sy
    corr = np.zeros((h, w))
    for pb, ps in zip(Ob['polys'][1:], Os['polys'][1:]):
        ob, ub, Lb = sleeve_frame(pb); ot, ut, Lt = sleeve_frame(ps)
        cb = ob + ub * Lb; ct = ot + ut * Lt
        Sx = lambda x: cx + sx * (x - cx)
        dx0, dx1 = ot[0] - Sx(ob[0]), ct[0] - Sx(cb[0])
        # 기준 그림의 소매 자리(부드럽게). 소매끝은 팔 방향으로 5cm 더 늘려 둔다: AI가 소매끝을 윤곽보다 길게 그리면 그 끝이 보정을 못 받아 바깥으로 벌어졌다
        P, A = np.asarray(pb['pts'], float), pb['anchors']; c1, c2 = P[A[1]], P[A[2]]
        cap = {'pts': [c1.tolist(), c2.tolist(), (c2 + ub * 5 * ppc).tolist(), (c1 + ub * 5 * ppc).tolist()]}
        m = blur(grow(np.maximum(poly_mask([pb]), poly_mask([cap])), 0.3 * ppc), 1.5 * ppc)
        wq, _ = bilin(m, bx, by)                                      # 결과 점에서의 무게
        t = np.clip(((bx - ob[0]) * ub[0] + (by - ob[1]) * ub[1]) / Lb, 0, 1)
        corr += wq * ((1 - t) * dx0 + t * dx1)
    # 소매가 dx만큼 옮겨 갔으니 결과 점 q는 (q - dx)에서 온다
    sxp = cx + (xx - corr - cx) / sx
    c, ins = bilin(rgb, sxp, by); aa, _ = bilin(a, sxp, by)
    return [(c, aa * ins)]


def pants_main(run, raw_p, O, base, name, rgb, a, man):
    """바지: 통째로 실측 비율만 키운다 (가로 = 엉덩이단면 비율, 세로 = 총장 비율). 다리 위치는 따로 옮기지 않는다.
    윗단(허리 가운데)만 그 사이즈의 허리선 높이에 놓는다. 그래서 큰 사이즈일수록 아래로 길어진다. 바닥 아래로 나간 부분은 자른다.
    AI가 기준 사이즈를 윤곽보다 짧게·좁게 그린 만큼은 비율에 같이 넣는다 (10% 넘으면 넣지 않고 알린다)."""
    from measure import measure_pants
    ppc = O['pxPerCm']; Pb = O['sizes'][base]['polys'][0]; h, w = a.shape
    # AI가 발 옆 바닥에 그린 회색 그림자가 옷으로 잘려 늘어나면서 밑단 아래 줄무늬가 됐다: 몸 밖의 밝은 무채색은 옷에서 뺀다
    raw = load_rgb(raw_p); body = np.asarray(Image.open(os.path.join(run, 'body.png')).convert('L'), np.float32) / 255
    chroma = raw.max(2) - raw.min(2); lum = raw.mean(2)
    # 회색 바지는 천도 밝은 무채색이라 같이 지워져 줄무늬가 됐다: 바닥 12cm 안쪽이면서 옷 색보다 확실히 밝은 곳만 그림자로 본다
    glum = float(np.median(lum[(a > 0.5) & (body > 0.5)])) if ((a > 0.5) & (body > 0.5)).any() else 90.0
    near_floor = (np.arange(h)[:, None] > 1290 - 12 * ppc)
    shadow = (chroma < 14) & (lum > max(90, glum + 25)) & (body < 0.5) & near_floor
    print('그림자 뺌', int((shadow & (a > 0.5)).sum()), 'px')
    a = a * (1 - blur(shadow.astype(np.float32), 0.7))
    def keypts(poly):
        P = np.asarray(poly['pts'], float); A = poly['anchors']
        waist = (P[A[0]] + P[A[10]]) / 2
        return {'waist': waist, 'crotch_y': P[A[5]][1], 'hem_y': max(P[A[3]][1], P[A[7]][1]),
                'legs': [(P[A[3]] + P[A[4]]) / 2, (P[A[6]] + P[A[7]]) / 2]}
    Kb = keypts(Pb)
    want_b = measure_pants(poly_mask([Pb]), Pb, ppc); am = (a > 0.5).astype(np.float32); am[:int(Kb['waist'][1])] = 0   # 길이는 허리선부터 잰다 (허리선 위로 올라간 밴드까지 재면 밑단이 짧아진다)
    got_b = measure_pants(am, Pb, ppc)
    kx = want_b['hip_w'] / got_b['hip_w']; ky = want_b['length'] / got_b['length']
    if os.path.exists(os.path.join(run, 'in-area.png')): kx = 1.0   # 실루엣은 AI 것을 그대로 쓴다 (총장만 실측에 맞춘다)
    rj = os.path.join(run, 'in-rows.json')
    if os.path.exists(rj) and (1290 - jload(rj)['hem']) / ppc < 15:
        # 발목·바닥 길이 바지는 AI가 발등이나 발목 시보리에서 멈춘 게 맞는 모습이다. 총장을 늘리면 발을 덮어 버려서 보정하지 않는다
        ky = 1.0
    if abs(kx - 1) > 0.10: print(f'경고: 기준 그림 폭이 윤곽과 {abs(kx - 1) * 100:.0f}% 달라 보정 안 함'); kx = 1.0
    if abs(ky - 1) > 0.10: print(f'경고: 기준 그림 총장이 윤곽과 {abs(ky - 1) * 100:.0f}% 달라 보정 안 함'); ky = 1.0
    print(f"기준 {base}: 윤곽 총장 {want_b['length']:.1f} 엉덩이 폭 {want_b['hip_w']:.1f} / AI {got_b['length']:.1f} {got_b['hip_w']:.1f} → 보정 가로 x{kx:.3f} 세로 x{ky:.3f}")
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float64); outs = {}; report = []
    FLOOR = 1290   # 그림 좌표의 바닥 높이 (row = 1290 - y·PX, y=0이 바닥)
    for sz, S in O['sizes'].items():
        Ps = S['polys'][0]; Ks = keypts(Ps); ws = measure_pants(poly_mask([Ps]), Ps, ppc)
        m, mb = S['measure'], O['sizes'][base]['measure']
        sx = m['hip'] / mb['hip'] * kx; sy = m['length'] / mb['length'] * ky
        (cx, cy), (cxs, cys) = Kb['waist'], Ks['waist']
        xs = cx + (xx - cxs) / sx; ys = cy + (yy - cys) / sy
        c, ins = bilin(rgb, xs, ys); aa, _ = bilin(a, xs, ys); aa = aa * ins * (yy <= FLOOR)
        comp = man * (1 - aa[..., None]) + c * aa[..., None]
        save_rgb(comp, os.path.join(run, f'scale-{name}-{sz}.png'))
        Image.fromarray(np.dstack([np.clip(c, 0, 255), np.clip(aa * 255, 0, 255)]).astype(np.uint8), 'RGBA').save(os.path.join(run, f'layer-{name}-{sz}.png'))
        report.append({'size': sz, 'want': ws, 'got': measure_pants((aa > 0.5).astype(np.float32), Ps, ppc)}); outs[sz] = comp
        print(sz, f'가로 x{sx:.3f} 세로 x{sy:.3f} 윗단 {(cys - cy) / ppc:+.1f}cm')
    from common import jdump; jdump(report, os.path.join(run, f'scale-report-{name}.json'))
    F = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', 20); tiles = []
    for sz, comp in outs.items():
        t_ = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)).crop((84, 520, 684, 1344)).resize((240, 330))
        ImageDraw.Draw(t_).text((6, 4), f'{sz}{" (기준)" if sz == base else ""}', fill='black', font=F); tiles.append(t_)
    sheet = Image.new('RGB', (240 * len(tiles), 330), 'white')
    for i, t_ in enumerate(tiles): sheet.paste(t_, (240 * i, 0))
    sheet.save(os.path.join(run, f'scale-sheet-{name}.png'))


if __name__ == '__main__':
    MODE = os.environ.get('SCALE_MODE', 'scale')   # scale: 비율로 키우고 소매 위치만(기본) / warp: 윤곽에 맞춰 휘기 / split: 소매 떼어 옮기기
    run, raw_p = sys.argv[1:3]
    job = jload(os.path.join(run, 'job.json')); O = jload(os.path.join(run, 'outline.json'))
    base = sys.argv[3] if len(sys.argv) > 3 else job['base']
    name = os.path.splitext(os.path.basename(raw_p))[0]
    raw = load_rgb(raw_p); man = load_rgb(os.path.join(run, 'mannequin.png'))
    cut = np.asarray(Image.open(os.path.join(run, f'cut-{name}.png')).convert('L'), np.float32) / 255
    rgb, a = garment_layer(raw, cut)
    if O['sizes'][base]['polys'][0]['kind'] == 'pants':
        pants_main(run, raw_p, O, base, name, rgb, a, man); sys.exit(0)
    # 기준점: 기준 사이즈 몸판 윤곽의 두 옆목점 가운데
    bp = O['sizes'][base]['polys'][0]; P = bp['pts']; A = bp['anchors']
    hpsR, hpsL = P[A[0]], P[A[7]]; cx, cy = (hpsR[0] + hpsL[0]) / 2, (hpsR[1] + hpsL[1]) / 2
    mb = O['sizes'][base]['measure']; outs = {}; ppc = O['pxPerCm']
    # AI가 기준 사이즈를 실측 윤곽보다 조금 길게·넓게 그렸으면 그만큼 비율에 같이 넣는다 (통째로 키우기만, 모양은 안 바꾼다).
    # 그래야 같은 사이즈가 어느 몸에서나 같은 실제 옷 크기로 나온다. 10% 넘게 다르면 그림이 이상한 것이니 보정하지 않고 알린다
    bpoly = O['sizes'][base]['polys'][0]
    want = measure(poly_mask(O['sizes'][base]['polys']), bpoly, ppc); got = measure((a > 0.5).astype(np.float32), bpoly, ppc)
    kx = want['hem_w'] / got['hem_w'] if want['hem_w'] and got['hem_w'] else 1.0; ky = want['length'] / got['length']
    if os.path.exists(os.path.join(run, 'in-area.png')): kx = 1.0   # 실루엣은 AI 것을 그대로 쓴다 (총장만 실측에 맞춘다)
    for nm, k in (('폭', kx), ('총장', ky)):
        if abs(k - 1) > 0.10: print(f'경고: 기준 그림 {nm}이 윤곽과 {abs(k - 1) * 100:.0f}% 달라 보정 안 함'); kx, ky = (1.0, ky) if nm == '폭' else (kx, 1.0)
    print(f"기준 {base}: 윤곽 총장 {want['length']:.1f} 폭 {want['hem_w']:.1f} / AI {got['length']:.1f} {got['hem_w']:.1f} → 보정 가로 x{kx:.3f} 세로 x{ky:.3f}")
    report = []
    # AI가 실제로 그린 가장자리로 기준점 옮기기 (밑단이 4.8cm 짧게 그려져도 실측 길이로 늘어나게)
    union = grow(poly_mask(O['sizes'][base]['polys']), 1)
    SRC = None if MODE == 'scale' else snapped_base(O['sizes'][base], (a > 0.5).astype(np.float32), union, ppc)
    for p, S0 in zip(O['sizes'][base]['polys'], SRC or []):
        d = S0 - resample(p, 8); mv = np.hypot(*d.T); print(f"기준점 옮김 {p['kind']}{p.get('side') or ''}: {int((mv > 1).sum())}점, 최대 {mv.max() / ppc:.1f}cm")
    # 기준 그림을 몸판·소매로 나눈다. 소매 = 기준 사이즈 소매 윤곽을 1cm 키운 곳 + 몸판 윤곽에서 1cm 넘게 바깥인 옷 (AI 소매끝이 윤곽보다 길게 그려진 곳)
    Pb = O['sizes'][base]['polys']; bpoly = poly_mask([Pb[0]]); bout = grow(bpoly, 1.0 * ppc) < 0.5
    xx = np.arange(a.shape[1])[None, :].repeat(a.shape[0], 0)
    sl_masks = []
    for p in Pb[1:]:
        # 몸판 바깥 옷 중 어깨선점보다 아래만 소매로 (어깨 위쪽은 AI가 윤곽보다 높게 그린 어깨라 몸판에 둔다. 소매로 보내면 목 옆이 뜯겼다)
        side = ((xx > cx) if p['side'] > 0 else (xx < cx)) & (np.arange(a.shape[0])[:, None] > p['pts'][p['anchors'][0]][1])
        sl_masks.append(np.clip(np.maximum(grow(poly_mask([p]), 1.0 * ppc), (bout & side).astype(np.float32)), 0, 1))
    sl_all = np.maximum.reduce(sl_masks)
    # 몸판 층: 소매를 떼어 낸 자리 중 몸판 윤곽 안쪽은 옆 몸판 색으로 메워 둔다 (소매가 옮겨 가면 구멍이 났다)
    own = a * (1 - sl_all); hole = np.clip(grow(bpoly, 0.4 * ppc) * sl_all, 0, 1)
    body_rgb = fill_holes(rgb, (own > 0.5).astype(np.float32), hole); body_a = np.maximum(own, hole * (a > 0.02))
    for sz, S in O['sizes'].items():
        m = S['measure']; sx, sy = m['chest'] / mb['chest'] * kx, m['length'] / mb['length'] * ky
        comp = man.copy()
        layers = scale_sleeve(rgb, a, O['sizes'][base], S, cx, cy, sx, sy, ppc) if MODE == 'scale' else warp_size(rgb, a, O['sizes'][base], S, src_pts=SRC) if MODE == 'warp' else fit_size(rgb, a, sl_masks, O['sizes'][base], S, cx, cy, sx, sy, body_rgb, body_a)
        for c, aa in layers:
            comp = comp * (1 - aa[..., None]) + c * aa[..., None]
        save_rgb(comp, os.path.join(run, f'scale-{name}-{sz}.png')); outs[sz] = (comp, sx, sy)
        if MODE == 'scale':
            ga = np.zeros_like(a); gc = np.zeros_like(rgb)
            for c_, aa in layers: gc = gc * (1 - aa[..., None]) + c_ * aa[..., None]; ga = ga + aa * (1 - ga)
            # 뷰어에서 바지 위에 겹칠 수 있게 옷만 있는 투명 그림도 저장 (색은 투명도로 나눠 되돌린다)
            cc = gc / np.maximum(ga, 1e-3)[..., None]
            Image.fromarray(np.dstack([np.clip(cc, 0, 255), np.clip(ga * 255, 0, 255)]).astype(np.uint8), 'RGBA').save(os.path.join(run, f'layer-{name}-{sz}.png'))
            w_ = measure(poly_mask(S['polys']), S['polys'][0], ppc); r_ = measure((ga > 0.5).astype(np.float32), S['polys'][0], ppc)
            report.append({'size': sz, 'want': w_, 'got': r_})
        print(sz, f'가로 x{sx:.3f} 세로 x{sy:.3f}')
    if report:
        from common import jdump; jdump(report, os.path.join(run, f'scale-report-{name}.json'))
    # 한눈에 보기
    F = ImageFont.truetype('/System/Library/Fonts/AppleSDGothicNeo.ttc', 20)
    tiles = []
    for sz, (comp, sx, sy) in outs.items():
        t = Image.fromarray(np.clip(comp, 0, 255).astype(np.uint8)).crop((84, 120, 684, 1100)).resize((300, 490))
        d = ImageDraw.Draw(t); d.text((8, 6), f'{sz}{" (기준)" if sz == base else ""}', fill='black', font=F)
        tiles.append(t)
    sheet = Image.new('RGB', (300 * len(tiles), 490), 'white')
    for i, t in enumerate(tiles): sheet.paste(t, (300 * i, 0))
    sheet.save(os.path.join(run, f'scale-sheet-{name}.png'))
