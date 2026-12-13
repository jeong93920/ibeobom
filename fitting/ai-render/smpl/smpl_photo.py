# AI 마네킹 사진을 SMPL 몸에 입히기 위한 데이터 (로컬 전용)
# anny/fit-smpl 의 사진은 SMPL 기본 몸(여 160/75, 남 175/95) 윤곽에 맞춰 둔 것이다.
# 그 몸의 정점이 사진의 어디에 찍히는지(UV)를 한 번 구해 두면, 몸이 바뀌어도 정점이 자기 자리의 사진 색을 들고 간다.
# 출력: web/{sex}-uv.bin (정점마다 u, v), web/{sex}-photo.png (몸 바깥으로 색을 번지게 한 사진)
import os, sys, numpy as np, torch
from PIL import Image
import smpl_sil as S

HERE = os.path.dirname(os.path.abspath(__file__))
FIT = os.path.join(HERE, '..', 'anny', 'fit-smpl')
OUT = os.path.join(HERE, 'web')
# 성별마다 마른 사진(a)과 통통한 사진(b). 화면에서는 지금 몸의 BMI로 둘을 섞는다
BASE = [('f', 'a', 'f160-55s', 160, 55), ('f', 'b', 'f160-75s', 160, 75), ('m', 'a', 'm175-70s', 175, 70), ('m', 'b', 'm175-95s', 175, 95)]  # s: SMPL 3D 그림을 마네킹 사진으로 다시 그린 것 (ai-fit --shade)
Wd, Hd, PX = 768, 1344, 1344 / 2.0  # smpl_sil.render 과 같은 화면 (1344px = 2m, 발바닥 y=1290)

def is_fig(a):  # 살구색 마네킹 (ai-fit.mjs 와 같은 기준)
    r, g, b = a[..., 0].astype(int), a[..., 1].astype(int), a[..., 2].astype(int)
    return (r - b > 14) & ~((r > 245) & (g > 245) & (b > 245))

