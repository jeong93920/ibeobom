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

def bleed(img, fig):
    # 몸 바깥을 근처 몸 색으로 부드럽게 채운다 (SMPL 몸이 사진 몸보다 조금 큰 곳, 허벅지 사이, 손가락 끝).
    # 피라미드로 줄여 가며 몸 색 평균을 구하고 다시 키우며 빈 곳만 채운다 (경계가 계단·얼룩 없이 이어진다)
    from PIL import ImageFilter
    # 사진 가장자리 2px는 배경과 섞인 밝은 색이라 버리고 안쪽 색만 쓴다
    fig = np.array(Image.fromarray((fig * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(5))) > 127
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

def soften_nipples(img, fig):
    # 가슴 두 곳(몸 높이 27.5%, 가운데에서 좌우 7.5%)의 잔 디테일(유두 같은 작은 점)만 흐리게 해서 지운다.
    # 흐림 반경이 작아(6px) 가슴의 큰 명암(볼륨)은 남는다. 가장자리는 부드럽게 섞는다
    ys, xs = np.nonzero(fig); y0, y1 = ys.min(), ys.max(); Hb = y1 - y0; c = np.median(xs[ys < y0 + 0.5 * Hb])
    blur = np.stack([gblur(img[..., k].astype(np.float32), 6) for k in range(3)], -1)
    yy, xx = np.mgrid[:img.shape[0], :img.shape[1]]
    a = np.zeros(img.shape[:2], np.float32); cy = y0 + 0.275 * Hb
    for side in [-1, 1]:
        r = np.hypot((xx - (c + side * 0.075 * Hb)) / (0.05 * Hb), (yy - cy) / (0.04 * Hb))
        a = np.maximum(a, np.clip((1.3 - r) / 0.5, 0, 1))
    a = (a * fig)[..., None]
    return (img * (1 - a) + blur * a).clip(0, 255).astype(np.uint8), [round(float(cy)), round(float(c - 0.075 * Hb)), round(float(c + 0.075 * Hb))]

def rings(M):
    # 손목·발목과 그 위 관절 둘레 정점 (두 관절에 같이 걸린 정점). 화면에서 지금 몸의 손목·발목 위치와 팔뚝·정강이 방향을 이걸로 잰다.
    # L/R 손, FL/FR 발 (SMPL 왼쪽 = +x = 사진 오른쪽)
    Wt = M['W'].numpy(); r = lambda a, b: np.nonzero((Wt[:, a] > 0.2) & (Wt[:, b] > 0.2))[0]
    return {'L': (r(20, 18), r(18, 16)), 'R': (r(21, 19), r(19, 17)), 'FL': (r(7, 4), r(4, 1)), 'FR': (r(8, 5), r(5, 2))}

def cut_hands(M, v, name, sex, ab):
    # 사진 속 손을 몸에 맞추기 전 원본 사진에서 손목부터 잘라 저장한다 (맞추는 과정에서 손이 비틀리지 않게).
    # 사진 마네킹 보기는 SMPL 손을 숨기고, 이 손을 지금 몸의 손목에 붙여 팔뚝 방향만큼 돌린다
    from PIL import ImageFilter
    raw = np.array(Image.open(os.path.join(FIT, f'{name}-raw.png')).convert('RGB')); fig = is_fig(raw)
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

def head_profile(M, v, fig, sx, sy, n=40):
    # 사진 속 달걀 머리의 높이별 반폭(m). 사진 보기에서 SMPL 머리가 이 폭을 넘지 않게 좁혀 귀가 튀어나오지 않게 한다
    hv = M['W'][:, 15].numpy() > 0.9
    top, bot = v[hv, 1].max(), v[hv, 1].min(); cxp = int(round(sx[hv].mean()))
    out = []
    for t in np.linspace(0, 1, n):
        row = int(round(1290 - ((top - t * (top - bot)) - v[:, 1].min()) * PX))
        r = fig[row]; l = cxp; rr = cxp
        if not r[cxp]: out.append(0.0); continue
        while l > 0 and r[l - 1]: l -= 1
        while rr < len(r) - 1 and r[rr + 1]: rr += 1
        out.append(round(float((rr - l + 1) / 2 / PX), 4))
    return {'H': float(top - bot), 'hw': out}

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
    if sex == 'f':
        photo, spots = soften_nipples(photo, fig); print('  가슴 점 지움', spots)
    bg = np.median(photo[~fig & (np.arange(Hd)[:, None] < 200)], 0)
    Image.fromarray(bleed(photo, fig)).save(os.path.join(OUT, f'{sex}-{ab}-photo.png'))
    meta.setdefault(sex, {})[ab] = {'bmi': round(kg / (cm / 100) ** 2, 2), 'bg': bg.astype(int).tolist(), 'hands': cut_hands(M, v, name, sex, ab),
                                    'head': head_profile(M, v, is_fig(photo), sx, sy)}
    W15 = M['W'][:, 15].numpy(); hv = np.nonzero(W15 > 0.05)[0]
    meta[sex]['head_v'] = hv.tolist(); meta[sex]['head_w'] = W15[hv].round(3).tolist()
    am = M['W'].numpy().argmax(1)  # 사진에서 따로 붙이는 손·발 쪽 정점 (자른 선 너머만 화면에서 숨긴다)
    meta[sex]['limb_v'] = {k: np.nonzero(np.isin(am, j))[0].tolist() for k, j in {'L': [18, 20, 22], 'R': [19, 21, 23], 'FL': [4, 7, 10], 'FR': [5, 8, 11]}.items()}
    print(f'{sex}-{ab} {name}: 윤곽 일치 {iou * 100:.1f}% (사진 맞출 때 윤곽 대비), 사진 몸 {fig.mean() * 100:.1f}%, 배경색 {bg.astype(int).tolist()}')

import json
for sex in ['m', 'f']:
    Mx = S.load(sex); meta[sex]['rings'] = {k: [a.tolist(), b.tolist()] for k, (a, b) in rings(Mx).items()}
json.dump(meta, open(os.path.join(OUT, 'photo.json'), 'w'))
print({k: {a: (b['hands'] if isinstance(b, dict) and 'hands' in b else '') for a, b in m.items()} for k, m in meta.items()})
