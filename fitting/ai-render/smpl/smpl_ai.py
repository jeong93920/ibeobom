# AI 마네킹 보기용 기준 데이터.
# 지금 SMPL 몸 윤곽으로 Gemini가 그린 마네킹(anny/ai-fit.mjs --smpl --shade로 윤곽에 맞춘 그림)을 기준 사진으로 쓴다.
# 화면(smpl.html)은 지금 몸 윤곽을 그려서 이 사진을 줄마다 좌우로 늘이고 줄인다. 3D에 붙이지 않아 이음매가 생기지 않는다.
# 여기서는 사진 + 몸 마스크(알파), 그리고 기준 몸에서 높이 기준점(정수리·목·가슴·배·골반·엉덩이·무릎·발목·발바닥)이
# 사진 몇 번째 줄인지를 저장한다. 화면은 같은 정점으로 지금 몸의 기준점을 재서 위아래도 맞춘다
import os, sys, json
import numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from smpl_sil import load, fit, forward, pose_mannequin

HERE = os.path.dirname(os.path.abspath(__file__))
FIT = os.path.join(HERE, '..', 'anny', 'fit-smpl'); OUT = os.path.join(HERE, 'web')
# 성별마다 가운데 키 하나에서 몸무게(BMI) 단계별 사진. 화면은 지금 몸의 BMI에 가장 가까운 사진을 골라 조금만 변형한다.
# 키는 사진을 늘이고 줄여 맞춘다 (키가 달라도 몸은 거의 통째로 커지고 작아질 뿐이라 사진이 더 필요 없다).
# 사진은 ai-fit.mjs --ref로 첫 사진(남 70kg, 여 55kg)을 기준 삼아 같은 마네킹·배경·조명으로 몸매만 바꿔 그린 것
# 기준 사진 말고는 ai-refine.mjs로 다시 그린 것(이름 끝 r)을 쓴다: 윤곽에 맞게 늘여 둔 그림을 Gemini가 그 몸무게답게 다시 그린 것.
# (--ref로만 그리면 Gemini가 기준 사진 몸을 거의 그대로 따라 그려서 단계가 다 비슷했다)
# 숫자 하나는 그 몸무게로 그린 사진. (단계, 그린 몸)은 더 가벼운 몸으로 그린 사진을 그 단계에 쓴다:
# 여자 마른 단계는 제 몸무게로 그리면 덜 말라 보여서 41kg 단계는 37kg 몸, 44kg 단계는 41kg 몸으로 그린 사진을 쓴다 (윤곽은 화면이 지금 몸에 맞춘다)
BASE = {'m': (175, [52, 61, 70, 80, 91, 102]), 'f': (160, [(41, 37), (44, 41), 49, 55, 65, 75, 85])}
Wd, Hd, PX = 768, 1344, 1344 / 2.0
# 손: 사진을 뽑을 때 "fingers together"라고 시켰더니 Gemini가 손가락을 한 덩어리로 붙여 노처럼 꾸불꾸불한 손을 그렸다 (단계 사진 전부).
# 기준 사진에서 손만 다시 그린 사진(ai-hands.mjs, 이름 끝 h)의 손을 손목에서 잘라 모든 단계 사진에 똑같이 붙인다.
HANDS = {'m': ('m175-70gh', 175, 70), 'f': ('f160-55gh', 160, 55)}
# 새로 뽑은 마네킹 (12/14): 손이 처음부터 자연스러워 손을 붙이지 않는다. 단계마다 어떤 그림을 쓰는지는 fit-smpl/<성별><키>-w2-pick.json
# (61·80kg은 Gemini 없이 기준 사진을 늘인 그림을 그대로 쓰고, 52·91·102kg은 Gemini로 다시 그린 것)
PICK = {}
for sx_, cm_ in (('m', 175), ('f', 160)):
    pf = os.path.join(FIT, f'{sx_}{cm_}-w2-pick.json')
    if os.path.exists(pf): PICK[sx_] = json.load(open(pf))
import smpl_photo as P

def hand_sprites(sex):
    name, cm, kg = HANDS[sex]; M = load(sex); beta, _, _ = fit(M, cm, kg)
    v = forward(M, beta, pose_mannequin(), hs=M['hs']).detach().numpy()
    cut = P.cut_hands(M, v, name, sex, 'aih')
    return {k: (cut[k], np.array(Image.open(os.path.join(OUT, cut[k]['file'])).convert('RGBA')).astype(np.float32)) for k in ('L', 'R') if k in cut}