def bleed(img, fig, erode=True):
    # 몸 바깥을 근처 몸 색으로 부드럽게 채운다 (SMPL 몸이 사진 몸보다 조금 큰 곳, 허벅지 사이, 손가락 끝).
    # 피라미드로 줄여 가며 몸 색 평균을 구하고 다시 키우며 빈 곳만 채운다 (경계가 계단·얼룩 없이 이어진다)
    from PIL import ImageFilter
    # 사진 가장자리 2px는 배경과 섞인 밝은 색이라 버리고 안쪽 색만 쓴다
    if erode: fig = np.array(Image.fromarray((fig * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 127
    col, w = img.astype(np.float32) * fig[..., None], fig.astype(np.float32)
    pyr = []
    while min(w.shape) > 2:
        pyr.append((col, w))
        h2, w2 = (w.shape[0] + 1) // 2 * 2, (w.shape[1] + 1) // 2 * 2
        cp = np.zeros((h2, w2, 3), np.float32); cp[:col.shape[0], :col.shape[1]] = col
        wp = np.zeros((h2, w2), np.float32); wp[:w.shape[0], :w.shape[1]] = w
        cs = cp.reshape(h2 // 2, 2, w2 // 2, 2, 3).sum((1, 3)); ws = wp.reshape(h2 // 2, 2, w2 // 2, 2).sum((1, 3))
        col = np.where(ws[..., None] > 0, cs / np.maximum(ws, 1e-6)[..., None], 0) * np.minimum(ws, 1)[..., None]; w = np.minimum(ws, 1)
    fill = np.where(w[..., None] > 0, col / np.maximum(w, 1e-6)[..., None], 0)
    for c0, w0 in reversed(pyr):
        up = np.stack([np.array(Image.fromarray(fill[..., k]).resize((w0.shape[1], w0.shape[0]), Image.BILINEAR)) for k in range(3)], -1)
        mine = np.where(w0[..., None] > 0, c0 / np.maximum(w0, 1e-6)[..., None], 0)
        fill = w0[..., None] * mine + (1 - w0[..., None]) * up
    return fill.clip(0, 255).astype(np.uint8)

def gblur(a, r):  # 실수 그림 가우스 흐림 (가로·세로 따로)
    n = 3 * int(r + 1); k = np.exp(-np.arange(-n, n + 1) ** 2 / (2 * r * r)); k = torch.tensor(k / k.sum(), dtype=torch.float32)
    t = torch.tensor(np.ascontiguousarray(a), dtype=torch.float32)[None, None]; F = torch.nn.functional
    t = F.conv2d(F.pad(t, (n, n, 0, 0), mode='replicate'), k.view(1, 1, 1, -1))
    t = F.conv2d(F.pad(t, (0, 0, n, n), mode='replicate'), k.view(1, 1, -1, 1))
    return t[0, 0].numpy()

def mf(a, k, mx):  # 최소/최대 필터 (k×k)
    from PIL import ImageFilter
    im = Image.fromarray(a.astype(np.float32), 'F'); return np.array(im.filter(ImageFilter.MaxFilter(k) if mx else ImageFilter.MinFilter(k)))

def comps(m):  # 8방향으로 이어진 덩어리마다 좌표 목록
    seen = np.zeros_like(m); H, W = m.shape; out = []
    for y0, x0 in zip(*np.nonzero(m)):
        if seen[y0, x0]: continue
        st = [(y0, x0)]; seen[y0, x0] = True; pts = []
        while st:
            y, x = st.pop(); pts.append((y, x))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and m[yy, xx] and not seen[yy, xx]: seen[yy, xx] = True; st.append((yy, xx))
        out.append(np.array(pts))
    return out

def seams(img, fig):
    # 마네킹 이음선(어깨·손목·허리)과 팔·몸통이 맞닿은 어두운 선처럼 가늘고 긴 어두운 선을 찾는다.
    # 양옆 2~3px보다 얼마나 어두운지로 재서 넓은 그림자(볼륨)는 안 잡힌다. 센 곳에서 시작해 약한 곳까지 이어 따라간다
    L = gblur(img.astype(np.float32).mean(2), 0.7); P = np.pad(L, 3, mode='edge'); H, W = L.shape; rd = np.zeros_like(L)
    sh = lambda dy, dx: P[3 + dy:3 + dy + H, 3 + dx:3 + dx + W]
    for dy, dx in [(0, 1), (1, 0), (1, 1), (1, -1)]:
        for k in (2, 3): rd = np.maximum(rd, np.minimum(sh(dy * k, dx * k), sh(-dy * k, -dx * k)) - L)
    inner = mf(fig.astype(np.float32), 9, False) > 0.5  # 몸 테두리 4px는 원래 어두운 명암이라 뺀다
    ok = (rd > 2.2) & inner; reg = (rd > 7) & inner
    for _ in range(200):
        nr = (mf(reg.astype(np.float32), 3, True) > 0.5) & ok
        if (nr == reg).all(): break
        reg = nr
    keep = np.zeros_like(reg)
    for pts in comps(reg):
        ys, xs = pts[:, 0], pts[:, 1]; ln = max(np.ptp(ys), np.ptp(xs)) + 1
        if ln >= 14 and len(pts) / ln <= 3.5: keep[ys, xs] = True  # 길고 가는 것만 (배꼽 같은 점은 남긴다)
    return mf(keep.astype(np.float32), 3, True) > 0.5

# 사진마다 유두 자리 (맞춘 사진 -fit.png 좌표 x, y). 대비가 약해 자동으로는 잘 못 찾아서 원래 크기로 보고 직접 적었다. 사진을 새로 뽑으면 다시 적는다
NIP = {'m175-70s': [(303, 428), (463, 432)], 'm175-95s': [(300, 425), (468, 423)],
       'f160-55s': [(310, 508), (455, 508)], 'f160-75s': [(309, 497), (460, 495)]}

def remove_nipples(img, fig, name):
    # 유두 자리만 잔 디테일을 빼서 지운다: 흐린 사진(반경 7px)과 원본을 유두 중심은 흐린 쪽, 둘레로 갈수록 원본이 되게 섞는다.
    # 가슴의 큰 명암은 흐려도 그대로라 남고, 섞는 경계가 부드러워 원 모양 자국이 안 남는다. 몸 밖 색은 섞지 않는다
    w = fig.astype(np.float32); bw = np.maximum(gblur(w, 7), 1e-3)
    blur = np.stack([gblur(img[..., k].astype(np.float32) * w, 7) / bw for k in range(3)], -1)
    yy, xx = np.mgrid[:img.shape[0], :img.shape[1]]; a = np.zeros(img.shape[:2], np.float32)
    sg = 9 if name[0] == 'f' else 7  # 여자는 유두 그림자가 넓다
    for x, y in NIP.get(name, []): a = np.maximum(a, np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * sg * sg)))
    a = (np.clip(a * 1.6, 0, 1) * fig)[..., None]
    return (img * (1 - a) + blur * a).clip(0, 255).astype(np.uint8)

def clean_mask(img, fig, cur_m, name, neck_y):
    # 사진 색을 쓰지 않고 주변 몸 색으로 채울 곳: 이음선, 사진 몸 사이 빈틈(겨드랑이·가랑이) 둘레의 어두운 테두리.
    # 빈틈은 SMPL 몸에서는 살로 덮이는 곳이라, 사진 테두리 그림자가 그대로 남으면 움푹 파이거나 쪼개진 것처럼 보인다
    if name[0] == 'f': return np.zeros_like(fig)  # 여자 사진은 처음 상태가 가장 자연스러워서 손대지 않는다 (유두만 remove_nipples로 지운다)
    bad = seams(img, fig)
    gap = cur_m & ~fig; gap[:neck_y] = False  # 머리(귀 자리)는 따로 다룬다
    gap = mf(mf(gap.astype(np.float32), 5, False), 5, True) > 0.5  # 몸 바깥 테두리를 따라 생긴 얇은 틈은 빼고 넓은 빈틈만
    bad |= mf(gap.astype(np.float32), 21, True) > 0.5  # 빈틈에서 10px 안쪽까지
    # 빈틈 끝(겨드랑이 꼭대기, 가랑이)의 어두운 주름: 빈틈 30px 안에서 주변보다 확 어두운 곳
    L = img.astype(np.float32).mean(2); dark = (gblur(L, 8) - L > 10) & (mf(gap.astype(np.float32), 61, True) > 0.5) & fig
    bad |= mf(dark.astype(np.float32), 5, True) > 0.5
    return bad

def rings(M):
    # 손목·발목과 그 위 관절 둘레 정점 (두 관절에 같이 걸린 정점). 화면에서 지금 몸의 손목·발목 위치와 팔뚝·정강이 방향을 이걸로 잰다.
    # L/R 손, FL/FR 발, H 머리(목 가운데, 가슴) (SMPL 왼쪽 = +x = 사진 오른쪽)
    Wt = M['W'].numpy(); r = lambda a, b: np.nonzero((Wt[:, a] > 0.2) & (Wt[:, b] > 0.2))[0]
    return {'L': (r(20, 18), r(18, 16)), 'R': (r(21, 19), r(19, 17)), 'FL': (r(7, 4), r(4, 1)), 'FR': (r(8, 5), r(5, 2)), 'H': (np.concatenate([r(15, 12), r(12, 9)]), r(9, 6))}

def cut_hands(M, v, name, sex, ab):
    # 사진 속 손을 몸에 맞추기 전 원본 사진에서 손목부터 잘라 저장한다 (맞추는 과정에서 손이 비틀리지 않게).
    # 사진 마네킹 보기는 SMPL 손을 숨기고, 이 손을 지금 몸의 손목에 붙여 팔뚝 방향만큼 돌린다
    from PIL import ImageFilter
    raw, fig = load_raw(name)  # 손목 이음선은 지운 원본
    ys, xs = np.nonzero(fig); top, sole = ys.min(), ys.max(); Hr = sole - top
    vy0, vy1 = v[:, 1].min(), v[:, 1].max(); scale = (vy1 - vy0) / Hr  # 원본 사진 1px = 몇 m
    def runs(y):
        r, st = [], -1
        for x in range(fig.shape[1] + 1):
            on = x < fig.shape[1] and fig[y, x]
            if on and st < 0: st = x
            if not on and st >= 0: r.append((st, x)); st = -1
        return r
    out = {}
    for side, (wr, el) in rings(M).items():
        if side == 'H': continue  # 머리는 cut_head
        wy = int(round(sole - (v[wr, 1].mean() - vy0) / scale))  # 원본 사진의 손목 높이 (SMPL 손목과 같은 키 비율)
        foot = side.startswith('F'); need = 2 if foot else 3  # 손 높이에서는 손|다리|다리|손, 발목 높이에서는 다리|다리
        pick = lambda y: (lambda r: (r[-1] if side.endswith('L') else r[0]) if len(r) >= need else None)(runs(y))
        # SMPL 왼쪽(L)은 +x = 사진 오른쪽
        up = int((0.12 if foot else 0.08) * Hr)
        r0, r1 = pick(wy), pick(wy - up)
        if not r0 or not r1: print('  손목 못 찾음', name, side); continue
        wp = np.array([(r0[0] + r0[1]) / 2, wy]); ep = np.array([(r1[0] + r1[1]) / 2, wy - up])
        dpx = (wp - ep) / np.linalg.norm(wp - ep)
        yy, xx = np.mgrid[:fig.shape[0], :fig.shape[1]]
        along = (xx - wp[0]) * dpx[0] + (yy - wp[1]) * dpx[1]
        if foot:  # 발 둘레 바닥 그림자(옅은 회갈색)와 발가락 밑 어두운 접지 그림자는 빼고 살색만
            rr, gg, bb = raw[..., 0].astype(int), raw[..., 1].astype(int), raw[..., 2].astype(int)
            skin = (rr - bb > 30) & ((rr + gg + bb) / 3 > 150)
            skin = np.array(Image.fromarray((skin * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))) > 127
        else: skin = fig
        cand = skin & (along > -8) & (np.hypot(xx - wp[0], yy - wp[1]) < 0.15 * Hr)
        reg = cand & (np.hypot(xx - wp[0], yy - wp[1]) < 6)
        for _ in range(600):  # 손목에서 이어진 살색만
            nr = (np.array(Image.fromarray((reg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127) & cand
            if (nr == reg).all(): break
            reg = nr
        # 안쪽 구멍(발가락 사이 어두운 틈 등) 메우기: 바깥 테두리에서 이어지지 않는 빈 곳은 몸으로 친다
        ys2, xs2 = np.nonzero(reg); bx0, bx1, by0, by1 = xs2.min() - 1, xs2.max() + 2, ys2.min() - 1, ys2.max() + 2
        sub = reg[by0:by1, bx0:bx1]; out_ = np.zeros_like(sub); out_[0, :] = out_[-1, :] = True; out_[:, 0] = out_[:, -1] = True; out_ &= ~sub
        for _ in range(800):
            nx = (np.array(Image.fromarray((out_ * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127) & ~sub
            if (nx == out_).all(): break
            out_ = nx
        reg[by0:by1, bx0:bx1] = ~out_
        ys2, xs2 = np.nonzero(reg); x0, x1, y0, y1 = xs2.min() - 2, xs2.max() + 3, ys2.min() - 2, ys2.max() + 3
        alpha = np.array(Image.fromarray((reg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32)
        alpha *= np.clip((along + 8) / 8, 0, 1)  # 자른 윗부분 8px는 서서히 투명하게 (SMPL 팔·다리와 이음새 없이)
        Image.fromarray(np.dstack([raw, alpha])[y0:y1, x0:x1].astype(np.uint8)).save(os.path.join(OUT, f'{sex}-{ab}-part{side}.png'))
        out[side] = {'file': f'{sex}-{ab}-part{side}.png', 'w': int(x1 - x0), 'h': int(y1 - y0), 'ax': float(wp[0] - x0), 'ay': float(wp[1] - y0),
                     'm': float(scale), 'ang': float(np.arctan2(-dpx[1], dpx[0]))}  # 위가 + 인 화면 각도
    return out

def load_raw(name):  # 원본 AI 사진 (손목 이음선 등 가는 선은 지운 것)과 몸 영역
    raw = np.array(Image.open(os.path.join(FIT, f'{name}-raw.png')).convert('RGB')); fig = is_fig(raw)
    return bleed(raw, fig & ~seams(raw, fig), erode=False) * fig[..., None] + raw * ~fig[..., None], fig

def cut_head(M, v, name, sex, ab):
    # 원본 사진의 달걀 머리를 목 가운데에서 잘라 따로 저장한다 (몸에 맞춘 사진은 SMPL 귀 높이에서 목이 늘어나 있어서 원본을 쓴다).
    # SMPL 머리는 그물이 성겨 윤곽이 각지고 귀가 있어서, 사진 보기에서는 SMPL 머리·윗목을 숨기고 이 머리를 지금 목 가운데에 붙인다.
    # 크기는 SMPL 정수리~목 가운데 길이에 맞추고, 화면에서 머리 크기 슬라이더만큼 키우고 줄인다
    from PIL import ImageFilter
    raw, fig = load_raw(name)
    Wt = M['W'].numpy(); hr, _ = rings(M)['H']
    top = int(np.argmax(np.where(Wt[:, 15] > 0.9, v[:, 1], -9)))  # 정수리 정점
    ys, xs = np.nonzero(fig); t0 = ys.min(); Hr = ys.max() - t0; cx = int(np.median(xs[ys < t0 + 0.05 * Hr]))
    def width(y):  # 머리 가운데를 지나는 살 구간의 폭
        r = fig[y]; l = rr = cx
        if not r[cx]: return 0
        while l > 0 and r[l - 1]: l -= 1
        while rr < len(r) - 1 and r[rr + 1]: rr += 1
        return rr - l + 1
    rows = list(range(t0 + int(0.05 * Hr), t0 + int(0.2 * Hr))); wd = [width(y) for y in rows]
    yh = rows[int(np.argmax(wd[:len(wd) // 2]))]  # 머리 가장 넓은 줄
    seg = [(y, w) for y, w in zip(rows, wd) if y > yh]
    # 목: 머리 아래에서 어깨가 시작되기 전 가장 가는 줄
    sh = next((i for i, (y, w) in enumerate(seg) if w > 2.2 * min(ww for _, ww in seg[:i + 1])), len(seg))
    wmin = min(w for _, w in seg[:sh])
    yc = next(y for y, w in seg[:sh] if w <= wmin + 2)  # 턱 밑 (목이 시작되는 줄)
    yf = next((y for y, w in seg if y > yc and w > wmin * 1.08), yc + 30)  # 목이 어깨로 퍼지기 시작하는 줄
    yn = (yc + yf) // 2  # 목 가운데 (SMPL 목 가운데에 맞춘다)
    r = fig[yn]; l = rr = cx
    while l > 0 and r[l - 1]: l -= 1
    while rr < len(r) - 1 and r[rr + 1]: rr += 1
    wp = np.array([(l + rr) / 2, yn])
    yy, xx = np.mgrid[:fig.shape[0], :fig.shape[1]]
    along = wp[1] - yy  # 위가 +
    cand = fig & (along > -8) & (np.abs(xx - wp[0]) < 0.6 * max(wd))
    reg = cand & (np.hypot(xx - cx, yy - yh) < 6)
    for _ in range(800):
        nx = (np.array(Image.fromarray((reg * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3))) > 127) & cand
        if (nx == reg).all(): break
        reg = nx
    ys2, xs2 = np.nonzero(reg); x0, x1, y0, y1 = xs2.min() - 3, xs2.max() + 4, ys2.min() - 3, ys2.max() + 4
    alpha = np.array(Image.fromarray((reg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), np.float32)
    alpha *= np.clip((along + 8) / 8, 0, 1)
    Image.fromarray(np.dstack([raw, alpha])[y0:y1, x0:x1].astype(np.uint8)).save(os.path.join(OUT, f'{sex}-{ab}-partH.png'))
    m = float((v[top, 1] - v[hr, 1].mean()) / (yn - ys2.min()))  # 원본 사진 1px = 몇 m (머리 높이를 SMPL에 맞춘다)
    print(f'  머리: 턱 {yc}px 목 가운데 {yn}px, 사진 머리 높이 {yn - ys2.min()}px, 1px = {m * 1000:.2f}mm')
    return {'file': f'{sex}-{ab}-partH.png', 'w': int(x1 - x0), 'h': int(y1 - y0), 'ax': float(wp[0] - x0), 'ay': float(wp[1] - y0),
            'm': m, 'ang': float(np.pi / 2), 'top': top, 'd0': float(np.linalg.norm(v[top] - v[hr].mean(0)))}

if __name__ == '__main__':  # smpl_ai.py가 cut_hands만 가져다 쓸 수 있게
    meta = {}
    for sex, ab, name, cm, kg in BASE:
        M = S.load(sex); beta, h, m = S.fit(M, cm, kg)
        v = S.forward(M, beta, S.pose_mannequin(), hs=M['hs']).detach().numpy()
        sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX; sy = 1290 - (v[:, 1] - v[:, 1].min()) * PX
        uv = np.stack([sx / Wd, 1 - sy / Hd], 1).astype(np.float32)
        uv.tofile(os.path.join(OUT, f'{sex}-{ab}-uv.bin'))
        # 지금 코드로 그린 윤곽이 사진을 맞출 때 쓴 윤곽과 같은지 확인
        old = np.array(Image.open(os.path.join(FIT, f'{name}-mask.png')).convert('RGB'))
        old_m = (old[..., 1] > 200) & (old[..., 0] < 60)
        from PIL import ImageDraw
        cur = Image.new('L', (Wd, Hd), 0); d = ImageDraw.Draw(cur); f = M['f'].numpy()
        for t in f: d.polygon([(sx[j], sy[j]) for j in t], fill=255)
        cur_m = np.array(cur) > 127
        iou = (old_m & cur_m).sum() / (old_m | cur_m).sum()
        photo = np.array(Image.open(os.path.join(FIT, f'{name}-fit.png')).convert('RGB'))
        fig = is_fig(photo) & cur_m  # 몸 윤곽 밖(발밑 그림자 등)은 사진 색을 쓰지 않는다
        neck_y = int(sy[M['W'][:, 15].numpy() > 0.5].max())  # 머리 아래 끝 줄
        hr = rings(M)['H'][0]; mid = (int(sy[hr].mean()), sx[hr].mean())  # 목 가운데 (사진 보기에서 여기 위는 사진 머리 조각이 덮는다)
        bad = clean_mask(photo, fig, cur_m, name, neck_y)
        # 목 가운데 위쪽 사진은 SMPL 귀·턱에 맞추느라 늘어난 곳이라, 아래 목 색으로 채운다 (머리 조각 밑으로 보이는 SMPL 목이 깨끗하게)
        yy_, xx_ = np.mgrid[:Hd, :Wd]; bad |= fig & (yy_ < mid[0] + 8) & (np.abs(xx_ - mid[1]) < 0.1 * PX); print(f'  채운 곳 {bad[fig].mean() * 100:.1f}%')
        bg = np.median(photo[~fig & (np.arange(Hd)[:, None] < 200)], 0)
        filled = bleed(remove_nipples(photo, fig, name), fig & ~bad)
        Image.fromarray(filled).save(os.path.join(OUT, f'{sex}-{ab}-photo.png'))
        hands = cut_hands(M, v, name, sex, ab); hands['H'] = cut_head(M, v, name, sex, ab)
        meta.setdefault(sex, {})[ab] = {'bmi': round(kg / (cm / 100) ** 2, 2), 'bg': bg.astype(int).tolist(), 'hands': hands}
        am = M['W'].numpy().argmax(1)  # 사진에서 따로 붙이는 손·발 쪽 정점 (자른 선 너머만 화면에서 숨긴다)
        meta[sex]['limb_v'] = {k: np.nonzero(np.isin(am, j))[0].tolist() for k, j in {'L': [18, 20, 22], 'R': [19, 21, 23], 'FL': [4, 7, 10], 'FR': [5, 8, 11], 'H': [12, 15]}.items()}
        meta[sex]['head_v'] = np.nonzero(am == 15)[0].tolist()  # SMPL 머리: 사진 보기에서는 통째로 숨긴다 (턱 모서리가 사진 목 옆으로 삐져나오지 않게)
        print(f'{sex}-{ab} {name}: 윤곽 일치 {iou * 100:.1f}% (사진 맞출 때 윤곽 대비), 사진 몸 {fig.mean() * 100:.1f}%, 배경색 {bg.astype(int).tolist()}')

    import json
    for sex in ['m', 'f']:
        Mx = S.load(sex); meta[sex]['rings'] = {k: [a.tolist(), b.tolist()] for k, (a, b) in rings(Mx).items()}
    json.dump(meta, open(os.path.join(OUT, 'photo.json'), 'w'))
    print({k: {a: (b['hands'] if isinstance(b, dict) and 'hands' in b else '') for a, b in m.items()} for k, m in meta.items()})
