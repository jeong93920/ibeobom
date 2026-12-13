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

meta = {}
for sex, cm, step in [(s, c, k) for s, (c, ks) in BASE.items() for k in ks]:
    step, kg = step if isinstance(step, tuple) else (step, step)
    name = f'{sex}{cm}-{kg}g'; tag = f'{sex}-ai-{step}'
    if os.path.exists(os.path.join(FIT, f'{name}r-fit.png')): name += 'r'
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

    img = np.array(Image.open(os.path.join(FIT, f'{name}-fit.png')).convert('RGB')).astype(int)
    fig = (img[..., 0] - img[..., 2] > 14) & ~((img > 245).all(2))
    a = Image.fromarray((fig * 255).astype(np.uint8)).filter(ImageFilter.MedianFilter(5))
    Image.open(os.path.join(FIT, f'{name}-raw.png')).convert('RGB').save(os.path.join(OUT, f'{tag}-raw.png'))  # Gemini가 그린 그대로 (보기용)
    # 마스크는 따로 저장한다 (알파로 넣으면 브라우저가 배경 색을 0으로 지운다)
    Image.fromarray(img.astype(np.uint8)).save(os.path.join(OUT, f'{tag}.png')); a.save(os.path.join(OUT, f'{tag}-mask.png'))
    # 부위 그림: 기준 몸을 사진 틀에 부위 번호(1 몸통·머리, 2·3 팔, 4·5 다리)로 그린다 (앞에 있는 면이 덮게).
    # 사진에서 팔이 몸통에 붙어 있거나 허벅지끼리 붙어 있어도 어디까지가 팔·다리인지 알 수 있게.
    # 화면도 지금 몸을 같은 번호로 그려서 부위끼리 짝지어 늘인다. 사진에 없던 틈(팔·몸통 사이, 허벅지 사이)은 배경으로 칠한다
    grp = np.ones(len(am), np.uint8)
    for g, js in {2: [16, 18, 20, 22], 3: [17, 19, 21, 23], 4: [1, 4, 7, 10], 5: [2, 5, 8, 11]}.items(): grp[np.isin(am, js)] = g
    f = M['f'].numpy(); fl = np.array([np.bincount(grp[t], minlength=6).argmax() for t in f], np.uint8)
    sx = Wd / 2 + (v[:, 0] - v[:, 0].mean()) * PX
    lab = Image.new('L', (Wd, Hd), 0); from PIL import ImageDraw; dr = ImageDraw.Draw(lab)
    for i in np.argsort(v[f].mean(1)[:, 2]): dr.polygon([(sx[j], sy[j]) for j in f[i]], fill=int(fl[i]))
    lab = np.array(lab); figm = np.array(a) > 127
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