def paste_hands(img, v, M, sprites, keep):
    # 지금 단계 사진(몸에 맞춘 그림)의 손목 아래 손을 지우고 새 손을 그 손목·팔뚝 방향에 맞춰 붙인다
    sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX; sy = 1290 - (v[:, 1] - v[:, 1].min()) * PX
    fig = P.is_fig(img.astype(np.uint8)); yy, xx = np.mgrid[:Hd, :Wd]
    for side, (wr, el) in P.rings(M).items():
        if side not in sprites: continue
        c, spr = sprites[side]
        wp = np.array([sx[wr].mean(), sy[wr].mean()]); ep = np.array([sx[el].mean(), sy[el].mean()]); d = (wp - ep) / np.linalg.norm(wp - ep)
        along = (xx - wp[0]) * d[0] + (yy - wp[1]) * d[1]; perp = np.abs((xx - wp[0]) * d[1] - (yy - wp[1]) * d[0])
        # 지울 손: 손목 너머, 팔뚝 방향 옆으로 55px, 손 길이 안쪽만. 옆 허벅지는 건드리지 않게
        # 사진 손 좌표계: 손목점(ax, ay)에서 팔뚝 방향 ea, 옆 방향 ep. 손목 이음선을 피해 손목에서 CUT px 아래부터 붙인다
        CUT = 8; ea = np.array([np.cos(c['ang']), -np.sin(c['ang'])]); ep = np.array([-ea[1], ea[0]])
        hy, hx = np.mgrid[:spr.shape[0], :spr.shape[1]]; ha = (hx - c['ax']) * ea[0] + (hy - c['ay']) * ea[1]; hp = (hx - c['ax']) * ep[0] + (hy - c['ay']) * ep[1]
        spr = spr.copy(); spr[..., 3] *= np.clip((ha - CUT) / 8, 0, 1)
        k = c['m'] * PX; n = np.array([-d[1], d[0]])
        # 손목 폭을 지금 팔뚝 폭에 맞춘다: 반은 손 전체 크기로, 반은 옆으로만 (통통한 몸은 팔뚝이 굵어 손목에 턱이 생겼다)
        band = fig & (along > CUT * k - 6) & (along < CUT * k) & (perp < 40); sb = (spr[..., 3] > 128) & (ha > CUT + 6) & (ha < CUT + 10)
        sgn = (xx - wp[0]) * n[0] + (yy - wp[1]) * n[1]
        ratio = np.clip(np.ptp(sgn[band]) / (np.ptp(hp[sb]) * k), 0.8, 1.6) if band.any() and sb.any() else 1.0
        su = ratio ** 0.3  # 손 크기는 조금만 키우고 옆으로도 조금만 (나머지 차이는 손목 섞는 구간이 메운다)
        A = np.column_stack([d, n]) @ np.diag([k * su, k * su * su]) @ np.vstack([ea, ep])
        Ai = np.linalg.inv(A); off = np.array([c['ax'], c['ay']]) - Ai @ wp
        F = (CUT + 8) * k * su  # 새 손이 완전히 덮는 곳부터 예전 손을 지운다 (그 위는 새 손을 예전 손목 위에 섞는다)
        old = fig & (along > F - 1) & (along < 0.15 * 1290) & (perp < 55)
        old = np.array(Image.fromarray((old * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 127  # 손가락 끝 테두리까지
        old &= (along > F - 1) & (perp < 60) & ~keep  # 몸통·다리(SMPL 부위 그림)는 지우지 않는다
        for y in np.unique(yy[old]):  # 그 줄에서 지운 곳 바로 옆(30px 안) 배경색으로 채운다
            row = old[y]; xs_ = np.nonzero(row)[0]; near = ~fig[y] & ~row & (np.abs(np.arange(Wd) - xs_.mean()) < np.ptp(xs_) / 2 + 30)
            if near.any(): img[y, row] = img[y, near].mean(0)
        out = np.array(Image.fromarray(spr.astype(np.uint8), 'RGBA').transform((Wd, Hd), Image.AFFINE, (Ai[0, 0], Ai[0, 1], off[0], Ai[1, 0], Ai[1, 1], off[1]), Image.BILINEAR)).astype(np.float32)
        al = out[..., 3:] / 255
        # 팔뚝 색에 맞춘다 (단계마다 Gemini가 다시 그려서 살색이 조금씩 다르다)
        arm = fig & (along > -30) & (along < -12) & (perp < 10); sa = (out[..., 3] > 200) & (along > F) & (along < F + 12)
        if arm.any() and sa.any(): out[..., :3] *= (img[arm].mean(0) / out[..., :3][sa].mean(0))[None, None]
        img[:] = img * (1 - al) + out[..., :3] * al
    return img

SPR = {s: hand_sprites(s) for s in BASE}

meta = {}
for sex, cm, step in [(s, c, k) for s, (c, ks) in BASE.items() for k in ks]:
    step, kg = step if isinstance(step, tuple) else (step, step)
    name = f'{sex}{cm}-{kg}g'; tag = f'{sex}-ai-{step}'
    if sex in PICK: name = PICK[sex][str(step)]
    elif os.path.exists(os.path.join(FIT, f'{name}r-fit.png')): name += 'r'
    M = load(sex); beta, h, m = fit(M, cm, kg)
    v = forward(M, beta, pose_mannequin(), hs=M['hs']).detach().numpy()
    sy = 1290 - (v[:, 1] - v[:, 1].min()) * PX
    Wt = M['W'].numpy(); am = Wt.argmax(1)
    r = lambda a, b: np.nonzero((Wt[:, a] > 0.2) & (Wt[:, b] > 0.2))[0].tolist()
    rings = {'neck': r(15, 12), 'chest': r(9, 6), 'belly': r(6, 3), 'pelvis': r(3, 0), 'hip': r(1, 0) + r(2, 0),
             'knee': r(4, 1) + r(5, 2), 'ankle': r(7, 4) + r(8, 5)}
    rows = {'crown': float(sy.min()), **{k: float(sy[ix].mean()) for k, ix in rings.items()}, 'sole': 1290.0}
    # 머리 폭: 정수리와 목 사이 위쪽 1/4 높이(이마, 귀보다 위)에서 머리 정점의 좌우 폭
    head = np.nonzero(am == 15)[0]; yf = v[head, 1].max() - 0.25 * (v[head, 1].max() - v[rings['neck'], 1].mean())
    band = head[np.abs(v[head, 1] - yf) < 0.01]; headW = float(np.ptp(v[band, 0]))

    # 부위 그림: 기준 몸을 사진 틀에 부위 번호(1 몸통·머리, 2·3 팔, 4·5 다리)로 그린다 (앞에 있는 면이 덮게).
    # 사진에서 팔이 몸통에 붙어 있거나 허벅지끼리 붙어 있어도 어디까지가 팔·다리인지 알 수 있게.
    # 화면도 지금 몸을 같은 번호로 그려서 부위끼리 짝지어 늘인다. 사진에 없던 틈(팔·몸통 사이, 허벅지 사이)은 배경으로 칠한다
    grp = np.ones(len(am), np.uint8)
    for g, js in {2: [16, 18, 20, 22], 3: [17, 19, 21, 23], 4: [1, 4, 7, 10], 5: [2, 5, 8, 11]}.items(): grp[np.isin(am, js)] = g
    f = M['f'].numpy(); fl = np.array([np.bincount(grp[t], minlength=6).argmax() for t in f], np.uint8)
    sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX
    lab = Image.new('L', (Wd, Hd), 0); from PIL import ImageDraw; dr = ImageDraw.Draw(lab)
    for i in np.argsort(v[f].mean(1)[:, 2]): dr.polygon([(sx[j], sy[j]) for j in f[i]], fill=int(fl[i]))
    lab = np.array(lab)
    keep = np.array(Image.fromarray(np.isin(lab, [1, 4, 5]).astype(np.uint8) * 255).filter(ImageFilter.MaxFilter(5))) > 127
    img = np.array(Image.open(os.path.join(FIT, f'{name}-fit.png')).convert('RGB')).astype(np.float32)
    img = (img if sex in PICK else np.clip(paste_hands(img, v, M, SPR[sex], keep), 0, 255)).astype(int)
    fig = (img[..., 0] - img[..., 2] > 14) & ~((img > 245).all(2))
    a = Image.fromarray((fig * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
    # Gemini가 그린 그대로 (보기용). Gemini 없이 늘인 그림을 쓰는 단계는 raw가 기준 사진 복사본이라 늘인 그림을 보여 준다
    # 기준 사진(남 70, 여 55)도 늘인 그림을 쓴다: Gemini 원본은 머리가 작게 그려져 있어 위치를 맞춰도 머리 크기가 달랐다 (ai-fit이 머리 크기를 맞춘다)
    rawf = f'{name}-raw.png' if (sex not in PICK or name.endswith('r')) else f'{name}-fit.png'
    # 원본 보기도 키·머리 크기·위치를 단계마다 똑같이: 그 단계 늘인 그림(SMPL 기준 자리)에 정수리·발끝·머리 가운데를 맞춰 확대·이동한다.
    # Gemini가 그린 기준 사진(남 70, 여 55)만 몸이 위로 올라가 있고 머리가 작아서 다른 단계와 어긋났다
    raw_im = Image.open(os.path.join(FIT, rawf)).convert('RGB')
    if rawf.endswith('-raw.png'):
        def box(im):
            q = np.array(im).astype(int); sk = (q[..., 0] - q[..., 2]) > 16; sk[:, :8] = sk[:, -8:] = False
            rows = np.where(sk.sum(1) > 3)[0]; t, b_ = rows[0], rows[-1]; hh = int((b_ - t) / 7.25)
            xs = np.where(sk[t:t + hh].any(0))[0]; return t, b_, (xs[0] + xs[-1]) / 2
        rt, rb, rx = box(raw_im); ft, fb, fx = box(Image.open(os.path.join(FIT, f'{name}-fit.png')).convert('RGB'))
        k = (fb - ft) / (rb - rt); bgc = tuple(int(v) for v in np.array(raw_im)[10:40, 10:40].reshape(-1, 3).mean(0))
        raw_im = raw_im.transform(raw_im.size, Image.AFFINE, (1 / k, 0, rx - fx / k, 0, 1 / k, rt - ft / k), resample=Image.BICUBIC, fillcolor=bgc)
        print(f'  원본 맞춤 {rawf}: {k:.3f}배, 정수리 {rt}→{ft}, 가운데 {rx:.0f}→{fx:.0f}')
    raw_im.save(os.path.join(OUT, f'{tag}-raw.png'))
    # 마스크는 따로 저장한다 (알파로 넣으면 브라우저가 배경 색을 0으로 지운다)
    Image.fromarray(img.astype(np.uint8)).save(os.path.join(OUT, f'{tag}.png')); a.save(os.path.join(OUT, f'{tag}-mask.png'))
    figm = np.array(a) > 127
    # 사진 몸 밖은 0, 사진 몸 안인데 부위가 없는 곳(손끝처럼 사진이 SMPL보다 튀어나온 곳)은 붙어 있는 이웃 부위를 한 칸씩 넓혀 채운다
    # (같은 줄의 가장 가까운 부위로 채웠더니 손끝이 허벅지 부위가 되어 허벅지 구간이 손까지 늘어났다)
    out = np.where(figm, lab, 0)
    for _ in range(80):
        todo = figm & (out == 0)
        if not todo.any(): break
        for dy, dx in ((-1, 0), (0, -1), (0, 1), (1, 0)):
            nb = np.roll(out, (dy, dx), (0, 1)); m = todo & (nb > 0) & (out == 0); out[m] = nb[m]
    # 번호 ×40을 RGB로 저장 (1~5 같은 작은 값은 사파리가 색 보정하며 바꿔 버려 부위가 줄마다 뒤섞였다)
    Image.fromarray(np.repeat((out * 40)[..., None], 3, 2)).save(os.path.join(OUT, f'{tag}-lab.png'))
    rings['wristA'] = r(20, 18); rings['wristB'] = r(21, 19)
    meta.setdefault(sex, {'rings': rings, 'vlab': grp.tolist(), 'head_v': head.tolist(), 'photos': []})['photos'].append({
        'img': f'{tag}.png', 'raw': f'{tag}-raw.png', 'mask': f'{tag}-mask.png', 'lab': f'{tag}-lab.png', 'cm': cm, 'kg': step, 'bmi': round(step / (cm / 100) ** 2, 2),
        'rows': rows, 'headW': headW})
    print(sex, name, {k: round(x) for k, x in rows.items()}, f'머리 폭 {headW * 100:.1f}cm')
json.dump(meta, open(os.path.join(OUT, 'ai.json'), 'w'))
